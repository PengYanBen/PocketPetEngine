import { describe, it, expect } from 'vitest';
import { PetRuntime } from '../src/runtime/PetRuntime.js';
import { PetBehavior, CANVAS_LOGICAL_SIZE } from '@pocket-pet/shared';

describe('PetRuntime', () => {
  it('initialize sets up default state', () => {
    const runtime = new PetRuntime();
    runtime.initialize();
    const state = runtime.getState();
    expect(state.currentBehavior).toBe(PetBehavior.IDLE);
    expect(state.position.x).toBe(CANVAS_LOGICAL_SIZE.width / 2);
    expect(state.position.y).toBe(CANVAS_LOGICAL_SIZE.height / 2);
    expect(state.stats.satiety).toBe(70);
    expect(state.stats.energy).toBe(80);
    expect(state.currentAnimation).toBe('idle');
  });

  it('update decays stats over time', () => {
    const runtime = new PetRuntime();
    runtime.initialize();
    runtime.update(10000); // 10 seconds
    const state = runtime.getState();
    expect(state.stats.satiety).toBeLessThan(70);
    expect(state.stats.energy).toBeLessThan(80);
  });

  it('dispose clears resources', () => {
    const runtime = new PetRuntime();
    runtime.initialize();
    runtime.dispose();
    // After dispose, update should be a no-op
    runtime.update(1000);
    // No throw means success
  });

  it('getState returns snapshot not internal reference', () => {
    const runtime = new PetRuntime();
    runtime.initialize();
    const state1 = runtime.getState();
    const state2 = runtime.getState();
    expect(state1).not.toBe(state2);
    expect(state1.stats).not.toBe(state2.stats);
    expect(state1.stats.satiety).toBe(state2.stats.satiety);
  });

  it('handleGesture emits event on bus', () => {
    const runtime = new PetRuntime();
    runtime.initialize();
    let received = false;
    runtime.eventBusInstance.on('gesture', () => { received = true; });
    runtime.handleGesture({
      id: 'test', gesture: 'SHAKE_LIGHT' as never,
      intensity: 0.5, confidence: 0.8,
      timestamp: 1000, durationMs: 200,
    });
    expect(received).toBe(true);
  });

  it('save returns resolved promise', async () => {
    const runtime = new PetRuntime();
    runtime.initialize();
    await expect(runtime.save()).resolves.toBeUndefined();
  });
});
