import { describe, it, expect } from 'vitest';
import { PetRuntime } from '../src/runtime/PetRuntime';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import { PetBehavior } from '@pocket-pet/shared';
import type { PhysicsObject } from '@pocket-pet/shared';

/** Advance the runtime by n fixed 60fps frames. */
function advance(runtime: PetRuntime, frames: number, dt = 16.67): void {
  for (let i = 0; i < frames; i++) {
    runtime.update(dt);
  }
}

describe('Stage 1 — real movement (behavior velocity must reach physics)', () => {
  it('velocity set by a behavior is written to the physics body (root-cause fix)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.triggerBehavior(PetBehavior.WALK);

    // The pet physics object must carry the WALK velocity — previously the
    // behavior mutated a copy and the physics body stayed at 0.
    const petObj = rt.physicsWorldInstance.getObject('pet');
    expect(petObj).toBeDefined();
    expect(Math.abs(petObj!.velocity.x)).toBeGreaterThan(0);
    expect(rt.getState().currentBehavior).toBe(PetBehavior.WALK);
  });

  it('WALK actually changes the X coordinate across frames (not just the FSM state)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const startX = rt.getState().position.x;

    rt.triggerBehavior(PetBehavior.WALK);
    expect(rt.getState().currentBehavior).toBe(PetBehavior.WALK);

    advance(rt, 30); // ~0.5s
    const endX = rt.getState().position.x;

    expect(Math.abs(endX - startX)).toBeGreaterThan(5);
  });

  it('WALK moves in the same direction as its reported velocity (direction correctness)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.triggerBehavior(PetBehavior.WALK);

    const vx = rt.getState().velocity.x;
    expect(vx).not.toBe(0);
    const startX = rt.getState().position.x;

    advance(rt, 20);
    const dx = rt.getState().position.x - startX;

    // Displacement sign must match velocity sign; magnitude must be non-zero.
    expect(Math.sign(dx)).toBe(Math.sign(vx));
    expect(Math.abs(dx)).toBeGreaterThan(0);
  });

  it('RUN covers clearly more ground than WALK over the same number of frames', () => {
    const walkRt = new PetRuntime();
    walkRt.initialize();
    const walkStart = walkRt.getState().position.x;
    walkRt.triggerBehavior(PetBehavior.WALK);
    advance(walkRt, 30);
    const walkDx = Math.abs(walkRt.getState().position.x - walkStart);

    const runRt = new PetRuntime();
    runRt.initialize();
    const runStart = runRt.getState().position.x;
    runRt.triggerBehavior(PetBehavior.RUN);
    advance(runRt, 30);
    const runDx = Math.abs(runRt.getState().position.x - runStart);

    expect(runDx).toBeGreaterThan(walkDx);
  });

  it('physics integrates velocity in the correct left/right direction', () => {
    const world = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 0 });

    const base: PhysicsObject = {
      id: 'right',
      position: { x: 120, y: 100 },
      velocity: { x: 50, y: 0 },
      acceleration: { x: 0, y: 0 },
      mass: 1,
      gravityScale: 0,
      friction: 0,
      restitution: 0,
      collisionRadius: 5,
      type: 'pet',
    };
    const right = { ...base, position: { x: 120, y: 100 }, velocity: { x: 50, y: 0 } };
    world.addObject(right);
    world.update(16.67);
    expect(right.position.x).toBeGreaterThan(120);

    const left = { ...base, id: 'left', position: { x: 120, y: 100 }, velocity: { x: -50, y: 0 } };
    world.addObject(left);
    world.update(16.67);
    expect(left.position.x).toBeLessThan(120);
  });
});
