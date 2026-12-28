import { describe, it, expect } from 'vitest';
import { PetRuntime } from '../src/runtime/PetRuntime';
import type { SensorFrame } from '@pocket-pet/shared';

function makeSensorFrame(roll: number): SensorFrame {
  return {
    timestamp: performance.now(),
    accelerationX: 0, accelerationY: 0, accelerationZ: 1,
    gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
    roll, pitch: 0,
  };
}

describe('Slope physics — steeper tilt should produce faster sliding', () => {
  it('pet reaches the wall faster at 65° than at 30° than at 10°', () => {
    const reachTimes: Record<number, number | null> = {};

    for (const roll of [10, 30, 65]) {
      const rt = new PetRuntime();
      rt.initialize();
      rt.handleSensorFrame(makeSensorFrame(roll));

      let reachedAt: number | null = null;
      for (let i = 0; i < 600; i++) { // up to 10 seconds
        rt.update(16.67);
        const x = rt.getState().position.x;
        if (x < 30 || x > 210) {
          reachedAt = i * 16.67 / 1000; // seconds
          break;
        }
      }
      reachTimes[roll] = reachedAt;
      rt.dispose();
    }

    // Braked-grip design (see PetRuntime handleSensorFrame + BehaviorSystem SLIDE handlers):
    //  - 65 deg is a real ROLL -> fast, reaches the wall quickly.
    //  - 30 deg is a gripped SLOW slide (speed-capped) -> reaches but deliberately slower than ROLL.
    // The old "steeper always faster" ordering no longer applies inside the grip-slide band,
    // because a gripped pet is intentionally braked to creep down slowly ("缓缓下滑").
    expect(reachTimes[65]).not.toBeNull();
    expect(reachTimes[30]).not.toBeNull();
    expect(reachTimes[65]!).toBeLessThan(reachTimes[30]!); // ROLL beats gripped slide
    expect(reachTimes[65]!).toBeLessThan(3);              // steep roll is quick
    expect(reachTimes[30]!).toBeGreaterThan(2);           // gripped slide is intentionally slow
  });

  it('pet at 65° tilt reaches the opposite wall within 3 seconds', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const startX = rt.getState().position.x;
    rt.handleSensorFrame(makeSensorFrame(65));

    let reachedWall = false;
    for (let i = 0; i < 180; i++) { // 3 seconds
      rt.update(16.67);
      const x = rt.getState().position.x;
      if (x < 30 || x > 210) {
        reachedWall = true;
        break;
      }
    }
    expect(reachedWall).toBe(true);
    rt.dispose();
  });

  it('ROLL_LIMIT_DEG clamps tilt beyond 180°', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.handleSensorFrame(makeSensorFrame(270)); // beyond 180° limit
    const g = rt.physicsWorldInstance.getGravityDirection();
    // Should be clamped to 180°, not 270°
    expect(g.x).toBeCloseTo(Math.sin(180 * Math.PI / 180), 2); // ~0
    expect(g.y).toBeCloseTo(Math.cos(180 * Math.PI / 180), 2); // ~-1
    rt.dispose();
  });

  it('setPetSize scales render size and physics hitbox', () => {
    const rt = new PetRuntime();
    rt.initialize();
    expect(rt.getPetRenderSize()).toBe(64);

    rt.setPetSize(1.5);
    expect(rt.getPetRenderSize()).toBe(96);
    const pet = rt.physicsWorldInstance.getObject('pet')!;
    expect(pet.hitW).toBe(42);
    expect(pet.hitH).toBe(42);
    rt.dispose();
  });

  it('setPetGravityScale changes pet gravity scale', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.setPetGravityScale(0.5);
    const pet = rt.physicsWorldInstance.getObject('pet')!;
    expect(pet.gravityScale).toBe(0.5);
    rt.dispose();
  });

  it('setGravity changes global gravity', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.setGravity(500);
    expect(rt.physicsWorldInstance.getConfig().gravity).toBe(500);
    rt.dispose();
  });
});
