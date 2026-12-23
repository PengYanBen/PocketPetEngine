import { z } from 'zod';

export const PetTemplateManifestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Must be semver format'),
  canvasSize: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  statsConfig: z.string(),
  personalityConfig: z.string(),
  behaviorsConfig: z.string(),
  sensorRulesConfig: z.string(),
  evolutionConfig: z.string(),
  animationsDir: z.string(),
});

export type PetTemplateManifest = z.infer<typeof PetTemplateManifestSchema>;
