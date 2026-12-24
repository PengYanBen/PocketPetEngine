import { describe, it, expect } from 'vitest';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import { PetRuntime } from '../src/runtime/PetRuntime';
import type { PhysicsObject, SensorFrame } from '@pocket-pet/shared';

function makeObject(overrides: Partial<PhysicsObject> = {}): PhysicsObject {
  return {
    id: 'o',
    position: { x: 120, y: 60 },
    velocity: { x: 0, y: 0 },
    acceleration: { x: 0, y: 0 },
    mass: 1,
    gravityScale: 1,
    friction: 0,
    restitution: 0,
    collisionRadius: 4,
    type: 'pet',
    ...overrides,
  };
}

function sensorFrame(over: Partial<SensorFrame> = {}): SensorFrame {
  return {
    timestamp: 0,
    accelerationX: 0,
    accelerationY: 0,
    accelerationZ: 1,
    gyroscopeX: 0,
    gyroscopeY: 0,
    gyroscopeZ: 0,
    roll: 0,
    pitch: 0,
    ...over,
  };
}

describe('Stage 3 — Roll/Pitch to 2D gravity direction', () => {
  it('level device (roll=0, pitch=0) → gravity points straight down', () => {
    const w = new PhysicsWorld();
    w.setGravityDirection(0, 0);
    const g = w.getGravityDirection();
    expect(g.x).toBeCloseTo(0, 5);
    expect(g.y).toBeCloseTo(1, 5);
  });

  it('roll right (+) leans +X, roll left (−) leans −X (opposite, same magnitude)', () => {
    const w = new PhysicsWorld();
    w.setGravityDirection(30, 0);
    const right = w.getGravityDirection();
    expect(right.x).toBeGreaterThan(0.1);
    expect(right.y).toBeGreaterThan(0);

    w.setGravityDirection(-30, 0);
    const left = w.getGravityDirection();
    expect(left.x).toBeLessThan(-0.1);
    expect(left.x).toBeCloseTo(-right.x, 5);
    expect(left.y).toBeCloseTo(right.y, 5);
  });

  it('roll magnitude is monotonic (bigger tilt → bigger |gx|)', () => {
    const w = new PhysicsWorld();
    w.setGravityDirection(10, 0); const a = Math.abs(w.getGravityDirection().x);
    w.setGravityDirection(40, 0); const b = Math.abs(w.getGravityDirection().x);
    expect(b).toBeGreaterThan(a);
  });

  it('pitch (+) and pitch (−) change gravity direction (pitch is NOT ignored)', () => {
    const w = new PhysicsWorld();
    w.setGravityDirection(0, 0);
    const level = w.getGravityDirection();

    w.setGravityDirection(0, 25);
    const fwd = w.getGravityDirection();
    // pitch alone produces a real horizontal component
    expect(Math.abs(fwd.x)).toBeGreaterThan(0.1);
    // direction actually differs from straight-down
    expect(Math.hypot(fwd.x - level.x, fwd.y - level.y)).toBeGreaterThan(0.1);

    w.setGravityDirection(0, -25);
    const back = w.getGravityDirection();
    expect(back.x).toBeLessThan(-0.1);
    expect(back.x).toBeCloseTo(-fwd.x, 5);
  });

  it('gravity vectors are normalized (unit length) across many tilts', () => {
    const w = new PhysicsWorld();
    const cases: Array<[number, number]> = [[0, 0], [30, 0], [-20, 15], [45, 45], [10, -35], [-60, 20]];
    for (const [r, p] of cases) {
      w.setGravityDirection(r, p);
      const g = w.getGravityDirection();
      expect(Math.hypot(g.x, g.y)).toBeCloseTo(1, 5);
    }
  });

  it('an object accelerates in the gravity direction (roll right → moves +X, +Y)', () => {
    const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 200 });
    w.setGravityDirection(30, 0);
    const obj = makeObject({ id: 'ball', position: { x: 120, y: 60 } });
    w.addObject(obj);
    for (let i = 0; i < 20; i++) w.update(16.67);
    expect(obj.velocity.x).toBeGreaterThan(0);
    expect(obj.position.x).toBeGreaterThan(120);
    expect(obj.velocity.y).toBeGreaterThan(0);
  });

  it('an object accelerates in the pitch-derived horizontal direction (pitch → +X)', () => {
    const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 200 });
    w.setGravityDirection(0, 25);
    const obj = makeObject({ id: 'ball2', position: { x: 60, y: 60 } });
    w.addObject(obj);
    for (let i = 0; i < 20; i++) w.update(16.67);
    expect(obj.velocity.x).toBeGreaterThan(0);
    expect(obj.position.x).toBeGreaterThan(60);
  });

  it('left vs right tilt move an object in opposite X directions', () => {
    const run = (roll: number) => {
      const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 200 });
      w.setGravityDirection(roll, 0);
      const obj = makeObject({ id: 'b', position: { x: 120, y: 60 } });
      w.addObject(obj);
      for (let i = 0; i < 20; i++) w.update(16.67);
      return obj.position.x - 120;
    };
    expect(run(30)).toBeGreaterThan(0);
    expect(run(-30)).toBeLessThan(0);
  });

  it('sensor frame (roll/pitch) drives PhysicsWorld gravity consistently (sensor ↔ physics)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.handleSensorFrame(sensorFrame({ roll: 30, pitch: 0 }));
    const g = rt.physicsWorldInstance.getGravityDirection();
    expect(g.x).toBeGreaterThan(0.1);
    expect(Math.hypot(g.x, g.y)).toBeCloseTo(1, 4);

    rt.handleSensorFrame(sensorFrame({ roll: 0, pitch: 25 }));
    const g2 = rt.physicsWorldInstance.getGravityDirection();
    expect(g2.x).toBeGreaterThan(0.1);
  });
});
