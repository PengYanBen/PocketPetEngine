import { Vector2 } from './Vector2';
import { CANVAS_LOGICAL_SIZE, FIXED_TIMESTEP_MS } from '@pocket-pet/shared';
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
}

const DEFAULT_CONFIG: PhysicsWorldConfig = {
  width: CANVAS_LOGICAL_SIZE.width,
  height: CANVAS_LOGICAL_SIZE.height,
  groundY: CANVAS_LOGICAL_SIZE.height - 20,
  gravity: 200,
  defaultFriction: 0.8,
  defaultRestitution: 0.3,
};

export class PhysicsWorld {
  private objects = new Map<string, PhysicsObject>();
  private config: PhysicsWorldConfig;
  private gravityDirection = new Vector2(0, 1); // default: downward
  private collisionCallbacks = new Set<(event: CollisionEvent) => void>();
  private accumulator = 0;
  private maxStepsPerFrame = 3;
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
    // Fixed timestep accumulator
    this.accumulator += deltaTimeMs;
    let steps = 0;

    while (this.accumulator >= FIXED_TIMESTEP_MS && steps < this.maxStepsPerFrame) {
      this.step(FIXED_TIMESTEP_MS / 1000); // convert to seconds
      this.accumulator -= FIXED_TIMESTEP_MS;
      this.currentStep++;
      steps++;
    }

    // Prevent spiral of death
    if (steps >= this.maxStepsPerFrame) {
      this.accumulator = 0;
    }
  }

  getCurrentStep(): number {
    return this.currentStep;
  }

  private step(dt: number): void {
    const objects = Array.from(this.objects.values());

    for (const obj of objects) {
      // Apply gravity
      const gravityForce = this.config.gravity * obj.gravityScale;
      obj.acceleration.x += this.gravityDirection.x * gravityForce;
      obj.acceleration.y += this.gravityDirection.y * gravityForce;

      // Integrate acceleration → velocity
      obj.velocity.x += obj.acceleration.x * dt;
      obj.velocity.y += obj.acceleration.y * dt;

      // Apply friction (proportional to velocity, opposite direction)
      const frictionForce = obj.friction * dt;
      if (obj.velocity.x !== 0) {
        const frictionX = Math.sign(obj.velocity.x) * Math.min(Math.abs(obj.velocity.x), frictionForce * 100);
        obj.velocity.x -= frictionX;
      }
      if (obj.velocity.y !== 0) {
        const frictionY = Math.sign(obj.velocity.y) * Math.min(Math.abs(obj.velocity.y), frictionForce * 100);
        obj.velocity.y -= frictionY;
      }

      // Integrate velocity → position
      obj.position.x += obj.velocity.x * dt;
      obj.position.y += obj.velocity.y * dt;

      // Reset acceleration for next step
      obj.acceleration.x = 0;
      obj.acceleration.y = 0;

      // Ground collision
      if (obj.position.y + obj.collisionRadius > this.config.groundY) {
        obj.position.y = this.config.groundY - obj.collisionRadius;
        if (obj.velocity.y > 0) {
          obj.velocity.y = -obj.velocity.y * obj.restitution;
          // If velocity is very small after bounce, stop
          if (Math.abs(obj.velocity.y) < 5) {
            obj.velocity.y = 0;
          }
        }
      }

      // Screen boundary collision
      if (obj.position.x - obj.collisionRadius < 0) {
        obj.position.x = obj.collisionRadius;
        obj.velocity.x = -obj.velocity.x * obj.restitution;
      }
      if (obj.position.x + obj.collisionRadius > this.config.width) {
        obj.position.x = this.config.width - obj.collisionRadius;
        obj.velocity.x = -obj.velocity.x * obj.restitution;
      }
      if (obj.position.y - obj.collisionRadius < 0) {
        obj.position.y = obj.collisionRadius;
        obj.velocity.y = -obj.velocity.y * obj.restitution;
      }
    }

    // Collision detection between objects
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
