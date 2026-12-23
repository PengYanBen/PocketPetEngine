import { z } from 'zod';
import { STATS_MIN, STATS_MAX } from '@pocket-pet/shared';

export const PetStatsSchema = z.object({
  satiety: z.number().min(STATS_MIN).max(STATS_MAX),
  energy: z.number().min(STATS_MIN).max(STATS_MAX),
  mood: z.number().min(STATS_MIN).max(STATS_MAX),
  health: z.number().min(STATS_MIN).max(STATS_MAX),
  affection: z.number().min(STATS_MIN).max(STATS_MAX),
  trust: z.number().min(STATS_MIN).max(STATS_MAX),
  experience: z.number().min(0),
});

export type PetStats = z.infer<typeof PetStatsSchema>;
