import { z } from 'zod';

export const PetPersonalitySchema = z.object({
  courage: z.number().min(0).max(1),
  activity: z.number().min(0).max(1),
  curiosity: z.number().min(0).max(1),
  sensitivity: z.number().min(0).max(1),
  attachment: z.number().min(0).max(1),
});

export type PetPersonality = z.infer<typeof PetPersonalitySchema>;
