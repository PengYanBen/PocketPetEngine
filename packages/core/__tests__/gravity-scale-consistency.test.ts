import { describe, it, expect } from 'vitest';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import type { PhysicsObject } from '@pocket-pet/shared';

function makeObject(overrides: Partial<PhysicsObject> = {}): PhysicsObject {
  return {
    id: 'test-obj',
    position: { x: 120, y: 100 },
    velocity: { x: 0, y: 0 },
    acceleration: { x: 0, y: 0 },
    mass: 1,
    gravityScale: 1,
    friction: 0,
    restitution: 0,
    collisionRadius: 10,
    type: 'pet',
    ...overrides,
  };
}

describe('gravityScale consistency — X and Y both scaled equally', () => {
  it('gravityScale=1 → both X and Y gravity fully applied', () => {
    const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 200 });
    // Tilt gravity to have both X and Y components
    w.setGravityDirection(45, 0);
    const gd = w.getGravityDirection();
    const obj = makeObject({ position: { x: 120, y: 60 }, gravityScale: 1 });
    w.addObject(obj);
    w.update(16.67);
    // Both components should be accelerated by gravity * gd component
    const expectedVx = gd.x * 200 * (16.67 / 1000);
    const expectedVy = gd.y * 200 * (16.67 / 1000);
    expect(obj.velocity.x).toBeCloseTo(expectedVx, 1);
    expect(obj.velocity.y).toBeCloseTo(expectedVy, 1);
  });

  it('gravityScale=0 → neither X nor Y gravity applied', () => {
    const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 200 });
    w.setGravityDirection(45, 0);
    const obj = makeObject({ position: { x: 120, y: 60 }, gravityScale: 0 });
    w.addObject(obj);
    w.update(16.67);
    expect(obj.velocity.x).toBe(0);
    expect(obj.velocity.y).toBe(0);
  });

  it('gravityScale=0.5 → both X and Y gravity halved', () => {
    const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 200 });
    w.setGravityDirection(45, 0);
    const gd = w.getGravityDirection();
    const obj = makeObject({ position: { x: 120, y: 60 }, gravityScale: 0.5 });
    w.addObject(obj);
    w.update(16.67);
    const expectedVx = gd.x * 200 * 0.5 * (16.67 / 1000);
    const expectedVy = gd.y * 200 * 0.5 * (16.67 / 1000);
    expect(obj.velocity.x).toBeCloseTo(expectedVx, 1);
    expect(obj.velocity.y).toBeCloseTo(expectedVy, 1);
  });

  it('gravityScale=0.2 with diagonal gravity → X and Y both scaled by 0.2', () => {
    const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
    // Use a diagonal gravity direction
    w.setGravityDirection(30, 0);
    const gd = w.getGravityDirection();
    const obj = makeObject({ position: { x: 120, y: 60 }, gravityScale: 0.2 });
    w.addObject(obj);
    w.update(16.67);
    const expectedVx = gd.x * 300 * 0.2 * (16.67 / 1000);
    const expectedVy = gd.y * 300 * 0.2 * (16.67 / 1000);
    expect(obj.velocity.x).toBeCloseTo(expectedVx, 1);
    expect(obj.velocity.y).toBeCloseTo(expectedVy, 1);
  });

  it('gravityScale=NaN → treated as 1 (normal gravity)', () => {
    const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 200 });
    w.setGravityDirection(0, 0); // straight down
    const obj = makeObject({ position: { x: 120, y: 60 }, gravityScale: NaN });
    w.addObject(obj);
    w.update(16.67);
    // Should accelerate normally (gravityScale=1)
    expect(obj.velocity.y).toBeGreaterThan(0);
    const expectedVy = 200 * 1 * (16.67 / 1000);
    expect(obj.velocity.y).toBeCloseTo(expectedVy, 1);
  });

  it('gravityScale=-5 → clamped to 0 (no gravity)', () => {
    const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 200 });
    w.setGravityDirection(0, 0);
    const obj = makeObject({ position: { x: 120, y: 60 }, gravityScale: -5 });
    w.addObject(obj);
    w.update(16.67);
    expect(obj.velocity.x).toBe(0);
    expect(obj.velocity.y).toBe(0);
  });

  it('X-axis gravity (tilt right) is also affected by gravityScale', () => {
    const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 200 });
    // Pure horizontal gravity (roll=90 → gd.x=1, gd.y=0)
    w.setGravityDirection(90, 0);
    const gd = w.getGravityDirection();
    expect(Math.abs(gd.x)).toBeGreaterThan(0.99);

    const obj = makeObject({ position: { x: 60, y: 120 }, gravityScale: 0.5 });
    w.addObject(obj);
    w.update(16.67);
    // X should be accelerated by gravity * gd.x * 0.5
    const expectedVx = gd.x * 200 * 0.5 * (16.67 / 1000);
    expect(obj.velocity.x).toBeCloseTo(expectedVx, 1);
    // Y should be near zero (gd.y ≈ 0)
    expect(Math.abs(obj.velocity.y)).toBeLessThan(0.5);
  });

  it('shake mode: gravityScale transitions from 0.15 to 1.0 affect both axes', () => {
    const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
    w.setGravityDirection(45, 0);
    const gd = w.getGravityDirection();

    // Start with low gravity scale (shake/weightless mode)
    const obj = makeObject({ position: { x: 120, y: 60 }, gravityScale: 0.15 });
    w.addObject(obj);
    w.update(16.67);
    const lowVx = obj.velocity.x;
    const lowVy = obj.velocity.y;

    // Verify low gravity produced small acceleration
    const expectedLowVx = gd.x * 300 * 0.15 * (16.67 / 1000);
    const expectedLowVy = gd.y * 300 * 0.15 * (16.67 / 1000);
    expect(lowVx).toBeCloseTo(expectedLowVx, 1);
    expect(lowVy).toBeCloseTo(expectedLowVy, 1);

    // Now restore to full gravity
    obj.gravityScale = 1.0;
    obj.velocity.x = 0;
    obj.velocity.y = 0;
    w.update(16.67);
    const fullVx = obj.velocity.x;
    const fullVy = obj.velocity.y;

    const expectedFullVx = gd.x * 300 * 1.0 * (16.67 / 1000);
    const expectedFullVy = gd.y * 300 * 1.0 * (16.67 / 1000);
    expect(fullVx).toBeCloseTo(expectedFullVx, 1);
    expect(fullVy).toBeCloseTo(expectedFullVy, 1);

    // Full gravity should produce significantly more acceleration than low gravity
    expect(Math.abs(fullVx)).toBeGreaterThan(Math.abs(lowVx) * 3);
    expect(Math.abs(fullVy)).toBeGreaterThan(Math.abs(lowVy) * 3);
  });
});
