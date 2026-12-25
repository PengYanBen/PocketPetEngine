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

describe('Flip physics — 180° rotation makes ceiling the new floor', () => {
  it('gravity points up at 180° roll', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.handleSensorFrame(makeSensorFrame(180));
    const g = rt.physicsWorldInstance.getGravityDirection();
    expect(g.y).toBeCloseTo(-1, 2); // gravity points up
    expect(g.x).toBeCloseTo(0, 2);
    rt.dispose();
  });

  it('pet falls UP and lands on the ceiling (top wall) when flipped 180°', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const pet = rt.physicsWorldInstance.getObject('pet')!;
    const initialY = pet.position.y;

    rt.handleSensorFrame(makeSensorFrame(180));

    // Run physics for ~3 seconds — pet should fall upward and stick to the top
    for (let i = 0; i < 180; i++) rt.update(16.67);

    // Pet should be near the top wall (ceiling = new floor)
    const ceilingY = 26 + 14; // bounds.top + halfH = 40
    expect(pet.position.y).toBeLessThan(initialY); // moved upward
    expect(pet.position.y).toBeCloseTo(ceilingY, 0); // settled at ceiling
    // Velocity should be near zero (landed and stuck)
    expect(Math.abs(pet.velocity.y)).toBeLessThan(5);
    rt.dispose();
  });

  it('pet stays on the ceiling and does not fall back down (gravity still up)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.handleSensorFrame(makeSensorFrame(180));

    // Let pet settle on ceiling
    for (let i = 0; i < 180; i++) rt.update(16.67);
    const pet = rt.physicsWorldInstance.getObject('pet')!;
    const settledY = pet.position.y;

    // Run another 2 seconds — pet should stay on ceiling
    for (let i = 0; i < 120; i++) rt.update(16.67);
    expect(pet.position.y).toBeCloseTo(settledY, 1); // still on ceiling
    rt.dispose();
  });

  it('when flipped back to 0°, pet falls back down to the bottom', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.handleSensorFrame(makeSensorFrame(180));
    for (let i = 0; i < 180; i++) rt.update(16.67); // settle on ceiling

    // Flip back to normal
    rt.handleSensorFrame(makeSensorFrame(0));
    for (let i = 0; i < 180; i++) rt.update(16.67); // settle on floor

    const pet = rt.physicsWorldInstance.getObject('pet')!;
    const floorY = 220 - 14; // bounds.bottom - halfH = 206
    expect(pet.position.y).toBeCloseTo(floorY, 0); // back on the floor
    rt.dispose();
  });

  it('pet slides along the ceiling when tilted after 180° flip', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.handleSensorFrame(makeSensorFrame(180));
    for (let i = 0; i < 180; i++) rt.update(16.67); // settle on ceiling

    // Place pet near the left wall so it has room to slide right regardless
    // of where the random WALK/RUN locomotion left it during settle.
    const pet = rt.physicsWorldInstance.getObject('pet')!;
    pet.position.x = 40;

    // Tilt while upside-down: roll=150 → gx=sin(150°)=0.5 > 0 → slides right
    rt.handleSensorFrame(makeSensorFrame(150));
    const startX = pet.position.x;

    for (let i = 0; i < 120; i++) rt.update(16.67);
    // Pet should have moved horizontally (sliding on ceiling)
    expect(Math.abs(pet.position.x - startX)).toBeGreaterThan(5);
    rt.dispose();
  });
});
