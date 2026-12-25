import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BehaviorSystem } from '../src/behavior/BehaviorSystem';
import { PetBehavior } from '@pocket-pet/shared';
import type { BehaviorContext } from '../src/behavior/BehaviorSystem';
import { DEFAULT_STATS, DEFAULT_PERSONALITY } from '@pocket-pet/shared';

function makeContext(overrides: Partial<BehaviorContext> = {}): BehaviorContext {
  return {
    stats: { ...DEFAULT_STATS },
    personality: { ...DEFAULT_PERSONALITY },
    position: { x: 120, y: 120 },
    velocity: { x: 0, y: 0 },
    deltaTime: 16.67,
    gravityDirection: { x: 0, y: 1 }, // default: floor ground
    isGrounded: true,
    ...overrides,
  };
}

describe('BehaviorSystem', () => {
  let system: BehaviorSystem;

  beforeEach(() => {
    system = new BehaviorSystem();
    system.initialize();
  });

  it('starts in IDLE behavior', () => {
    expect(system.getCurrentBehavior()).toBe(PetBehavior.IDLE);
  });

  it('initialize resets to IDLE', () => {
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.WALK, ctx);
    system.initialize();
    expect(system.getCurrentBehavior()).toBe(PetBehavior.IDLE);
  });

  it('triggerBehavior transitions to new behavior', () => {
    const ctx = makeContext();
    expect(system.triggerBehavior(PetBehavior.WALK, ctx)).toBe(true);
    expect(system.getCurrentBehavior()).toBe(PetBehavior.WALK);
  });

  it('triggerBehavior returns false for unknown behavior', () => {
    const ctx = makeContext();
    expect(system.triggerBehavior('UNKNOWN' as PetBehavior, ctx)).toBe(false);
  });

  it('canTransitionTo returns false from SLEEP to WALK', () => {
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.SLEEP, ctx);
    expect(system.canTransitionTo(PetBehavior.WALK)).toBe(false);
  });

  it('canTransitionTo returns true from SLEEP to IDLE', () => {
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.SLEEP, ctx);
    expect(system.canTransitionTo(PetBehavior.IDLE)).toBe(true);
  });

  it('non-interruptible behavior blocks lower priority trigger', () => {
    const ctx = makeContext();
    // EAT is priority 5, non-interruptible
    system.triggerBehavior(PetBehavior.EAT, ctx);
    // IDLE is priority 1, can't interrupt EAT
    expect(system.triggerBehavior(PetBehavior.IDLE, ctx)).toBe(false);
    expect(system.getCurrentBehavior()).toBe(PetBehavior.EAT);
  });

  it('higher priority can interrupt interruptible behavior', () => {
    const ctx = makeContext();
    // IDLE is priority 1, interruptible
    system.triggerBehavior(PetBehavior.WALK, ctx); // priority 2
    // RUN is priority 3, can interrupt WALK
    expect(system.triggerBehavior(PetBehavior.RUN, ctx)).toBe(true);
    expect(system.getCurrentBehavior()).toBe(PetBehavior.RUN);
  });

  it('behavior change callback fires on transition', () => {
    const callback = vi.fn();
    system.onBehaviorChange(callback);
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.WALK, ctx);
    expect(callback).toHaveBeenCalledWith(PetBehavior.WALK, PetBehavior.IDLE);
  });

  it('onBehaviorChange returns unsubscribe function', () => {
    const callback = vi.fn();
    const unsub = system.onBehaviorChange(callback);
    expect(typeof unsub).toBe('function');
    unsub();
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.WALK, ctx);
    expect(callback).not.toHaveBeenCalled();
  });

  it('WALK enter handler sets horizontal velocity', () => {
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.WALK, ctx);
    expect(Math.abs(ctx.velocity.x)).toBeGreaterThan(0);
    expect(ctx.velocity.y).toBe(0);
  });

  it('WALK exit preserves horizontal momentum (no hard reset) while vertical stays 0', () => {
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.WALK, ctx);
    expect(ctx.velocity.x).not.toBe(0);
    const momentum = ctx.velocity.x;
    // Transition to IDLE: horizontal momentum is KEPT (physics friction glides it to a
    // stop over time) instead of being zeroed instantly — this is the smooth-stop fix.
    system.triggerBehavior(PetBehavior.IDLE, ctx);
    expect(ctx.velocity.x).toBe(momentum);
    expect(ctx.velocity.y).toBe(0);
  });

  it('IDLE update decreases satiety and energy', () => {
    const ctx = makeContext();
    const initialSatiety = ctx.stats.satiety;
    system.update(1000, ctx);
    expect(ctx.stats.satiety).toBeLessThan(initialSatiety);
  });

  it('EAT update increases satiety', () => {
    const ctx = makeContext();
    ctx.stats.satiety = 30;
    system.triggerBehavior(PetBehavior.EAT, ctx);
    const initialSatiety = ctx.stats.satiety;
    system.update(1000, ctx);
    expect(ctx.stats.satiety).toBeGreaterThan(initialSatiety);
  });

  it('SLEEP update increases energy', () => {
    const ctx = makeContext();
    ctx.stats.energy = 20;
    system.triggerBehavior(PetBehavior.SLEEP, ctx);
    const initialEnergy = ctx.stats.energy;
    system.update(1000, ctx);
    expect(ctx.stats.energy).toBeGreaterThan(initialEnergy);
  });

  it('SLEEP transitions to IDLE when energy > 80', () => {
    const ctx = makeContext();
    ctx.stats.energy = 79;
    system.triggerBehavior(PetBehavior.SLEEP, ctx);
    system.update(1000, ctx); // energy increases
    // Should transition to IDLE once energy > 80
    expect(system.getCurrentBehavior()).toBe(PetBehavior.IDLE);
  });

  it('HAPPY update increases mood and affection', () => {
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.HAPPY, ctx);
    const initialMood = ctx.stats.mood;
    const initialAffection = ctx.stats.affection;
    system.update(1000, ctx);
    expect(ctx.stats.mood).toBeGreaterThan(initialMood);
    expect(ctx.stats.affection).toBeGreaterThan(initialAffection);
  });

  it('PETTED update increases affection and trust', () => {
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.PETTED, ctx);
    const initialAffection = ctx.stats.affection;
    const initialTrust = ctx.stats.trust;
    system.update(1000, ctx);
    expect(ctx.stats.affection).toBeGreaterThan(initialAffection);
    expect(ctx.stats.trust).toBeGreaterThan(initialTrust);
  });

  it('behavior with duration auto-transitions to nextBehavior', () => {
    const ctx = makeContext();
    // LOOK_AROUND has duration 3000ms, nextBehavior IDLE
    system.triggerBehavior(PetBehavior.LOOK_AROUND, ctx);
    expect(system.getCurrentBehavior()).toBe(PetBehavior.LOOK_AROUND);
    system.update(3000, ctx);
    expect(system.getCurrentBehavior()).toBe(PetBehavior.IDLE);
  });

  it('getBehaviorTimer returns elapsed time in current behavior', () => {
    const ctx = makeContext();
    // Use SLEEP to avoid IDLE's random LOOK_AROUND transition which resets timer
    ctx.stats.energy = 50;
    system.triggerBehavior(PetBehavior.SLEEP, ctx);
    system.update(500, ctx);
    expect(system.getBehaviorTimer()).toBeGreaterThanOrEqual(500);
  });

  it('getPreviousBehavior returns previous behavior', () => {
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.WALK, ctx);
    expect(system.getPreviousBehavior()).toBe(PetBehavior.IDLE);
  });

  it('reset returns to IDLE', () => {
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.RUN, ctx);
    system.reset();
    expect(system.getCurrentBehavior()).toBe(PetBehavior.IDLE);
    expect(system.getPreviousBehavior()).toBe(PetBehavior.IDLE);
  });

  it('SCARED enter handler sets jump-back velocity', () => {
    const ctx = makeContext();
    system.triggerBehavior(PetBehavior.SCARED, ctx);
    // Velocity should be set (non-zero in at least one axis)
    expect(ctx.velocity.x !== 0 || ctx.velocity.y !== 0).toBe(true);
  });

  it('stuck timer forces transition to IDLE after maxStuckTime', () => {
    const ctx = makeContext();
    // Simulate being stuck for 30+ seconds
    system.update(31000, ctx);
    expect(system.getCurrentBehavior()).toBe(PetBehavior.IDLE);
  });
});
