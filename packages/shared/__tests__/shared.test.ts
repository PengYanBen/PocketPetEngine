import { describe, it, expect } from 'vitest';
import {
  CANVAS_LOGICAL_SIZE,
  DEFAULT_STATS,
  DEFAULT_PERSONALITY,
  UI_UPDATE_INTERVAL_MS,
  AUTOSAVE_INTERVAL_MS,
  STATS_MIN,
  STATS_MAX,
  PetGesture,
  PetBehavior,
  InteractionType,
  FoodState,
} from '../src/index.js';

describe('Shared constants', () => {
  it('CANVAS_LOGICAL_SIZE is 240x240', () => {
    expect(CANVAS_LOGICAL_SIZE.width).toBe(240);
    expect(CANVAS_LOGICAL_SIZE.height).toBe(240);
  });

  it('DEFAULT_STATS has correct values', () => {
    expect(DEFAULT_STATS.satiety).toBe(70);
    expect(DEFAULT_STATS.energy).toBe(80);
    expect(DEFAULT_STATS.mood).toBe(60);
    expect(DEFAULT_STATS.health).toBe(90);
    expect(DEFAULT_STATS.affection).toBe(20);
    expect(DEFAULT_STATS.trust).toBe(10);
    expect(DEFAULT_STATS.experience).toBe(0);
  });

  it('DEFAULT_PERSONALITY has balanced values', () => {
    expect(DEFAULT_PERSONALITY.courage).toBe(0.5);
    expect(DEFAULT_PERSONALITY.activity).toBe(0.5);
    expect(DEFAULT_PERSONALITY.curiosity).toBe(0.5);
    expect(DEFAULT_PERSONALITY.sensitivity).toBe(0.5);
    expect(DEFAULT_PERSONALITY.attachment).toBe(0.5);
  });

  it('UI_UPDATE_INTERVAL_MS is 200', () => {
    expect(UI_UPDATE_INTERVAL_MS).toBe(200);
  });

  it('AUTOSAVE_INTERVAL_MS is 30000', () => {
    expect(AUTOSAVE_INTERVAL_MS).toBe(30000);
  });

  it('STATS_MIN is 0 and STATS_MAX is 100', () => {
    expect(STATS_MIN).toBe(0);
    expect(STATS_MAX).toBe(100);
  });
});

describe('Shared enums', () => {
  it('PetGesture has all expected values', () => {
    expect(PetGesture.SHAKE_LIGHT).toBe('SHAKE_LIGHT');
    expect(PetGesture.SHAKE_MEDIUM).toBe('SHAKE_MEDIUM');
    expect(PetGesture.SHAKE_STRONG).toBe('SHAKE_STRONG');
    expect(PetGesture.TILT_LEFT).toBe('TILT_LEFT');
    expect(PetGesture.TILT_RIGHT).toBe('TILT_RIGHT');
    expect(PetGesture.TILT_FORWARD).toBe('TILT_FORWARD');
    expect(PetGesture.TILT_BACKWARD).toBe('TILT_BACKWARD');
    expect(PetGesture.TAP_LIGHT).toBe('TAP_LIGHT');
    expect(PetGesture.TAP_HARD).toBe('TAP_HARD');
    expect(PetGesture.LIFT_UP).toBe('LIFT_UP');
    expect(PetGesture.PUT_DOWN).toBe('PUT_DOWN');
    expect(PetGesture.FLIP).toBe('FLIP');
    expect(PetGesture.STILL).toBe('STILL');
    expect(PetGesture.SUDDEN_MOTION).toBe('SUDDEN_MOTION');
  });

  it('PetBehavior has all expected values', () => {
    expect(PetBehavior.IDLE).toBe('IDLE');
    expect(PetBehavior.LOOK_AROUND).toBe('LOOK_AROUND');
    expect(PetBehavior.WALK).toBe('WALK');
    expect(PetBehavior.RUN).toBe('RUN');
    expect(PetBehavior.JUMP).toBe('JUMP');
    expect(PetBehavior.EAT).toBe('EAT');
    expect(PetBehavior.SLEEP).toBe('SLEEP');
    expect(PetBehavior.SCARED).toBe('SCARED');
    expect(PetBehavior.DIZZY).toBe('DIZZY');
    expect(PetBehavior.HAPPY).toBe('HAPPY');
    expect(PetBehavior.ANGRY).toBe('ANGRY');
    expect(PetBehavior.PETTED).toBe('PETTED');
  });

  it('InteractionType has PET and FEED', () => {
    expect(InteractionType.PET).toBe('PET');
    expect(InteractionType.FEED).toBe('FEED');
  });

  it('FoodState has all expected values', () => {
    expect(FoodState.FALLING).toBe('FALLING');
    expect(FoodState.ROLLING).toBe('ROLLING');
    expect(FoodState.EATEN).toBe('EATEN');
    expect(FoodState.DISAPPEARING).toBe('DISAPPEARING');
  });
});
