import { z } from 'zod';
import { PetGesture } from '@pocket-pet/shared';

export const GestureEventSchema = z.object({
  id: z.string().min(1),
  gesture: z.nativeEnum(PetGesture),
  intensity: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
  timestamp: z.number().positive(),
  durationMs: z.number().positive(),
});

export type GestureEvent = z.infer<typeof GestureEventSchema>;
