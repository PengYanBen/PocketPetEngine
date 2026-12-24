import { describe, it, expect } from 'vitest';
import {
  PetStatsSchema,
  PetPersonalitySchema,
  PetTemplateManifestSchema,
  AnimationDefinitionSchema,
  SensorFrameSchema,
  GestureEventSchema,
} from '../src/index';
import { PetGesture } from '@pocket-pet/shared';

describe('PetStatsSchema', () => {
  it('accepts valid stats', () => {
    const result = PetStatsSchema.safeParse({
      satiety: 70, energy: 80, mood: 60, health: 90,
      affection: 20, trust: 10, experience: 0,
    });
    expect(result.success).toBe(true);
  });

  it('accepts boundary values 0 and 100', () => {
    const result = PetStatsSchema.safeParse({
      satiety: 0, energy: 100, mood: 0, health: 100,
      affection: 0, trust: 100, experience: 0,
    });
    expect(result.success).toBe(true);
  });

  it('rejects satiety = -1', () => {
    const result = PetStatsSchema.safeParse({
      satiety: -1, energy: 80, mood: 60, health: 90,
      affection: 20, trust: 10, experience: 0,
    });
    expect(result.success).toBe(false);
  });

  it('rejects satiety = 101', () => {
    const result = PetStatsSchema.safeParse({
      satiety: 101, energy: 80, mood: 60, health: 90,
      affection: 20, trust: 10, experience: 0,
    });
    expect(result.success).toBe(false);
  });

  it('rejects missing field', () => {
    const result = PetStatsSchema.safeParse({
      satiety: 70, energy: 80, mood: 60, health: 90,
      affection: 20, trust: 10,
    });
    expect(result.success).toBe(false);
  });
});

describe('PetPersonalitySchema', () => {
  it('accepts valid personality', () => {
    const result = PetPersonalitySchema.safeParse({
      courage: 0.5, activity: 0.7, curiosity: 0.8,
      sensitivity: 0.5, attachment: 0.6,
    });
    expect(result.success).toBe(true);
  });

  it('accepts boundary values 0 and 1', () => {
    const result = PetPersonalitySchema.safeParse({
      courage: 0, activity: 1, curiosity: 0,
      sensitivity: 1, attachment: 0,
    });
    expect(result.success).toBe(true);
  });

  it('rejects courage = 1.5', () => {
    const result = PetPersonalitySchema.safeParse({
      courage: 1.5, activity: 0.5, curiosity: 0.5,
      sensitivity: 0.5, attachment: 0.5,
    });
    expect(result.success).toBe(false);
  });

  it('rejects courage = -0.1', () => {
    const result = PetPersonalitySchema.safeParse({
      courage: -0.1, activity: 0.5, curiosity: 0.5,
      sensitivity: 0.5, attachment: 0.5,
    });
    expect(result.success).toBe(false);
  });
});

describe('PetTemplateManifestSchema', () => {
  it('accepts valid manifest', () => {
    const result = PetTemplateManifestSchema.safeParse({
      id: 'pikachu', name: 'Pikachu', version: '1.0.0',
      canvasSize: { width: 64, height: 64 },
      statsConfig: 'config/stats.json',
      personalityConfig: 'config/personality.json',
      behaviorsConfig: 'config/behaviors.json',
      sensorRulesConfig: 'config/sensor-rules.json',
      evolutionConfig: 'config/evolution.json',
      animationsDir: 'animations/',
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing id', () => {
    const result = PetTemplateManifestSchema.safeParse({
      name: 'Pikachu', version: '1.0.0',
      canvasSize: { width: 64, height: 64 },
      statsConfig: 'config/stats.json',
      personalityConfig: 'config/personality.json',
      behaviorsConfig: 'config/behaviors.json',
      sensorRulesConfig: 'config/sensor-rules.json',
      evolutionConfig: 'config/evolution.json',
      animationsDir: 'animations/',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid version format', () => {
    const result = PetTemplateManifestSchema.safeParse({
      id: 'pikachu', name: 'Pikachu', version: 'v1',
      canvasSize: { width: 64, height: 64 },
      statsConfig: 'config/stats.json',
      personalityConfig: 'config/personality.json',
      behaviorsConfig: 'config/behaviors.json',
      sensorRulesConfig: 'config/sensor-rules.json',
      evolutionConfig: 'config/evolution.json',
      animationsDir: 'animations/',
    });
    expect(result.success).toBe(false);
  });
});

describe('AnimationDefinitionSchema', () => {
  it('accepts valid animation', () => {
    const result = AnimationDefinitionSchema.safeParse({
      id: 'idle', frames: ['frame1.png', 'frame2.png'],
      fps: 8, loop: true, priority: 0,
      interruptible: true, nextAnimation: null,
    });
    expect(result.success).toBe(true);
  });

  it('rejects fps = 0', () => {
    const result = AnimationDefinitionSchema.safeParse({
      id: 'idle', frames: ['frame1.png'],
      fps: 0, loop: true, priority: 0,
      interruptible: true, nextAnimation: null,
    });
    expect(result.success).toBe(false);
  });

  it('rejects fps = 61', () => {
    const result = AnimationDefinitionSchema.safeParse({
      id: 'idle', frames: ['frame1.png'],
      fps: 61, loop: true, priority: 0,
      interruptible: true, nextAnimation: null,
    });
    expect(result.success).toBe(false);
  });

  it('rejects priority = 11', () => {
    const result = AnimationDefinitionSchema.safeParse({
      id: 'idle', frames: ['frame1.png'],
      fps: 8, loop: true, priority: 11,
      interruptible: true, nextAnimation: null,
    });
    expect(result.success).toBe(false);
  });

  it('rejects empty frames array', () => {
    const result = AnimationDefinitionSchema.safeParse({
      id: 'idle', frames: [],
      fps: 8, loop: true, priority: 0,
      interruptible: true, nextAnimation: null,
    });
    expect(result.success).toBe(false);
  });

  it('accepts optional source field', () => {
    const result = AnimationDefinitionSchema.safeParse({
      id: 'idle', frames: ['frame1.png'],
      fps: 8, loop: true, priority: 0,
      interruptible: true, nextAnimation: null,
      source: 'AI_GENERATED',
    });
    expect(result.success).toBe(true);
  });

  it('accepts optional anchorX/anchorY fields', () => {
    const result = AnimationDefinitionSchema.safeParse({
      id: 'idle', frames: ['frame1.png'],
      fps: 8, loop: true, priority: 0,
      interruptible: true, nextAnimation: null,
      anchorX: 32, anchorY: 32,
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid source value', () => {
    const result = AnimationDefinitionSchema.safeParse({
      id: 'idle', frames: ['frame1.png'],
      fps: 8, loop: true, priority: 0,
      interruptible: true, nextAnimation: null,
      source: 'INVALID',
    });
    expect(result.success).toBe(false);
  });
});

describe('SensorFrameSchema', () => {
  it('accepts valid sensor frame', () => {
    const result = SensorFrameSchema.safeParse({
      timestamp: 1000,
      accelerationX: 0, accelerationY: 0, accelerationZ: 1,
      gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
      roll: 0, pitch: 0,
    });
    expect(result.success).toBe(true);
  });

  it('rejects accelerationX = 17 (out of range)', () => {
    const result = SensorFrameSchema.safeParse({
      timestamp: 1000,
      accelerationX: 17, accelerationY: 0, accelerationZ: 1,
      gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
      roll: 0, pitch: 0,
    });
    expect(result.success).toBe(false);
  });

  it('rejects roll = 181 (out of range)', () => {
    const result = SensorFrameSchema.safeParse({
      timestamp: 1000,
      accelerationX: 0, accelerationY: 0, accelerationZ: 1,
      gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
      roll: 181, pitch: 0,
    });
    expect(result.success).toBe(false);
  });

  it('rejects NaN values', () => {
    const result = SensorFrameSchema.safeParse({
      timestamp: 1000,
      accelerationX: NaN, accelerationY: 0, accelerationZ: 1,
      gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
      roll: 0, pitch: 0,
    });
    expect(result.success).toBe(false);
  });
});

describe('GestureEventSchema', () => {
  it('accepts valid gesture event', () => {
    const result = GestureEventSchema.safeParse({
      id: 'evt-1', gesture: PetGesture.SHAKE_LIGHT,
      intensity: 0.5, confidence: 0.8,
      timestamp: 1000, durationMs: 200,
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid gesture value', () => {
    const result = GestureEventSchema.safeParse({
      id: 'evt-1', gesture: 'INVALID_GESTURE',
      intensity: 0.5, confidence: 0.8,
      timestamp: 1000, durationMs: 200,
    });
    expect(result.success).toBe(false);
  });

  it('rejects intensity = 1.5 (out of range)', () => {
    const result = GestureEventSchema.safeParse({
      id: 'evt-1', gesture: PetGesture.SHAKE_LIGHT,
      intensity: 1.5, confidence: 0.8,
      timestamp: 1000, durationMs: 200,
    });
    expect(result.success).toBe(false);
  });
});
