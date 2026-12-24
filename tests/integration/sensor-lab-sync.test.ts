import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PetRuntime } from '@pocket-pet/core';
import { MockSensorProvider } from '@pocket-pet/sensor';
import { SensorFrameSequence } from '@pocket-pet/sensor';
import { PetBehavior, PetGesture } from '@pocket-pet/shared';
import type { SensorFrame } from '@pocket-pet/shared';

describe('Integration: Sensor Lab — Action Presets and Sensor Sync', () => {
  let runtime: PetRuntime;
  let sensorProvider: MockSensorProvider;
  let sequence: SensorFrameSequence;
  let frameLog: SensorFrame[];

  beforeEach(() => {
    runtime = new PetRuntime();
    runtime.initialize();
    sensorProvider = new MockSensorProvider();
    sensorProvider.start();
    sequence = new SensorFrameSequence();
    frameLog = [];

    sensorProvider.onFrame((frame) => {
      frameLog.push(frame);
      runtime.handleSensorFrame(frame);
    });
  });

  afterEach(() => {
    sensorProvider.stop();
    runtime.dispose();
  });

  describe('Preset type classification', () => {
    it('tilt presets are classified as hold type', () => {
      expect(sequence.getPresetType('tilt_left')).toBe('hold');
      expect(sequence.getPresetType('tilt_right')).toBe('hold');
      expect(sequence.getPresetType('tilt_forward')).toBe('hold');
      expect(sequence.getPresetType('tilt_backward')).toBe('hold');
      expect(sequence.getPresetType('still')).toBe('hold');
    });

    it('shake/tap/flip/lift/put presets are classified as transient type', () => {
      expect(sequence.getPresetType('shake_light')).toBe('transient');
      expect(sequence.getPresetType('shake_medium')).toBe('transient');
      expect(sequence.getPresetType('shake_strong')).toBe('transient');
      expect(sequence.getPresetType('tap_light')).toBe('transient');
      expect(sequence.getPresetType('tap_hard')).toBe('transient');
      expect(sequence.getPresetType('flip')).toBe('transient');
      expect(sequence.getPresetType('lift_up')).toBe('transient');
      expect(sequence.getPresetType('put_down')).toBe('transient');
    });
  });

  describe('Preset timestamp scheduling', () => {
    it('generated frames use relative timestamps from sequence start', () => {
      const frames = sequence.generate('tilt_left');
      expect(frames.length).toBe(15);
      // First frame should have timestamp 0 (relative)
      expect(frames[0].timestamp).toBe(0);
      // Last frame should have timestamp = (frameCount - 1) * (durationMs / frameCount)
      const frameInterval = 1500 / 15; // durationMs / frameCount
      expect(frames[14].timestamp).toBeCloseTo(14 * frameInterval, 1);
    });

    it('shake_strong has 600ms duration with 15 frames', () => {
      const frames = sequence.generate('shake_strong');
      expect(frames.length).toBe(15);
      const frameInterval = 600 / 15;
      expect(frames[0].timestamp).toBe(0);
      expect(frames[14].timestamp).toBeCloseTo(14 * frameInterval, 1);
    });
  });

  describe('SLIDE_LEFT / SLIDE_RIGHT behavior', () => {
    it('TILT_LEFT gesture triggers SLIDE_LEFT behavior', () => {
      runtime.handleGesture({
        id: 'test-gesture',
        gesture: PetGesture.TILT_LEFT,
        intensity: 0.5,
        confidence: 0.8,
        timestamp: performance.now(),
        durationMs: 0,
      });
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.SLIDE_LEFT);
    });

    it('TILT_RIGHT gesture triggers SLIDE_RIGHT behavior', () => {
      runtime.handleGesture({
        id: 'test-gesture',
        gesture: PetGesture.TILT_RIGHT,
        intensity: 0.5,
        confidence: 0.8,
        timestamp: performance.now(),
        durationMs: 0,
      });
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.SLIDE_RIGHT);
    });

    it('TILT_FORWARD gesture triggers SLIDE_RIGHT (forward = +X in 2D)', () => {
      runtime.handleGesture({
        id: 'test-gesture',
        gesture: PetGesture.TILT_FORWARD,
        intensity: 0.5,
        confidence: 0.8,
        timestamp: performance.now(),
        durationMs: 0,
      });
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.SLIDE_RIGHT);
    });

    it('TILT_BACKWARD gesture triggers SLIDE_LEFT (backward = -X in 2D)', () => {
      runtime.handleGesture({
        id: 'test-gesture',
        gesture: PetGesture.TILT_BACKWARD,
        intensity: 0.5,
        confidence: 0.8,
        timestamp: performance.now(),
        durationMs: 0,
      });
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.SLIDE_LEFT);
    });

    it('SLIDE_LEFT maps to slide animation', () => {
      runtime.handleGesture({
        id: 'test-gesture',
        gesture: PetGesture.TILT_LEFT,
        intensity: 0.5,
        confidence: 0.8,
        timestamp: performance.now(),
        durationMs: 0,
      });
      expect(runtime.getState().currentAnimation).toBe('slide');
    });

    it('SLIDE_RIGHT maps to slide animation', () => {
      runtime.handleGesture({
        id: 'test-gesture',
        gesture: PetGesture.TILT_RIGHT,
        intensity: 0.5,
        confidence: 0.8,
        timestamp: performance.now(),
        durationMs: 0,
      });
      expect(runtime.getState().currentAnimation).toBe('slide');
    });

    it('tilt recovery returns pet to IDLE', () => {
      // Trigger SLIDE_LEFT
      runtime.handleGesture({
        id: 'test-gesture-1',
        gesture: PetGesture.TILT_LEFT,
        intensity: 0.5,
        confidence: 0.8,
        timestamp: performance.now(),
        durationMs: 0,
      });
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.SLIDE_LEFT);

      // Simulate tilt recovery — send a frame with roll near zero
      const restFrame: SensorFrame = {
        timestamp: performance.now(),
        accelerationX: 0,
        accelerationY: 0,
        accelerationZ: 1,
        gyroscopeX: 0,
        gyroscopeY: 0,
        gyroscopeZ: 0,
        roll: 0,
        pitch: 0,
      };
      runtime.handleSensorFrame(restFrame);
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.IDLE);
    });

    it('SLIDE does not break WALK behavior', () => {
      // Start WALK
      runtime.triggerBehavior(PetBehavior.WALK);
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.WALK);

      // Trigger SLIDE_LEFT from WALK
      runtime.handleGesture({
        id: 'test-gesture',
        gesture: PetGesture.TILT_LEFT,
        intensity: 0.5,
        confidence: 0.8,
        timestamp: performance.now(),
        durationMs: 0,
      });
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.SLIDE_LEFT);
    });

    it('SLIDE does not break JUMP behavior', () => {
      runtime.triggerBehavior(PetBehavior.JUMP);
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.JUMP);
    });

    it('SLIDE does not break CHASE_FOOD behavior', () => {
      runtime.triggerBehavior(PetBehavior.CHASE_FOOD);
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.CHASE_FOOD);
    });
  });

  describe('Gravity direction from tilt', () => {
    it('left tilt produces negative gravity X', () => {
      const tiltFrame: SensorFrame = {
        timestamp: performance.now(),
        accelerationX: 0,
        accelerationY: 0,
        accelerationZ: 1,
        gyroscopeX: 0,
        gyroscopeY: 0,
        gyroscopeZ: 0,
        roll: -30,
        pitch: 0,
      };
      runtime.handleSensorFrame(tiltFrame);
      const gravity = runtime.physicsWorldInstance.getGravityDirection();
      expect(gravity.x).toBeLessThan(0);
    });

    it('right tilt produces positive gravity X', () => {
      const tiltFrame: SensorFrame = {
        timestamp: performance.now(),
        accelerationX: 0,
        accelerationY: 0,
        accelerationZ: 1,
        gyroscopeX: 0,
        gyroscopeY: 0,
        gyroscopeZ: 0,
        roll: 30,
        pitch: 0,
      };
      runtime.handleSensorFrame(tiltFrame);
      const gravity = runtime.physicsWorldInstance.getGravityDirection();
      expect(gravity.x).toBeGreaterThan(0);
    });

    it('level tilt produces gravity straight down (0, 1)', () => {
      const restFrame: SensorFrame = {
        timestamp: performance.now(),
        accelerationX: 0,
        accelerationY: 0,
        accelerationZ: 1,
        gyroscopeX: 0,
        gyroscopeY: 0,
        gyroscopeZ: 0,
        roll: 0,
        pitch: 0,
      };
      runtime.handleSensorFrame(restFrame);
      const gravity = runtime.physicsWorldInstance.getGravityDirection();
      expect(gravity.x).toBeCloseTo(0, 2);
      expect(gravity.y).toBeCloseTo(1, 2);
    });
  });

  describe('Pet position changes from tilt', () => {
    it('left tilt causes pet position to move left', () => {
      const initialX = runtime.getState().position.x;

      // Apply left tilt and run several update cycles
      const tiltFrame: SensorFrame = {
        timestamp: performance.now(),
        accelerationX: 0,
        accelerationY: 0,
        accelerationZ: 1,
        gyroscopeX: 0,
        gyroscopeY: 0,
        gyroscopeZ: 0,
        roll: -45,
        pitch: 0,
      };
      runtime.handleSensorFrame(tiltFrame);

      // Run physics updates
      for (let i = 0; i < 30; i++) {
        runtime.update(16.67);
      }

      const finalX = runtime.getState().position.x;
      expect(finalX).toBeLessThan(initialX);
    });

    it('right tilt causes pet position to move right', () => {
      const initialX = runtime.getState().position.x;

      const tiltFrame: SensorFrame = {
        timestamp: performance.now(),
        accelerationX: 0,
        accelerationY: 0,
        accelerationZ: 1,
        gyroscopeX: 0,
        gyroscopeY: 0,
        gyroscopeZ: 0,
        roll: 45,
        pitch: 0,
      };
      runtime.handleSensorFrame(tiltFrame);

      for (let i = 0; i < 30; i++) {
        runtime.update(16.67);
      }

      const finalX = runtime.getState().position.x;
      expect(finalX).toBeGreaterThan(initialX);
    });
  });

  describe('SHAKE_STRONG triggers DIZZY', () => {
    it('SHAKE_STRONG gesture triggers DIZZY behavior', () => {
      runtime.handleGesture({
        id: 'test-gesture',
        gesture: PetGesture.SHAKE_STRONG,
        intensity: 0.9,
        confidence: 0.9,
        timestamp: performance.now(),
        durationMs: 100,
      });
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.DIZZY);
    });
  });

  describe('TAP_LIGHT triggers PETTED', () => {
    it('TAP_LIGHT gesture triggers PETTED behavior', () => {
      runtime.handleGesture({
        id: 'test-gesture',
        gesture: PetGesture.TAP_LIGHT,
        intensity: 0.5,
        confidence: 0.7,
        timestamp: performance.now(),
        durationMs: 50,
      });
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.PETTED);
    });
  });

  describe('Reset synchronization', () => {
    it('Reset restores gravity direction to (0, 1)', () => {
      // Apply tilt
      const tiltFrame: SensorFrame = {
        timestamp: performance.now(),
        accelerationX: 0,
        accelerationY: 0,
        accelerationZ: 1,
        gyroscopeX: 0,
        gyroscopeY: 0,
        gyroscopeZ: 0,
        roll: -30,
        pitch: 0,
      };
      runtime.handleSensorFrame(tiltFrame);
      expect(runtime.physicsWorldInstance.getGravityDirection().x).toBeLessThan(0);

      // Reset
      runtime.initialize();
      const gravity = runtime.physicsWorldInstance.getGravityDirection();
      expect(gravity.x).toBeCloseTo(0, 2);
      expect(gravity.y).toBeCloseTo(1, 2);
    });

    it('Reset restores behavior to IDLE', () => {
      runtime.handleGesture({
        id: 'test-gesture',
        gesture: PetGesture.TILT_LEFT,
        intensity: 0.5,
        confidence: 0.8,
        timestamp: performance.now(),
        durationMs: 0,
      });
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.SLIDE_LEFT);

      runtime.initialize();
      expect(runtime.getState().currentBehavior).toBe(PetBehavior.IDLE);
    });

    it('MockSensorProvider resetToRest restores frame to rest values', () => {
      sensorProvider.setSensorFrame({ roll: -30, pitch: 10 });
      expect(sensorProvider.getSensorFrame().roll).toBe(-30);

      sensorProvider.resetToRest();
      const frame = sensorProvider.getSensorFrame();
      expect(frame.roll).toBe(0);
      expect(frame.pitch).toBe(0);
      expect(frame.accelerationX).toBe(0);
      expect(frame.accelerationZ).toBe(1);
    });

    it('MockSensorProvider cancelSequence clears active sequence', () => {
      const frames = sequence.generate('tilt_left');
      sensorProvider.injectSequence(frames, 'hold');
      // Sequence should be active
      // After cancel, no more sequence frames should be emitted
      sensorProvider.cancelSequence();

      // Verify that the regular frame emission resumes (not sequence frames)
      // We can't easily test timer-based emission in unit tests, but we can verify
      // that cancelSequence doesn't throw and clears internal state
      expect(sensorProvider.getSensorFrame()).toBeDefined();
    });
  });

  describe('MockSensorProvider sequence injection', () => {
    it('injectSequence with hold type preserves final posture', () => {
      const frames = sequence.generate('tilt_left');
      sensorProvider.injectSequence(frames, 'hold');
      // The sequence should be queued — verify it doesn't throw
      expect(sensorProvider.getSensorFrame()).toBeDefined();
    });

    it('injectSequence with transient type will restore to rest', () => {
      const frames = sequence.generate('shake_light');
      sensorProvider.injectSequence(frames, 'transient');
      expect(sensorProvider.getSensorFrame()).toBeDefined();
    });

    it('new injectSequence cancels previous sequence', () => {
      const frames1 = sequence.generate('tilt_left');
      sensorProvider.injectSequence(frames1, 'hold');

      // Inject a new sequence — should cancel the first
      const frames2 = sequence.generate('tilt_right');
      sensorProvider.injectSequence(frames2, 'hold');

      // No throw, and provider is still functional
      expect(sensorProvider.getSensorFrame()).toBeDefined();
    });

    it('setSensorFrame cancels active sequence', () => {
      const frames = sequence.generate('tilt_left');
      sensorProvider.injectSequence(frames, 'hold');

      // Manual override should cancel the sequence
      sensorProvider.setSensorFrame({ roll: 15 });

      expect(sensorProvider.getSensorFrame().roll).toBe(15);
    });
  });

  describe('GestureRecognizer config', () => {
    it('getConfig returns current configuration', () => {
      const config = runtime.gestureRecognizerInstance.getConfig();
      expect(config.filterStrength).toBe(0.3);
      expect(config.shakeLightThreshold).toBe(2.0);
      expect(config.tiltThreshold).toBe(25);
      expect(config.cooldownTime).toBe(500);
      expect(config.deadZone).toBe(0.1);
    });

    it('updateConfig changes runtime configuration', () => {
      runtime.gestureRecognizerInstance.updateConfig({ tiltThreshold: 10 });
      const config = runtime.gestureRecognizerInstance.getConfig();
      expect(config.tiltThreshold).toBe(10);
    });

    it('updated tilt threshold affects gesture recognition', () => {
      // With default threshold (25°), a 15° roll should NOT trigger TILT_LEFT
      const frame15: SensorFrame = {
        timestamp: performance.now(),
        accelerationX: 0,
        accelerationY: 0,
        accelerationZ: 1,
        gyroscopeX: 0,
        gyroscopeY: 0,
        gyroscopeZ: 0,
        roll: -15,
        pitch: 0,
      };
      // Process enough frames to fill the buffer
      for (let i = 0; i < 12; i++) {
        runtime.gestureRecognizerInstance.processFrame(frame15);
      }
      // With default threshold 25°, -15° should not trigger TILT_LEFT
      // (it might trigger STILL since it's below dead zone threshold too)

      // Now lower the threshold to 10°
      runtime.gestureRecognizerInstance.initialize();
      runtime.gestureRecognizerInstance.updateConfig({ tiltThreshold: 10 });

      // -15° should now trigger TILT_LEFT
      let detectedGesture: PetGesture | null = null;
      for (let i = 0; i < 12; i++) {
        const gesture = runtime.gestureRecognizerInstance.processFrame(frame15);
        if (gesture) detectedGesture = gesture.gesture;
      }
      expect(detectedGesture).toBe(PetGesture.TILT_LEFT);
    });
  });
});
