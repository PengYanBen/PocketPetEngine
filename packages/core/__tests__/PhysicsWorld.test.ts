import { describe, it, expect, beforeEach } from 'vitest';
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
    friction: 0.8,
    restitution: 0.3,
    collisionRadius: 10,
    type: 'pet',
    ...overrides,
  };
}

describe('PhysicsWorld', () => {
  let world: PhysicsWorld;

  beforeEach(() => {
    world = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 200 });
  });

  it('initializes with default config', () => {
    const w = new PhysicsWorld();
    const config = w.getConfig();
    expect(config.width).toBe(240);
    expect(config.height).toBe(240);
    expect(config.gravity).toBe(300);
  });

  it('accepts custom config', () => {
    const w = new PhysicsWorld({ width: 100, height: 100, gravity: 500 });
    const config = w.getConfig();
    expect(config.width).toBe(100);
    expect(config.gravity).toBe(500);
  });

  it('addObject stores object', () => {
    const obj = makeObject();
    world.addObject(obj);
    expect(world.getObject('test-obj')).toBe(obj);
  });

  it('removeObject deletes object', () => {
    const obj = makeObject();
    world.addObject(obj);
    world.removeObject('test-obj');
    expect(world.getObject('test-obj')).toBeUndefined();
  });

  it('getAllObjects returns all objects', () => {
    world.addObject(makeObject({ id: 'a' }));
    world.addObject(makeObject({ id: 'b' }));
    expect(world.getAllObjects()).toHaveLength(2);
  });

  it('applies gravity to falling object', () => {
    const obj = makeObject({ position: { x: 120, y: 100 }, velocity: { x: 0, y: 0 } });
    world.addObject(obj);
    // Simulate ~100ms of physics
    world.update(100);
    // Object should have moved downward (gravity is downward)
    expect(obj.position.y).toBeGreaterThan(100);
    expect(obj.velocity.y).toBeGreaterThan(0);
  });

  it('object rests on ground', () => {
    const obj = makeObject({
      position: { x: 120, y: 210 },
      collisionRadius: 10,
      restitution: 0,
    });
    world.addObject(obj);
    // Run many updates to let it settle
    for (let i = 0; i < 30; i++) {
      world.update(16.67);
    }
    // Object should be at ground level (groundY - collisionRadius)
    expect(obj.position.y).toBeLessThanOrEqual(210);
    expect(obj.velocity.y).toBe(0);
  });

  it('object sticks to ground (no bounce) when gravity points down', () => {
    const obj = makeObject({
      position: { x: 120, y: 100 },
      velocity: { x: 0, y: 100 },
      restitution: 0.3,
    });
    world.addObject(obj);
    // Run until it hits ground
    let settled = false;
    for (let i = 0; i < 60; i++) {
      world.update(16.67);
      // Ground collision sticks when restitution < 0.5 (normal mode).
      if (obj.position.y >= 200 && obj.velocity.y === 0) {
        settled = true;
        break;
      }
    }
    expect(settled).toBe(true);
    // Velocity must be zero — no bounce.
    expect(obj.velocity.y).toBe(0);
  });

  it('object collides with left wall', () => {
    const obj = makeObject({
      position: { x: 5, y: 100 },
      velocity: { x: -50, y: 0 },
      collisionRadius: 10,
    });
    world.addObject(obj);
    world.update(16.67);
    // Object should not go past left wall
    expect(obj.position.x).toBeGreaterThanOrEqual(10);
  });

  it('object collides with right wall', () => {
    const obj = makeObject({
      position: { x: 235, y: 100 },
      velocity: { x: 50, y: 0 },
      collisionRadius: 10,
    });
    world.addObject(obj);
    world.update(16.67);
    expect(obj.position.x).toBeLessThanOrEqual(230);
  });

  it('setGravityDirection changes gravity vector', () => {
    world.setGravityDirection(65, 0); // tilt right 65 degrees
    const g = world.getGravityDirection();
    expect(g.x).toBeCloseTo(Math.sin(65 * Math.PI / 180), 1);
    expect(g.y).toBeCloseTo(Math.cos(65 * Math.PI / 180), 1);
  });

  it('setGravityDirection clamps roll to ROLL_LIMIT_DEG (180°)', () => {
    world.setGravityDirection(270, 0); // beyond 180° limit — should be clamped to 180°
    const g = world.getGravityDirection();
    expect(g.x).toBeCloseTo(0, 2);       // sin(180°) ≈ 0
    expect(g.y).toBeCloseTo(-1, 2);      // cos(180°) = -1 (gravity points up)
  });

  it('setGravityDirection supports full 180° flip (gravity points up)', () => {
    world.setGravityDirection(180, 0);
    const g = world.getGravityDirection();
    expect(g.x).toBeCloseTo(0, 2);
    expect(g.y).toBeCloseTo(-1, 2);
  });

  it('setGravityDirection with 0 roll keeps gravity down', () => {
    world.setGravityDirection(0, 0);
    const g = world.getGravityDirection();
    expect(g.x).toBeCloseTo(0, 5);
    expect(g.y).toBeCloseTo(1, 5);
  });

  it('collision callback fires on object collision', () => {
    const objA = makeObject({
      id: 'a',
      position: { x: 100, y: 100 },
      velocity: { x: 50, y: 0 },
      collisionRadius: 15,
    });
    const objB = makeObject({
      id: 'b',
      position: { x: 130, y: 100 },
      velocity: { x: -50, y: 0 },
      collisionRadius: 15,
    });
    world.addObject(objA);
    world.addObject(objB);

    let collisionDetected = false;
    world.onCollision((event) => {
      collisionDetected = true;
      expect(event.objectA.id).toBe('a');
      expect(event.objectB.id).toBe('b');
    });

    // Run updates until collision
    for (let i = 0; i < 30; i++) {
      world.update(16.67);
      if (collisionDetected) break;
    }
    expect(collisionDetected).toBe(true);
  });

  it('onCollision returns unsubscribe function', () => {
    const unsub = world.onCollision(() => {});
    expect(typeof unsub).toBe('function');
    unsub();
  });

  it('reset clears all objects', () => {
    world.addObject(makeObject({ id: 'a' }));
    world.addObject(makeObject({ id: 'b' }));
    world.reset();
    expect(world.getAllObjects()).toHaveLength(0);
  });

  it('initialize clears objects and resets gravity', () => {
    world.addObject(makeObject());
    world.setGravityDirection(45, 0);
    world.initialize(200, 200, 180);
    expect(world.getAllObjects()).toHaveLength(0);
    const g = world.getGravityDirection();
    expect(g.x).toBe(0);
    expect(g.y).toBe(1);
  });

  it('getCurrentStep increments with updates', () => {
    const obj = makeObject();
    world.addObject(obj);
    const initialStep = world.getCurrentStep();
    world.update(16.67);
    expect(world.getCurrentStep()).toBeGreaterThan(initialStep);
  });

  it('friction reduces velocity over time', () => {
    const obj = makeObject({
      position: { x: 120, y: 100 },
      velocity: { x: 100, y: 0 },
      friction: 0.9,
      gravityScale: 0, // disable gravity to isolate friction
    });
    world.addObject(obj);
    const initialVx = obj.velocity.x;
    world.update(16.67);
    expect(Math.abs(obj.velocity.x)).toBeLessThanOrEqual(Math.abs(initialVx));
  });

  it('getObjectState returns same as getObject', () => {
    const obj = makeObject();
    world.addObject(obj);
    expect(world.getObjectState('test-obj')).toBe(obj);
  });

  it('getAllObjectStates returns all objects', () => {
    world.addObject(makeObject({ id: 'a' }));
    world.addObject(makeObject({ id: 'b' }));
    expect(world.getAllObjectStates()).toHaveLength(2);
  });
});
