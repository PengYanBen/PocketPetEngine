import { Vector2 } from './Vector2';
import { CANVAS_LOGICAL_SIZE, FIXED_TIMESTEP_MS, MAX_FRAME_DELTA_MS } from '@pocket-pet/shared';
import type { PhysicsObject, Vector2 as IVector2 } from '@pocket-pet/shared';

export interface CollisionEvent {
  objectA: PhysicsObject;
  objectB: PhysicsObject;
  timestamp: number;
}

export interface PhysicsWorldConfig {
  width: number;
  height: number;
  groundY: number;
  gravity: number; // pixels per second squared
  defaultFriction: number;
  defaultRestitution: number;
  /** Global speed cap in px/s (per-object maxSpeed overrides). Guards against explosion. */
  maxSpeed?: number;
}

const DEFAULT_CONFIG: PhysicsWorldConfig = {
  width: CANVAS_LOGICAL_SIZE.width,
  height: CANVAS_LOGICAL_SIZE.height,
  groundY: CANVAS_LOGICAL_SIZE.height - 20,
  gravity: 200,
  defaultFriction: 0.8,
  defaultRestitution: 0.3,
};

// --- Damping model (time-based, frame-rate independent) ---
// Horizontal velocity decays as v *= e^(-k*dt). k is a per-second rate.
//   * On the ground: k = obj.friction (0..1, "grip") * GROUND_FRICTION_RATE_SCALE.
//     A higher friction value means stronger grip → shorter glide, but still a
//     smooth exponential stop (never a hard clamp-to-zero).
//   * In the air: a light constant AIR_DRAG_RATE so horizontal motion is not frozen.
// Vertical velocity is NEVER damped: falls and jumps stay pure gravity kinematics.
const AIR_DRAG_RATE = 0.4; // per second
const GROUND_FRICTION_RATE_SCALE = 3.0;
const MIN_BOUNCE_SPEED = 5; // px/s — below this a ground bounce is zeroed (settles cleanly)
const DEFAULT_MAX_SPEED = 600; // px/s global cap — prevents numeric explosion during shake

// Upper bound on fixed sub-steps per update(). Sized so a full clamped frame
// (MAX_FRAME_DELTA_MS ≈ 250ms → ~15 steps) is always drained without a leftover
// cliff, while still hard-capping work so we never spiral.
const MAX_STEPS_PER_FRAME = 20;

export class PhysicsWorld {
  private objects = new Map<string, PhysicsObject>();
  private config: PhysicsWorldConfig;
  private gravityDirection = new Vector2(0, 1); // default: downward
  private collisionCallbacks = new Set<(event: CollisionEvent) => void>();
  private accumulator = 0;
  private maxStepsPerFrame = MAX_STEPS_PER_FRAME;
  private maxFrameTimeMs = MAX_FRAME_DELTA_MS;
  private currentStep = 0;

  constructor(config?: Partial<PhysicsWorldConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  initialize(width?: number, height?: number, groundY?: number): void {
    if (width !== undefined) this.config.width = width;
    if (height !== undefined) this.config.height = height;
    if (groundY !== undefined) this.config.groundY = groundY;
    this.objects.clear();
    this.collisionCallbacks.clear();
    this.gravityDirection.set(0, 1);
    this.accumulator = 0;
    this.currentStep = 0;
  }

  addObject(obj: PhysicsObject): void {
    this.objects.set(obj.id, obj);
  }

  removeObject(id: string): void {
    this.objects.delete(id);
  }

  getObject(id: string): PhysicsObject | undefined {
    return this.objects.get(id);
  }

  getAllObjects(): PhysicsObject[] {
    return Array.from(this.objects.values());
  }

  getObjectState(id: string): PhysicsObject | undefined {
    return this.objects.get(id);
  }

  getAllObjectStates(): PhysicsObject[] {
    return Array.from(this.objects.values());
  }

  setGravityDirection(roll: number, pitch: number): void {
    // Map device tilt (roll/pitch, degrees) to the 2D gravity direction of the logical
    // canvas (X = right, Y = down). All game logic shares this coordinate convention.
    //
    // Angle convention (documented, deterministic):
    //   roll  > 0 : tilt RIGHT      → gravity gains +X (leans right)
    //   roll  < 0 : tilt LEFT       → gravity gains -X (leans left)
    //   pitch > 0 : lean FORWARD    → gravity gains +X (forward drift)
    //   pitch < 0 : lean BACKWARD   → gravity gains -X (backward drift)
    //   (0, 0)    : level           → gravity straight down (0, 1)
    //
    // Pitch MUST contribute a real horizontal component; otherwise normalizing
    // (0, cos(pitch)) collapses back to (0, 1) and pitch would have no visible effect.
    const rollRad = (roll * Math.PI) / 180;
    const pitchRad = (pitch * Math.PI) / 180;

    // Horizontal: roll steers left/right; pitch adds a forward/back lean.
    const gx = Math.sin(rollRad) + Math.sin(pitchRad) * Math.cos(rollRad);
    // Vertical: shrinks as either tilt grows.
    const gy = Math.cos(rollRad) * Math.cos(pitchRad);

    // Normalize so gravity magnitude stays consistent regardless of tilt.
    const len = Math.sqrt(gx * gx + gy * gy);
    if (len > 0.001) {
      this.gravityDirection.set(gx / len, gy / len);
    } else {
      this.gravityDirection.set(0, 1);
    }
  }

  getGravityDirection(): IVector2 {
    return { x: this.gravityDirection.x, y: this.gravityDirection.y };
  }

  onCollision(callback: (event: CollisionEvent) => void): () => void {
    this.collisionCallbacks.add(callback);
    return () => {
      this.collisionCallbacks.delete(callback);
    };
  }

  update(deltaTimeMs: number): void {
    // Clamp the raw frame delta. After a stall / background-tab resume the browser can
    // hand us a delta of many seconds. Simulating all of it would either freeze the page
    // (spiral of death) or teleport the pet. We deliberately drop time BEYOND this clamp
    // (bounded, documented strategy) while preserving the sub-step remainder so normal
    // frames remain smooth. See MAX_FRAME_DELTA_MS.
    let frame = deltaTimeMs;
    if (!Number.isFinite(frame) || frame < 0) frame = 0;
    if (frame > this.maxFrameTimeMs) frame = this.maxFrameTimeMs;

    this.accumulator += frame;
    let steps = 0;

    // Consume the accumulator in fixed-size steps. Because the input is clamped, a full
    // frame is always fully drained here — there is no "cliff" that discards accumulated
    // time (the previous bug: `if steps>=maxSteps: accumulator = 0` threw away time).
    while (this.accumulator >= FIXED_TIMESTEP_MS && steps < this.maxStepsPerFrame) {
      this.step(FIXED_TIMESTEP_MS / 1000); // convert to seconds
      this.accumulator -= FIXED_TIMESTEP_MS;
      this.currentStep++;
      steps++;
    }

    // Defensive: only reachable if a caller bypasses the clamp. Keep the fractional
    // remainder instead of dumping everything, so we never lose unbounded time silently.
    if (this.accumulator >= FIXED_TIMESTEP_MS) {
      this.accumulator = this.accumulator % FIXED_TIMESTEP_MS;
    }
  }

  /** Reset the fixed-timestep accumulator (e.g. right after the page becomes visible again). */
  resetAccumulator(): void {
    this.accumulator = 0;
  }

  getCurrentStep(): number {
    return this.currentStep;
  }

  private step(dt: number): void {
    const objects = Array.from(this.objects.values());

    for (const obj of objects) {
      // Box half-extents (fall back to the circle radius when not specified).
      const halfW = obj.halfWidth ?? obj.collisionRadius;
      const halfH = obj.halfHeight ?? obj.collisionRadius;

      // --- 1. Forces → velocity (semi-implicit Euler) ---
      // Gravity only. Vertical motion is never damped while airborne, so the pet falls
      // and jumps with correct kinematics.
      const gravityForce = this.config.gravity * obj.gravityScale;
      obj.velocity.x += this.gravityDirection.x * gravityForce * dt;
      obj.velocity.y += this.gravityDirection.y * gravityForce * dt;
      // Integrate any explicit one-shot external acceleration (normally zero).
      obj.velocity.x += obj.acceleration.x * dt;
      obj.velocity.y += obj.acceleration.y * dt;

      // --- 2. Damping (horizontal only, time-based, frame-rate independent) ---
      const grounded = obj.position.y + halfH >= this.config.groundY - 0.5;
      const kx = grounded ? obj.friction * GROUND_FRICTION_RATE_SCALE : AIR_DRAG_RATE;
      obj.velocity.x *= Math.exp(-kx * dt);

      // --- 2b. Speed cap (prevents numeric explosion during violent shake) ---
      const maxSpeed = obj.maxSpeed ?? this.config.maxSpeed ?? DEFAULT_MAX_SPEED;
      const sp = Math.hypot(obj.velocity.x, obj.velocity.y);
      if (sp > maxSpeed) {
        const s2 = maxSpeed / sp;
        obj.velocity.x *= s2;
        obj.velocity.y *= s2;
      }

      obj.acceleration.x = 0;
      obj.acceleration.y = 0;

      // --- 3. Integrate velocity → position (+ angular tumble) ---
      obj.position.x += obj.velocity.x * dt;
      obj.position.y += obj.velocity.y * dt;
      if (obj.angularVelocity) {
        obj.angularVelocity *= Math.exp(-2.5 * dt);
        obj.angle = (obj.angle ?? 0) + obj.angularVelocity * dt;
      }

      // --- 4. Four-sided BOX collision with normal restitution ---
      // bottom / ground
      if (obj.position.y + halfH > this.config.groundY) {
        obj.position.y = this.config.groundY - halfH;
        if (obj.velocity.y > 0) {
          obj.velocity.y = -obj.velocity.y * obj.restitution;
          if (Math.abs(obj.velocity.y) < MIN_BOUNCE_SPEED) obj.velocity.y = 0;
        }
      }
      // top
      if (obj.position.y - halfH < 0) {
        obj.position.y = halfH;
        if (obj.velocity.y < 0) obj.velocity.y = -obj.velocity.y * obj.restitution;
      }
      // left
      if (obj.position.x - halfW < 0) {
        obj.position.x = halfW;
        if (obj.velocity.x < 0) obj.velocity.x = -obj.velocity.x * obj.restitution;
      }
      // right
      if (obj.position.x + halfW > this.config.width) {
        obj.position.x = this.config.width - halfW;
        if (obj.velocity.x > 0) obj.velocity.x = -obj.velocity.x * obj.restitution;
      }
    }

    // --- 6. Object-object collisions (mass / normal / relative velocity / impulse) ---
    for (let i = 0; i < objects.length; i++) {
      for (let j = i + 1; j < objects.length; j++) {
        const a = objects[i];
        const b = objects[j];
        const dx = a.position.x - b.position.x;
        const dy = a.position.y - b.position.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const minDist = a.collisionRadius + b.collisionRadius;

        if (dist < minDist) {
          // Collision response
          const overlap = minDist - dist;
          const nx = dist > 0 ? dx / dist : 0;
          const ny = dist > 0 ? dy / dist : 1;

          // Separate objects based on mass
          const totalMass = a.mass + b.mass;
          const aRatio = b.mass / totalMass;
          const bRatio = a.mass / totalMass;

          a.position.x += nx * overlap * aRatio;
          a.position.y += ny * overlap * aRatio;
          b.position.x -= nx * overlap * bRatio;
          b.position.y -= ny * overlap * bRatio;

          // Velocity exchange (simplified elastic collision)
          const relativeVx = a.velocity.x - b.velocity.x;
          const relativeVy = a.velocity.y - b.velocity.y;
          const dotProduct = relativeVx * nx + relativeVy * ny;

          if (dotProduct > 0) continue; // moving apart

          const impulse = -(1 + Math.min(a.restitution, b.restitution)) * dotProduct / totalMass;
          a.velocity.x += impulse * b.mass * nx;
          a.velocity.y += impulse * b.mass * ny;
          b.velocity.x -= impulse * a.mass * nx;
          b.velocity.y -= impulse * a.mass * ny;

          // Emit collision event
          const event: CollisionEvent = {
            objectA: a,
            objectB: b,
            timestamp: performance.now(),
          };
          for (const cb of this.collisionCallbacks) {
            cb(event);
          }
        }
      }
    }
  }

  reset(): void {
    this.objects.clear();
    this.gravityDirection.set(0, 1);
    this.accumulator = 0;
    this.currentStep = 0;
  }

  getConfig(): PhysicsWorldConfig {
    return { ...this.config };
  }
}
