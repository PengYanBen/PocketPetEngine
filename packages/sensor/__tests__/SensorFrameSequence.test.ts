import { describe, it, expect, beforeEach } from 'vitest';
import { SensorFrameSequence } from '../src/SensorFrameSequence';
import type { PresetId } from '../src/SensorFrameSequence';

describe('SensorFrameSequence', () => {
  let sequence: SensorFrameSequence;

  beforeEach(() => {
    sequence = new SensorFrameSequence();
  });

  it('getAvailablePresets returns all 13 presets', () => {
    const presets = sequence.getAvailablePresets();
    expect(presets).toHaveLength(13);
  });

  it('getAvailablePresets includes all expected preset ids', () => {
    const presets = sequence.getAvailablePresets();
    const ids = presets.map(p => p.id);
    expect(ids).toContain('still');
    expect(ids).toContain('shake_light');
    expect(ids).toContain('shake_medium');
    expect(ids).toContain('shake_strong');
    expect(ids).toContain('tilt_left');
    expect(ids).toContain('tilt_right');
    expect(ids).toContain('tilt_forward');
    expect(ids).toContain('tilt_backward');
    expect(ids).toContain('tap_light');
    expect(ids).toContain('tap_hard');
    expect(ids).toContain('flip');
    expect(ids).toContain('lift_up');
    expect(ids).toContain('put_down');
  });

  it('getAvailablePresets includes Chinese names', () => {
    const presets = sequence.getAvailablePresets();
    const still = presets.find(p => p.id === 'still');
    expect(still?.name).toBe('静止');
    const shakeLight = presets.find(p => p.id === 'shake_light');
    expect(shakeLight?.name).toBe('轻微摇晃');
  });

  it('generate throws for unknown preset', () => {
    expect(() => sequence.generate('unknown' as PresetId)).toThrow('Unknown preset');
  });

  it('generate still returns frames with zero acceleration', () => {
    const frames = sequence.generate('still');
    expect(frames.length).toBe(10);
    for (const frame of frames) {
      expect(frame.accelerationX).toBe(0);
      expect(frame.accelerationY).toBe(0);
      expect(frame.accelerationZ).toBe(1);
      expect(frame.gyroscopeX).toBe(0);
      expect(frame.gyroscopeY).toBe(0);
      expect(frame.gyroscopeZ).toBe(0);
      expect(frame.roll).toBe(0);
      expect(frame.pitch).toBe(0);
    }
  });

  it('generate returns frames with increasing timestamps', () => {
    const frames = sequence.generate('still');
    for (let i = 1; i < frames.length; i++) {
      expect(frames[i].timestamp).toBeGreaterThan(frames[i - 1].timestamp);
    }
  });

  it('generate shake_light produces varying acceleration', () => {
    const frames = sequence.generate('shake_light');
    expect(frames.length).toBe(12);
    // At least some frames should have non-zero X acceleration
    const hasVariation = frames.some(f => f.accelerationX !== 0);
    expect(hasVariation).toBe(true);
  });

  it('generate shake_medium produces more variation than shake_light', () => {
    const lightFrames = sequence.generate('shake_light');
    const mediumFrames = sequence.generate('shake_medium');
    const lightMaxAccel = Math.max(...lightFrames.map(f => Math.abs(f.accelerationX)));
    const mediumMaxAccel = Math.max(...mediumFrames.map(f => Math.abs(f.accelerationX)));
    expect(mediumMaxAccel).toBeGreaterThanOrEqual(lightMaxAccel);
  });

  it('generate shake_strong produces most variation', () => {
    const strongFrames = sequence.generate('shake_strong');
    expect(strongFrames.length).toBe(15);
    const strongMaxAccel = Math.max(...strongFrames.map(f => Math.abs(f.accelerationX)));
    expect(strongMaxAccel).toBeGreaterThan(3);
  });

  it('generate tilt_left produces negative roll', () => {
    const frames = sequence.generate('tilt_left');
    expect(frames.length).toBe(15);
    // Later frames should have negative roll (left tilt)
    const lastFrame = frames[frames.length - 1];
    expect(lastFrame.roll).toBeLessThan(0);
  });

  it('generate tilt_right produces positive roll', () => {
    const frames = sequence.generate('tilt_right');
    expect(frames.length).toBe(15);
    const lastFrame = frames[frames.length - 1];
    expect(lastFrame.roll).toBeGreaterThan(0);
  });

  it('generate tilt_forward produces positive pitch', () => {
    const frames = sequence.generate('tilt_forward');
    const lastFrame = frames[frames.length - 1];
    expect(lastFrame.pitch).toBeGreaterThan(0);
  });

  it('generate tilt_backward produces negative pitch', () => {
    const frames = sequence.generate('tilt_backward');
    const lastFrame = frames[frames.length - 1];
    expect(lastFrame.pitch).toBeLessThan(0);
  });

  it('generate tap_light has a spike in middle frame', () => {
    const frames = sequence.generate('tap_light');
    expect(frames.length).toBe(6);
    const middleIndex = Math.floor(frames.length / 2);
    expect(frames[middleIndex].accelerationZ).toBeGreaterThan(1);
    // Other frames should be calm
    expect(frames[0].accelerationZ).toBe(1);
  });

  it('generate tap_hard has a larger spike than tap_light', () => {
    const lightFrames = sequence.generate('tap_light');
    const hardFrames = sequence.generate('tap_hard');
    const lightMiddle = lightFrames[Math.floor(lightFrames.length / 2)];
    const hardMiddle = hardFrames[Math.floor(hardFrames.length / 2)];
    expect(hardMiddle.accelerationZ).toBeGreaterThan(lightMiddle.accelerationZ);
  });

  it('generate flip produces gyroscope Z rotation', () => {
    const frames = sequence.generate('flip');
    expect(frames.length).toBe(20);
    // Should have non-zero gyroscopeZ
    const hasRotation = frames.some(f => f.gyroscopeZ !== 0);
    expect(hasRotation).toBe(true);
  });

  it('generate lift_up has increasing Z acceleration initially', () => {
    const frames = sequence.generate('lift_up');
    expect(frames.length).toBe(10);
    // First few frames should have increasing Z
    expect(frames[1].accelerationZ).toBeGreaterThan(frames[0].accelerationZ);
  });

  it('generate put_down has decreasing Z acceleration initially', () => {
    const frames = sequence.generate('put_down');
    expect(frames.length).toBe(10);
    // First few frames should have decreasing Z
    expect(frames[1].accelerationZ).toBeLessThan(frames[0].accelerationZ);
  });

  it('all generated frames have valid SensorFrame structure', () => {
    const allPresets: PresetId[] = [
      'still', 'shake_light', 'shake_medium', 'shake_strong',
      'tilt_left', 'tilt_right', 'tilt_forward', 'tilt_backward',
      'tap_light', 'tap_hard', 'flip', 'lift_up', 'put_down',
    ];
    for (const preset of allPresets) {
      const frames = sequence.generate(preset);
      for (const frame of frames) {
        expect(frame).toHaveProperty('timestamp');
        expect(frame).toHaveProperty('accelerationX');
        expect(frame).toHaveProperty('accelerationY');
        expect(frame).toHaveProperty('accelerationZ');
        expect(frame).toHaveProperty('gyroscopeX');
        expect(frame).toHaveProperty('gyroscopeY');
        expect(frame).toHaveProperty('gyroscopeZ');
        expect(frame).toHaveProperty('roll');
        expect(frame).toHaveProperty('pitch');
        expect(typeof frame.timestamp).toBe('number');
        expect(typeof frame.accelerationX).toBe('number');
      }
    }
  });

  it('addPreset allows adding custom presets', () => {
    sequence.addPreset({
      id: 'custom',
      name: '自定义',
      durationMs: 500,
      frameCount: 5,
      generate: () => ({
        accelerationX: 0.5,
        accelerationY: 0,
        accelerationZ: 1,
        roll: 10,
      }),
    });
    const presets = sequence.getAvailablePresets();
    expect(presets).toHaveLength(14);
    const frames = sequence.generate('custom' as PresetId);
    expect(frames).toHaveLength(5);
    expect(frames[0].accelerationX).toBe(0.5);
  });
});
