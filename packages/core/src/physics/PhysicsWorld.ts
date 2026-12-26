import { Vector2 } from './Vector2';
import { CANVAS_LOGICAL_SIZE, FIXED_TIMESTEP_MS, MAX_FRAME_DELTA_MS, ROLL_LIMIT_DEG } from '@pocket-pet/shared';
import type { PhysicsObject, Vector2 as IVector2, ContactSurfaceInfo } from '@pocket-pet/shared';

export interface CollisionEvent {
  objectA: PhysicsObject;
  objectB: PhysicsObject;
  timestamp: number;
  /** 冲击力 (px/s)，相对速度沿法向量投影的绝对值 */
  impactForce?: number;
  /** 碰撞法向量 X 分量 [-1, 1]，从 A 指向 B */
  normalX?: number;
  /** 碰撞法向量 Y 分量 [-1, 1]，从 A 指向 B */
  normalY?: number;
  /** 穿透深度 (px)，非负 */
  penetration?: number;
}

/** Four-sided viewport bounds the objects collide with. */
export interface PhysicsBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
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
  /** Optional four-sided bounds. When omitted, derived from width/height/groundY. */
  bounds?: PhysicsBounds;
}

const DEFAULT_CONFIG: PhysicsWorldConfig = {
  width: CANVAS_LOGICAL_SIZE.width,
  height: CANVAS_LOGICAL_SIZE.height,
  groundY: CANVAS_LOGICAL_SIZE.height - 20,
  gravity: 300,
  defaultFriction: 0.8,
  defaultRestitution: 0.3,
};

// Horizontal damping: per-second exponential rate. Per-object airDrag/floorFriction
// (per-frame retention factors) override the world defaults when present.
const AIR_DRAG_RATE = 0.4; // per second (fallback when obj.airDrag is undefined)
const GROUND_FRICTION_RATE_SCALE = 3.0; // fallback (obj.friction * this) when obj.floorFriction undefined
const MIN_BOUNCE_SPEED = 5; // px/s — below this a wall bounce is zeroed
const LANDING_STICK_SPEED = 26; // px/s — floor hits slower than this "stick" instead of bouncing
const SIDE_WALL_ANGULAR_KICK = 6; // rad/s of tumble added when a box hits a side wall
const DEFAULT_MAX_SPEED = 600; // px/s global cap
const MAX_STEPS_PER_FRAME = 20;

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.max(0.0001, Math.min(1, v));
}
/** Convert a per-frame (60fps) retention factor into a per-second exponential damping rate. */
function perFrameRetentionToRate(retention: number): number {
  return -Math.log(clamp01(retention)) * 60;
}

export class PhysicsWorld {
  private objects = new Map<string, PhysicsObject>();
  private config: PhysicsWorldConfig;
  private gravityDirection = new Vector2(0, 1); // default: downward
  private collisionCallbacks = new Set<(event: CollisionEvent) => void>();
  private accumulator = 0;
  private maxStepsPerFrame = MAX_STEPS_PER_FRAME;
  private maxFrameTimeMs = MAX_FRAME_DELTA_MS;
  private currentStep = 0;
  /** Per-object contact surface cache, updated each step. */
  private contactSurfaceCache = new Map<string, ContactSurfaceInfo>();

  constructor(config?: Partial<PhysicsWorldConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  initialize(width?: number, height?: number, groundY?: number): void {
    if (width !== undefined) this.config.width = width;
    if (height !== undefined) this.config.height = height;
    if (groundY !== undefined) this.config.groundY = groundY;
    this.objects.clear();
    this.collisionCallbacks.clear();
    this.contactSurfaceCache.clear();
    this.gravityDirection.set(0, 1);
    this.accumulator = 0;
    this.currentStep = 0;
  }

  /** Set the four-sided collision bounds (top/left/right/bottom). */
  setBounds(bounds: PhysicsBounds): void {
    this.config.bounds = { ...bounds };
  }

  /** Current four-sided bounds (derived from width/height/groundY when not set explicitly). */
  getBounds(): PhysicsBounds {
    const b = this.config.bounds;
    if (b) return { ...b };
    return { left: 0, top: 0, right: this.config.width, bottom: this.config.groundY };
  }

  addObject(obj: PhysicsObject): void {
    this.objects.set(obj.id, obj);
  }

  removeObject(id: string): void {
    this.objects.delete(id);
    this.contactSurfaceCache.delete(id);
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
    // Clamp roll/pitch to the device tilt limit before computing gravity direction.
    const clampedRoll = Math.max(-ROLL_LIMIT_DEG, Math.min(ROLL_LIMIT_DEG, roll || 0));
    const clampedPitch = Math.max(-ROLL_LIMIT_DEG, Math.min(ROLL_LIMIT_DEG, pitch || 0));

    const rollRad = clampedRoll * Math.PI / 180;
    const pitchRad = clampedPitch * Math.PI / 180;

    const gx = Math.sin(rollRad) + Math.sin(pitchRad) * Math.cos(rollRad);
    const gy = Math.cos(rollRad) * Math.cos(pitchRad);

    const len = Math.sqrt(gx * gx + gy * gy);
    if (len > 0.001) {
      this.gravityDirection.set(gx / len, gy / len);
    } else {
      this.gravityDirection.set(0, 1);
    }
  }

  setGravity(value: number): void {
    this.config.gravity = value;
  }

  getGravityDirection(): IVector2 {
    return { x: this.gravityDirection.x, y: this.gravityDirection.y };
  }

  /** Check if an object is currently grounded (resting on the wall gravity points toward). */
  isGrounded(objId: string): boolean {
    const surface = this.getContactSurface(objId);
    if (surface) return surface.isContacting && surface.gravityPressesToSurface;
    // Fallback: compute on demand if cache is empty (e.g. before first step).
    const computed = this.computeContactSurface(objId);
    return computed.isContacting && computed.gravityPressesToSurface;
  }

  /**
   * Compute contact surface info for an object based on its current position,
   * the bounds, and the gravity direction. This is the single source of truth
   * for grounded detection and movement-axis resolution.
   */
  computeContactSurface(objId: string): ContactSurfaceInfo {
    const obj = this.objects.get(objId);
    if (!obj) {
      return {
        isContacting: false, contactSide: null,
        contactNormal: { x: 0, y: 0 }, movementTangent: { x: 0, y: 0 },
        gravityPressesToSurface: false, isStableSupport: false,
        alongGroundAxis: 'x', awayAxis: 'y', awaySign: -1,
      };
    }
    const bounds = this.getBounds();
    const halfW = obj.hitW !== undefined ? obj.hitW / 2 : (obj.halfWidth ?? obj.collisionRadius);
    const halfH = obj.hitH !== undefined ? obj.hitH / 2 : (obj.halfHeight ?? obj.collisionRadius);
    const gd = this.gravityDirection;

    const onBottom = obj.position.y + halfH >= bounds.bottom - 0.5;
    const onTop = obj.position.y - halfH <= bounds.top + 0.5;
    const onRight = obj.position.x + halfW >= bounds.right - 0.5;
    const onLeft = obj.position.x - halfW <= bounds.left + 0.5;
    const isContacting = onBottom || onTop || onRight || onLeft;

    // Select candidate contact surface based on gravity main component axis.
    // |gd.y| >= |gd.x| → floor/ceiling; else → left/right wall.
    let contactSide: 'bottom' | 'top' | 'left' | 'right' | null = null;
    if (Math.abs(gd.y) >= Math.abs(gd.x)) {
      if (gd.y > 0 && onBottom) contactSide = 'bottom';
      else if (gd.y < 0 && onTop) contactSide = 'top';
    } else {
      if (gd.x > 0 && onRight) contactSide = 'right';
      else if (gd.x < 0 && onLeft) contactSide = 'left';
    }

    // Derive axes from contact side, or fallback to gravity direction when airborne.
    let alongGroundAxis: 'x' | 'y' = 'x';
    let awayAxis: 'x' | 'y' = 'y';
    let awaySign = -1;
    let contactNormal = { x: 0, y: 0 };
    let movementTangent = { x: 0, y: 0 };

    if (contactSide === 'bottom') {
      contactNormal = { x: 0, y: -1 }; movementTangent = { x: 1, y: 0 };
      alongGroundAxis = 'x'; awayAxis = 'y'; awaySign = -1;
    } else if (contactSide === 'top') {
      contactNormal = { x: 0, y: 1 }; movementTangent = { x: 1, y: 0 };
      alongGroundAxis = 'x'; awayAxis = 'y'; awaySign = 1;
    } else if (contactSide === 'left') {
      contactNormal = { x: 1, y: 0 }; movementTangent = { x: 0, y: 1 };
      alongGroundAxis = 'y'; awayAxis = 'x'; awaySign = 1;
    } else if (contactSide === 'right') {
      contactNormal = { x: -1, y: 0 }; movementTangent = { x: 0, y: 1 };
      alongGroundAxis = 'y'; awayAxis = 'x'; awaySign = -1;
    } else {
      // Airborne: derive axes from gravity direction (same logic as resolveGroundDirection fallback).
      if (Math.abs(gd.y) >= Math.abs(gd.x)) {
        alongGroundAxis = 'x'; awayAxis = 'y';
        awaySign = gd.y > 0 ? -1 : (gd.y < 0 ? 1 : -1);
      } else {
        alongGroundAxis = 'y'; awayAxis = 'x';
        awaySign = gd.x > 0 ? -1 : (gd.x < 0 ? 1 : -1);
      }
    }

    const gravityPressesToSurface = contactSide !== null &&
      (gd.x * contactNormal.x + gd.y * contactNormal.y) < 0;

    const normalVelocity = contactSide !== null
      ? (obj.velocity.x * contactNormal.x + obj.velocity.y * contactNormal.y)
      : 0;
    const isStableSupport = gravityPressesToSurface && Math.abs(normalVelocity) < 5;

    return {
      isContacting, contactSide, contactNormal, movementTangent,
      gravityPressesToSurface, isStableSupport,
      alongGroundAxis, awayAxis, awaySign,
    };
  }

  /** Get cached contact surface info (updated each physics step). */
  getContactSurface(objId: string): ContactSurfaceInfo | null {
    return this.contactSurfaceCache.get(objId) ?? null;
  }

  onCollision(callback: (event: CollisionEvent) => void): () => void {
    this.collisionCallbacks.add(callback);
    return () => {
      this.collisionCallbacks.delete(callback);
    };
  }

  update(deltaTimeMs: number): void {
    // Clamp the raw frame delta so a background-tab resume / long stall cannot feed a
    // multi-second step (bounded strategy; see MAX_FRAME_DELTA_MS).
    let frame = deltaTimeMs;
    if (!Number.isFinite(frame) || frame < 0) frame = 0;
    if (frame > this.maxFrameTimeMs) frame = this.maxFrameTimeMs;

    this.accumulator += frame;
    let steps = 0;

    while (this.accumulator >= FIXED_TIMESTEP_MS && steps < this.maxStepsPerFrame) {
      this.step(FIXED_TIMESTEP_MS / 1000); // convert to seconds
      this.accumulator -= FIXED_TIMESTEP_MS;
      this.currentStep++;
      steps++;
    }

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
    const bounds = this.getBounds();
    const objects = Array.from(this.objects.values());

    for (const obj of objects) {
      // Full hit-box half-extents (hitW/hitH preferred, then halfWidth/halfHeight, then radius).
      const halfW = obj.hitW !== undefined ? obj.hitW / 2 : (obj.halfWidth ?? obj.collisionRadius);
      const halfH = obj.hitH !== undefined ? obj.hitH / 2 : (obj.halfHeight ?? obj.collisionRadius);

      // --- 1. Rotating gravity -> velocity (semi-implicit Euler) ---
      // gravityScale is the overall gravity multiplier — it applies to BOTH X and Y
      // components so horizontal gravity (tilt) is also scaled during shake (weightless)
      // or heavy modes. NaN is treated as 1 (normal); negative values clamped to 0.
      const g = this.config.gravity;
      const effectiveGravityScale = Number.isFinite(obj.gravityScale) ? Math.max(0, obj.gravityScale) : 1;
      obj.velocity.x += this.gravityDirection.x * g * effectiveGravityScale * dt;
      obj.velocity.y += this.gravityDirection.y * g * effectiveGravityScale * dt;
      // Explicit one-shot external acceleration (usually zero).
      obj.velocity.x += obj.acceleration.x * dt;
      obj.velocity.y += obj.acceleration.y * dt;

      // --- 2. Damping (per-object airDrag / floorFriction, direction-aware) ---
      // Dynamic ground detection: the "floor" is whichever wall the gravity vector
      // points toward. When the device is flipped 180°, the ceiling becomes the floor.
      const gd = this.gravityDirection;
      const onBottom = obj.position.y + halfH >= bounds.bottom - 0.5;
      const onTop = obj.position.y - halfH <= bounds.top + 0.5;
      const onRight = obj.position.x + halfW >= bounds.right - 0.5;
      const onLeft = obj.position.x - halfW <= bounds.left + 0.5;
      const grounded =
        (onBottom && gd.y > 0) ||
        (onTop && gd.y < 0) ||
        (onRight && gd.x > 0) ||
        (onLeft && gd.x < 0);

      const kx = grounded
        ? (obj.floorFriction !== undefined ? perFrameRetentionToRate(obj.floorFriction) : obj.friction * GROUND_FRICTION_RATE_SCALE)
        : (obj.airDrag !== undefined ? perFrameRetentionToRate(obj.airDrag) : AIR_DRAG_RATE);

      // Normal-force scaling: on a tilted surface N ∝ cos(θ) where θ is the angle
      // between gravity and the ground normal. Steeper tilt → less friction → faster slide.
      let tiltFrictionFactor = 1;
      if (grounded) {
        if (onBottom || onTop) tiltFrictionFactor = Math.max(0.15, Math.abs(gd.y));
        else tiltFrictionFactor = Math.max(0.15, Math.abs(gd.x));
      }

      // Friction acts on the velocity component PERPENDICULAR to gravity (i.e. "horizontal"
      // relative to the current ground). This works for all gravity directions:
      // gravity down → friction on velocity.x; gravity right → friction on velocity.y; etc.
      const vParallel = obj.velocity.x * gd.x + obj.velocity.y * gd.y;
      const vPerpX = obj.velocity.x - vParallel * gd.x;
      const vPerpY = obj.velocity.y - vParallel * gd.y;
      const frictionDecay = Math.exp(-kx * tiltFrictionFactor * dt);
      obj.velocity.x = vParallel * gd.x + vPerpX * frictionDecay;
      obj.velocity.y = vParallel * gd.y + vPerpY * frictionDecay;

      // --- 2b. Speed cap (prevents numeric explosion) ---
      const maxSpeed = obj.maxSpeed ?? this.config.maxSpeed ?? DEFAULT_MAX_SPEED;
      const sp = Math.hypot(obj.velocity.x, obj.velocity.y);
      if (sp > maxSpeed) {
        const s2 = maxSpeed / sp;
        obj.velocity.x *= s2;
        obj.velocity.y *= s2;
      }

      obj.acceleration.x = 0;
      obj.acceleration.y = 0;

      // --- 3. Integrate velocity -> position (+ angular tumble) ---
      obj.position.x += obj.velocity.x * dt;
      obj.position.y += obj.velocity.y * dt;
      if (obj.angularVelocity !== undefined) {
        obj.angularVelocity *= Math.exp(-2.5 * dt);
        obj.angle = (obj.angle ?? 0) + obj.angularVelocity * dt;
      }

      // --- 4. Four-sided bounding-box collision with normal restitution ---
      // "Floor" collisions (the wall gravity points toward) stick when restitution is
      // low (normal mode → pet/food settles on the ground). When restitution is high
      // (shake mode ≥ 0.5), the object still bounces so it can ricochet off all walls.
      const GROUND_BOUNCE_THRESHOLD = 0.5;

      // Track the strongest wall hit for CollisionEvent emission
      interface WallHit { wallId: string; nx: number; ny: number; force: number; depth: number }
      let strongestWallHit: WallHit | null = null;

      // bottom
      if (obj.position.y + halfH > bounds.bottom) {
        const depth = obj.position.y + halfH - bounds.bottom;
        obj.position.y = bounds.bottom - halfH;
        if (obj.velocity.y > 0) {
          const prevForce = (strongestWallHit as WallHit | null)?.force ?? -Infinity;
          if (obj.velocity.y > prevForce) {
            strongestWallHit = { wallId: 'wall-bottom', nx: 0, ny: -1, force: Math.abs(obj.velocity.y), depth };
          }
          if (gd.y > 0 && obj.restitution < GROUND_BOUNCE_THRESHOLD) {
            obj.velocity.y = 0;
          } else {
            obj.velocity.y = -obj.velocity.y * obj.restitution;
            if (Math.abs(obj.velocity.y) < MIN_BOUNCE_SPEED) obj.velocity.y = 0;
          }
        }
      }
      // top
      if (obj.position.y - halfH < bounds.top) {
        const depth = bounds.top - (obj.position.y - halfH);
        obj.position.y = bounds.top + halfH;
        if (obj.velocity.y < 0) {
          if (Math.abs(obj.velocity.y) > ((strongestWallHit as WallHit | null)?.force ?? -Infinity)) {
            strongestWallHit = { wallId: 'wall-top', nx: 0, ny: 1, force: Math.abs(obj.velocity.y), depth };
          }
          if (gd.y < 0 && obj.restitution < GROUND_BOUNCE_THRESHOLD) {
            obj.velocity.y = 0;
          } else {
            obj.velocity.y = -obj.velocity.y * obj.restitution;
          }
        }
      }
      // left (+ slight angular kick for tumbling — only for non-pet objects like food)
      if (obj.position.x - halfW < bounds.left) {
        const depth = bounds.left - (obj.position.x - halfW);
        obj.position.x = bounds.left + halfW;
        if (obj.velocity.x < 0) {
          if (Math.abs(obj.velocity.x) > ((strongestWallHit as WallHit | null)?.force ?? -Infinity)) {
            strongestWallHit = { wallId: 'wall-left', nx: 1, ny: 0, force: Math.abs(obj.velocity.x), depth };
          }
          if (gd.x < 0 && obj.restitution < GROUND_BOUNCE_THRESHOLD) {
            obj.velocity.x = 0;
          } else {
            obj.velocity.x = -obj.velocity.x * obj.restitution;
            if (Math.abs(obj.velocity.x) < MIN_BOUNCE_SPEED) obj.velocity.x = 0;
            if (obj.angularVelocity !== undefined && obj.type !== 'pet') obj.angularVelocity += SIDE_WALL_ANGULAR_KICK;
          }
        }
      }
      // right (+ slight angular kick — only for non-pet objects like food)
      if (obj.position.x + halfW > bounds.right) {
        const depth = obj.position.x + halfW - bounds.right;
        obj.position.x = bounds.right - halfW;
        if (obj.velocity.x > 0) {
          if (obj.velocity.x > ((strongestWallHit as WallHit | null)?.force ?? -Infinity)) {
            strongestWallHit = { wallId: 'wall-right', nx: -1, ny: 0, force: Math.abs(obj.velocity.x), depth };
          }
          if (gd.x > 0 && obj.restitution < GROUND_BOUNCE_THRESHOLD) {
            obj.velocity.x = 0;
          } else {
            obj.velocity.x = -obj.velocity.x * obj.restitution;
            if (Math.abs(obj.velocity.x) < MIN_BOUNCE_SPEED) obj.velocity.x = 0;
            if (obj.angularVelocity !== undefined && obj.type !== 'pet') obj.angularVelocity -= SIDE_WALL_ANGULAR_KICK;
          }
        }
      }

      // Emit wall CollisionEvent for the strongest wall hit (if any)
      if (strongestWallHit && this.collisionCallbacks.size > 0) {
        const wallObj: PhysicsObject = {
          id: strongestWallHit.wallId,
          position: { x: 0, y: 0 },
          velocity: { x: 0, y: 0 },
          acceleration: { x: 0, y: 0 },
          mass: Infinity,
          gravityScale: 0,
          friction: 0,
          restitution: 0,
          collisionRadius: 0,
          type: 'wall',
        };
        const wallEvent: CollisionEvent = {
          objectA: obj,
          objectB: wallObj,
          timestamp: performance.now(),
          impactForce: strongestWallHit.force,
          normalX: strongestWallHit.nx,
          normalY: strongestWallHit.ny,
          penetration: strongestWallHit.depth,
        };
        for (const cb of this.collisionCallbacks) {
          cb(wallEvent);
        }
      }
    }

    // --- 5. Object-object collisions (mass / normal / relative velocity / impulse) ---
    for (let i = 0; i < objects.length; i++) {
      for (let j = i + 1; j < objects.length; j++) {
        const a = objects[i];
        const b = objects[j];
        const dx = a.position.x - b.position.x;
        const dy = a.position.y - b.position.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const minDist = a.collisionRadius + b.collisionRadius;

        if (dist < minDist) {
          const overlap = minDist - dist;
          const nx = dist > 0 ? dx / dist : 0;
          const ny = dist > 0 ? dy / dist : 1;

          const totalMass = a.mass + b.mass;
          const aRatio = b.mass / totalMass;
          const bRatio = a.mass / totalMass;

          a.position.x += nx * overlap * aRatio;
          a.position.y += ny * overlap * aRatio;
          b.position.x -= nx * overlap * bRatio;
          b.position.y -= ny * overlap * bRatio;

          const relativeVx = a.velocity.x - b.velocity.x;
          const relativeVy = a.velocity.y - b.velocity.y;
          const dotProduct = relativeVx * nx + relativeVy * ny;

          if (dotProduct > 0) continue; // moving apart

          const impulse = -(1 + Math.min(a.restitution, b.restitution)) * dotProduct / totalMass;
          a.velocity.x += impulse * b.mass * nx;
          a.velocity.y += impulse * b.mass * ny;
          b.velocity.x -= impulse * a.mass * nx;
          b.velocity.y -= impulse * a.mass * ny;

          const event: CollisionEvent = {
            objectA: a,
            objectB: b,
            timestamp: performance.now(),
            impactForce: Math.max(0, Math.abs(dotProduct)),
            normalX: nx,
            normalY: ny,
            penetration: Math.max(0, overlap),
          };
          for (const cb of this.collisionCallbacks) {
            cb(event);
          }
        }
      }
    }

    // --- 6. Update contact surface cache for all objects ---
    for (const obj of objects) {
      this.contactSurfaceCache.set(obj.id, this.computeContactSurface(obj.id));
    }
  }

  reset(): void {
    this.objects.clear();
    this.gravityDirection.set(0, 1);
    this.accumulator = 0;
    this.currentStep = 0;
    this.contactSurfaceCache.clear();
  }

  getConfig(): PhysicsWorldConfig {
    return { ...this.config };
  }
}
