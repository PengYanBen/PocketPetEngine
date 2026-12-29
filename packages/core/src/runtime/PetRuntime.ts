import { PetBehavior, InteractionType, CANVAS_LOGICAL_SIZE, DEFAULT_STATS, DEFAULT_PERSONALITY, MAX_FRAME_DELTA_MS, PET_VIEWPORT_BOUNDS, PET_PHYSICS_DEFAULTS, ROLL_THRESHOLD, ROLL_ANGULAR_VELOCITY_BASE, ROLL_ANGULAR_VELOCITY_MAX, ROLL_FRICTION, ActionState, ActionPriority } from '@pocket-pet/shared';
import type { PetState, PetStats as IPetStats, PetPersonality as IPetPersonality, SensorFrame, GestureEvent, FoodObject, PhysicsObject, AnimationDefinition, AnimationManifest, ActionsManifest, PhysicsSyncEvent, AnimationCategory, AnimationAsset, ActionVariantConfig, ActionSequenceConfig } from '@pocket-pet/shared';
import { Vector2 } from '../physics/Vector2';
import { EventBus } from '../events/EventBus';
import { PetStats } from '../stats/PetStats';
import { PetPersonality } from '../personality/PetPersonality';
import { FSM } from '../fsm/FSM';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { AnimationController } from '../animation/AnimationController';
import { ActionStateMachine } from '../animation/ActionStateMachine';
import { ActionStateMapper } from '../animation/ActionStateMapper';
import { PhysicsAnimationSync } from '../animation/PhysicsAnimationSync';
import { ActionDispatcher } from '../animation/ActionDispatcher';
import { ActionSequencePlayer } from '../animation/ActionSequencePlayer';
import { GestureRecognizer } from '../gesture/GestureRecognizer';
import { BehaviorSystem } from '../behavior/BehaviorSystem';
import { ACTION_PHYSICS_PRESETS, resolvePresetKey } from '../physics/ActionPhysicsPresets';
import type { ShakePhysicsConfig } from '../physics/ActionPhysicsPresets';
import { ErrorLogManager } from '../logging/ErrorLogManager';
import { PetBridge } from '../bridge/PetBridge';
import type { PetSensorPacket } from '../bridge/PetBridge';
import type { BehaviorContext } from '../behavior/BehaviorSystem';
import { SensorInputFilter } from '../sensor/SensorInputFilter';
import type { FilteredSensorInput } from '../sensor/SensorInputFilter';
import { PetMotionController } from '../animation/PetMotionController';
import type { MotionParams } from '@pocket-pet/shared';

export class PetRuntime {
  private position = new Vector2(CANVAS_LOGICAL_SIZE.width / 2, CANVAS_LOGICAL_SIZE.height / 2);
  private velocity = new Vector2(0, 0);
  private stats: PetStats = new PetStats();
  private personality: PetPersonality = new PetPersonality();
  private fsm = new FSM();
  private eventBus = new EventBus();
  private physicsWorld = new PhysicsWorld();
  private animationController = new AnimationController();
  private gestureRecognizer = new GestureRecognizer();
  private behaviorSystem = new BehaviorSystem();
  private errorLog = new ErrorLogManager();
  private currentAnimation = 'idle';
  private lastUpdateTime = 0;
  private initialized = false;
  private paused = false;
  private petPhysicsId = 'pet';
  private foods: FoodObject[] = [];
  // Gradual chewing: nutrition from a picked-up food is absorbed over the EAT duration.
  private pendingChewNutrition = 0;
  private chewRatePerSec = 0;
  private foodTargetId: string | null = null;
  private foodSeq = 0;
  private static readonly MAX_FOODS = 8;
  private static readonly CHEW_DURATION_SEC = 2.0; // matches EAT behavior duration (2000ms)
  // --- Shake ("violent shake → four-wall gravity bounce") state ---
  private shakeActive = false;
  private shakeTimer = 0;
  private burstQueue: { delay: number; angle: number; power: number }[] = [];
  private petAngle = 0;
  // Horizontal facing for sprite mirroring: +1 faces right (base art), -1 mirrored (left).
  private facing: 1 | -1 = 1;
  // Unified sensor entry shared by the device controller and (future) hardware MPU6050.
  private bridge = new PetBridge();
  // Sensor input filter: dead-zone, smoothing, rate-limit, shake detection
  private sensorInputFilter = new SensorInputFilter();
  // Pet motion controller: procedural body deformation (visual-only)
  private motionController = new PetMotionController();
  // Last filtered sensor input (for MotionController to consume)
  private lastFilteredInput: FilteredSensorInput | null = null;
  // Smoothed gravity direction (continuously updated in update loop)
  private smoothedGravityRoll = 0;
  private smoothedGravityPitch = 0;
  // Target gravity direction (set by handleSensorFrame, chased by update loop)
  private targetGravityRoll = 0;
  private targetGravityPitch = 0;
  // Continuous tilt band for the brace->roll->cling state machine (0=level,1=brace,2=roll,3=cling)
  private tiltBand = 0;

  // --- Sprite Sheet animation system components ---
  private actionStateMachine: ActionStateMachine | null = null;
  private actionStateMapper: ActionStateMapper | null = null;
  private physicsAnimationSync: PhysicsAnimationSync | null = null;
  private actionDispatcher: ActionDispatcher | null = null;
  private actionSequencePlayer: ActionSequencePlayer | null = null;
  private prevGrounded = false;
  private prevVelocityY = 0;
  private lastCollisionReaction = 0;
  private prevVelocityX = 0;
  // Seconds remaining of a post-shake recovery window: while >0, suppress hard-landing /
  // collision emotion reactions so the shake's own DIZZY->ANGRY chain isn't double-counted.
  private shakeRecoverTimer = 0;

  get eventBusInstance(): EventBus {
    return this.eventBus;
  }

  get physicsWorldInstance(): PhysicsWorld {
    return this.physicsWorld;
  }

  get animationControllerInstance(): AnimationController {
    return this.animationController;
  }

  get gestureRecognizerInstance(): GestureRecognizer {
    return this.gestureRecognizer;
  }

  get behaviorSystemInstance(): BehaviorSystem {
    return this.behaviorSystem;
  }

  get errorLogInstance(): ErrorLogManager {
    return this.errorLog;
  }

  get fsmInstance(): FSM {
    return this.fsm;
  }

  initialize(): void {
    // Clean up all event listeners to prevent duplicate handlers on re-init (reset)
    this.eventBus.clear();

    this.errorLog.initialize();
    this.errorLog.info('PetRuntime', 'Initializing PetRuntime');

    this.position = new Vector2(CANVAS_LOGICAL_SIZE.width / 2, CANVAS_LOGICAL_SIZE.height / 2);
    this.velocity = new Vector2(0, 0);
    this.stats = new PetStats();
    this.personality = new PetPersonality();
    this.fsm.reset();
    this.behaviorSystem.initialize();
    this.gestureRecognizer.initialize();
    this.animationController.stop();
    this.foods = [];
    this.foodTargetId = null;
    this.foodSeq = 0;
    this.pendingChewNutrition = 0;
    this.chewRatePerSec = 0;
    this.currentAnimation = 'idle';
    this.lastUpdateTime = performance.now();
    this.paused = false;
    this.shakeActive = false;
    this.shakeTimer = 0;
    this.burstQueue = [];
    this.petAngle = 0;

    // Reset sensor filter and motion controller
    this.sensorInputFilter.reset();
    this.motionController.reset();
    this.lastFilteredInput = null;
    this.smoothedGravityRoll = 0;
    this.smoothedGravityPitch = 0;
    this.targetGravityRoll = 0;
    this.targetGravityPitch = 0;

    // Initialize physics world with a four-sided viewport bounding box (top status-bar
    // margin + side margins; bottom = ground line).
    this.physicsWorld.initialize(CANVAS_LOGICAL_SIZE.width, CANVAS_LOGICAL_SIZE.height, CANVAS_LOGICAL_SIZE.height - 20);
    this.physicsWorld.setBounds({ ...PET_VIEWPORT_BOUNDS });
    // Route PetBridge (controller + hardware) sensor packets into the runtime's frame handler.
    this.bridge = new PetBridge();
    this.bridge.onFrame((frame) => this.handleSensorFrame(frame));

    // Add pet as physics object
    const petObj: PhysicsObject = {
      id: this.petPhysicsId,
      position: { x: this.position.x, y: this.position.y },
      velocity: { x: 0, y: 0 },
      acceleration: { x: 0, y: 0 },
      mass: 1.0,
      gravityScale: 1, // Affected by gravity — the pet falls, lands on the ground and can jump
      friction: 0.9,
      restitution: 0.3, // Bounce off walls; ground bounce is small and settles quickly
      collisionRadius: 14,
      hitW: PET_PHYSICS_DEFAULTS.hitW,
      hitH: PET_PHYSICS_DEFAULTS.hitH,
      airDrag: PET_PHYSICS_DEFAULTS.airDrag,
      floorFriction: PET_PHYSICS_DEFAULTS.floorFriction,
      angle: 0,
      angularVelocity: 0,
      type: 'pet',
    };
    this.physicsWorld.addObject(petObj);

    // Setup collision handler for pet-food collision AND wall/object collision feedback
    this.physicsWorld.onCollision((event) => {
      // Food collision handling
      if (event.objectA.type === 'food' || event.objectB.type === 'food') {
        const foodObj = event.objectA.type === 'food' ? event.objectA : event.objectB;
        if (event.objectA.type === 'pet' || event.objectB.type === 'pet') {
          this.handleFoodCollision(foodObj.id);
        }
      }

      // Collision feedback for pet (object-object and wall collisions)
      if (event.objectA.type === 'pet' || event.objectB.type === 'pet') {
        const pet = event.objectA.type === 'pet' ? event.objectA : event.objectB;
        const other = event.objectA.type === 'pet' ? event.objectB : event.objectA;

        // Use enhanced CollisionEvent data (impactForce, normalX/Y)
        const impactForce = event.impactForce ?? 0;
        const nx = event.normalX ?? 0;
        const ny = event.normalY ?? 0;

        if (impactForce > 10) {
          const intensity = Math.min(1, impactForce * 0.005);
          this.motionController.injectCollision(intensity, nx, ny, impactForce);

          // Emotion feedback: a hard wall/object impact makes the pet react (throttled).
          //   280-460 : HURT (bumped / head bonk)   >=460 : DIZZY (hit really hard)
          const nowTs = event.timestamp;
          const curBeh = this.behaviorSystem.getCurrentBehavior();
          const busy = curBeh === PetBehavior.EAT || curBeh === PetBehavior.SLEEP;
          if (!busy && this.shakeRecoverTimer <= 0 && impactForce >= 280 && nowTs - this.lastCollisionReaction > 350) {
            this.lastCollisionReaction = nowTs;
            const rctx = this.buildBehaviorContext(0);
            if (impactForce >= 460) {
              this.behaviorSystem.forceTriggerBehavior(PetBehavior.DIZZY, rctx);
            } else {
              this.behaviorSystem.forceTriggerBehavior(PetBehavior.HURT, rctx);
            }
            this.stats.mood -= Math.min(22, impactForce * 0.03);
          }

          // Determine collision level and emit physics:collision event
          let level: 'light' | 'medium' | 'heavy';
          if (impactForce < 80) level = 'light';
          else if (impactForce < 200) level = 'medium';
          else level = 'heavy';

          this.eventBus.emit('physics:collision', {
            type: 'collision' as const,
            isGrounded: this.physicsWorld.isGrounded(this.petPhysicsId),
            velocityY: pet.velocity.y,
            timestamp: performance.now(),
            collisionLevel: level,
            impactForce,
            normalX: nx,
            normalY: ny,
          } as PhysicsSyncEvent);
        }
      }
    });

    // Setup behavior change callback to sync animation
    this.behaviorSystem.onBehaviorChange((behavior, previous) => {
      this.errorLog.info('PetRuntime', `Behavior: ${previous} → ${behavior}`);
      this.fsm.transitionTo(behavior);

      // ROLL friction toggle: when entering ROLL, lower friction so the pet rolls faster
      // than it slides (rolling friction < sliding friction). When exiting ROLL, restore.
      const pet = this.physicsWorld.getObject(this.petPhysicsId);
      if (pet) {
        if (behavior === PetBehavior.ROLL_LEFT || behavior === PetBehavior.ROLL_RIGHT) {
          pet.floorFriction = ROLL_FRICTION;
        } else if (previous === PetBehavior.ROLL_LEFT || previous === PetBehavior.ROLL_RIGHT) {
          pet.floorFriction = PET_PHYSICS_DEFAULTS.floorFriction;
        }
      }

      this.syncAnimationToBehavior(behavior);
    });

    // Setup gesture event routing
    this.eventBus.on<GestureEvent>('gesture', (event) => {
      this.handleGestureInternal(event);
    });

    // Setup interaction event routing
    this.eventBus.on('interaction', (data: unknown) => {
      this.handleInteractionInternal(data as { type: InteractionType; position?: Vector2 });
    });

    // Create Sprite Sheet animation system components
    const registry = this.animationController.getRegistry();
    const player = this.animationController.getPlayer();
    this.actionStateMapper = new ActionStateMapper(registry);
    this.actionStateMachine = new ActionStateMachine(player, this.actionStateMapper);
    this.actionStateMachine.setErrorLog(this.errorLog);
    this.physicsAnimationSync = new PhysicsAnimationSync();
    this.physicsAnimationSync.initialize(this.eventBus, this.actionStateMachine);

    // Create ActionDispatcher and inject into mapper for multi-variant selection
    this.actionDispatcher = new ActionDispatcher(registry, this.actionStateMapper);
    this.actionDispatcher.setErrorLog(this.errorLog);
    this.actionStateMapper.setDispatcher(this.actionDispatcher);
    this.configureVariantConfigs();

    // Create ActionSequencePlayer and configure sleep/eat sequences
    this.actionSequencePlayer = new ActionSequencePlayer(player, registry);
    this.actionSequencePlayer.setErrorLog(this.errorLog);
    this.configureSequenceConfigs();

    // If animations are already loaded (e.g. after reset), sync to current behavior
    if (this.animationController.getLoadStatus() === 'ready') {
      this.syncAnimationToBehavior(this.fsm.currentState as PetBehavior);
    }

    this.initialized = true;
    this.errorLog.info('PetRuntime', 'PetRuntime initialized successfully');
  }

  /**
   * Load Sprite Sheet animations from the actions manifest.
   * Fetches /spriteSheet/manifests/actions.json, parses it into
   * AnimationAsset[], and loads all Sprite Sheet PNG images.
   */
  async loadPetAnimations(petId: string): Promise<void> {
    this.errorLog.info('PetRuntime', `Loading Sprite Sheet animations for pet: ${petId}`);

    const manifestUrl = `/spriteSheet/manifests/actions.json`;
    let manifest: ActionsManifest;

    try {
      const response = await fetch(manifestUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      manifest = (await response.json()) as ActionsManifest;
    } catch (err) {
      const msg = `Failed to fetch manifest from ${manifestUrl}: ${err instanceof Error ? err.message : String(err)}`;
      this.errorLog.error('PetRuntime', msg);
      throw new Error(msg);
    }

    if (!manifest.actions || !Array.isArray(manifest.actions)) {
      const msg = `Manifest at ${manifestUrl} has no actions array`;
      this.errorLog.error('PetRuntime', msg);
      throw new Error(msg);
    }

    await this.animationController.loadFromManifest(manifest);

    const status = this.animationController.getLoadStatus();
    if (status === 'ready') {
      this.errorLog.info('PetRuntime', `Sprite Sheet animations loaded successfully (${manifest.actions.length} actions)`);
      // Sync current behavior to the newly loaded animations
      this.syncAnimationToBehavior(this.fsm.currentState as PetBehavior);
    } else if (status === 'error') {
      const errMsg = this.animationController.getLoadError();
      this.errorLog.error('PetRuntime', `Animation load error: ${errMsg}`);
      throw new Error(`Animation load failed: ${errMsg}`);
    }
  }

  update(deltaTime: number): void {
    if (!this.initialized || this.paused) return;

    // Clamp the frame delta ONCE at the single integration boundary so physics, behavior,
    // animation and stat decay all advance by the SAME amount of time. Previously physics
    // clamped internally while behavior/animation used the raw delta, so a tab-switch could
    // crater stats and skip animations while physics barely moved — a visible desync/jump.
    let dt = deltaTime;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    if (dt > MAX_FRAME_DELTA_MS) dt = MAX_FRAME_DELTA_MS;
    const dtSec = dt / 1000;
    if (this.shakeRecoverTimer > 0) {
      this.shakeRecoverTimer = Math.max(0, this.shakeRecoverTimer - dtSec);
    }

    // --- Shake physics mode: "violent shake" becomes four-wall gravity bouncing. ---
    // While shaking the pet is near-weightless and receives burst impulses; PhysicsWorld
    // integrates the motion and bounces it off all four walls. Behavior must NOT overwrite
    // this velocity, so we bypass the behavior velocity control and keep only visuals going.
    if (this.shakeActive) {
      const pet = this.physicsWorld.getObject(this.petPhysicsId);
      if (pet) {
        // Smooth gravity direction transition (even during shake)
        this.smoothGravityDirection(dtSec);

        this.stepShake(dtSec, pet);
        this.physicsWorld.update(dt);
        this.position.set(pet.position.x, pet.position.y);
        this.velocity.set(pet.velocity.x, pet.velocity.y);
        this.petAngle = pet.angle ?? 0;

        // Update MotionController during shake
        const shakeGd = this.physicsWorld.getGravityDirection();
        const shakeSpeed = Math.hypot(pet.velocity.x, pet.velocity.y);
        this.motionController.setPhysicsState({
          angle: this.petAngle,
          gravityX: shakeGd.x,
          gravityY: shakeGd.y,
          isGrounded: this.physicsWorld.isGrounded(this.petPhysicsId),
          speed: shakeSpeed,
          isShaking: true,
        });
        if (this.lastFilteredInput) {
          this.motionController.setSensorInput(this.lastFilteredInput);
        }
        this.motionController.update(dtSec);

        this.animationController.update(dt);
        // Mood drops while being shaken — the longer/harder the shake, the angrier the pet gets.
        this.stats.mood -= 8 * dtSec;
        this.updateFoods(dt);
        this.stats.clamp();
        this.lastUpdateTime = performance.now();
        return;
      }
      this.shakeActive = false;
    }

    // Update physics world (fixed timestep internally)
    // Smooth gravity direction transition (chase target every frame)
    this.smoothGravityDirection(dtSec);
    this.physicsWorld.update(dt);

    // Sync pet position from physics
    const petObj = this.physicsWorld.getObject(this.petPhysicsId);
    if (petObj) {
      this.position.set(petObj.position.x, petObj.position.y);
      this.velocity.set(petObj.velocity.x, petObj.velocity.y);

      const currentBeh = this.behaviorSystem.getCurrentBehavior();
      const isRolling = currentBeh === PetBehavior.ROLL_LEFT || currentBeh === PetBehavior.ROLL_RIGHT;

      if (isRolling) {
        // ROLL state: drive angular velocity to tumble, and follow physics angle (no upright lerp).
        const gd = this.physicsWorld.getGravityDirection();
        const gx = gd.x;
        // Angular velocity: sign(gx) * min(MAX, BASE + (|gx| - threshold) * scale)
        // ROLL_LEFT (gx < 0) → positive angular velocity (counter-clockwise)
        // ROLL_RIGHT (gx > 0) → negative angular velocity (clockwise)
        // scale maps the range [ROLL_THRESHOLD, slideUpperLimit] → [BASE, MAX]
        const slideUpper = 0.95; // ~72° — must match handleSensorFrame's slideUpperLimit
        const scale = (ROLL_ANGULAR_VELOCITY_MAX - ROLL_ANGULAR_VELOCITY_BASE) / (slideUpper - ROLL_THRESHOLD);
        const avMag = Math.min(
          ROLL_ANGULAR_VELOCITY_MAX,
          ROLL_ANGULAR_VELOCITY_BASE + (Math.abs(gx) - ROLL_THRESHOLD) * scale
        );
        // Only drive rotation when the pet is actually moving along the ground.
        // When tangent speed is near zero (pet has settled), let angular velocity
        // decay naturally so the pet stops spinning instead of rotating forever.
        const csi = this.physicsWorld.getContactSurface(this.petPhysicsId);
        const tangentAxis = csi?.alongGroundAxis ?? (Math.abs(gd.y) >= Math.abs(gd.x) ? 'x' : 'y');
        const tangentSpeed = Math.abs(petObj.velocity[tangentAxis]);
        if (tangentSpeed > 5) {
          petObj.angularVelocity = (gx >= 0 ? -1 : 1) * avMag;
        } else {
          // Pet has settled — decay angular velocity to stop spinning.
          petObj.angularVelocity = (petObj.angularVelocity ?? 0) * Math.exp(-4 * dtSec);
        }
        // Follow physics angle directly — do NOT lerp to standing angle.
        this.petAngle = petObj.angle ?? 0;
      } else {
        // Non-ROLL: gently home residual tumble back to upright.
        petObj.angularVelocity = (petObj.angularVelocity ?? 0) * Math.exp(-3 * dtSec);
        petObj.angle = (petObj.angle ?? 0) * Math.exp(-4 * dtSec);

        // When grounded, rotate the pet's visual angle to match the gravity direction
        // so it appears to "stand" on whichever wall is currently the floor.
        if (this.physicsWorld.isGrounded(this.petPhysicsId)) {
          const gd = this.physicsWorld.getGravityDirection();
          const targetAngle = Math.atan2(-gd.x, gd.y);
          const lerpFactor = Math.min(1, 5 * dtSec);
          this.petAngle = this.petAngle + (targetAngle - this.petAngle) * lerpFactor;
        } else {
          this.petAngle = petObj.angle ?? 0;
        }
      }
    }

    // Update behavior system.
    // IMPORTANT: pass this.velocity by reference (NOT a copy) so any velocity the
    // behavior sets during update is retained, then push that velocity back into
    // the physics body. (Previously a copy was mutated but discarded, so WALK/RUN
    // changed the FSM state without ever moving the pet.)
    // Food seeking: pick the nearest (sticky) target and start chasing if the pet is free.
    const foodTarget = this.selectFoodTarget();
    const context: BehaviorContext = this.buildBehaviorContext(dt);
    context.foodTarget = foodTarget ? { x: foodTarget.position.x, y: foodTarget.position.y } : null;
    if (foodTarget) {
      const cur = this.behaviorSystem.getCurrentBehavior();
      if (
        cur !== PetBehavior.CHASE_FOOD &&
        (cur === PetBehavior.IDLE || cur === PetBehavior.WALK || cur === PetBehavior.RUN || cur === PetBehavior.LOOK_AROUND)
      ) {
        this.behaviorSystem.triggerBehavior(PetBehavior.CHASE_FOOD, context);
      }
    }
    this.behaviorSystem.update(dt, context);

    // Gradual chewing: convert a picked-up food's nutrition into satiety over the
    // EAT (chewing) duration so satiety rises slowly instead of jumping at pickup.
    if (this.pendingChewNutrition > 0 &&
        this.behaviorSystem.getCurrentBehavior() === PetBehavior.EAT) {
      const chunk = Math.min(this.pendingChewNutrition, this.chewRatePerSec * dtSec);
      this.stats.satiety = Math.min(100, this.stats.satiety + chunk);
      this.pendingChewNutrition -= chunk;
      if (this.pendingChewNutrition <= 0.001) {
        this.pendingChewNutrition = 0;
        this.chewRatePerSec = 0;
      }
    }

    this.syncVelocityToPhysics();

    // Facing (left/right) for sprite mirroring (Godot-style flip_h): follow horizontal
    // velocity with a small deadzone so the pet keeps its last facing when nearly still.
    {
      const beh = this.behaviorSystem.getCurrentBehavior();
      const isGrip =
        beh === PetBehavior.SLIDE_LEFT ||
        beh === PetBehavior.SLIDE_RIGHT ||
        beh === PetBehavior.CLING;
      if (isGrip) {
        // Bracing on a slope: the pet turns its head UPHILL (against the horizontal gravity
        // pull), like an animal digging in its claws so it doesn't slide down.
        const gd = this.physicsWorld.getGravityDirection();
        if (Math.abs(gd.x) > 0.05) this.facing = gd.x > 0 ? -1 : 1;
      } else {
        const FACING_DEADZONE = 8;
        if (this.velocity.x > FACING_DEADZONE) this.facing = 1;
        else if (this.velocity.x < -FACING_DEADZONE) this.facing = -1;
      }
    }

    // Emit physics state change events for animation synchronization.
    // Physics → animation is one-way: the animation system reacts to these
    // events but never modifies physics state.
    this.emitPhysicsSyncEvents();

    // Update animation controller
    this.animationController.update(dt);

    // Update action sequence player (drives loop-stage timing and sequence advancement)
    this.actionSequencePlayer?.update(dt);

    // Update motion controller with current physics + sensor state
    const gd = this.physicsWorld.getGravityDirection();
    const petObjForMotion = this.physicsWorld.getObject(this.petPhysicsId);
    const speedForMotion = petObjForMotion ? Math.hypot(petObjForMotion.velocity.x, petObjForMotion.velocity.y) : 0;

    // Trigger landing buffer when pet transitions from airborne to grounded
    if (petObjForMotion) {
      const isCurrentlyGrounded = this.physicsWorld.isGrounded(this.petPhysicsId);
      if (!this.prevGrounded && isCurrentlyGrounded) {
        // Just landed — trigger landing buffer with impact velocity
        this.motionController.triggerLanding(this.prevVelocityY);
      }
    }

    this.motionController.setPhysicsState({
      angle: this.petAngle,
      gravityX: gd.x,
      gravityY: gd.y,
      isGrounded: this.physicsWorld.isGrounded(this.petPhysicsId),
      speed: speedForMotion,
      isShaking: this.shakeActive,
    });
    if (this.lastFilteredInput) {
      this.motionController.setSensorInput(this.lastFilteredInput);
    }
    this.motionController.update(dtSec);

    // Update food states
    this.updateFoods(dt);

    // Clamp stats to valid range [0, 100] every frame
    this.stats.clamp();

    this.lastUpdateTime = performance.now();
  }

  private buildBehaviorContext(deltaTime: number): BehaviorContext {
    return {
      stats: this.stats,
      personality: this.personality,
      position: { x: this.position.x, y: this.position.y },
      velocity: this.velocity, // share the live Vector2 so behavior writes are not lost
      deltaTime,
      gravityDirection: this.physicsWorld.getGravityDirection(),
      isGrounded: this.physicsWorld.isGrounded(this.petPhysicsId),
      contactSurface: this.physicsWorld.getContactSurface(this.petPhysicsId) ?? undefined,
    };
  }

  private syncVelocityToPhysics(): void {
    const petObj = this.physicsWorld.getObject(this.petPhysicsId);
    if (petObj) {
      petObj.velocity.x = this.velocity.x;
      petObj.velocity.y = this.velocity.y;
    }
  }

  /**
   * Smooth gravity direction transition: chase targetGravityRoll/Pitch every frame
   * using exponential smoothing. This ensures gravity direction continues to update
   * even when no new sensor frames arrive (e.g. between handleSensorFrame calls).
   */
  private smoothGravityDirection(dtSec: number): void {
    const alpha = Math.min(1, 8 * dtSec); // ~8/s response rate
    this.smoothedGravityRoll += (this.targetGravityRoll - this.smoothedGravityRoll) * alpha;
    this.smoothedGravityPitch += (this.targetGravityPitch - this.smoothedGravityPitch) * alpha;
    this.physicsWorld.setGravityDirection(this.smoothedGravityRoll, this.smoothedGravityPitch);
  }

  /**
   * Emit physics state change events for the animation system to react to.
   * Events: physics:grounded, physics:airborne, physics:falling, physics:velocity_reversed.
   * Only emitted when state actually changes (edge-triggered, not level-triggered).
   */
  private emitPhysicsSyncEvents(): void {
    const isGrounded = this.physicsWorld.isGrounded(this.petPhysicsId);
    const petObj = this.physicsWorld.getObject(this.petPhysicsId);
    const velocityY = petObj?.velocity.y ?? 0;
    const now = performance.now();

    // Grounded → Airborne transition
    if (this.prevGrounded && !isGrounded) {
      const event: PhysicsSyncEvent = {
        type: 'airborne',
        isGrounded: false,
        velocityY,
        timestamp: now,
      };
      this.eventBus.emit('physics:airborne', event);
    }

    // Airborne → Grounded transition (landing)
    if (!this.prevGrounded && isGrounded) {
      const event: PhysicsSyncEvent = {
        type: 'grounded',
        isGrounded: true,
        velocityY,
        timestamp: now,
      };
      this.eventBus.emit('physics:grounded', event);

      // Hard landing (fell / thrown down): 摔地上 -> FALL_DOWN -> DIZZY -> (mood low) ANGRY.
      // Use previous-frame downward speed (= impact speed before collision zeroed it).
      if (this.prevVelocityY > 240 && this.shakeRecoverTimer <= 0) {
        const curBeh = this.behaviorSystem.getCurrentBehavior();
        if (curBeh !== PetBehavior.EAT && curBeh !== PetBehavior.SLEEP && curBeh !== PetBehavior.JUMP) {
          const lctx = this.buildBehaviorContext(0);
          this.behaviorSystem.forceTriggerBehavior(PetBehavior.FALL_DOWN, lctx);
          this.stats.mood -= Math.min(20, (this.prevVelocityY - 240) * 0.03 + 6);
        }
      }
    }

    // Velocity reversed (going up → going down) while airborne
    if (!isGrounded && this.prevVelocityY < 0 && velocityY >= 0) {
      const event: PhysicsSyncEvent = {
        type: 'velocity_reversed',
        isGrounded: false,
        velocityY,
        timestamp: now,
      };
      this.eventBus.emit('physics:velocity_reversed', event);
    }

    // Falling (positive velocity while airborne)
    if (!isGrounded && velocityY > 0 && this.prevVelocityY <= 0) {
      const event: PhysicsSyncEvent = {
        type: 'falling',
        isGrounded: false,
        velocityY,
        timestamp: now,
      };
      this.eventBus.emit('physics:falling', event);
    }

    this.prevGrounded = isGrounded;
    this.prevVelocityY = velocityY;
  }

  /**
   * Programmatically trigger a behavior (used by Studio controls and tests).
   * Guarantees that any velocity the behavior sets is written to the physics body.
   */
  triggerBehavior(behavior: PetBehavior): boolean {
    if (!this.initialized) return false;
    const context = this.buildBehaviorContext(0);
    const changed = this.behaviorSystem.triggerBehavior(behavior, context);
    if (changed) this.syncVelocityToPhysics();
    return changed;
  }

  /**
   * Jump — gives the pet a real upward velocity impulse. Gravity pulls it back down and it
   * lands naturally on the ground. Returns false when the pet can't jump right now (not
   * initialized, paused, already mid-air, or locked in a non-interruptible behavior like EAT).
   */
  jump(): boolean {
    if (!this.initialized || this.paused) return false;
    // Only jump when standing on the ground — prevents air-jumping / double-jumping.
    // Use isGrounded() for gravity-aware detection (works on any wall, not just the floor).
    if (!this.physicsWorld.isGrounded(this.petPhysicsId)) return false;
    const context = this.buildBehaviorContext(0);
    const changed = this.behaviorSystem.triggerBehavior(PetBehavior.JUMP, context);
    if (changed) this.syncVelocityToPhysics();
    return changed;
  }

  /**
   * Trigger the "violent shake" physics: the pet becomes nearly weightless, receives a
   * sequence of burst impulses and ricochets off all four walls, then gravity ramps back to
   * 1 so it drops and settles. Port of the reference stepPetPhysics model, adapted to the
   * existing PhysicsWorld so it reuses one integrator.
   */
  triggerShakePhysics(cfg: ShakePhysicsConfig): void {
    if (!this.initialized) return;
    const pet = this.physicsWorld.getObject(this.petPhysicsId);
    if (!pet) return;
    this.shakeActive = true;
    this.shakeTimer = cfg.durationSec;
    pet.gravityScale = cfg.gravityScale;
    pet.restitution = cfg.restitution;
    // PHYSICAL launch: give ONE strong initial throw (up-diagonal) at trigger time, then let
    // the pet only change direction when it truly rebounds off a wall (restitution) or gravity
    // acts. (Previously a burstQueue injected random impulses in mid-air, which made the pet
    // "reflect" in open space — unphysical.) Direction changes now happen only on wall contact.
    const speed = cfg.speed;
    const side = Math.random() < 0.5 ? -1 : 1;
    const angle = -Math.PI / 2 + side * (Math.PI / 4) + (Math.random() - 0.5) * 0.2;
    pet.velocity.x = Math.cos(angle) * speed;
    pet.velocity.y = Math.sin(angle) * speed;
    pet.angularVelocity = (Math.random() > 0.5 ? 1 : -1) * 8;
    this.burstQueue = [];
    const ctx = this.buildBehaviorContext(0);
    this.behaviorSystem.triggerBehavior(cfg.mode as PetBehavior, ctx);
  }

  /** Apply a named Action Preset (lowercase key OR UPPERCASE protocol name). */
  applyActionPreset(presetId: string): boolean {
    return this.triggerActionPreset(presetId);
  }

  /** Trigger an action preset by key or protocol name: SHAKE_HARD / SHAKE_SOFT / TAP_SOFT / TAP_HARD. */
  triggerActionPreset(name: string): boolean {
    const key = resolvePresetKey(name);
    if (!key) return false;
    this.triggerShakePhysics(ACTION_PHYSICS_PRESETS[key]);
    return true;
  }

  /** Unified sensor entry (device controller + hardware MPU6050). Normalizes a v1 packet. */
  pushSensor(pkt: PetSensorPacket): SensorFrame {
    return this.bridge.pushSensor(pkt);
  }

  /** Apply an external velocity impulse (e.g. reverse inertia from a whip gesture). */
  applyImpulse(vx: number, vy: number): void {
    const pet = this.physicsWorld.getObject(this.petPhysicsId);
    if (!pet) return;
    pet.velocity.x += vx;
    pet.velocity.y += vy;
    this.velocity.set(pet.velocity.x, pet.velocity.y);
  }

  // --- Dynamic pet sizing & physics tuning (for "grow bigger/heavier" mechanics) ---

  private petRenderSize = PET_PHYSICS_DEFAULTS.renderSize;

  getPetRenderSize(): number {
    return this.petRenderSize;
  }

  /**
   * Scale the pet's display size and physics body proportionally.
   * scale=1.0 → default 64px render, 28×28 hitbox. scale=1.5 → 96px render, 42×42 hitbox.
   */
  setPetSize(scale: number): void {
    const clamped = Math.max(0.3, Math.min(3.0, scale));
    this.petRenderSize = Math.round(PET_PHYSICS_DEFAULTS.renderSize * clamped);
    const pet = this.physicsWorld.getObject(this.petPhysicsId);
    if (pet) {
      pet.hitW = Math.round(PET_PHYSICS_DEFAULTS.hitW * clamped);
      pet.hitH = Math.round(PET_PHYSICS_DEFAULTS.hitH * clamped);
      pet.collisionRadius = Math.round(14 * clamped);
    }
  }

  /** Directly set the pet's gravityScale (1=normal, <1=floaty, >1=heavy). */
  setPetGravityScale(scale: number): void {
    const pet = this.physicsWorld.getObject(this.petPhysicsId);
    if (pet) {
      pet.gravityScale = Math.max(0, Math.min(5, scale));
    }
  }

  /** Directly set the pet's mass (affects collision impulse distribution). */
  setPetMass(mass: number): void {
    const pet = this.physicsWorld.getObject(this.petPhysicsId);
    if (pet) {
      pet.mass = Math.max(0.1, Math.min(10, mass));
    }
  }

  /** Set the global gravity magnitude (px/s²). Default 300. */
  setGravity(value: number): void {
    this.physicsWorld.setGravity(Math.max(0, Math.min(2000, value)));
  }

  /** Snapshot of the pet's raw physics state for the Device Controller projection. */
  getPetPhysics() {
    const pet = this.physicsWorld.getObject(this.petPhysicsId);
    if (!pet) return null;
    const halfW = pet.hitW !== undefined ? pet.hitW / 2 : (pet.halfWidth ?? pet.collisionRadius);
    const halfH = pet.hitH !== undefined ? pet.hitH / 2 : (pet.halfHeight ?? pet.collisionRadius);
    return {
      x: pet.position.x, y: pet.position.y,
      vx: pet.velocity.x, vy: pet.velocity.y,
      angle: pet.angle ?? 0, angularVel: pet.angularVelocity ?? 0,
      gravityScale: pet.gravityScale, restitution: pet.restitution,
      shakeTimer: this.shakeTimer, burstsQueued: this.burstQueue.length,
      shaking: this.shakeActive, halfW, halfH,
    };
  }

  isShaking(): boolean {
    return this.shakeActive;
  }

  private stepShake(dtSec: number, pet: PhysicsObject): void {
    // gravityScale ramp: near-weightless while shaking, then smoothly back to full gravity.
    this.shakeTimer = Math.max(0, this.shakeTimer - dtSec);
    if (this.shakeTimer > 0) {
      pet.gravityScale = Math.min(0.45, pet.gravityScale + dtSec * 0.12);
    } else {
      pet.gravityScale = Math.min(1, pet.gravityScale + dtSec * 2.5);
      if (pet.gravityScale >= 0.999) {
        pet.gravityScale = 1;
        pet.restitution = 0; // stop bouncing → clean rest
        this.shakeActive = false;
        this.burstQueue = [];
        this.shakeRecoverTimer = 1.5; // suppress landing/collision reactions during settle
        const ctx = this.buildBehaviorContext(0);
        // After shaking ends, enter DIZZY recovery (1-2s of wobbling) before
        // possibly transitioning to ANGRY (if mood is low) or back to IDLE.
        // Use forceTriggerBehavior because the current behavior (DIZZY/HAPPY/SCARED)
        // is non-interruptible and DIZZY has equal/lower priority, so a normal
        // triggerBehavior would be rejected.
        this.behaviorSystem.forceTriggerBehavior(PetBehavior.DIZZY, ctx);
      }
    }
    // Multi-burst impulses → a sustained ricochet trajectory across the walls.
    // IMPORTANT: burst impulses are only applied when the pet is grounded (touching a wall).
    // When airborne, bursts are discarded (not accumulated) — this prevents unphysical
    // mid-air direction changes. Gravity direction changes and gravityScale still apply
    // in mid-air because those depend on device orientation, not pet contact state.
    if (this.burstQueue.length) {
      for (const b of this.burstQueue) b.delay -= dtSec;
      while (this.burstQueue.length && this.burstQueue[0].delay <= 0) {
        const b = this.burstQueue.shift()!;
        if (this.physicsWorld.isGrounded(this.petPhysicsId)) {
          // Grounded: apply the burst impulse (wall bounce).
          pet.velocity.x += Math.cos(b.angle) * b.power;
          pet.velocity.y += Math.sin(b.angle) * b.power;
          pet.angularVelocity = (Math.random() > 0.5 ? 1 : -1) * 10;
        }
        // Airborne: discard the burst (do NOT accumulate for later).
      }
    }
  }

  // --- Continuous shake driver (accelerometer/gyro energy from SensorInputFilter) ---
  // While the device is being actively shaken, keep injecting impulses so the pet keeps
  // scrambling/bouncing off all four walls inside the box (instead of one scripted throw
  // that fizzles out). Driven by the filtered shakeIntensity (accel delta + gyro magnitude).
  private static readonly SHAKE_DRIVE_MIN_INTENSITY = 0.25;
  private static readonly SHAKE_DRIVE_IMPULSE = 130; // px/s at full intensity

  private driveContinuousShake(intensity: number): void {
    if (!Number.isFinite(intensity) || intensity < PetRuntime.SHAKE_DRIVE_MIN_INTENSITY) return;
    const pet = this.physicsWorld.getObject(this.petPhysicsId);
    if (!pet) return;

    // Enter / sustain the near-weightless shake mode.
    if (!this.shakeActive) {
      this.shakeActive = true;
      pet.gravityScale = Math.min(pet.gravityScale, 0.35);
      pet.restitution = Math.max(pet.restitution, 0.78);
      const ctx = this.buildBehaviorContext(0);
      this.behaviorSystem.forceTriggerBehavior(PetBehavior.DIZZY, ctx);
    }
    // Keep the shake window alive while the device keeps shaking.
    this.shakeTimer = Math.max(this.shakeTimer, 0.35);

    // Inject an impulse proportional to the shake energy, in a fresh direction, so the
    // pet keeps ricocheting around the box like something loose in a shaken container.
    const span = 1 - PetRuntime.SHAKE_DRIVE_MIN_INTENSITY;
    const step = Math.min(1, (intensity - PetRuntime.SHAKE_DRIVE_MIN_INTENSITY) / span);
    const power = PetRuntime.SHAKE_DRIVE_IMPULSE * (0.5 + step);
    const angle = Math.random() * Math.PI * 2;
    pet.velocity.x += Math.cos(angle) * power;
    pet.velocity.y += Math.sin(angle) * power;
    pet.angularVelocity = (Math.random() > 0.5 ? 1 : -1) * 8;
  }

  handleSensorFrame(frame: SensorFrame): void {
    if (!this.initialized || this.paused) return;

    // Process through sensor input filter FIRST (dead-zone, smoothing, rate-limit)
    const filtered = this.sensorInputFilter.process(frame);
    this.lastFilteredInput = filtered;

    // Continuous shake energy (accelerometer/gyro) -> keep the pet scrambling while shaken.
    this.driveContinuousShake(filtered.shakeIntensity);

    // Process through gesture recognizer (uses raw frame for gesture detection)
    const gesture = this.gestureRecognizer.processFrame(frame);
    if (gesture) {
      this.eventBus.emit('gesture', gesture);
    }

    // Apply FILTERED tilt as TARGET gravity direction AND set immediately for instant response
    this.targetGravityRoll = filtered.roll;
    this.targetGravityPitch = filtered.pitch;
    this.smoothedGravityRoll = filtered.roll;
    this.smoothedGravityPitch = filtered.pitch;
    this.physicsWorld.setGravityDirection(filtered.roll, filtered.pitch);

    // ===== Continuous tilt -> behavior (lifelike state machine) =====
    // Bands by total tilt angle, with hysteresis to avoid boundary flapping:
    //   0-20 deg : IDLE / free (friction holds it still)
    //   20-48 deg: SLIDE (braced grip: creeps down SLOWLY, speed capped in BehaviorSystem)
    //   48-75 deg: ROLL  (real tumbling)
    //   >=75 deg : CLING (hold on for dear life, almost no slide)
    const gd = this.physicsWorld.getGravityDirection();
    const gx = gd.x;
    const tiltDeg = Math.hypot(frame.roll, frame.pitch);
    const currentBehavior = this.behaviorSystem.getCurrentBehavior();
    const context: BehaviorContext = this.buildBehaviorContext(0);

    // Direct band from tilt angle; upward is immediate, downward has hysteresis.
    const HYST = 3;
    const prevBand = this.tiltBand;
    let band = tiltDeg >= 75 ? 3 : tiltDeg >= 48 ? 2 : tiltDeg >= 20 ? 1 : 0;
    if (band < prevBand) {
      const lowEdge = band === 0 ? 20 : band === 1 ? 48 : 75;
      if (tiltDeg > lowEdge - HYST) band = prevBand;
    }
    this.tiltBand = band;

    const tiltDriven = (
      currentBehavior === PetBehavior.IDLE ||
      currentBehavior === PetBehavior.WALK ||
      currentBehavior === PetBehavior.RUN ||
      currentBehavior === PetBehavior.LOOK_AROUND ||
      currentBehavior === PetBehavior.SLIDE_LEFT ||
      currentBehavior === PetBehavior.SLIDE_RIGHT ||
      currentBehavior === PetBehavior.ROLL_LEFT ||
      currentBehavior === PetBehavior.ROLL_RIGHT ||
      currentBehavior === PetBehavior.CLING
    );

    const isTiltPosture = (
      currentBehavior === PetBehavior.SLIDE_LEFT ||
      currentBehavior === PetBehavior.SLIDE_RIGHT ||
      currentBehavior === PetBehavior.ROLL_LEFT ||
      currentBehavior === PetBehavior.ROLL_RIGHT ||
      currentBehavior === PetBehavior.CLING
    );

    if (tiltDriven) {
      if (band === 0) {
        if (isTiltPosture) {
          this.behaviorSystem.triggerBehavior(PetBehavior.IDLE, context);
          this.syncVelocityToPhysics();
        }
      } else {
        let desired: PetBehavior;
        if (band === 1) { desired = gx >= 0 ? PetBehavior.SLIDE_RIGHT : PetBehavior.SLIDE_LEFT; }
        else if (band === 2) { desired = gx >= 0 ? PetBehavior.ROLL_RIGHT : PetBehavior.ROLL_LEFT; }
        else { desired = PetBehavior.CLING; }
        if (desired !== currentBehavior) {
          this.behaviorSystem.triggerBehavior(desired, context);
          this.syncVelocityToPhysics();
        }
      }
    }
  }

  handleGesture(event: GestureEvent): void {
    this.eventBus.emit('gesture', event);
  }

  private handleGestureInternal(event: GestureEvent): void {
    const context: BehaviorContext = this.buildBehaviorContext(0);

    switch (event.gesture) {
      case 'SHAKE_LIGHT':
        this.applyActionPreset('shake_light');
        break;
      case 'SHAKE_MEDIUM':
        this.applyActionPreset('shake_medium');
        break;
      case 'SHAKE_STRONG':
        this.applyActionPreset('shake_strong');
        break;
      case 'TILT_LEFT':
        // Left tilt -> gravity points left -> pet slides left
        this.behaviorSystem.triggerBehavior(PetBehavior.SLIDE_LEFT, context);
        break;
      case 'TILT_RIGHT':
        // Right tilt -> gravity points right -> pet slides right
        this.behaviorSystem.triggerBehavior(PetBehavior.SLIDE_RIGHT, context);
        break;
      case 'TILT_FORWARD':
        // Forward lean -> in 2D, gravity gains +X -> pet slides right
        this.behaviorSystem.triggerBehavior(PetBehavior.SLIDE_RIGHT, context);
        break;
      case 'TILT_BACKWARD':
        // Backward lean -> in 2D, gravity gains -X -> pet slides left
        this.behaviorSystem.triggerBehavior(PetBehavior.SLIDE_LEFT, context);
        break;
      case 'TAP_LIGHT':
        this.behaviorSystem.triggerBehavior(PetBehavior.PETTED, context);
        break;
      case 'TAP_HARD':
        this.behaviorSystem.triggerBehavior(PetBehavior.SCARED, context);
        break;
      case 'FLIP':
        this.behaviorSystem.triggerBehavior(PetBehavior.DIZZY, context);
        break;
      case 'LIFT_UP':
        this.behaviorSystem.triggerBehavior(PetBehavior.SCARED, context);
        break;
      case 'PUT_DOWN':
        this.behaviorSystem.triggerBehavior(PetBehavior.IDLE, context);
        break;
      case 'STILL':
        // No action needed
        break;
    }

    this.syncVelocityToPhysics();
  }

  handleInteraction(event: { type: InteractionType; position?: { x: number; y: number } }): void {
    this.eventBus.emit('interaction', event);
  }

  private handleInteractionInternal(event: { type: InteractionType; position?: { x: number; y: number } }): void {
    const context: BehaviorContext = this.buildBehaviorContext(0);

    if (event.type === InteractionType.PET) {
      this.behaviorSystem.triggerBehavior(PetBehavior.PETTED, context);
    } else if (event.type === InteractionType.FEED) {
      this.spawnFood();
    }

    this.syncVelocityToPhysics();
  }

  /** Nearest food with hysteresis so the target does not flip between near-equal foods. */
  private selectFoodTarget(): FoodObject | null {
    if (this.foods.length === 0) {
      this.foodTargetId = null;
      return null;
    }
    let nearest: FoodObject | null = null;
    let nearestD = Infinity;
    for (const f of this.foods) {
      const d = Math.hypot(f.position.x - this.position.x, f.position.y - this.position.y);
      if (d < nearestD) { nearestD = d; nearest = f; }
    }
    const cur = this.foodTargetId ? this.foods.find((f) => f.id === this.foodTargetId) : undefined;
    if (cur) {
      const curD = Math.hypot(cur.position.x - this.position.x, cur.position.y - this.position.y);
      // Keep the current target unless another food is clearly (>30px) closer.
      if (curD <= nearestD + 30) return cur;
    }
    this.foodTargetId = nearest ? nearest.id : null;
    return nearest;
  }

  private spawnFood(): void {
    // Cap simultaneous foods so they cannot accumulate without bound.
    if (this.foods.length >= PetRuntime.MAX_FOODS) {
      const oldest = this.foods.shift();
      if (oldest) this.physicsWorld.removeObject(oldest.id);
    }
    const foodId = `food-${Date.now()}-${this.foodSeq++}`;
    const foodX = Math.random() * (CANVAS_LOGICAL_SIZE.width - 40) + 20;
    // Spawn the food resting ON THE GROUND (floor = bounds.bottom), not dropped from the sky,
    // so the pet walks over and picks it up from the ground like a real animal.
    const foodY = PET_VIEWPORT_BOUNDS.bottom - 4;
    const vx = 0;

    const foodObj: PhysicsObject = {
      id: foodId,
      position: { x: foodX, y: foodY },
      velocity: { x: vx, y: 0 },
      acceleration: { x: 0, y: 0 },
      mass: 0.3,
      gravityScale: 1.0,
      friction: 0.7,
      restitution: 0.25,
      collisionRadius: 4,
      type: 'food',
    };
    this.physicsWorld.addObject(foodObj);

    const food: FoodObject = {
      id: foodId,
      position: { x: foodX, y: foodY },
      velocity: { x: vx, y: 0 },
      acceleration: { x: 0, y: 0 },
      collisionRadius: 4,
      nutritionValue: 15,
      state: 'ROLLING' as never,
      type: 'apple',
    };
    this.foods.push(food);
    this.errorLog.info('PetRuntime', `Spawned food ${foodId} at (${foodX}, ${foodY})`);
  }

  private handleFoodCollision(foodId: string): void {
    const context: BehaviorContext = this.buildBehaviorContext(0);

    // Pick up the food: trigger EAT (chewing) and remove it from the ground.
    // Satiety is NOT added instantly — the pickup stores the food's nutrition and the
    // update loop converts it gradually while the pet chews (see pendingChewNutrition).
    this.behaviorSystem.triggerBehavior(PetBehavior.EAT, context);
    this.syncVelocityToPhysics();

    const foodIndex = this.foods.findIndex((f) => f.id === foodId);
    if (foodIndex >= 0) {
      const food = this.foods[foodIndex];
      this.pendingChewNutrition += food.nutritionValue;
      this.chewRatePerSec = this.pendingChewNutrition / PetRuntime.CHEW_DURATION_SEC;
      this.foods.splice(foodIndex, 1);
    }
    if (this.foodTargetId === foodId) this.foodTargetId = null;

    // Remove food from physics world (it has been picked up into the pet's mouth).
    this.physicsWorld.removeObject(foodId);

    this.errorLog.info('PetRuntime', `Pet picked up food ${foodId}, chewing...`);
  }

  private updateFoods(deltaTime: number): void {
    for (let i = this.foods.length - 1; i >= 0; i--) {
      const food = this.foods[i];
      const physicsObj = this.physicsWorld.getObject(food.id);
      if (physicsObj) {
        food.position.x = physicsObj.position.x;
        food.position.y = physicsObj.position.y;
        food.velocity.x = physicsObj.velocity.x;
        food.velocity.y = physicsObj.velocity.y;
      }

      // Update food state based on physics
      if (food.velocity.y < 0.5 && food.velocity.y > -0.5 && food.velocity.x < 0.5 && food.velocity.x > -0.5) {
        food.state = 'ROLLING' as never;
      }

      // Remove food that's been around too long (30 seconds)
      // This is tracked by the food being in the list
    }
  }

  /**
   * Configure variant configs for each ActionState that uses ActionDispatcher.
   * SLEEP and EAT are excluded — they use ActionSequencePlayer instead.
   */
  private configureVariantConfigs(): void {
    if (!this.actionDispatcher) return;

    // IDLE: A01 is primary (idle_breathing, loop); A02-A11 are random micro-actions
    // A01 has high weight so it's selected most of the time; variants add variety
    this.actionDispatcher.setVariantConfig(ActionState.IDLE, {
      assetIds: ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10', 'A11'],
      weights: { A01: 10, A02: 1, A03: 1, A04: 1, A05: 1, A06: 1, A07: 1, A08: 1, A09: 1, A10: 1, A11: 1 },
      cooldownMs: 5000,
      avoidRepeat: true,
      switchTiming: 'cycle_complete',
    });

    // WALK: A13 (normal_walk) is primary; A12 (slow_walk) is variant
    this.actionDispatcher.setVariantConfig(ActionState.WALK, {
      assetIds: ['A12', 'A13'],
      weights: { A12: 3, A13: 7 },
      cooldownMs: 3000,
      avoidRepeat: true,
      switchTiming: 'cycle_complete',
    });

    // RUN: A14 (fast_trot) is primary; A15 (full_sprint) is variant
    this.actionDispatcher.setVariantConfig(ActionState.RUN, {
      assetIds: ['A14', 'A15'],
      weights: { A14: 7, A15: 3 },
      cooldownMs: 3000,
      avoidRepeat: true,
      switchTiming: 'cycle_complete',
    });

    // JUMP: A22 (small_hop) and A23 (high_jump) — conditional selection
    this.actionDispatcher.setVariantConfig(ActionState.JUMP, {
      assetIds: ['A22', 'A23'],
      avoidRepeat: true,
      switchTiming: 'action_complete',
    });

    // AIRBORNE: A24 (jump_rising) and A25 (airborne_hover) — both loop
    this.actionDispatcher.setVariantConfig(ActionState.AIRBORNE, {
      assetIds: ['A24', 'A25'],
      avoidRepeat: true,
      switchTiming: 'cycle_complete',
    });

    // LAND: A27 (land_two_feet) primary; A28 (landing_buffer) variant
    this.actionDispatcher.setVariantConfig(ActionState.LAND, {
      assetIds: ['A27', 'A28'],
      avoidRepeat: true,
      switchTiming: 'action_complete',
    });

    // RECOVER: A30 (fall_get_up) primary; A29 (lose_balance) variant
    this.actionDispatcher.setVariantConfig(ActionState.RECOVER, {
      assetIds: ['A29', 'A30'],
      avoidRepeat: true,
      switchTiming: 'action_complete',
    });

    // HAPPY: A31 (happy_smile) primary; A32 (very_excited) variant
    this.actionDispatcher.setVariantConfig(ActionState.HAPPY, {
      assetIds: ['A31', 'A32'],
      cooldownMs: 3000,
      avoidRepeat: true,
      switchTiming: 'cycle_complete',
    });

    // INTERACT: A54 (petted_head) is primary; A55-A57 are touch variants
    // NOT A51-A53 (those are in INTERACT_NOTICE chain)
    this.actionDispatcher.setVariantConfig(ActionState.INTERACT, {
      assetIds: ['A54', 'A55', 'A56', 'A57'],
      weights: { A54: 7, A55: 2, A56: 1, A57: 1 },
      avoidRepeat: true,
      switchTiming: 'action_complete',
    });

    // SLEEP: A78 (sleep_breathing, loop) primary; A77/A79 variants
    this.actionDispatcher.setVariantConfig(ActionState.SLEEP, {
      assetIds: ['A77', 'A78', 'A79'],
      weights: { A77: 2, A78: 7, A79: 1 },
      cooldownMs: 5000,
      avoidRepeat: true,
      switchTiming: 'cycle_complete',
    });

    // EAT: A44 (happy_eating, loop) primary; A43 (sit_to_eat) variant
    this.actionDispatcher.setVariantConfig(ActionState.EAT, {
      assetIds: ['A43', 'A44'],
      weights: { A43: 2, A44: 8 },
      avoidRepeat: true,
      switchTiming: 'cycle_complete',
    });
  }

  /**
   * Configure sleep and eat action sequences.
   */
  private configureSequenceConfigs(): void {
    if (!this.actionSequencePlayer) return;

    // Sleep sequence: A75→A76→A77→A78(loop 10s)→A79(optional 30%)→A80→IDLE
    this.actionSequencePlayer.setSequenceConfig('sleep', {
      sequenceId: 'sleep',
      stages: [
        { actionId: 'A75', playType: 'once', onComplete: 'advance' },
        { actionId: 'A76', playType: 'once', onComplete: 'advance', degradeActionId: 'A75' },
        { actionId: 'A77', playType: 'once', onComplete: 'advance', degradeActionId: 'A76' },
        { actionId: 'A78', playType: 'loop', durationMs: 10000, onComplete: 'advance', degradeActionId: 'A77' },
        { actionId: 'A79', playType: 'once', optional: true, optionalProbability: 0.3, onComplete: 'advance' },
        { actionId: 'A80', playType: 'once', onComplete: 'advance', degradeActionId: 'A78' },
        { actionId: null, playType: 'state_transition', targetState: ActionState.IDLE },
      ],
      interruptibleBy: [ActionPriority.CRITICAL, ActionPriority.INTERACTIVE],
    });

    // Eat sequence: A41→A42→A43→A44(loop 3s)→A45(loop 3s)→A46→A47(loop 3s)→A48→IDLE
    this.actionSequencePlayer.setSequenceConfig('eat', {
      sequenceId: 'eat',
      stages: [
        { actionId: 'A41', playType: 'once', onComplete: 'advance' },
        { actionId: 'A42', playType: 'once', onComplete: 'advance', degradeActionId: 'A41' },
        { actionId: 'A43', playType: 'once', onComplete: 'advance', degradeActionId: 'A42' },
        { actionId: 'A44', playType: 'loop', durationMs: 3000, onComplete: 'advance', degradeActionId: 'A43' },
        { actionId: 'A45', playType: 'loop', durationMs: 3000, onComplete: 'advance', degradeActionId: 'A44' },
        { actionId: 'A46', playType: 'once', onComplete: 'advance', degradeActionId: 'A45' },
        { actionId: 'A47', playType: 'loop', durationMs: 3000, onComplete: 'advance', degradeActionId: 'A46' },
        { actionId: 'A48', playType: 'once', onComplete: 'advance', degradeActionId: 'A47' },
        { actionId: null, playType: 'state_transition', targetState: ActionState.IDLE },
      ],
      interruptibleBy: [ActionPriority.CRITICAL],
    });
  }

  /**
   * Sync animation to the current behavior via the ActionStateMachine.
   *
   * Behaviors with a corresponding ActionState (IDLE, WALK, RUN, JUMP, EAT,
   * SLEEP, SCARED, HAPPY, PETTED) are routed through the ActionStateMachine's
   * priority-aware requestAction(). Behaviors without a corresponding
   * ActionState (DIZZY, ANGRY, SLIDE, ROLL, LOOK_AROUND, CHASE_FOOD) are
   * played directly via the AnimationPlayer using a fallback asset mapping.
   */
  private syncAnimationToBehavior(behavior: PetBehavior): void {
    // PetBehavior → ActionState mapping (priority-aware transitions)
    const behaviorToActionState: Partial<Record<PetBehavior, ActionState>> = {
      IDLE: ActionState.IDLE,
      WALK: ActionState.WALK,
      RUN: ActionState.RUN,
      JUMP: ActionState.JUMP,
      EAT: ActionState.EAT,
      SLEEP: ActionState.SLEEP,
      SCARED: ActionState.SCARED,
      HAPPY: ActionState.HAPPY,
      PETTED: ActionState.INTERACT,
    };

    // PetBehavior → assetId mapping (for behaviors without ActionState)
    const behaviorToAssetId: Partial<Record<PetBehavior, string>> = {
      DIZZY: 'A102',        // dizzy_stars
      ANGRY: 'A103',        // angry_puff
      HURT: 'A101',         // hurt_head (bumped / head bonk)
      FALL_DOWN: 'A104',    // fall_flat (hard landing)
      SLIDE_LEFT: 'A105',   // slide_grip
      SLIDE_RIGHT: 'A105',  // slide_grip
      ROLL_LEFT: 'A106',    // roll_tumble
      ROLL_RIGHT: 'A106',   // roll_tumble
      CLING: 'A107',        // cling_hold
      LOOK_AROUND: 'A20',   // curious_look_around
      CHASE_FOOD: 'A15',    // full_sprint
    };

    const actionState = behaviorToActionState[behavior];
    if (actionState && this.actionStateMachine) {
      // SLEEP and EAT use ActionSequencePlayer for multi-stage sequences
      if (behavior === PetBehavior.SLEEP && this.actionSequencePlayer) {
        this.actionSequencePlayer.playSequence('sleep');
      } else if (behavior === PetBehavior.EAT && this.actionSequencePlayer) {
        this.actionSequencePlayer.playSequence('eat');
      } else {
        // Behavior is the source of truth: FORCE the animation to match, bypassing the
        // state-machine priority gate. requestAction() refuses lower-priority downgrades
        // (e.g. WALK->IDLE) and skips re-play when the state is unchanged, which left stale
        // animations stuck (e.g. WALK behavior showing a look_around asset -> "drifting").
        // forceTransition always re-syncs the player to the correct asset for the behavior.
        this.actionStateMachine.forceTransition(actionState);
      }
    } else {
      const assetId = behaviorToAssetId[behavior];
      if (assetId && this.animationController.isSpriteSheetMode()) {
        this.animationController.getPlayer().play(assetId);
      }
    }

    // Maintain backward-compatible currentAnimation names
    const behaviorToAnimName: Record<PetBehavior, string> = {
      IDLE: 'idle',
      LOOK_AROUND: 'idle',
      WALK: 'walk',
      RUN: 'run',
      CHASE_FOOD: 'run',
      JUMP: 'jump',
      EAT: 'eat',
      SLEEP: 'sleep',
      SCARED: 'scared',
      DIZZY: 'dizzy',
      HAPPY: 'happy',
      ANGRY: 'angry',
      PETTED: 'happy',
      SLIDE_LEFT: 'slide',
      SLIDE_RIGHT: 'slide',
      ROLL_LEFT: 'roll_left',
      ROLL_RIGHT: 'roll_right',
      CLING: 'cling',
      HURT: 'hurt',
      FALL_DOWN: 'fall_down',
    };
    this.currentAnimation = behaviorToAnimName[behavior] || 'idle';
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.animationController.pause();
    } else {
      this.animationController.resume();
    }
  }

  // === Unified animation playback interfaces ===

  /**
   * Play an animation by its action ID (e.g. "A12").
   * Bypasses the state machine priority check — directly calls AnimationPlayer.play().
   */
  playById(actionId: string): boolean {
    if (!this.initialized || !this.animationController.isSpriteSheetMode()) return false;
    return this.animationController.getPlayer().play(actionId);
  }

  /**
   * Play an animation by semantic ActionState (e.g. ActionState.IDLE).
   * Goes through the state machine priority check and ActionDispatcher variant selection.
   */
  playByState(state: ActionState): boolean {
    if (!this.initialized || !this.actionStateMachine) return false;
    this.actionStateMachine.requestAction(state);
    return true;
  }

  /**
   * Play a pre-configured action sequence (e.g. "sleep", "eat").
   * Delegates to ActionSequencePlayer.
   */
  playSequence(sequenceId: string): boolean {
    if (!this.initialized || !this.actionSequencePlayer) return false;
    return this.actionSequencePlayer.playSequence(sequenceId);
  }

  /**
   * Query all animation assets in a given category (e.g. "sleep", "eating").
   */
  queryByCategory(category: AnimationCategory): AnimationAsset[] {
    if (!this.animationController.isSpriteSheetMode()) return [];
    return this.animationController.getRegistry().getByCategory(category);
  }

  isPaused(): boolean {
    return this.paused;
  }

  getState(): PetState {
    return {
      position: { x: this.position.x, y: this.position.y },
      velocity: { x: this.velocity.x, y: this.velocity.y },
      currentAnimation: this.currentAnimation,
      currentBehavior: this.fsm.currentState,
      stats: this.stats.toSnapshot(),
      personality: this.personality.toSnapshot(),
      angle: this.petAngle,
      motionParams: this.motionController.getParams(),
      facing: this.facing,
      lastUpdateTime: this.lastUpdateTime,
    };
  }

  getFoods(): FoodObject[] {
    return [...this.foods];
  }

  getFoodTargetId(): string | null {
    return this.foodTargetId;
  }

  save(): Promise<void> {
    this.errorLog.info('PetRuntime', 'Saving state (stub - IndexedDB integration pending)');
    return Promise.resolve();
  }

  dispose(): void {
    this.eventBus.clear();
    this.physicsWorld.reset();
    this.animationController.dispose();
    this.gestureRecognizer.reset();
    this.behaviorSystem.reset();
    this.errorLog.dispose();
    this.actionDispatcher?.reset();
    this.actionSequencePlayer?.reset();
    this.actionStateMachine = null;
    this.actionStateMapper = null;
    this.physicsAnimationSync = null;
    this.actionDispatcher = null;
    this.actionSequencePlayer = null;
    this.prevGrounded = false;
    this.prevVelocityY = 0;
    this.prevVelocityX = 0;
    this.sensorInputFilter.reset();
    this.motionController.reset();
    this.lastFilteredInput = null;
    this.initialized = false;
  }
}
