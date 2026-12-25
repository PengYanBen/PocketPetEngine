import { describe, it, expect, beforeEach } from 'vitest';
import { BehaviorSystem } from '../src/behavior/BehaviorSystem';
import { PetBehavior } from '@pocket-pet/shared';
import type { BehaviorContext } from '../src/behavior/BehaviorSystem';
import { DEFAULT_STATS, DEFAULT_PERSONALITY } from '@pocket-pet/shared';
import type { ContactSurfaceInfo } from '@pocket-pet/shared';

function makeContext(overrides: Partial<BehaviorContext> = {}): BehaviorContext {
  return {
    stats: { ...DEFAULT_STATS, energy: 50 }, // low energy so SLEEP doesn't exit immediately
    personality: { ...DEFAULT_PERSONALITY },
    position: { x: 120, y: 120 },
    velocity: { x: 0, y: 0 },
    deltaTime: 16.67,
    gravityDirection: { x: 0, y: 1 },
    isGrounded: true,
    ...overrides,
  };
}

// ContactSurfaceInfo for floor (gravity down)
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

// ContactSurfaceInfo for right wall (gravity right)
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

// ContactSurfaceInfo for ceiling (gravity up)
const CEILING_CSI: ContactSurfaceInfo = {
  isContacting: true,
  contactSide: 'top',
  contactNormal: { x: 0, y: 1 },
  movementTangent: { x: 1, y: 0 },
  gravityPressesToSurface: true,
  isStableSupport: true,
  alongGroundAxis: 'x',
  awayAxis: 'y',
  awaySign: 1,
};

// ContactSurfaceInfo for left wall (gravity left)
const LEFT_WALL_CSI: ContactSurfaceInfo = {
  isContacting: true,
  contactSide: 'left',
  contactNormal: { x: 1, y: 0 },
  movementTangent: { x: 0, y: 1 },
  gravityPressesToSurface: true,
  isStableSupport: true,
  alongGroundAxis: 'y',
  awayAxis: 'x',
  awaySign: 1,
};

const STATIC_BEHAVIORS = [
  PetBehavior.LOOK_AROUND,
  PetBehavior.EAT,
  PetBehavior.SLEEP,
  PetBehavior.ANGRY,
  PetBehavior.HAPPY,
  PetBehavior.PETTED,
];

describe('Static behavior direction awareness — decelerateTangent', () => {
  let system: BehaviorSystem;

  beforeEach(() => {
    system = new BehaviorSystem();
    system.initialize();
  });

  // Test each static behavior on the floor (gravity down → tangent axis = x)
  for (const behavior of STATIC_BEHAVIORS) {
    it(`${behavior} on floor: velocity.x decelerates toward 0, velocity.y preserved`, () => {
      const ctx = makeContext({
        velocity: { x: 50, y: 30 },
        gravityDirection: { x: 0, y: 1 },
        contactSurface: FLOOR_CSI,
      });
      system.triggerBehavior(behavior, ctx);
      // Run several updates — x should decelerate, y should stay
      for (let i = 0; i < 30; i++) {
        system.update(16.67, ctx);
      }
      expect(Math.abs(ctx.velocity.x)).toBeLessThan(5);
      // y should not be cleared by the behavior (it was 30, physics owns y)
      // Note: the behavior only touches the tangent axis (x for floor)
      expect(ctx.velocity.y).toBe(30);
    });
  }

  // Test each static behavior on the right wall (gravity right → tangent axis = y)
  for (const behavior of STATIC_BEHAVIORS) {
    it(`${behavior} on right wall: velocity.y decelerates toward 0, velocity.x preserved`, () => {
      const ctx = makeContext({
        velocity: { x: 40, y: 60 },
        gravityDirection: { x: 1, y: 0 },
        contactSurface: RIGHT_WALL_CSI,
      });
      system.triggerBehavior(behavior, ctx);
      for (let i = 0; i < 30; i++) {
        system.update(16.67, ctx);
      }
      // On right wall, tangent axis is y → y decelerates
      expect(Math.abs(ctx.velocity.y)).toBeLessThan(5);
      // x should not be cleared by the behavior
      expect(ctx.velocity.x).toBe(40);
    });
  }

  it('LOOK_AROUND on ceiling: velocity.x decelerates, velocity.y preserved', () => {
    const ctx = makeContext({
      velocity: { x: 45, y: -20 },
      gravityDirection: { x: 0, y: -1 },
      contactSurface: CEILING_CSI,
    });
    system.triggerBehavior(PetBehavior.LOOK_AROUND, ctx);
    for (let i = 0; i < 30; i++) {
      system.update(16.67, ctx);
    }
    expect(Math.abs(ctx.velocity.x)).toBeLessThan(5);
    expect(ctx.velocity.y).toBe(-20);
  });

  it('EAT on left wall: velocity.y decelerates, velocity.x preserved', () => {
    const ctx = makeContext({
      velocity: { x: 35, y: 55 },
      gravityDirection: { x: -1, y: 0 },
      contactSurface: LEFT_WALL_CSI,
    });
    system.triggerBehavior(PetBehavior.EAT, ctx);
    for (let i = 0; i < 30; i++) {
      system.update(16.67, ctx);
    }
    expect(Math.abs(ctx.velocity.y)).toBeLessThan(5);
    expect(ctx.velocity.x).toBe(35);
  });

  it('SLEEP on floor with falling velocity.y: y is NOT cleared by behavior', () => {
    const ctx = makeContext({
      velocity: { x: 40, y: 80 },
      gravityDirection: { x: 0, y: 1 },
      contactSurface: FLOOR_CSI,
    });
    system.triggerBehavior(PetBehavior.SLEEP, ctx);
    for (let i = 0; i < 10; i++) {
      system.update(16.67, ctx);
    }
    // x should be decelerating
    expect(Math.abs(ctx.velocity.x)).toBeLessThan(40);
    // y should be untouched by the behavior
    expect(ctx.velocity.y).toBe(80);
  });

  it('PETTED on right wall with falling velocity.x: x is NOT cleared by behavior', () => {
    const ctx = makeContext({
      velocity: { x: -30, y: 50 },
      gravityDirection: { x: 1, y: 0 },
      contactSurface: RIGHT_WALL_CSI,
    });
    system.triggerBehavior(PetBehavior.PETTED, ctx);
    for (let i = 0; i < 10; i++) {
      system.update(16.67, ctx);
    }
    // y should be decelerating (tangent axis on right wall)
    expect(Math.abs(ctx.velocity.y)).toBeLessThan(50);
    // x should be untouched by the behavior
    expect(ctx.velocity.x).toBe(-30);
  });

  it('deceleration is gradual, not instant (velocity.x reduces over multiple frames)', () => {
    const ctx = makeContext({
      velocity: { x: 100, y: 0 },
      gravityDirection: { x: 0, y: 1 },
      contactSurface: FLOOR_CSI,
    });
    system.triggerBehavior(PetBehavior.SLEEP, ctx);
    // After 1 frame, velocity.x should have decreased but NOT be 0
    system.update(16.67, ctx);
    expect(ctx.velocity.x).toBeLessThan(100);
    expect(ctx.velocity.x).toBeGreaterThan(0);
    // After more frames, it should approach 0
    for (let i = 0; i < 100; i++) {
      system.update(16.67, ctx);
    }
    expect(Math.abs(ctx.velocity.x)).toBeLessThan(1);
  });

  it('fallback: without contactSurface, uses gravityDirection for axis resolution', () => {
    const ctx = makeContext({
      velocity: { x: 50, y: 0 },
      gravityDirection: { x: 0, y: 1 },
      // No contactSurface — should fall back to gravityDirection
    });
    system.triggerBehavior(PetBehavior.LOOK_AROUND, ctx);
    for (let i = 0; i < 30; i++) {
      system.update(16.67, ctx);
    }
    expect(Math.abs(ctx.velocity.x)).toBeLessThan(5);
  });
});
