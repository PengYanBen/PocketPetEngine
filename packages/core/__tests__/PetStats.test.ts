import { describe, it, expect } from 'vitest';
import { PetStats } from '../src/stats/PetStats.js';
import { DEFAULT_STATS } from '@pocket-pet/shared';

describe('PetStats', () => {
  it('initializes with default values', () => {
    const stats = new PetStats();
    expect(stats.satiety).toBe(DEFAULT_STATS.satiety);
    expect(stats.energy).toBe(DEFAULT_STATS.energy);
    expect(stats.mood).toBe(DEFAULT_STATS.mood);
    expect(stats.health).toBe(DEFAULT_STATS.health);
    expect(stats.affection).toBe(DEFAULT_STATS.affection);
    expect(stats.trust).toBe(DEFAULT_STATS.trust);
    expect(stats.experience).toBe(DEFAULT_STATS.experience);
  });

  it('accepts custom initial values', () => {
    const stats = new PetStats({ satiety: 50, energy: 30 });
    expect(stats.satiety).toBe(50);
    expect(stats.energy).toBe(30);
    expect(stats.mood).toBe(DEFAULT_STATS.mood);
  });

  it('clamp limits values to [0, 100]', () => {
    const stats = new PetStats({ satiety: 150, energy: -20 });
    expect(stats.satiety).toBe(100);
    expect(stats.energy).toBe(0);
  });

  it('decay reduces values over time', () => {
    const stats = new PetStats({ satiety: 80, energy: 80, mood: 80 });
    stats.decay(1, 2, 0.5, 10); // 10 seconds
    expect(stats.satiety).toBeCloseTo(70);
    expect(stats.energy).toBeCloseTo(60);
    expect(stats.mood).toBeCloseTo(75);
  });

  it('decay does not go below 0', () => {
    const stats = new PetStats({ satiety: 5, energy: 5, mood: 5 });
    stats.decay(1, 1, 1, 100);
    expect(stats.satiety).toBe(0);
    expect(stats.energy).toBe(0);
    expect(stats.mood).toBe(0);
  });

  it('isLowEnergy returns true when energy < 20', () => {
    const stats = new PetStats({ energy: 15 });
    expect(stats.isLowEnergy()).toBe(true);
  });

  it('isLowEnergy returns false when energy >= 20', () => {
    const stats = new PetStats({ energy: 25 });
    expect(stats.isLowEnergy()).toBe(false);
  });

  it('isFull returns true when satiety >= 95', () => {
    const stats = new PetStats({ satiety: 95 });
    expect(stats.isFull()).toBe(true);
  });

  it('isFull returns false when satiety < 95', () => {
    const stats = new PetStats({ satiety: 90 });
    expect(stats.isFull()).toBe(false);
  });

  it('toSnapshot returns independent copy', () => {
    const stats = new PetStats({ satiety: 50 });
    const snap = stats.toSnapshot();
    snap.satiety = 99;
    expect(stats.satiety).toBe(50);
  });
});
