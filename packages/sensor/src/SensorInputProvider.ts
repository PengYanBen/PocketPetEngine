import type { SensorFrame } from '@pocket-pet/shared';

export interface SensorInputProvider {
  start(): void;
  stop(): void;
  onFrame(callback: (frame: SensorFrame) => void): () => void;
}
