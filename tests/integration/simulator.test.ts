import { describe, it, expect } from 'vitest';
import { PetRuntime } from '@pocket-pet/core';
import { CanvasRenderer } from '@pocket-pet/renderer';
import { MockProvider } from '@pocket-pet/provider';
import { MockSensorProvider } from '@pocket-pet/sensor';
import { PetBehavior, CANVAS_LOGICAL_SIZE } from '@pocket-pet/shared';
import { PetTemplateManifestSchema } from '@pocket-pet/schema';

describe('Integration: Simulator startup', () => {
  it('PetRuntime initializes and produces valid state', () => {
    const runtime = new PetRuntime();
    runtime.initialize();
    const state = runtime.getState();

    expect(state.currentBehavior).toBe(PetBehavior.IDLE);
    expect(state.position.x).toBeGreaterThan(0);
    expect(state.position.x).toBeLessThan(CANVAS_LOGICAL_SIZE.width);
    expect(state.position.y).toBeGreaterThan(0);
    expect(state.position.y).toBeLessThan(CANVAS_LOGICAL_SIZE.height);
    expect(state.stats.satiety).toBe(70);
    expect(state.currentAnimation).toBe('idle');
  });

  it('PetRuntime update loop runs without errors', () => {
    const runtime = new PetRuntime();
    runtime.initialize();

    // Simulate 10 frames
    for (let i = 0; i < 10; i++) {
      runtime.update(16.67);
    }

    const state = runtime.getState();
    expect(state.stats.satiety).toBeLessThan(70);
  });

  it('Pikachu template manifest validates against schema', () => {
    const manifest = {
      id: 'pikachu',
      name: 'Pikachu',
      version: '1.0.0',
      canvasSize: { width: 64, height: 64 },
      statsConfig: 'config/stats.json',
      personalityConfig: 'config/personality.json',
      behaviorsConfig: 'config/behaviors.json',
      sensorRulesConfig: 'config/sensor-rules.json',
      evolutionConfig: 'config/evolution.json',
      animationsDir: 'animations/',
    };

    const result = PetTemplateManifestSchema.safeParse(manifest);
    expect(result.success).toBe(true);
  });
});

describe('Integration: Core modules independent import', () => {
  it('PetRuntime can be imported from @pocket-pet/core', () => {
    expect(PetRuntime).toBeDefined();
    const runtime = new PetRuntime();
    expect(runtime).toBeInstanceOf(PetRuntime);
  });

  it('CanvasRenderer can be imported from @pocket-pet/renderer', () => {
    expect(CanvasRenderer).toBeDefined();
    const renderer = new CanvasRenderer();
    expect(renderer).toBeInstanceOf(CanvasRenderer);
  });

  it('MockProvider can be imported from @pocket-pet/provider', () => {
    expect(MockProvider).toBeDefined();
    const provider = new MockProvider();
    expect(provider).toBeInstanceOf(MockProvider);
  });

  it('MockSensorProvider can be imported from @pocket-pet/sensor', () => {
    expect(MockSensorProvider).toBeDefined();
    const sensor = new MockSensorProvider();
    expect(sensor).toBeInstanceOf(MockSensorProvider);
  });
});

describe('Integration: MockProvider functionality', () => {
  it('generateCharacter returns completed result', async () => {
    const provider = new MockProvider();
    const result = await provider.generateCharacter({
      description: 'A cute yellow electric mouse',
    });
    expect(result.status).toBe('completed');
    expect(result.imageUrl).toBeDefined();
  });

  it('generateAnimation returns frames', async () => {
    const provider = new MockProvider();
    const result = await provider.generateAnimation({
      characterId: 'pikachu',
      animationType: 'idle',
    });
    expect(result.status).toBe('completed');
    expect(result.frames).toBeDefined();
    expect(result.frames!.length).toBeGreaterThan(0);
  });

  it('getTaskStatus returns completed', async () => {
    const provider = new MockProvider();
    const status = await provider.getTaskStatus('test-task');
    expect(status.status).toBe('completed');
  });
});
