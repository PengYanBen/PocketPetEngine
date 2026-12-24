import { describe, it, expect } from 'vitest';
import { PetRuntime } from '../src/runtime/PetRuntime';
import { PetBehavior, CANVAS_LOGICAL_SIZE } from '@pocket-pet/shared';

const GROUND_Y = CANVAS_LOGICAL_SIZE.height - 20; // 220 (matches PhysicsWorld groundY)
const PET_RADIUS = 14;
const REST_Y = GROUND_Y - PET_RADIUS; // 206

function advance(rt: PetRuntime, frames: number, dt = 16.67): void {
  for (let i = 0; i < frames; i++) rt.update(dt);
}

/** Advance n frames and return the min/max Y reached (to detect jump apex & ground penetration). */
function advanceTrackY(rt: PetRuntime, frames: number, dt = 16.67): { minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < frames; i++) {
    rt.update(dt);
    const y = rt.getState().position.y;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minY, maxY };
}

describe('Stage 2 — gravity, ground collision and jump', () => {
  it('pet has gravityScale = 1 (really affected by gravity)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const pet = rt.physicsWorldInstance.getObject('pet');
    expect(pet).toBeDefined();
    expect(pet!.gravityScale).toBe(1);
  });

  it('pet falls from spawn and comes to rest on the ground (does not float)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const startY = rt.getState().position.y; // 120 (center) -> above the ground
    const { maxY } = advanceTrackY(rt, 130); // ~2.2s
    const restY = rt.getState().position.y;

    expect(restY).toBeGreaterThan(startY + 40); // really fell downward
    expect(restY).toBeCloseTo(REST_Y, 0); // resting on the ground (206)
    expect(maxY).toBeLessThanOrEqual(REST_Y + 1); // never penetrated through the ground
  });

  it('pet does not sink through the ground over a long run', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const { maxY } = advanceTrackY(rt, 400);
    expect(maxY).toBeLessThanOrEqual(REST_Y + 1);
    expect(rt.getState().position.y).toBeCloseTo(REST_Y, 0);
  });

  it('jump produces a real upward impulse, then gravity pulls the pet back to the ground', () => {
    const rt = new PetRuntime();
    rt.initialize();
    advance(rt, 130); // let it settle on the ground
    const groundY = rt.getState().position.y;
    expect(groundY).toBeCloseTo(REST_Y, 0);

    const jumped = rt.jump();
    expect(jumped).toBe(true);
    expect(rt.getState().currentBehavior).toBe(PetBehavior.JUMP);

    const { minY, maxY } = advanceTrackY(rt, 200); // ~3.3s: full arc + settle
    // Rose a meaningful amount above the ground...
    expect(minY).toBeLessThan(groundY - 20);
    // ...and came back down to rest on the ground without passing through it.
    expect(rt.getState().position.y).toBeCloseTo(REST_Y, 0);
    expect(maxY).toBeLessThanOrEqual(REST_Y + 1);
  });

  it('supports repeated jumps', () => {
    const rt = new PetRuntime();
    rt.initialize();
    advance(rt, 130);

    for (let n = 0; n < 3; n++) {
      const groundY = rt.getState().position.y;
      const jumped = rt.jump();
      expect(jumped, `jump #${n + 1} should succeed`).toBe(true);
      const { minY } = advanceTrackY(rt, 200);
      expect(minY, `jump #${n + 1} should rise`).toBeLessThan(groundY - 20);
      expect(rt.getState().position.y, `jump #${n + 1} should land`).toBeCloseTo(REST_Y, 0);
    }
  });
});
