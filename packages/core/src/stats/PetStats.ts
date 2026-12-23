import { DEFAULT_STATS, STATS_MIN, STATS_MAX, LOW_ENERGY_THRESHOLD, FULL_SATIETY_THRESHOLD } from '@pocket-pet/shared';
import type { PetStats as IPetStats } from '@pocket-pet/shared';

export class PetStats implements IPetStats {
  satiety: number;
  energy: number;
  mood: number;
  health: number;
  affection: number;
  trust: number;
  experience: number;

  constructor(initial?: Partial<IPetStats>) {
    this.satiety = initial?.satiety ?? DEFAULT_STATS.satiety;
    this.energy = initial?.energy ?? DEFAULT_STATS.energy;
    this.mood = initial?.mood ?? DEFAULT_STATS.mood;
    this.health = initial?.health ?? DEFAULT_STATS.health;
    this.affection = initial?.affection ?? DEFAULT_STATS.affection;
    this.trust = initial?.trust ?? DEFAULT_STATS.trust;
    this.experience = initial?.experience ?? DEFAULT_STATS.experience;
    this.clamp();
  }

  clamp(): void {
    this.satiety = Math.max(STATS_MIN, Math.min(STATS_MAX, this.satiety));
    this.energy = Math.max(STATS_MIN, Math.min(STATS_MAX, this.energy));
    this.mood = Math.max(STATS_MIN, Math.min(STATS_MAX, this.mood));
    this.health = Math.max(STATS_MIN, Math.min(STATS_MAX, this.health));
    this.affection = Math.max(STATS_MIN, Math.min(STATS_MAX, this.affection));
    this.trust = Math.max(STATS_MIN, Math.min(STATS_MAX, this.trust));
    this.experience = Math.max(0, this.experience);
  }

  decay(satietyRate: number, energyRate: number, moodRate: number, deltaTime: number): void {
    this.satiety = Math.max(STATS_MIN, this.satiety - satietyRate * deltaTime);
    this.energy = Math.max(STATS_MIN, this.energy - energyRate * deltaTime);
    this.mood = Math.max(STATS_MIN, this.mood - moodRate * deltaTime);
  }

  isLowEnergy(): boolean {
    return this.energy < LOW_ENERGY_THRESHOLD;
  }

  isFull(): boolean {
    return this.satiety >= FULL_SATIETY_THRESHOLD;
  }

  toSnapshot(): IPetStats {
    return {
      satiety: this.satiety,
      energy: this.energy,
      mood: this.mood,
      health: this.health,
      affection: this.affection,
      trust: this.trust,
      experience: this.experience,
    };
  }
}
