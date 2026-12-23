import type { Vector2, PetStats, PetPersonality, PetBehavior } from '@pocket-pet/shared';

export interface PetState {
  position: Vector2;
  velocity: Vector2;
  currentAnimation: string;
  currentBehavior: PetBehavior;
  stats: PetStats;
  personality: PetPersonality;
  lastUpdateTime: number;
}
