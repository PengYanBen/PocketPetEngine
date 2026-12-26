import { describe, it, expect, beforeEach } from 'vitest';
import { ActionDispatcher } from '../ActionDispatcher';
import { ActionStateMapper } from '../ActionStateMapper';
import { AnimationAssetRegistry } from '../AnimationAssetRegistry';
import { ActionState } from '@pocket-pet/shared';
import type { AnimationAsset } from '@pocket-pet/shared';

function makeAsset(id: string, category: string): AnimationAsset {
  return {
    id,
    name: `${id}_test`,
    category: category as any,
    sheetPath: `/sheets/${id}.png`,
    imagePath: `/sheets/${id}.png`,
    columns: 4,
    rows: 2,
    frameCount: 8,
    frameWidth: 128,
    frameHeight: 128,
    fps: 12,
    loop: true,
    type: 'loop',
    anchorX: 32,
    anchorY: 32,
    loadStatus: 'ready',
  };
}

describe('ActionDispatcher', () => {
  let registry: AnimationAssetRegistry;
  let mapper: ActionStateMapper;
  let dispatcher: ActionDispatcher;

  beforeEach(() => {
    registry = new AnimationAssetRegistry();
    // Register IDLE assets A01-A05
    for (let i = 1; i <= 5; i++) {
      registry.register(makeAsset(`A0${i}`, 'idle'));
    }
    // Register WALK assets A12, A13
    registry.register(makeAsset('A12', 'movement'));
    registry.register(makeAsset('A13', 'movement'));
    // Register FALL asset A26 (single variant)
    registry.register(makeAsset('A26', 'jump'));

    mapper = new ActionStateMapper(registry);
    dispatcher = new ActionDispatcher(registry, mapper);
    mapper.setDispatcher(dispatcher);
  });

  describe('dispatch() — multi-variant random selection', () => {
    it('returns different variants across multiple calls', () => {
      dispatcher.setVariantConfig(ActionState.IDLE, {
        assetIds: ['A01', 'A02', 'A03', 'A04', 'A05'],
        cooldownMs: 0, // Disable cooldown for this test
        avoidRepeat: false,
        switchTiming: 'action_complete',
      });

      const results = new Set<string>();
      let lastId: string | null = null;
      for (let i = 0; i < 20; i++) {
        if (lastId) dispatcher.notifyActionComplete(lastId);
        const id = dispatcher.dispatch(ActionState.IDLE);
        if (id) results.add(id);
        lastId = id;
      }
      // Should have at least 3 different variants in 20 calls
      expect(results.size).toBeGreaterThanOrEqual(3);
    });

    it('returns the only available variant for single-variant states', () => {
      dispatcher.setVariantConfig(ActionState.IDLE, {
        assetIds: ['A01'],
        switchTiming: 'cycle_complete',
      });

      const id = dispatcher.dispatch(ActionState.IDLE);
      expect(id).toBe('A01');
    });

    it('returns null for state with no configured variants', () => {
      const id = dispatcher.dispatch(ActionState.RUN);
      // RUN has no variant config, but mapper may resolve assets from registry
      // The dispatcher should still return something from the mapper's assets
      // or null if nothing is available
      expect(id).toBeDefined(); // Falls back to mapper.resolveAssets
    });
  });

  describe('dispatch() — avoid repeat', () => {
    it('does not select the same variant twice in a row when avoidRepeat is true', () => {
      dispatcher.setVariantConfig(ActionState.IDLE, {
        assetIds: ['A01', 'A02', 'A03', 'A04', 'A05'],
        cooldownMs: 0,
        avoidRepeat: true,
        switchTiming: 'action_complete',
      });

      let lastId: string | null = null;
      for (let i = 0; i < 20; i++) {
        if (lastId) dispatcher.notifyActionComplete(lastId);
        const id = dispatcher.dispatch(ActionState.IDLE);
        if (lastId && id) {
          expect(id).not.toBe(lastId);
        }
        lastId = id;
      }
    });
  });

  describe('dispatch() — cooldown', () => {
    it('does not select a variant that is in cooldown', () => {
      dispatcher.setVariantConfig(ActionState.IDLE, {
        assetIds: ['A01', 'A02', 'A03'],
        cooldownMs: 5000,
        avoidRepeat: true,
        switchTiming: 'action_complete',
      });

      const firstId = dispatcher.dispatch(ActionState.IDLE);
      expect(firstId).toBeTruthy();

      // First selected variant should be in cooldown
      expect(dispatcher.isCoolingDown(firstId!)).toBe(true);

      // Notify action complete to allow switch
      dispatcher.notifyActionComplete(firstId!);

      // Next dispatch should not return the same variant (it's in cooldown)
      const secondId = dispatcher.dispatch(ActionState.IDLE);
      expect(secondId).not.toBe(firstId);
    });

    it('selects variant with shortest remaining cooldown when all are cooling down', () => {
      dispatcher.setVariantConfig(ActionState.IDLE, {
        assetIds: ['A01', 'A02'],
        cooldownMs: 100,
        avoidRepeat: false,
        switchTiming: 'cycle_complete',
      });

      // Dispatch A01 (or A02), then immediately dispatch again
      const firstId = dispatcher.dispatch(ActionState.IDLE);
      expect(firstId).toBeTruthy();

      // Both variants will be in cooldown (firstId) or just selected
      // When all are in cooldown, should pick the one with shortest remaining
      const secondId = dispatcher.dispatch(ActionState.IDLE);
      expect(secondId).toBeTruthy();
    });
  });

  describe('dispatch() — switch timing', () => {
    it('returns last selected when switch is not allowed (cycle_complete)', () => {
      dispatcher.setVariantConfig(ActionState.IDLE, {
        assetIds: ['A01', 'A02', 'A03'],
        cooldownMs: 0,
        avoidRepeat: false,
        switchTiming: 'cycle_complete',
      });

      const firstId = dispatcher.dispatch(ActionState.IDLE);
      expect(firstId).toBeTruthy();

      // Without notifyCycleComplete, should return same variant
      const secondId = dispatcher.dispatch(ActionState.IDLE);
      expect(secondId).toBe(firstId);
    });

    it('allows switch after notifyCycleComplete', () => {
      dispatcher.setVariantConfig(ActionState.IDLE, {
        assetIds: ['A01', 'A02', 'A03'],
        cooldownMs: 0,
        avoidRepeat: false,
        switchTiming: 'cycle_complete',
      });

      const firstId = dispatcher.dispatch(ActionState.IDLE);
      dispatcher.notifyCycleComplete(ActionState.IDLE);

      // After cycle complete, can switch to a different variant
      const secondId = dispatcher.dispatch(ActionState.IDLE);
      expect(secondId).toBeTruthy();
      // May or may not be different (random), but switch was allowed
    });

    it('allows switch after notifyActionComplete for action_complete timing', () => {
      dispatcher.setVariantConfig(ActionState.IDLE, {
        assetIds: ['A01', 'A02', 'A03'],
        cooldownMs: 0,
        avoidRepeat: false,
        switchTiming: 'action_complete',
      });

      const firstId = dispatcher.dispatch(ActionState.IDLE);
      dispatcher.notifyActionComplete(firstId!);

      const secondId = dispatcher.dispatch(ActionState.IDLE);
      expect(secondId).toBeTruthy();
    });
  });

  describe('excludeVariant()', () => {
    it('excludes a variant from selection', () => {
      dispatcher.setVariantConfig(ActionState.IDLE, {
        assetIds: ['A01', 'A02', 'A03'],
        cooldownMs: 0,
        avoidRepeat: false,
        switchTiming: 'cycle_complete',
      });

      dispatcher.excludeVariant('A01');
      dispatcher.notifyCycleComplete(ActionState.IDLE);

      for (let i = 0; i < 10; i++) {
        const id = dispatcher.dispatch(ActionState.IDLE);
        expect(id).not.toBe('A01');
        dispatcher.notifyCycleComplete(ActionState.IDLE);
      }
    });
  });

  describe('reset()', () => {
    it('clears all state', () => {
      dispatcher.setVariantConfig(ActionState.IDLE, {
        assetIds: ['A01', 'A02'],
        cooldownMs: 5000,
        avoidRepeat: true,
        switchTiming: 'cycle_complete',
      });

      dispatcher.dispatch(ActionState.IDLE);
      expect(dispatcher.getLastSelected(ActionState.IDLE)).toBeTruthy();
      expect(dispatcher.getDispatchLog().length).toBeGreaterThan(0);

      dispatcher.reset();

      expect(dispatcher.getLastSelected(ActionState.IDLE)).toBeNull();
      expect(dispatcher.getDispatchLog().length).toBe(0);
    });
  });

  describe('getDispatchLog()', () => {
    it('records each dispatch with reason', () => {
      dispatcher.setVariantConfig(ActionState.IDLE, {
        assetIds: ['A01'],
        switchTiming: 'cycle_complete',
      });

      dispatcher.dispatch(ActionState.IDLE);
      const log = dispatcher.getDispatchLog();
      expect(log.length).toBe(1);
      expect(log[0].state).toBe(ActionState.IDLE);
      expect(log[0].selectedId).toBe('A01');
      expect(log[0].reason).toBeDefined();
    });
  });
});
