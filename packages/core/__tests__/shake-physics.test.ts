import { describe, it, expect } from 'vitest';
import { PetRuntime } from '../src/runtime/PetRuntime';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import { PetBehavior } from '@pocket-pet/shared';
import type { PhysicsObject } from '@pocket-pet/shared';
import { ACTION_PHYSICS_PRESETS, buildShakeBursts } from '../src/physics/ActionPhysicsPresets';

const REST_Y = 240 - 20 - 14; // groundY - collisionRadius = 206
const HALF = 14;

function settle(rt: PetRuntime, frames = 160, dt = 16.67): void {
  for (let i = 0; i < frames; i++) rt.update(dt);
}

function makeObj(over: Partial<PhysicsObject> = {}): PhysicsObject {
  return {
    id: 'o', position: { x: 120, y: 120 }, velocity: { x: 0, y: 0 }, acceleration: { x: 0, y: 0 },
    mass: 1, gravityScale: 0, friction: 0, restitution: 0.8, collisionRadius: 10, type: 'pet', ...over,
  };
}

/** Run a world and report whether a velocity component flipped sign (a bounce happened). */
function bounceTest(startX: number, startY: number, vx: number, vy: number) {
  const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 0 });
  const o = makeObj({ position: { x: startX, y: startY }, velocity: { x: vx, y: vy } });
  w.addObject(o);
  let flipped = false;
  for (let i = 0; i < 60; i++) {
    const beforeVx = o.velocity.x, beforeVy = o.velocity.y;
    w.update(16.67);
    if (Math.sign(o.velocity.x) !== Math.sign(beforeVx) && beforeVx !== 0) flipped = true;
    if (Math.sign(o.velocity.y) !== Math.sign(beforeVy) && beforeVy !== 0) flipped = true;
  }
  return { o, flipped };
}

describe('PhysicsWorld — four-sided box bounce with normal restitution', () => {
  it('left wall reflects velocity', () => {
    const { o, flipped } = bounceTest(120, 120, -400, 0);
    expect(flipped).toBe(true);
    expect(o.position.x).toBeGreaterThanOrEqual(o.collisionRadius - 0.001);
  });
  it('right wall reflects velocity', () => {
    const { o, flipped } = bounceTest(120, 120, 400, 0);
    expect(flipped).toBe(true);
    expect(o.position.x).toBeLessThanOrEqual(240 - o.collisionRadius + 0.001);
  });
  it('top wall reflects velocity', () => {
    const { o, flipped } = bounceTest(120, 120, 0, -400);
    expect(flipped).toBe(true);
    expect(o.position.y).toBeGreaterThanOrEqual(o.collisionRadius - 0.001);
  });
  it('bottom/ground reflects velocity', () => {
    const { o, flipped } = bounceTest(120, 120, 0, 400);
    expect(flipped).toBe(true);
    expect(o.position.y).toBeLessThanOrEqual(220 - o.collisionRadius + 0.001);
  });
});

describe('Shake physics — "violent shake" becomes four-wall gravity bouncing', () => {
  it('turns the pet near-weightless with high restitution and a burst queue (from IDLE)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const pet = rt.physicsWorldInstance.getObject('pet')!;
    rt.triggerShakePhysics(ACTION_PHYSICS_PRESETS['shake_strong']);
    expect(rt.isShaking()).toBe(true);
    expect(pet.gravityScale).toBeLessThan(0.45);
    expect(pet.restitution).toBeGreaterThanOrEqual(0.72);
    expect(rt.getState().currentBehavior).toBe(PetBehavior.DIZZY);
  });

  it('behavior label becomes DIZZY even when shaken from WALK (FSM consistency)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.triggerBehavior(PetBehavior.WALK);
    expect(rt.getState().currentBehavior).toBe(PetBehavior.WALK);
    rt.triggerShakePhysics(ACTION_PHYSICS_PRESETS['shake_strong']);
    expect(rt.getState().currentBehavior).toBe(PetBehavior.DIZZY);
  });

  it('ricochets across the box (reaches top+bottom, wide horizontal span), stays bounded, then settles', () => {
    const rt = new PetRuntime();
    rt.initialize(); // fresh center (120,120)
    const pet = rt.physicsWorldInstance.getObject('pet')!;
    rt.triggerShakePhysics(ACTION_PHYSICS_PRESETS['shake_strong']);

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxSp = 0, nan = false;
    for (let i = 0; i < 220; i++) {
      rt.update(16.67);
      const p = pet;
      if (![p.position.x, p.position.y, p.velocity.x, p.velocity.y].every(Number.isFinite)) { nan = true; break; }
      minX = Math.min(minX, p.position.x); maxX = Math.max(maxX, p.position.x);
      minY = Math.min(minY, p.position.y); maxY = Math.max(maxY, p.position.y);
      maxSp = Math.max(maxSp, Math.hypot(p.velocity.x, p.velocity.y));
    }
    expect(nan).toBe(false);
    expect(minY).toBeLessThan(45);          // reached near top (top bound 26 + halfH 14 => min ~40)
    expect(maxY).toBeGreaterThan(196);      // reached near bottom
    expect(maxX - minX).toBeGreaterThan(120); // ricocheted across a wide horizontal span
    expect(minX).toBeGreaterThan(HALF - 2); // stayed inside the box
    expect(maxX).toBeLessThan(240 - HALF + 2);
    expect(minY).toBeGreaterThan(HALF - 2);
    expect(maxY).toBeLessThan(220 - HALF + 2);
    expect(maxSp).toBeLessThan(660);        // energy bounded (no explosion)

    for (let i = 0; i < 500; i++) rt.update(16.67); // let it settle
    expect(rt.isShaking()).toBe(false);
    expect(pet.gravityScale).toBe(1);
    expect(pet.restitution).toBe(0);
    expect(Math.abs(pet.position.y - REST_Y)).toBeLessThan(3);
    expect(Number.isFinite(rt.getState().angle ?? 0)).toBe(true);
  });

  it('every preset keeps energy bounded and does not produce NaN', () => {
    for (const id of Object.keys(ACTION_PHYSICS_PRESETS)) {
      const rt = new PetRuntime();
      rt.initialize();
      settle(rt, 120);
      const pet = rt.physicsWorldInstance.getObject('pet')!;
      expect(rt.applyActionPreset(id)).toBe(true);
      let maxSp = 0, ok = true;
      for (let i = 0; i < 700; i++) {
        rt.update(16.67);
        if (!Number.isFinite(pet.position.x) || !Number.isFinite(pet.position.y)) { ok = false; break; }
        maxSp = Math.max(maxSp, Math.hypot(pet.velocity.x, pet.velocity.y));
      }
      expect(ok, `preset ${id} produced NaN`).toBe(true);
      expect(maxSp, `preset ${id} exploded`).toBeLessThan(680);
    }
  });

  it('applyActionPreset returns false for unknown presets', () => {
    const rt = new PetRuntime();
    rt.initialize();
    expect(rt.applyActionPreset('does_not_exist')).toBe(false);
  });

  it('buildShakeBursts is deterministic with the requested burst count', () => {
    const cfg = ACTION_PHYSICS_PRESETS['shake_strong'];
    expect(buildShakeBursts(cfg)).toHaveLength(cfg.bursts);
    expect(buildShakeBursts(cfg)).toEqual(buildShakeBursts(cfg));
  });

  it('settles at 30 / 60 / 120 fps (frame-rate independent)', () => {
    for (const dt of [33.33, 16.67, 8.33]) {
      const rt = new PetRuntime();
      rt.initialize();
      const settleFrames = Math.ceil(2600 / dt);
      for (let i = 0; i < settleFrames; i++) rt.update(dt);
      const pet = rt.physicsWorldInstance.getObject('pet')!;
      rt.triggerShakePhysics(ACTION_PHYSICS_PRESETS['shake_strong']);
      const frames = Math.ceil(9000 / dt);
      let nan = false;
      for (let i = 0; i < frames; i++) { rt.update(dt); if (!Number.isFinite(pet.position.y)) nan = true; }
      expect(nan, `NaN at dt=${dt}`).toBe(false);
      expect(rt.isShaking(), `still shaking at dt=${dt}`).toBe(false);
      expect(Math.abs(pet.position.y - REST_Y), `not settled at dt=${dt}`).toBeLessThan(5);
    }
  });
});
