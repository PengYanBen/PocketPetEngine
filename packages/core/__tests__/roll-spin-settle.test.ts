import { describe, it, expect } from 'vitest';
import { PetRuntime } from '../src/runtime/PetRuntime';
import { PetBehavior } from '@pocket-pet/shared';
import type { SensorFrame } from '@pocket-pet/shared';

function makeSensorFrame(roll: number): SensorFrame {
  return {
    timestamp: performance.now(),
    accelerationX: 0, accelerationY: 0, accelerationZ: 1,
    gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
    roll, pitch: 0,
  };
}

describe('ROLL spin settle — pet stops spinning after coming to rest', () => {
  it('at roll=60° the pet eventually stops spinning (angular velocity → ~0)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.handleSensorFrame(makeSensorFrame(60));

    // Run physics for a while — pet should tumble, slide to a wall, and settle.
    // 10 seconds should be enough for the pet to reach a wall and stop.
    let maxAv = 0;
    let settledAv = 0;
    for (let i = 0; i < 600; i++) {
      rt.update(16.67);
      const pet = rt.physicsWorldInstance.getObject('pet')!;
      const av = Math.abs(pet.angularVelocity ?? 0);
      if (av > maxAv) maxAv = av;
      // Track angular velocity in the last 2 seconds (frames 480-600)
      if (i >= 480) {
        settledAv = Math.max(settledAv, av);
      }
    }
    // The pet should have spun at some point (ROLL behavior was active)
    expect(maxAv).toBeGreaterThan(1);
    // But by the end, angular velocity should be near zero (settled)
    expect(settledAv).toBeLessThan(1.0);
    rt.dispose();
  });

  it('at roll=60° the pet stays in ROLL but stops spinning after settling', () => {
    const rt = new PetRuntime();
    rt.initialize();

    // Continuously send sensor frames (as a real device would)
    for (let i = 0; i < 600; i++) {
      rt.handleSensorFrame(makeSensorFrame(60));
      rt.update(16.67);
    }
    // Pet may still be in ROLL behavior (that's OK), but angular velocity
    // should have decayed to near zero — no infinite spinning.
    const pet = rt.physicsWorldInstance.getObject('pet')!;
    expect(Math.abs(pet.angularVelocity ?? 0)).toBeLessThan(0.5);
    rt.dispose();
  });

  it('at roll=60° the pet does not spin forever — angular velocity decays after settling', () => {
    const rt = new PetRuntime();
    rt.initialize();

    const avSamples: number[] = [];
    for (let i = 0; i < 480; i++) {
      rt.handleSensorFrame(makeSensorFrame(60));
      rt.update(16.67);
      const pet = rt.physicsWorldInstance.getObject('pet')!;
      avSamples.push(Math.abs(pet.angularVelocity ?? 0));
    }
    const earlyMax = Math.max(...avSamples.slice(0, 120));
    const lateMax = Math.max(...avSamples.slice(360, 480));
    expect(lateMax).toBeLessThan(earlyMax * 0.5);
    rt.dispose();
  });
});
