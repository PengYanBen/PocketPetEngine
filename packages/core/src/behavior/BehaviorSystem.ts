import { PetBehavior, CANVAS_LOGICAL_SIZE, PET_VIEWPORT_BOUNDS, PET_PHYSICS_DEFAULTS, ROLL_FRICTION } from '@pocket-pet/shared';
import type { PetStats, PetPersonality, ContactSurfaceInfo } from '@pocket-pet/shared';

// Locomotion speeds in pixels/sec. RUN must be clearly faster than WALK.
const WALK_SPEED = 40;
const RUN_SPEED = 100;

// Grip/brace slide-speed caps (px/s).
// BRACE = 'crouch & grip, slowly slipping down'; CLING = 'hold on, almost no slide'.
const GRIP_SLOW_SPEED = 22;
const CLING_HOLD_SPEED = 4;

// Wall-turn thresholds derived from the actual physics collision bounds
// (PET_VIEWPORT_BOUNDS + half hitW), so flipDirectionAtWall triggers at the
// same position the physics engine stops the pet — not at a hard-coded margin
// that doesn't match the real collision boundary.
const PET_HALF_W = PET_PHYSICS_DEFAULTS.hitW / 2; // 14
const PET_HALF_H = PET_PHYSICS_DEFAULTS.hitH / 2; // 14
const WALL_TURN_LEFT = PET_VIEWPORT_BOUNDS.left + PET_HALF_W;   // 12 + 14 = 26
const WALL_TURN_RIGHT = PET_VIEWPORT_BOUNDS.right - PET_HALF_W; // 228 - 14 = 214
const WALL_TURN_TOP = PET_VIEWPORT_BOUNDS.top + PET_HALF_H;     // 26 + 14 = 40
const WALL_TURN_BOTTOM = PET_VIEWPORT_BOUNDS.bottom - PET_HALF_H; // 220 - 14 = 206

// Locomotion acceleration (px/s^2) and small start speeds so the pet EASES into
// motion instead of snapping to full speed in one frame. Physics friction (in
// PhysicsWorld) provides the matching glide-out when a behavior stops driving.
const WALK_ACCEL = 250;        // reaches WALK_SPEED in ~0.13s
const RUN_ACCEL = 600;         // reaches RUN_SPEED in ~0.15s
const WALK_START_SPEED = 8;    // initial nudge so movement is visible immediately
const RUN_START_SPEED = 20;

/** 1-D: move current toward target by at most maxDelta (symmetric). */
function approachVelocity(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(target, current + maxDelta);
  if (current > target) return Math.max(target, current - maxDelta);
  return target;
}

// Jump impulse magnitude (positive value; direction is determined by gravity-aware logic).
const JUMP_IMPULSE = 180;
// Ground geometry, kept in sync with PhysicsWorld (groundY = height - 20) and the pet collisionRadius.
const GROUND_Y = CANVAS_LOGICAL_SIZE.height - 20;
const PET_RADIUS = 14;

// Food-chase steering (pixels/sec; distances in px).
const CHASE_SPEED = 90;
const CHASE_SLOW_RADIUS = 28; // start slowing within this distance
const CHASE_STOP_RADIUS = 12; // close enough; contact handles the eat

export interface BehaviorContext {
  stats: PetStats;
  personality: PetPersonality;
  position: { x: number; y: number };
  velocity: { x: number; y: number };
  deltaTime: number;
  /** Optional current food target position (used by CHASE_FOOD). */
  foodTarget?: { x: number; y: number } | null;
  /** Current gravity direction unit vector, filled by buildBehaviorContext each frame. */
  gravityDirection: { x: number; y: number };
  /** Whether the pet is currently grounded (touching the wall that gravity points toward). */
  isGrounded: boolean;
  /** Unified contact surface info from PhysicsWorld (preferred over gravityDirection for axis resolution). */
  contactSurface?: ContactSurfaceInfo;
}

/** Resolved ground direction info — decomposes gravity vector into movement axes. */
export interface GroundDirectionInfo {
  /** Axis along the ground: "x" for floor/ceiling, "y" for left/right walls. */
  alongGroundAxis: 'x' | 'y';
  /** Axis away from ground (jump direction): "y" for floor/ceiling, "x" for left/right walls. */
  awayAxis: 'x' | 'y';
  /** Sign for away direction: -1 means negative axis, +1 means positive. */
  awaySign: number;
  /** Wall flip boundary minimum. */
  wallMin: number;
  /** Wall flip boundary maximum. */
  wallMax: number;
}

/**
 * Decompose gravity direction or contact surface info into ground-aware movement axes.
 * Accepts either a ContactSurfaceInfo (preferred, from PhysicsWorld) or a bare gravity
 * direction vector (fallback). When ContactSurfaceInfo is provided, the axes are taken
 * directly from it, ensuring consistency with PhysicsWorld's grounded detection.
 */
function resolveGroundDirection(source: ContactSurfaceInfo | { x: number; y: number }): GroundDirectionInfo {
  // ContactSurfaceInfo path: use its pre-computed axes directly.
  if ('alongGroundAxis' in source) {
    const csi = source as ContactSurfaceInfo;
    if (csi.alongGroundAxis === 'x') {
      return {
        alongGroundAxis: 'x',
        awayAxis: csi.awayAxis,
        awaySign: csi.awaySign,
        wallMin: WALL_TURN_LEFT,
        wallMax: WALL_TURN_RIGHT,
      };
    }
    return {
      alongGroundAxis: 'y',
      awayAxis: csi.awayAxis,
      awaySign: csi.awaySign,
      wallMin: WALL_TURN_TOP,
      wallMax: WALL_TURN_BOTTOM,
    };
  }
  // Fallback path: derive from gravity direction vector.
  const gd = source as { x: number; y: number };
  if (Math.abs(gd.x) < 1e-6 && Math.abs(gd.y) < 1e-6) {
    return { alongGroundAxis: 'x', awayAxis: 'y', awaySign: -1, wallMin: WALL_TURN_LEFT, wallMax: WALL_TURN_RIGHT };
  }
  if (Math.abs(gd.y) >= Math.abs(gd.x)) {
    return {
      alongGroundAxis: 'x',
      awayAxis: 'y',
      awaySign: -Math.sign(gd.y),
      wallMin: WALL_TURN_LEFT,
      wallMax: WALL_TURN_RIGHT,
    };
  }
  return {
    alongGroundAxis: 'y',
    awayAxis: 'x',
    awaySign: -Math.sign(gd.x),
    wallMin: WALL_TURN_TOP,
    wallMax: WALL_TURN_BOTTOM,
  };
}

/**
 * Gradually decelerate velocity along the ground tangent axis toward zero,
 * preserving velocity along the normal (gravity) axis. Used by static behaviors
 * (LOOK_AROUND, EAT, SLEEP, ANGRY, HAPPY, PETTED) so they don't hard-code X-axis
 * stops that would break on walls/ceiling.
 */
function decelerateTangent(dt: number, ctx: BehaviorContext): void {
  const info = resolveGroundDirection(ctx.contactSurface ?? ctx.gravityDirection);
  const axis = info.alongGroundAxis;
  ctx.velocity[axis] = approachVelocity(ctx.velocity[axis], 0, 200 * dt / 1000);
}

export interface BehaviorDefinition {
  id: PetBehavior;
  priority: number;
  interruptible: boolean;
  duration: number | null; // ms, null = indefinite
  nextBehavior: PetBehavior | null;
}

interface BehaviorHandlers {
  enter: (context: BehaviorContext) => void;
  update: (deltaTime: number, context: BehaviorContext) => PetBehavior | null;
  exit: (context: BehaviorContext) => void;
}

const BEHAVIOR_DEFINITIONS: BehaviorDefinition[] = [
  { id: PetBehavior.IDLE, priority: 1, interruptible: true, duration: null, nextBehavior: null },
  { id: PetBehavior.LOOK_AROUND, priority: 1, interruptible: true, duration: 3000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.WALK, priority: 2, interruptible: true, duration: 5000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.RUN, priority: 3, interruptible: true, duration: 3000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.CHASE_FOOD, priority: 4, interruptible: true, duration: null, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.JUMP, priority: 6, interruptible: true, duration: null, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.EAT, priority: 5, interruptible: false, duration: 2000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.SLEEP, priority: 1, interruptible: true, duration: null, nextBehavior: null },
  { id: PetBehavior.SCARED, priority: 5, interruptible: false, duration: 1500, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.DIZZY, priority: 4, interruptible: false, duration: 2000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.HAPPY, priority: 5, interruptible: false, duration: 2000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.ANGRY, priority: 5, interruptible: false, duration: 1500, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.PETTED, priority: 3, interruptible: true, duration: 1000, nextBehavior: PetBehavior.HAPPY },
  { id: PetBehavior.SLIDE_LEFT, priority: 3, interruptible: true, duration: null, nextBehavior: null },
  { id: PetBehavior.SLIDE_RIGHT, priority: 3, interruptible: true, duration: null, nextBehavior: null },
  { id: PetBehavior.ROLL_LEFT, priority: 3, interruptible: true, duration: null, nextBehavior: null },
  { id: PetBehavior.ROLL_RIGHT, priority: 3, interruptible: true, duration: null, nextBehavior: null },
  { id: PetBehavior.CLING, priority: 4, interruptible: true, duration: null, nextBehavior: null },
  { id: PetBehavior.HURT, priority: 6, interruptible: false, duration: 1100, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.FALL_DOWN, priority: 5, interruptible: false, duration: 900, nextBehavior: PetBehavior.DIZZY },
];

export class BehaviorSystem {
  private currentBehavior: PetBehavior = PetBehavior.IDLE;
  private previousBehavior: PetBehavior = PetBehavior.IDLE;
  private behaviorTimer = 0;
  private definitions = new Map<PetBehavior, BehaviorDefinition>();
  private handlers = new Map<PetBehavior, BehaviorHandlers>();
  private changeCallbacks = new Set<(behavior: PetBehavior, previous: PetBehavior) => void>();
  private stuckTimer = 0;
  private maxStuckTime = 30000; // 30 seconds without change = stuck
  private moveDir = 1; // horizontal locomotion direction: -1 = left, +1 = right

  constructor() {
    for (const def of BEHAVIOR_DEFINITIONS) {
      this.definitions.set(def.id, def);
    }
    this.registerDefaultHandlers();
  }

  private registerDefaultHandlers(): void {
    // IMPORTANT: behaviors only drive HORIZONTAL velocity (x). Vertical motion (y) is owned by the
    // physics world (gravity + ground collision), so gravity reliably makes the pet fall, land and
    // stay on the ground. EXCEPTIONS that intentionally set vertical velocity: JUMP (impulse up)
    // and SCARED (small hop back). Zeroing y every frame here would freeze a falling pet in mid-air.

    // IDLE
    this.handlers.set(PetBehavior.IDLE, {
      // Keep horizontal momentum on entry: physics ground friction glides the pet to a
      // natural stop over a few hundred ms (a hard velocity = 0 felt robotic/instant).
      enter: () => {},
      update: (dt, ctx) => {
        ctx.stats.satiety -= 0.5 * dt / 1000;
        ctx.stats.energy -= 0.3 * dt / 1000;
        ctx.stats.mood -= 0.2 * dt / 1000;
        // Occasionally become active on its own: look around, walk or run
        if (Math.random() < 0.0015 * dt) {
          const r = Math.random();
          if (r < 0.45) return PetBehavior.WALK;
          if (r < 0.6) return PetBehavior.RUN;
          return PetBehavior.LOOK_AROUND;
        }
        // Low energy → sleep
        if (ctx.stats.energy < 15) {
          return PetBehavior.SLEEP;
        }
        return null;
      },
      exit: () => {},
    });

    // LOOK_AROUND
    this.handlers.set(PetBehavior.LOOK_AROUND, {
      enter: () => {},
      update: (dt, ctx) => {
        decelerateTangent(dt, ctx);
        ctx.stats.satiety -= 0.3 * dt / 1000;
        ctx.stats.energy -= 0.2 * dt / 1000;
        return null;
      },
      exit: () => {},
    });

    // WALK — sustained locomotion along the current ground direction
    this.handlers.set(PetBehavior.WALK, {
      enter: (ctx) => {
        this.moveDir = Math.random() < 0.5 ? -1 : 1;
        const info = resolveGroundDirection(ctx.gravityDirection);
        ctx.velocity[info.alongGroundAxis] = this.moveDir * WALK_START_SPEED;
      },
      update: (dt, ctx) => {
        ctx.stats.satiety -= 0.8 * dt / 1000;
        ctx.stats.energy -= 0.5 * dt / 1000;
        ctx.stats.mood += 0.1 * dt / 1000;
        const info = resolveGroundDirection(ctx.gravityDirection);
        this.flipDirectionAtWall(ctx, info);
        ctx.velocity[info.alongGroundAxis] = approachVelocity(
          ctx.velocity[info.alongGroundAxis],
          this.moveDir * WALK_SPEED,
          WALK_ACCEL * dt / 1000
        );
        return null;
      },
      exit: () => {},
    });

    // RUN — faster sustained locomotion along the current ground direction
    this.handlers.set(PetBehavior.RUN, {
      enter: (ctx) => {
        this.moveDir = Math.random() < 0.5 ? -1 : 1;
        const info = resolveGroundDirection(ctx.gravityDirection);
        ctx.velocity[info.alongGroundAxis] = this.moveDir * RUN_START_SPEED;
      },
      update: (dt, ctx) => {
        ctx.stats.satiety -= 1.5 * dt / 1000;
        ctx.stats.energy -= 1.2 * dt / 1000;
        ctx.stats.mood += 0.3 * dt / 1000;
        const info = resolveGroundDirection(ctx.gravityDirection);
        this.flipDirectionAtWall(ctx, info);
        ctx.velocity[info.alongGroundAxis] = approachVelocity(
          ctx.velocity[info.alongGroundAxis],
          this.moveDir * RUN_SPEED,
          RUN_ACCEL * dt / 1000
        );
        return null;
      },
      exit: () => {},
    });

    // CHASE_FOOD — move toward the food target along the ground direction with
    // gradual acceleration/deceleration (approachVelocity) instead of snapping.
    this.handlers.set(PetBehavior.CHASE_FOOD, {
      enter: () => {},
      update: (dt, ctx) => {
        const target = ctx.foodTarget;
        if (!target) return PetBehavior.IDLE;
        const info = resolveGroundDirection(ctx.contactSurface ?? ctx.gravityDirection);
        const axis = info.alongGroundAxis;
        const dAlong = target[axis] - ctx.position[axis];
        const dist = Math.abs(dAlong);
        const dir = dAlong >= 0 ? 1 : -1;
        let targetSpeed: number;
        if (dist <= CHASE_STOP_RADIUS) {
          targetSpeed = 0;
        } else if (dist < CHASE_SLOW_RADIUS) {
          targetSpeed = Math.max(15, CHASE_SPEED * (dist / CHASE_SLOW_RADIUS));
        } else {
          targetSpeed = CHASE_SPEED;
        }
        ctx.velocity[axis] = approachVelocity(
          ctx.velocity[axis],
          dir * targetSpeed,
          300 * dt / 1000
        );
        ctx.stats.satiety -= 0.6 * dt / 1000;
        ctx.stats.energy -= 0.4 * dt / 1000;
        return null;
      },
      exit: () => {}, // no velocity reset — let physics friction settle naturally
    });

    // JUMP — impulse away from current ground; gravity brings the pet back down.
    this.handlers.set(PetBehavior.JUMP, {
      enter: (ctx) => {
        const info = resolveGroundDirection(ctx.gravityDirection);
        ctx.velocity[info.awayAxis] = info.awaySign * JUMP_IMPULSE;
      },
      update: (_dt, ctx) => {
        // Landed once grounded and no longer moving away from the ground.
        const info = resolveGroundDirection(ctx.gravityDirection);
        const movingAway = ctx.velocity[info.awayAxis] * info.awaySign > 0;
        if (ctx.isGrounded && !movingAway) {
          return PetBehavior.IDLE;
        }
        return null;
      },
      exit: () => {},
    });

    // EAT
    this.handlers.set(PetBehavior.EAT, {
      enter: () => {},
      update: (dt, ctx) => {
        decelerateTangent(dt, ctx);
        ctx.stats.satiety += 10 * dt / 1000;
        ctx.stats.mood += 0.5 * dt / 1000;
        return null;
      },
      exit: () => {},
    });

    // SLEEP
    this.handlers.set(PetBehavior.SLEEP, {
      enter: () => {},
      update: (dt, ctx) => {
        decelerateTangent(dt, ctx);
        ctx.stats.energy += 5 * dt / 1000;
        ctx.stats.satiety -= 0.1 * dt / 1000;
        if (ctx.stats.energy > 80) {
          return PetBehavior.IDLE;
        }
        return null;
      },
      exit: () => {},
    });

    // SCARED — jump away from current ground with a visible physical reaction
    this.handlers.set(PetBehavior.SCARED, {
      enter: (ctx) => {
        const info = resolveGroundDirection(ctx.gravityDirection);
        // Random along-ground direction + impulse away from ground
        ctx.velocity[info.alongGroundAxis] = (Math.random() - 0.5) * 80;
        ctx.velocity[info.awayAxis] = info.awaySign * 100;
      },
      update: (dt, ctx) => {
        ctx.stats.mood -= 1 * dt / 1000;
        return null;
      },
      exit: () => {},
    });

    // DIZZY — shaken hard, then wobbles during recovery along the ground direction
    this.handlers.set(PetBehavior.DIZZY, {
      enter: (ctx) => {
        const info = resolveGroundDirection(ctx.gravityDirection);
        ctx.velocity[info.alongGroundAxis] = 0;
      },
      update: (dt, ctx) => {
        ctx.stats.mood -= 2 * dt / 1000;
        const info = resolveGroundDirection(ctx.gravityDirection);
        // Apply residual wobble along the ground direction
        ctx.velocity[info.alongGroundAxis] += (Math.random() - 0.5) * 800 * dt / 1000;
        const angerThreshold = 30 + ctx.personality.sensitivity * 15;
        if (ctx.stats.mood < angerThreshold) {
          return PetBehavior.ANGRY;
        }
        return null;
      },
      exit: () => {},
    });

    // ANGRY — pet is upset after being shaken hard; mood slowly recovers
    this.handlers.set(PetBehavior.ANGRY, {
      enter: () => {},
      update: (dt, ctx) => {
        decelerateTangent(dt, ctx);
        ctx.stats.mood += 0.3 * dt / 1000;
        return null;
      },
      exit: () => {},
    });

    // HURT — bumped / hit hard (e.g. head hits a wall while shaken): brief pain + mood drop.
    this.handlers.set(PetBehavior.HURT, {
      enter: (ctx) => {
        const info = resolveGroundDirection(ctx.gravityDirection);
        ctx.velocity[info.alongGroundAxis] += (Math.random() - 0.5) * 60;
      },
      update: (dt, ctx) => {
        ctx.stats.mood -= 4 * dt / 1000;
        decelerateTangent(dt, ctx);
        return null;
      },
      exit: () => {},
    });

    // FALL_DOWN — fell flat on the ground (hard landing): stunned, then goes DIZZY.
    this.handlers.set(PetBehavior.FALL_DOWN, {
      enter: () => {},
      update: (dt, ctx) => {
        ctx.stats.mood -= 3 * dt / 1000;
        decelerateTangent(dt, ctx);
        return null;
      },
      exit: () => {},
    });

    // HAPPY
    this.handlers.set(PetBehavior.HAPPY, {
      enter: () => {},
      update: (dt, ctx) => {
        decelerateTangent(dt, ctx);
        ctx.stats.mood += 2 * dt / 1000;
        ctx.stats.affection += 1 * dt / 1000;
        return null;
      },
      exit: () => {},
    });

    // PETTED
    this.handlers.set(PetBehavior.PETTED, {
      enter: () => {},
      update: (dt, ctx) => {
        decelerateTangent(dt, ctx);
        ctx.stats.affection += 3 * dt / 1000;
        ctx.stats.mood += 1 * dt / 1000;
        ctx.stats.trust += 0.5 * dt / 1000;
        return null;
      },
      exit: () => {},
    });

    // CLING — near-vertical: hold on for dear life, almost no slide.
    this.handlers.set(PetBehavior.CLING, {
      enter: () => {},
      update: (_dt, ctx) => {
        const info = resolveGroundDirection(ctx.contactSurface ?? ctx.gravityDirection);
        const axis = info.alongGroundAxis;
        const v = ctx.velocity[axis];
        if (v > CLING_HOLD_SPEED) ctx.velocity[axis] = CLING_HOLD_SPEED;
        else if (v < -CLING_HOLD_SPEED) ctx.velocity[axis] = -CLING_HOLD_SPEED;
        return null;
      },
      exit: () => {},
    });

    // SLIDE_LEFT — pet sliding left due to leftward gravity tilt.
    // IMPORTANT: do NOT set velocity.x here. The physics engine computes slide speed from
    // gravity direction × friction. Behavior system must not overwrite physics-driven velocity.
    this.handlers.set(PetBehavior.SLIDE_LEFT, {
      enter: () => {}, // physics owns the slide
      update: (_dt, ctx) => {
        // Grip-brake: cap along-slope speed so the pet creeps down slowly (not flung by gravity).
        const info = resolveGroundDirection(ctx.contactSurface ?? ctx.gravityDirection);
        const axis = info.alongGroundAxis;
        if (ctx.velocity[axis] > GRIP_SLOW_SPEED) ctx.velocity[axis] = GRIP_SLOW_SPEED;
        else if (ctx.velocity[axis] < -GRIP_SLOW_SPEED) ctx.velocity[axis] = -GRIP_SLOW_SPEED;
        return null;
      },
      exit: () => {}, // let physics settle naturally
    });

    // SLIDE_RIGHT - pet sliding right due to rightward gravity tilt (braced grip-slide).
    this.handlers.set(PetBehavior.SLIDE_RIGHT, {
      enter: () => {},
      update: (_dt, ctx) => {
        const info = resolveGroundDirection(ctx.contactSurface ?? ctx.gravityDirection);
        const axis = info.alongGroundAxis;
        if (ctx.velocity[axis] > GRIP_SLOW_SPEED) ctx.velocity[axis] = GRIP_SLOW_SPEED;
        else if (ctx.velocity[axis] < -GRIP_SLOW_SPEED) ctx.velocity[axis] = -GRIP_SLOW_SPEED;
        return null;
      },
      exit: () => {},
    });

    // ROLL_LEFT — pet tumbling left on a steep slope.
    // Like SLIDE, velocity is owned by physics (gravity + low friction drives the roll).
    // floorFriction toggle is handled by PetRuntime (which has PhysicsWorld access).
    this.handlers.set(PetBehavior.ROLL_LEFT, {
      enter: () => {},
      update: (_dt, _ctx) => {
        // Continuous state — exit driven by PetRuntime.handleSensorFrame().
        return null;
      },
      exit: () => {},
    });

    // ROLL_RIGHT — pet tumbling right on a steep slope.
    this.handlers.set(PetBehavior.ROLL_RIGHT, {
      enter: () => {},
      update: (_dt, _ctx) => {
        return null;
      },
      exit: () => {},
    });
  }

  private flipDirectionAtWall(ctx: BehaviorContext, info: GroundDirectionInfo): void {
    const pos = ctx.position[info.alongGroundAxis];
    if (pos <= info.wallMin && this.moveDir < 0) {
      this.moveDir = 1;
    } else if (pos >= info.wallMax && this.moveDir > 0) {
      this.moveDir = -1;
    }
  }

  initialize(): void {
    this.currentBehavior = PetBehavior.IDLE;
    this.previousBehavior = PetBehavior.IDLE;
    this.behaviorTimer = 0;
    this.stuckTimer = 0;
    this.moveDir = 1;
    this.changeCallbacks.clear();
  }

  update(deltaTime: number, context: BehaviorContext): void {
    const handlers = this.handlers.get(this.currentBehavior);
    const def = this.definitions.get(this.currentBehavior);

    if (!handlers || !def) return;

    this.behaviorTimer += deltaTime;
    this.stuckTimer += deltaTime;

    // Check for stuck state
    if (this.stuckTimer > this.maxStuckTime) {
      this.forceTransition(PetBehavior.IDLE);
      return;
    }

    // Call update handler
    const nextBehavior = handlers.update(deltaTime, context);

    // Check if handler requested a behavior change
    if (nextBehavior !== null && this.canTransitionTo(nextBehavior)) {
      this.transitionTo(nextBehavior, context);
      return;
    }

    // Check if behavior has a duration and it's expired
    if (def.duration !== null && this.behaviorTimer >= def.duration) {
      if (def.nextBehavior !== null) {
        this.transitionTo(def.nextBehavior, context);
      } else if (this.previousBehavior !== this.currentBehavior) {
        this.transitionTo(this.previousBehavior, context);
      } else {
        this.transitionTo(PetBehavior.IDLE, context);
      }
    }
  }

  triggerBehavior(behavior: PetBehavior, context: BehaviorContext): boolean {
    if (!this.canTransitionTo(behavior)) return false;

    const targetDef = this.definitions.get(behavior);
    const currentDef = this.definitions.get(this.currentBehavior);

    if (!targetDef) return false;

    // Priority check: higher priority can interrupt lower
    if (currentDef && targetDef.priority > currentDef.priority) {
      if (!currentDef.interruptible) return false;
    }

    this.transitionTo(behavior, context);
    return true;
  }

  /**
   * Force-trigger a behavior, bypassing priority/interruptibility checks.
   * Used when the physics layer (e.g. shake recovery) needs to take control
   * of the behavior state regardless of the current behavior's interruptibility.
   */
  forceTriggerBehavior(behavior: PetBehavior, context: BehaviorContext): void {
    this.transitionTo(behavior, context);
  }

  private transitionTo(behavior: PetBehavior, context: BehaviorContext): void {
    const oldHandlers = this.handlers.get(this.currentBehavior);
    const newHandlers = this.handlers.get(behavior);

    if (oldHandlers) {
      oldHandlers.exit(context);
    }

    this.previousBehavior = this.currentBehavior;
    this.currentBehavior = behavior;
    this.behaviorTimer = 0;
    this.stuckTimer = 0;

    if (newHandlers) {
      newHandlers.enter(context);
    }

    // Notify callbacks
    for (const cb of this.changeCallbacks) {
      cb(behavior, this.previousBehavior);
    }
  }

  private forceTransition(behavior: PetBehavior): void {
    this.previousBehavior = this.currentBehavior;
    this.currentBehavior = behavior;
    this.behaviorTimer = 0;
    this.stuckTimer = 0;

    for (const cb of this.changeCallbacks) {
      cb(behavior, this.previousBehavior);
    }
  }

  canTransitionTo(behavior: PetBehavior): boolean {
    const targetDef = this.definitions.get(behavior);
    if (!targetDef) return false;

    // SLEEP → WALK not allowed, SLEEP → IDLE allowed
    if (this.currentBehavior === PetBehavior.SLEEP) {
      if (behavior === PetBehavior.WALK || behavior === PetBehavior.RUN) {
        return false;
      }
      return true;
    }

    // Can't interrupt non-interruptible behaviors with lower priority
    const currentDef = this.definitions.get(this.currentBehavior);
    if (currentDef && !currentDef.interruptible && targetDef.priority <= currentDef.priority) {
      return false;
    }

    return true;
  }

  getCurrentBehavior(): PetBehavior {
    return this.currentBehavior;
  }

  getPreviousBehavior(): PetBehavior {
    return this.previousBehavior;
  }

  onBehaviorChange(callback: (behavior: PetBehavior, previous: PetBehavior) => void): () => void {
    this.changeCallbacks.add(callback);
    return () => {
      this.changeCallbacks.delete(callback);
    };
  }

  getBehaviorTimer(): number {
    return this.behaviorTimer;
  }

  reset(): void {
    this.currentBehavior = PetBehavior.IDLE;
    this.previousBehavior = PetBehavior.IDLE;
    this.behaviorTimer = 0;
    this.stuckTimer = 0;
    this.moveDir = 1;
  }
}
