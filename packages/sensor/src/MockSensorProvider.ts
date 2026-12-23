import { SensorFrameSchema } from '@pocket-pet/schema';
import type { SensorFrame } from '@pocket-pet/shared';
import { SENSOR_FRAME_INTERVAL_MS } from '@pocket-pet/shared';
import type { SensorInputProvider } from './SensorInputProvider.js';

export class MockSensorProvider implements SensorInputProvider {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private callbacks = new Set<(frame: SensorFrame) => void>();
  private running = false;

  start(): void {
    if (this.running) return;
    this.running = true;
    this.intervalId = setInterval(() => {
      this.emitFrame();
    }, SENSOR_FRAME_INTERVAL_MS);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  onFrame(callback: (frame: SensorFrame) => void): () => void {
    this.callbacks.add(callback);
    return () => {
      this.callbacks.delete(callback);
    };
  }

  private emitFrame(): void {
    const frame: SensorFrame = {
      timestamp: performance.now(),
      accelerationX: 0,
      accelerationY: 0,
      accelerationZ: 1, // gravity at rest
      gyroscopeX: 0,
      gyroscopeY: 0,
      gyroscopeZ: 0,
      roll: 0,
      pitch: 0,
    };

    // Validate frame before emitting
    const result = SensorFrameSchema.safeParse(frame);
    if (!result.success) {
      console.error('MockSensorProvider: invalid frame', result.error);
      return;
    }

    for (const cb of this.callbacks) {
      cb(frame);
    }
  }
}
