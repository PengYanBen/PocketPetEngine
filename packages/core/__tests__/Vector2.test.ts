import { describe, it, expect } from 'vitest';
import { Vector2 } from '../src/physics/Vector2.js';

describe('Vector2', () => {
  it('add returns correct result', () => {
    const v1 = new Vector2(1, 2);
    const v2 = new Vector2(3, 4);
    const result = v1.add(v2);
    expect(result.x).toBe(4);
    expect(result.y).toBe(6);
  });

  it('sub returns correct result', () => {
    const v1 = new Vector2(5, 7);
    const v2 = new Vector2(2, 3);
    const result = v1.sub(v2);
    expect(result.x).toBe(3);
    expect(result.y).toBe(4);
  });

  it('mul returns correct result', () => {
    const v = new Vector2(2, 3);
    const result = v.mul(2);
    expect(result.x).toBe(4);
    expect(result.y).toBe(6);
  });

  it('normalize returns unit vector', () => {
    const v = new Vector2(3, 4);
    const result = v.normalize();
    expect(result.x).toBeCloseTo(0.6);
    expect(result.y).toBeCloseTo(0.8);
  });

  it('normalize zero vector does not produce NaN', () => {
    const v = new Vector2(0, 0);
    const result = v.normalize();
    expect(result.x).toBe(0);
    expect(result.y).toBe(0);
    expect(Number.isNaN(result.x)).toBe(false);
    expect(Number.isNaN(result.y)).toBe(false);
  });

  it('clamp limits values', () => {
    const v = new Vector2(150, -10);
    const min = new Vector2(0, 0);
    const max = new Vector2(100, 100);
    const result = v.clamp(min, max);
    expect(result.x).toBe(100);
    expect(result.y).toBe(0);
  });

  it('length returns correct magnitude', () => {
    const v = new Vector2(3, 4);
    expect(v.length()).toBe(5);
  });

  it('distanceTo returns correct distance', () => {
    const v1 = new Vector2(0, 0);
    const v2 = new Vector2(3, 4);
    expect(v1.distanceTo(v2)).toBe(5);
  });

  it('copy returns independent instance', () => {
    const v = new Vector2(1, 2);
    const copy = v.copy();
    copy.x = 99;
    expect(v.x).toBe(1);
  });

  it('set modifies in place', () => {
    const v = new Vector2(0, 0);
    v.set(5, 10);
    expect(v.x).toBe(5);
    expect(v.y).toBe(10);
  });
});
