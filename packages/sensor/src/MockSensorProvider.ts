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

  // Sequence playback state
  private sequenceQueue: SensorFrame[] = [];
  private sequenceType: 'hold' | 'transient' = 'transient';
  private sequenceStartTime = 0;
  private sequenceTimers: ReturnType<typeof setTimeout>[] = [];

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
    this.cancelSequence();
  }

  onFrame(callback: (frame: SensorFrame) => void): () => void {
    this.callbacks.add(callback);
    return () => {
      this.callbacks.delete(callback);
    };
  }

  setSensorFrame(frame: Partial<SensorFrame>): void {
    // Cancel any active sequence — manual override takes priority
    this.cancelSequence();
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
    this.cancelSequence();
    this.currentFrame = { ...REST_FRAME, timestamp: performance.now() };
  }

  injectSequence(frames: SensorFrame[], type: 'hold' | 'transient' = 'transient'): void {
    // Cancel any active sequence before starting a new one
    this.cancelSequence();

    this.sequenceQueue = [...frames];
    this.sequenceType = type;
    this.sequenceStartTime = performance.now();

    // Schedule each frame by its relative timestamp
    for (let i = 0; i < frames.length; i++) {
      const frame = frames[i];
      const delay = frame.timestamp; // relative ms from sequence start
      const timer = setTimeout(() => {
        this.emitSequenceFrame(frame);
      }, delay);
      this.sequenceTimers.push(timer);
    }

    // For transient sequences, schedule a restoration to REST_FRAME after the last frame
    if (type === 'transient') {
      const lastFrame = frames[frames.length - 1];
      const restoreDelay = lastFrame.timestamp + SENSOR_FRAME_INTERVAL_MS;
      const restoreTimer = setTimeout(() => {
        // Restore to rest state — transient actions must not leave residual values
        this.currentFrame = { ...REST_FRAME, timestamp: performance.now() };
        this.sequenceQueue = [];
      }, restoreDelay);
      this.sequenceTimers.push(restoreTimer);
    } else {
      // For hold sequences, schedule setting currentFrame to the last frame's values
      // so that after the sequence completes, the held posture persists
      const lastFrame = frames[frames.length - 1];
      const holdDelay = lastFrame.timestamp + SENSOR_FRAME_INTERVAL_MS;
      const holdTimer = setTimeout(() => {
        this.currentFrame = { ...lastFrame, timestamp: performance.now() };
        this.sequenceQueue = [];
      }, holdDelay);
      this.sequenceTimers.push(holdTimer);
    }
  }

  cancelSequence(): void {
    for (const timer of this.sequenceTimers) {
      clearTimeout(timer);
    }
    this.sequenceTimers = [];
    this.sequenceQueue = [];
  }

  private emitSequenceFrame(frame: SensorFrame): void {
    // Update currentFrame so that manual adjustments continue from sequence end
    this.currentFrame = { ...frame, timestamp: performance.now() };

    // Validate frame before emitting
    const result = SensorFrameSchema.safeParse(this.currentFrame);
    if (!result.success) {
      console.error('MockSensorProvider: invalid frame', result.error);
      return;
    }

    for (const cb of this.callbacks) {
      cb(this.currentFrame);
    }
  }

  private emitFrame(): void {
    // If a sequence is actively playing, frames are emitted via emitSequenceFrame
    if (this.sequenceQueue.length > 0) {
      return;
    }

    // Use current manual frame
    const frame: SensorFrame = { ...this.currentFrame, timestamp: performance.now() };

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
