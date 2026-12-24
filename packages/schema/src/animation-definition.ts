import { z } from 'zod';

export const AnimationDefinitionSchema = z.object({
  id: z.string().min(1),
  frames: z.array(z.string()).min(1),
  fps: z.number().int().min(1).max(60),
  loop: z.boolean(),
  priority: z.number().int().min(0).max(10),
  interruptible: z.boolean(),
  nextAnimation: z.string().nullable(),
  anchorX: z.number().optional(),
  anchorY: z.number().optional(),
  source: z.enum(['AI_GENERATED', 'MOCK', 'PLACEHOLDER']).optional(),
});

export type AnimationDefinition = z.infer<typeof AnimationDefinitionSchema>;
