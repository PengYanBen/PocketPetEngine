import { z } from 'zod';

export const SensorFrameSchema = z.object({
  timestamp: z.number().positive(),
  accelerationX: z.number().min(-16).max(16),
  accelerationY: z.number().min(-16).max(16),
  accelerationZ: z.number().min(-16).max(16),
  gyroscopeX: z.number().min(-2000).max(2000),
  gyroscopeY: z.number().min(-2000).max(2000),
  gyroscopeZ: z.number().min(-2000).max(2000),
  roll: z.number().min(-180).max(180),
  pitch: z.number().min(-180).max(180),
});

export type SensorFrame = z.infer<typeof SensorFrameSchema>;
