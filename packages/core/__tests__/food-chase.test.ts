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

  it('food spawns resting on the ground (a real "food on the ground", not dropped from the sky)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    feed(rt);
    const id = rt.getFoods()[0].id;
    const obj = rt.physicsWorldInstance.getObject(id)!;
    // floor is bounds.bottom (220); the food (radius 4) rests near it -> y ~ 216
    expect(obj.position.y).toBeGreaterThan(150);
  });

  it('Feed does NOT directly increase satiety (only a real eating event does)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const before = rt.getState().stats.satiety;
    feed(rt);
    expect(rt.getState().stats.satiety).toBe(before);
  });

  it('pet walks over, picks up the food, and satiety rises gradually while chewing (no instant jump)', () => {
    const rt = new PetRuntime();
    rt.initialize();
    feed(rt);
    expect(rt.getFoods().length).toBe(1);
    const feedId = rt.getFoods()[0].id;
    const satBefore = rt.getState().stats.satiety;

    // advance until the pet picks the food up (removed from the ground)
    let pickedUpAt = -1;
    for (let i = 0; i < 900; i++) {
      rt.update(16.67);
      if (rt.getFoods().length === 0) { pickedUpAt = i; break; }
    }
    expect(pickedUpAt).toBeGreaterThanOrEqual(0);
    expect(rt.physicsWorldInstance.getObject(feedId)).toBeUndefined();

    // at the pickup instant satiety has NOT jumped by the full nutrition yet (gradual chew)
    const satAtPickup = rt.getState().stats.satiety;
    expect(satAtPickup).toBeLessThan(satBefore + 5);

    // while chewing (over the next ~2.5s) satiety rises meaningfully
    for (let i = 0; i < 150; i++) rt.update(16.67);
    expect(rt.getState().stats.satiety).toBeGreaterThan(satAtPickup + 5);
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
