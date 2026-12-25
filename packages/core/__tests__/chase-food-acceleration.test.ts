import { describe, it, expect, beforeEach } from 'vitest';
import { BehaviorSystem } from '../src/behavior/BehaviorSystem';
import { PetBehavior } from '@pocket-pet/shared';
import type { BehaviorContext } from '../src/behavior/BehaviorSystem';
import { DEFAULT_STATS, DEFAULT_PERSONALITY } from '@pocket-pet/shared';
import type { ContactSurfaceInfo } from '@pocket-pet/shared';

const FLOOR_CSI: ContactSurfaceInfo = {
  isContacting: true,
  contactSide: 'bottom',
  contactNormal: { x: 0, y: -1 },
  movementTangent: { x: 1, y: 0 },
  gravityPressesToSurface: true,
  isStableSupport: true,
  alongGroundAxis: 'x',
  awayAxis: 'y',
  awaySign: -1,
};

const RIGHT_WALL_CSI: ContactSurfaceInfo = {
  isContacting: true,
  contactSide: 'right',
  contactNormal: { x: -1, y: 0 },
  movementTangent: { x: 0, y: 1 },
  gravityPressesToSurface: true,
  isStableSupport: true,
  alongGroundAxis: 'y',
  awayAxis: 'x',
  awaySign: -1,
};

function makeContext(overrides: Partial<BehaviorContext> = {}): BehaviorContext {
  return {
    stats: { ...DEFAULT_STATS },
    personality: { ...DEFAULT_PERSONALITY },
    position: { x: 120, y: 120 },
    velocity: { x: 0, y: 0 },
    deltaTime: 16.67,
    gravityDirection: { x: 0, y: 1 },
    isGrounded: true,
    contactSurface: FLOOR_CSI,
    ...overrides,
  };
}

describe('CHASE_FOOD gradual acceleration/deceleration', () => {
  let system: BehaviorSystem;

  beforeEach(() => {
    system = new BehaviorSystem();
    system.initialize();
  });

  it('CHASE_FOOD accelerates gradually toward target speed (not instant)', () => {
    const ctx = makeContext({
      position: { x: 30, y: 206 },
      velocity: { x: 0, y: 0 },
      foodTarget: { x: 200, y: 206 },
      contactSurface: FLOOR_CSI,
    });
    system.triggerBehavior(PetBehavior.CHASE_FOOD, ctx);

    // After 1 frame, velocity.x should be > 0 but < CHASE_SPEED (90)
    system.update(16.67, ctx);
    expect(ctx.velocity.x).toBeGreaterThan(0);
    expect(ctx.velocity.x).toBeLessThan(90);

    // After more frames, velocity.x should approach CHASE_SPEED
    for (let i = 0; i < 30; i++) {
      system.update(16.67, ctx);
    }
    // Should be close to CHASE_SPEED (90) but may have started slowing if close to target
    expect(ctx.velocity.x).toBeGreaterThan(20);
  });

  it('CHASE_FOOD decelerates gradually when approaching food (not instant stop)', () => {
    const ctx = makeContext({
      position: { x: 180, y: 206 },
      velocity: { x: 80, y: 0 }, // already moving fast toward food at x=200
      foodTarget: { x: 200, y: 206 },
      contactSurface: FLOOR_CSI,
    });
    system.triggerBehavior(PetBehavior.CHASE_FOOD, ctx);

    // Distance is 20px — within CHASE_SLOW_RADIUS (28) but > CHASE_STOP_RADIUS (12)
    // targetSpeed should be reduced, but velocity should decelerate gradually
    system.update(16.67, ctx);
    // Velocity should still be positive (not instantly zero)
    expect(ctx.velocity.x).toBeGreaterThan(0);
  });

  it('CHASE_FOOD exit does not zero tangent velocity (physics friction settles)', () => {
    const ctx = makeContext({
      position: { x: 180, y: 206 },
      velocity: { x: 70, y: 0 },
      foodTarget: { x: 200, y: 206 },
      contactSurface: FLOOR_CSI,
    });
    system.triggerBehavior(PetBehavior.CHASE_FOOD, ctx);
    // Run a few frames to build up speed
    for (let i = 0; i < 5; i++) {
      system.update(16.67, ctx);
    }
    const tangentVelocityBeforeExit = ctx.velocity.x;
    expect(Math.abs(tangentVelocityBeforeExit)).toBeGreaterThan(5);

    // Transition to IDLE (triggers CHASE_FOOD exit handler)
    system.triggerBehavior(PetBehavior.IDLE, ctx);

    // After exit, tangent velocity should NOT be zeroed (physics friction will settle it)
    // The exit handler is now `() => {}` so velocity.x should be unchanged
    expect(ctx.velocity.x).toBe(tangentVelocityBeforeExit);
  });

  it('CHASE_FOOD exit preserves normal-axis velocity', () => {
    const ctx = makeContext({
      position: { x: 180, y: 206 },
      velocity: { x: 50, y: -20 }, // x = tangent, y = normal (away from floor)
      foodTarget: { x: 200, y: 206 },
      contactSurface: FLOOR_CSI,
    });
    system.triggerBehavior(PetBehavior.CHASE_FOOD, ctx);
    system.update(16.67, ctx);
    // Exit to IDLE
    system.triggerBehavior(PetBehavior.IDLE, ctx);
    // Normal axis (y) should be preserved
    expect(ctx.velocity.y).toBe(-20);
  });

  it('CHASE_FOOD on right wall: accelerates along y-axis (tangent)', () => {
    const ctx = makeContext({
      position: { x: 214, y: 30 },
      velocity: { x: 0, y: 0 },
      foodTarget: { x: 214, y: 200 },
      gravityDirection: { x: 1, y: 0 },
      contactSurface: RIGHT_WALL_CSI,
    });
    system.triggerBehavior(PetBehavior.CHASE_FOOD, ctx);

    // After 1 frame, velocity.y should be > 0 (moving toward target along wall)
    system.update(16.67, ctx);
    expect(ctx.velocity.y).toBeGreaterThan(0);
    expect(ctx.velocity.y).toBeLessThan(90);

    // x should not be directly set by CHASE_FOOD (it's the normal axis)
    // The behavior only drives the tangent axis (y for right wall)
  });

  it('CHASE_FOOD with no food target → transitions to IDLE', () => {
    const ctx = makeContext({
      foodTarget: null,
      contactSurface: FLOOR_CSI,
    });
    system.triggerBehavior(PetBehavior.CHASE_FOOD, ctx);
    system.update(16.67, ctx);
    expect(system.getCurrentBehavior()).toBe(PetBehavior.IDLE);
  });

  it('CHASE_FOOD within stop radius → targetSpeed=0, velocity decelerates gradually', () => {
    const ctx = makeContext({
      position: { x: 195, y: 206 },
      velocity: { x: 40, y: 0 },
      foodTarget: { x: 200, y: 206 }, // 5px away < CHASE_STOP_RADIUS (12)
      contactSurface: FLOOR_CSI,
    });
    system.triggerBehavior(PetBehavior.CHASE_FOOD, ctx);
    // Within stop radius → targetSpeed = 0, approachVelocity decelerates
    system.update(16.67, ctx);
    // Velocity should be decreasing but not instantly zero
    expect(ctx.velocity.x).toBeLessThan(40);
    expect(ctx.velocity.x).toBeGreaterThan(0);
    // After enough frames, should approach 0
    for (let i = 0; i < 60; i++) {
      system.update(16.67, ctx);
    }
    expect(Math.abs(ctx.velocity.x)).toBeLessThan(2);
  });
});
