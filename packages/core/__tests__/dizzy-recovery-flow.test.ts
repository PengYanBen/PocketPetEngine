import { describe, it, expect } from 'vitest';
import { PetRuntime } from '../src/runtime/PetRuntime';
import { PetBehavior } from '@pocket-pet/shared';
import { ACTION_PHYSICS_PRESETS } from '../src/physics/ActionPhysicsPresets';

describe('Dizzy recovery → ANGRY → IDLE flow', () => {
  it('mood drops during shake, then transitions DIZZY→ANGRY→IDLE with animation sync', () => {
    const rt = new PetRuntime();
    rt.initialize();

    // Initial state
    expect(rt.getState().stats.mood).toBe(60);
    expect(rt.getState().currentBehavior).toBe(PetBehavior.IDLE);

    // Trigger shake_strong (DIZZY mode, 2.5s)
    rt.triggerShakePhysics(ACTION_PHYSICS_PRESETS['shake_strong']);
    expect(rt.isShaking()).toBe(true);
    expect(rt.getState().currentBehavior).toBe(PetBehavior.DIZZY);

    // Simulate shake duration (~3s = 180 frames)
    for (let i = 0; i < 180; i++) rt.update(16.67);
    expect(rt.isShaking()).toBe(false);

    // After shake: mood should have dropped significantly
    const moodAfterShake = rt.getState().stats.mood;
    expect(moodAfterShake).toBeLessThan(45);

    // Should be in DIZZY recovery (not IDLE)
    expect(rt.getState().currentBehavior).toBe(PetBehavior.DIZZY);

    // Simulate recovery period — track behavior changes
    let sawAngry = false;
    let sawIdleAfterAngry = false;
    let prevBehavior = rt.getState().currentBehavior;
    for (let i = 0; i < 200; i++) {
      rt.update(16.67);
      const cur = rt.getState().currentBehavior;
      if (cur !== prevBehavior) {
        if (cur === PetBehavior.ANGRY) sawAngry = true;
        if (cur === PetBehavior.IDLE && sawAngry) sawIdleAfterAngry = true;
        prevBehavior = cur;
      }
    }

    // Should have transitioned to ANGRY at some point
    expect(sawAngry).toBe(true);
    // Should have returned to IDLE after ANGRY duration
    expect(sawIdleAfterAngry).toBe(true);
  });

  it('shake_soft does not trigger ANGRY (mood stays above threshold)', () => {
    const rt = new PetRuntime();
    rt.initialize();

    rt.triggerShakePhysics(ACTION_PHYSICS_PRESETS['shake_soft']);
    for (let i = 0; i < 120; i++) rt.update(16.67); // shake duration ~1s + settle
    expect(rt.isShaking()).toBe(false);

    const moodAfterShake = rt.getState().stats.mood;
    // shake_soft is short (1s) and mode=HAPPY, mood should not drop much
    expect(moodAfterShake).toBeGreaterThan(45);

    // Track behavior — should NOT see ANGRY
    let sawAngry = false;
    for (let i = 0; i < 200; i++) {
      rt.update(16.67);
      if (rt.getState().currentBehavior === PetBehavior.ANGRY) sawAngry = true;
    }
    expect(sawAngry).toBe(false);
  });
});
