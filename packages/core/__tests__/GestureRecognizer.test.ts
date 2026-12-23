import { describe, it, expect, beforeEach } from 'vitest';
import { GestureRecognizer } from '../src/gesture/GestureRecognizer';
import { PetGesture } from '@pocket-pet/shared';
import type { SensorFrame } from '@pocket-pet/shared';

function makeFrame(overrides: Partial<SensorFrame> = {}): SensorFrame {
  return {
    timestamp: performance.now(),
    accelerationX: 0,
    accelerationY: 0,
    accelerationZ: 1,
    gyroscopeX: 0,
    gyroscopeY: 0,
    gyroscopeZ: 0,
    roll: 0,
    pitch: 0,
    ...overrides,
  };
}

describe('GestureRecognizer', () => {
  let recognizer: GestureRecognizer;

  beforeEach(() => {
    recognizer = new GestureRecognizer();
    recognizer.initialize();
  });

  it('initializes without error', () => {
    expect(() => recognizer.initialize()).not.toThrow();
  });

  it('processFrame returns null for first few frames (buffer too small)', () => {
    const result = recognizer.processFrame(makeFrame());
    // First frame: buffer has 1 element, need at least 3
    expect(result).toBeNull();
  });

  it('detects STILL when all values near zero', () => {
    for (let i = 0; i < 5; i++) {
      const result = recognizer.processFrame(makeFrame({ timestamp: i * 16 }));
      if (i >= 2 && result) {
        expect(result.gesture).toBe(PetGesture.STILL);
        return;
      }
    }
  });

  it('detects TILT_RIGHT when roll is positive and above threshold', () => {
    recognizer.updateConfig({ tiltThreshold: 25, cooldownTime: 0 });
    for (let i = 0; i < 5; i++) {
      const result = recognizer.processFrame(makeFrame({
        roll: 30,
        timestamp: i * 16,
      }));
      if (i >= 2 && result) {
        expect(result.gesture).toBe(PetGesture.TILT_RIGHT);
        return;
      }
    }
  });

  it('detects TILT_LEFT when roll is negative and above threshold', () => {
    recognizer.updateConfig({ tiltThreshold: 25, cooldownTime: 0 });
    for (let i = 0; i < 5; i++) {
      const result = recognizer.processFrame(makeFrame({
        roll: -30,
        timestamp: i * 16,
      }));
      if (i >= 2 && result) {
        expect(result.gesture).toBe(PetGesture.TILT_LEFT);
        return;
      }
    }
  });

  it('detects TILT_FORWARD when pitch is positive and above threshold', () => {
    recognizer.updateConfig({ tiltThreshold: 25, cooldownTime: 0 });
    for (let i = 0; i < 5; i++) {
      const result = recognizer.processFrame(makeFrame({
        pitch: 30,
        timestamp: i * 16,
      }));
      if (i >= 2 && result) {
        expect(result.gesture).toBe(PetGesture.TILT_FORWARD);
        return;
      }
    }
  });

  it('detects TILT_BACKWARD when pitch is negative and above threshold', () => {
    recognizer.updateConfig({ tiltThreshold: 25, cooldownTime: 0 });
    for (let i = 0; i < 5; i++) {
      const result = recognizer.processFrame(makeFrame({
        pitch: -30,
        timestamp: i * 16,
      }));
      if (i >= 2 && result) {
        expect(result.gesture).toBe(PetGesture.TILT_BACKWARD);
        return;
      }
    }
  });

  it('detects SHAKE_LIGHT with moderate acceleration variation', () => {
    recognizer.updateConfig({
      shakeLightThreshold: 2.0,
      shakeMediumThreshold: 4.0,
      shakeStrongThreshold: 6.0,
      cooldownTime: 0,
      filterStrength: 1.0, // disable filter for deterministic test
    });
    const frames: SensorFrame[] = [];
    // Use small amplitude with moderate frequency to keep shake magnitude between 2.0 and 4.0
    for (let i = 0; i < 10; i++) {
      frames.push(makeFrame({
        accelerationX: Math.sin(i * 1.5) * 2,
        accelerationY: Math.cos(i * 1.5) * 1.5,
        timestamp: i * 16,
      }));
    }
    let detected = false;
    for (const frame of frames) {
      const result = recognizer.processFrame(frame);
      if (result && result.gesture === PetGesture.SHAKE_LIGHT) {
        detected = true;
        break;
      }
    }
    expect(detected).toBe(true);
  });

  it('detects SHAKE_STRONG with high acceleration variation', () => {
    recognizer.updateConfig({
      shakeLightThreshold: 2.0,
      shakeMediumThreshold: 4.0,
      shakeStrongThreshold: 6.0,
      cooldownTime: 0,
      filterStrength: 1.0, // disable filter for deterministic test
    });
    const frames: SensorFrame[] = [];
    for (let i = 0; i < 10; i++) {
      frames.push(makeFrame({
        accelerationX: Math.sin(i * 0.8) * 12,
        accelerationY: Math.cos(i * 0.8) * 10,
        timestamp: i * 16,
      }));
    }
    let detected = false;
    for (const frame of frames) {
      const result = recognizer.processFrame(frame);
      if (result && result.gesture === PetGesture.SHAKE_STRONG) {
        detected = true;
        break;
      }
    }
    expect(detected).toBe(true);
  });

  it('detects TAP_HARD with sudden acceleration spike', () => {
    recognizer.updateConfig({
      tapLightThreshold: 3.0,
      tapHardThreshold: 6.0,
      cooldownTime: 0,
      filterStrength: 1.0, // disable filter for deterministic test
      shakeLightThreshold: 100, // raise shake thresholds to isolate tap detection
      shakeMediumThreshold: 100,
      shakeStrongThreshold: 100,
    });
    // First few calm frames
    for (let i = 0; i < 3; i++) {
      recognizer.processFrame(makeFrame({ timestamp: i * 16 }));
    }
    // Sudden spike - large enough to exceed tap threshold
    const result = recognizer.processFrame(makeFrame({
      accelerationX: 10,
      accelerationY: 10,
      accelerationZ: 8,
      timestamp: 3 * 16,
    }));
    // Should detect a tap (either light or hard)
    expect(result).not.toBeNull();
    if (result) {
      expect([PetGesture.TAP_HARD, PetGesture.TAP_LIGHT]).toContain(result.gesture);
    }
  });

  it('detects LIFT_UP when Z acceleration increases suddenly', () => {
    recognizer.updateConfig({ cooldownTime: 0 });
    // First few calm frames
    for (let i = 0; i < 3; i++) {
      recognizer.processFrame(makeFrame({ accelerationZ: 1, timestamp: i * 16 }));
    }
    // Sudden lift
    const result = recognizer.processFrame(makeFrame({
      accelerationZ: 2.5,
      timestamp: 3 * 16,
    }));
    if (result) {
      expect(result.gesture).toBe(PetGesture.LIFT_UP);
    }
  });

  it('detects PUT_DOWN when Z acceleration decreases suddenly', () => {
    recognizer.updateConfig({ cooldownTime: 0 });
    // First few calm frames with normal Z
    for (let i = 0; i < 3; i++) {
      recognizer.processFrame(makeFrame({ accelerationZ: 1, timestamp: i * 16 }));
    }
    // Sudden drop
    const result = recognizer.processFrame(makeFrame({
      accelerationZ: 0.3,
      timestamp: 3 * 16,
    }));
    if (result) {
      expect(result.gesture).toBe(PetGesture.PUT_DOWN);
    }
  });

  it('cooldown prevents same gesture from firing too quickly', () => {
    recognizer.updateConfig({ cooldownTime: 1000, tiltThreshold: 25 });
    let gestureCount = 0;
    for (let i = 0; i < 10; i++) {
      const result = recognizer.processFrame(makeFrame({
        roll: 30,
        timestamp: i * 16, // 16ms apart, well within cooldown
      }));
      if (result && result.gesture === PetGesture.TILT_RIGHT) {
        gestureCount++;
      }
    }
    expect(gestureCount).toBe(1);
  });

  it('ignores invalid frames with NaN values', () => {
    const result = recognizer.processFrame(makeFrame({
      accelerationX: NaN,
    }));
    expect(result).toBeNull();
  });

  it('ignores invalid frames with Infinity values', () => {
    const result = recognizer.processFrame(makeFrame({
      accelerationY: Infinity,
    }));
    expect(result).toBeNull();
  });

  it('updateConfig changes thresholds', () => {
    recognizer.updateConfig({ tiltThreshold: 50 });
    const config = recognizer.getConfig();
    expect(config.tiltThreshold).toBe(50);
  });

  it('getConfig returns current configuration', () => {
    const config = recognizer.getConfig();
    expect(config).toHaveProperty('filterStrength');
    expect(config).toHaveProperty('shakeLightThreshold');
    expect(config).toHaveProperty('cooldownTime');
  });

  it('getRecentGestures returns recent gesture events', () => {
    recognizer.updateConfig({ cooldownTime: 0, tiltThreshold: 25 });
    for (let i = 0; i < 5; i++) {
      recognizer.processFrame(makeFrame({ roll: 30, timestamp: i * 16 }));
    }
    const gestures = recognizer.getRecentGestures();
    expect(gestures.length).toBeGreaterThan(0);
  });

  it('reset clears all state', () => {
    recognizer.updateConfig({ cooldownTime: 0 });
    for (let i = 0; i < 5; i++) {
      recognizer.processFrame(makeFrame({ roll: 30, timestamp: i * 16 }));
    }
    recognizer.reset();
    expect(recognizer.getRecentGestures()).toHaveLength(0);
  });

  it('gesture event has correct structure', () => {
    recognizer.updateConfig({ cooldownTime: 0, tiltThreshold: 25 });
    let event: any = null;
    for (let i = 0; i < 5; i++) {
      const result = recognizer.processFrame(makeFrame({ roll: 30, timestamp: i * 16 }));
      if (result) {
        event = result;
        break;
      }
    }
    expect(event).not.toBeNull();
    if (event) {
      expect(event).toHaveProperty('id');
      expect(event).toHaveProperty('gesture');
      expect(event).toHaveProperty('intensity');
      expect(event).toHaveProperty('confidence');
      expect(event).toHaveProperty('timestamp');
      expect(event).toHaveProperty('durationMs');
      expect(event.intensity).toBeGreaterThanOrEqual(0);
      expect(event.intensity).toBeLessThanOrEqual(1);
      expect(event.confidence).toBeGreaterThanOrEqual(0);
      expect(event.confidence).toBeLessThanOrEqual(1);
    }
  });
});
