import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { PetRuntime } from '../src/runtime/PetRuntime';

// Sprite mirroring (Godot-style flip_h): the pet must face its horizontal movement
// direction using the same art. PetState.facing: +1 = base art (right), -1 = mirrored (left).

describe('Facing sign for sprite mirroring', () => {
  let origRandom: () => number;
  beforeEach(() => {
    // Pin Math.random high so IDLE never randomly transitions to WALK/RUN/LOOK_AROUND,
    // keeping these facing tests deterministic.
    origRandom = Math.random;
    Math.random = () => 1;
  });
  afterEach(() => {
    Math.random = origRandom;
  });

  it('faces left (-1) when moving left and right (+1) when moving right', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const pet = rt.physicsWorldInstance.getObject('pet')!;

    pet.velocity.x = -120;
    pet.velocity.y = 0;
    rt.update(16.67);
    expect(rt.getState().facing).toBe(-1);

    pet.velocity.x = 120;
    pet.velocity.y = 0;
    rt.update(16.67);
    expect(rt.getState().facing).toBe(1);

    rt.dispose();
  });

  it('keeps the last facing when nearly stationary (below deadzone)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const pet = rt.physicsWorldInstance.getObject('pet')!;

    pet.velocity.x = -120;
    rt.update(16.67);
    expect(rt.getState().facing).toBe(-1);

    // Nearly still -> should NOT flip to right
    pet.velocity.x = 0;
    rt.update(16.67);
    expect(rt.getState().facing).toBe(-1);

    rt.dispose();
  });
});
