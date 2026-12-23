import { SensorFrameSchema } from '@pocket-pet/schema';
import type { SensorFrame } from '@pocket-pet/shared';
import { SENSOR_FRAME_INTERVAL_MS } from '@pocket-pet/shared';
import type { SensorInputProvider } from './SensorInputProvider';

const REST_FRAME: SensorFrame = {
  timestamp: 0,
  accelerationX: 0,
  accelerationY: 0,
  accelerationZ: 1, // gravity at rest
  gyroscopeX: 0,
  gyroscopeY: 0,
  gyroscopeZ: 0,
  roll: 0,
  pitch: 0,
};

export class MockSensorProvider implements SensorInputProvider {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private callbacks = new Set<(frame: SensorFrame) => void>();
  private running = false;
  private currentFrame: SensorFrame = { ...REST_FRAME };
  private sequenceQueue: SensorFrame[] = [];
  private sequenceIndex = 0;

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

  setSensorFrame(frame: Partial<SensorFrame>): void {
    this.currentFrame = {
      ...this.currentFrame,
      ...frame,
      timestamp: performance.now(),
    };
  }

  getSensorFrame(): SensorFrame {
    return { ...this.currentFrame };
  }

  resetToRest(): void {
    this.currentFrame = { ...REST_FRAME, timestamp: performance.now() };
    this.sequenceQueue = [];
    this.sequenceIndex = 0;
  }

  injectSequence(frames: SensorFrame[]): void {
    this.sequenceQueue = [...frames];
    this.sequenceIndex = 0;
  }

  private emitFrame(): void {
    let frame: SensorFrame;

    // If there's a queued sequence, emit from it
    if (this.sequenceQueue.length > 0 && this.sequenceIndex < this.sequenceQueue.length) {
      frame = { ...this.sequenceQueue[this.sequenceIndex], timestamp: performance.now() };
      this.sequenceIndex++;
      // Update currentFrame so manual adjustments continue from sequence end
      this.currentFrame = { ...frame };
    } else {
      // Use current manual frame
      frame = { ...this.currentFrame, timestamp: performance.now() };
      // Clear sequence if exhausted
      if (this.sequenceQueue.length > 0) {
        this.sequenceQueue = [];
        this.sequenceIndex = 0;
      }
    }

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
