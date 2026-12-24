import { describe, it, expect } from 'vitest';
import { PetRuntime } from '../src/runtime/PetRuntime';
import { InteractionType, PetBehavior } from '@pocket-pet/shared';

function feed(rt: PetRuntime): void {
  rt.handleInteraction({ type: InteractionType.FEED });
}
function advance(rt: PetRuntime, frames: number, dt = 16.67): void {
  for (let i = 0; i < frames; i++) rt.update(dt);
}

describe('Stage 4 — food drop, chase and eat loop', () => {
  it('Feed spawns a real physics food entity affected by gravity', () => {
    const rt = new PetRuntime();
    rt.initialize();
    feed(rt);
    const foods = rt.getFoods();
    expect(foods.length).toBe(1);
    const obj = rt.physicsWorldInstance.getObject(foods[0].id);
    expect(obj).toBeDefined();
    expect(obj!.type).toBe('food');
    expect(obj!.gravityScale).toBe(1);
  });

  it('food falls under gravity after spawn', () => {
    const rt = new PetRuntime();
    rt.initialize();
    feed(rt);
    const id = rt.getFoods()[0].id;
    const y0 = rt.physicsWorldInstance.getObject(id)!.position.y;
    // food is high in the air; 10 frames (~0.17s) it is still falling, cannot be eaten yet
    advance(rt, 10);
    const obj = rt.physicsWorldInstance.getObject(id);
    expect(obj).toBeDefined();
    expect(obj!.position.y).toBeGreaterThan(y0);
  });

  it('Feed does NOT directly increase satiety (only a real eating event does)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const before = rt.getState().stats.satiety;
    feed(rt);
    expect(rt.getState().stats.satiety).toBe(before);
  });

  it('pet discovers, chases, eats the food, removes it, and satiety jumps on the eat event', () => {
    const rt = new PetRuntime();
    rt.initialize();
    feed(rt);
    expect(rt.getFoods().length).toBe(1);
    const feedId = rt.getFoods()[0].id;

    let prevSat = rt.getState().stats.satiety;
    let ateAt = -1;
    for (let i = 0; i < 900; i++) {
      rt.update(16.67);
      const cur = rt.getState().stats.satiety;
      if (rt.getFoods().length === 0) {
        // eaten this frame: satiety rose by the nutrition value (minus negligible decay)
        expect(cur).toBeGreaterThan(prevSat + 5);
        ateAt = i;
        break;
      }
      prevSat = cur;
    }
    expect(ateAt).toBeGreaterThanOrEqual(0); // it really ate
    expect(rt.getFoods().length).toBe(0); // removed from scene
    expect(rt.physicsWorldInstance.getObject(feedId)).toBeUndefined(); // removed from physics world
  });

  it('selects the (single) food as target and clears the target after eating', () => {
    const rt = new PetRuntime();
    rt.initialize();
    feed(rt);
    const id = rt.getFoods()[0].id;
    rt.update(16.67);
    expect(rt.getFoodTargetId()).toBe(id);
    advance(rt, 900);
    expect(rt.getFoods().length).toBe(0);
    expect(rt.getFoodTargetId()).toBeNull();
  });

  it('multiple foods: target stays stable (no thrash) and the pet ultimately eats them all', () => {
    const rt = new PetRuntime();
    rt.initialize();
    feed(rt);
    feed(rt);
    expect(rt.getFoods().length).toBe(2);

    rt.update(16.67);
    let last = rt.getFoodTargetId();
    expect(last).not.toBeNull();
    let switches = 0;
    for (let i = 0; i < 40; i++) {
      rt.update(16.67);
      const t = rt.getFoodTargetId();
      if (t && last && t !== last) switches++;
      last = t;
    }
    // hysteresis keeps the target from ping-ponging every frame
    expect(switches).toBeLessThanOrEqual(2);

    advance(rt, 1500); // let it finish eating both
    expect(rt.getFoods().length).toBe(0);
  });

  it('food count is capped so it cannot accumulate without bound', () => {
    const rt = new PetRuntime();
    rt.initialize();
    for (let i = 0; i < 25; i++) feed(rt);
    expect(rt.getFoods().length).toBeGreaterThan(0);
    expect(rt.getFoods().length).toBeLessThanOrEqual(8);
  });

  it('after all food is eaten the pet leaves CHASE_FOOD (returns to autonomous behaviour)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    feed(rt);
    advance(rt, 900); // eat it
    advance(rt, 150); // let EAT finish and settle
    expect(rt.getFoods().length).toBe(0);
    expect(rt.behaviorSystemInstance.getCurrentBehavior()).not.toBe(PetBehavior.CHASE_FOOD);
  });
});
