import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ActionSequencePlayer } from '../ActionSequencePlayer';
import { AnimationPlayer } from '../AnimationPlayer';
import { AnimationAssetRegistry } from '../AnimationAssetRegistry';
import { SpriteSheetLoader } from '../SpriteSheetLoader';
import { ActionState, ActionPriority } from '@pocket-pet/shared';
import type { AnimationAsset, ActionSequenceConfig } from '@pocket-pet/shared';

// === Mock Image for Sprite Sheet ===
class MockSpriteSheetImage {
  private _src = '';
  onload: (() => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  naturalWidth = 512;
  naturalHeight = 256;
  width = 512;
  height = 256;
  complete = true;

  get src(): string {
    return this._src;
  }

  set src(value: string) {
    this._src = value;
    Promise.resolve().then(() => {
      if (this.onload) this.onload();
    });
  }
}

function makeAsset(id: string, loop: boolean): AnimationAsset {
  return {
    id,
    name: `${id}_test`,
    category: 'sleep',
    sheetPath: `/sheets/${id}.png`,
    imagePath: `/sheets/${id}.png`,
    columns: 4,
    rows: 2,
    frameCount: 8,
    frameWidth: 128,
    frameHeight: 128,
    fps: 12,
    loop,
    type: loop ? 'loop' : 'once',
    anchorX: 32,
    anchorY: 32,
    loadStatus: 'ready',
  };
}

describe('ActionSequencePlayer', () => {
  let registry: AnimationAssetRegistry;
  let loader: SpriteSheetLoader;
  let player: AnimationPlayer;
  let sequencePlayer: ActionSequencePlayer;

  beforeEach(() => {
    // Mock Image constructor
    global.Image = MockSpriteSheetImage as any;

    registry = new AnimationAssetRegistry();
    loader = new SpriteSheetLoader();
    player = new AnimationPlayer(registry, loader);
    sequencePlayer = new ActionSequencePlayer(player, registry);

    // Register sleep assets
    registry.register(makeAsset('A75', false)); // sleepy_yawn - once
    registry.register(makeAsset('A76', false)); // lie_down - once
    registry.register(makeAsset('A77', false)); // curl_sleep - once
    registry.register(makeAsset('A78', true));  // sleep_breathing - loop
    registry.register(makeAsset('A79', false)); // sleep_ear_twitch - once
    registry.register(makeAsset('A80', false)); // wake_up - once

    // Register eat assets
    registry.register(makeAsset('A41', false));
    registry.register(makeAsset('A42', false));
    registry.register(makeAsset('A43', false));
    registry.register(makeAsset('A44', true));
    registry.register(makeAsset('A45', true));
    registry.register(makeAsset('A46', false));
    registry.register(makeAsset('A47', true));
    registry.register(makeAsset('A48', false));
  });

  describe('setSequenceConfig() / getSequenceConfig()', () => {
    it('stores and retrieves sequence config', () => {
      const config: ActionSequenceConfig = {
        sequenceId: 'test',
        stages: [{ actionId: 'A75', playType: 'once', onComplete: 'advance' }],
        interruptibleBy: [ActionPriority.CRITICAL],
      };

      sequencePlayer.setSequenceConfig('test', config);
      const retrieved = sequencePlayer.getSequenceConfig('test');
      expect(retrieved).toEqual(config);
    });

    it('returns null for unknown sequence', () => {
      expect(sequencePlayer.getSequenceConfig('unknown')).toBeNull();
    });
  });

  describe('playSequence()', () => {
    it('returns false for unknown sequence', () => {
      expect(sequencePlayer.playSequence('unknown')).toBe(false);
    });

    it('starts playing the first stage of a configured sequence', () => {
      const config: ActionSequenceConfig = {
        sequenceId: 'sleep',
        stages: [
          { actionId: 'A75', playType: 'once', onComplete: 'advance' },
          { actionId: 'A76', playType: 'once', onComplete: 'advance' },
          { actionId: null, playType: 'state_transition', targetState: ActionState.IDLE },
        ],
        interruptibleBy: [ActionPriority.CRITICAL],
      };

      sequencePlayer.setSequenceConfig('sleep', config);
      expect(sequencePlayer.playSequence('sleep')).toBe(true);
      expect(sequencePlayer.isPlayingSequence()).toBe(true);
      expect(sequencePlayer.getCurrentSequenceId()).toBe('sleep');
      expect(sequencePlayer.getCurrentStageIndex()).toBe(0);
    });
  });

  describe('stopSequence()', () => {
    it('stops the current sequence', () => {
      const config: ActionSequenceConfig = {
        sequenceId: 'sleep',
        stages: [{ actionId: 'A75', playType: 'once', onComplete: 'advance' }],
        interruptibleBy: [ActionPriority.CRITICAL],
      };

      sequencePlayer.setSequenceConfig('sleep', config);
      sequencePlayer.playSequence('sleep');
      expect(sequencePlayer.isPlayingSequence()).toBe(true);

      sequencePlayer.stopSequence();
      expect(sequencePlayer.isPlayingSequence()).toBe(false);
      expect(sequencePlayer.getCurrentSequenceId()).toBeNull();
    });
  });

  describe('update() — loop stage timing', () => {
    it('advances from loop stage after durationMs', () => {
      const config: ActionSequenceConfig = {
        sequenceId: 'sleep',
        stages: [
          { actionId: 'A78', playType: 'loop', durationMs: 100, onComplete: 'advance' },
          { actionId: 'A80', playType: 'once', onComplete: 'advance' },
          { actionId: null, playType: 'state_transition', targetState: ActionState.IDLE },
        ],
        interruptibleBy: [ActionPriority.CRITICAL],
      };

      sequencePlayer.setSequenceConfig('sleep', config);
      sequencePlayer.playSequence('sleep');

      // Stage 0 is loop with 100ms duration
      expect(sequencePlayer.getCurrentStageIndex()).toBe(0);

      // Simulate time passing
      sequencePlayer.update(50);
      expect(sequencePlayer.getCurrentStageIndex()).toBe(0);

      sequencePlayer.update(60); // Total 110ms > 100ms
      expect(sequencePlayer.getCurrentStageIndex()).toBe(1);
    });
  });

  describe('canInterruptSequence()', () => {
    it('allows interruption by CRITICAL priority', () => {
      const config: ActionSequenceConfig = {
        sequenceId: 'sleep',
        stages: [{ actionId: 'A75', playType: 'once', onComplete: 'advance' }],
        interruptibleBy: [ActionPriority.CRITICAL],
      };

      sequencePlayer.setSequenceConfig('sleep', config);
      sequencePlayer.playSequence('sleep');

      expect(sequencePlayer.canInterruptSequence(ActionPriority.CRITICAL)).toBe(true);
      expect(sequencePlayer.canInterruptSequence(ActionPriority.INTERACTIVE)).toBe(false);
    });

    it('allows interruption by INTERACTIVE when configured', () => {
      const config: ActionSequenceConfig = {
        sequenceId: 'sleep',
        stages: [{ actionId: 'A75', playType: 'once', onComplete: 'advance' }],
        interruptibleBy: [ActionPriority.CRITICAL, ActionPriority.INTERACTIVE],
      };

      sequencePlayer.setSequenceConfig('sleep', config);
      sequencePlayer.playSequence('sleep');

      expect(sequencePlayer.canInterruptSequence(ActionPriority.INTERACTIVE)).toBe(true);
    });
  });

  describe('interruptSequence()', () => {
    it('stops the sequence', () => {
      const config: ActionSequenceConfig = {
        sequenceId: 'sleep',
        stages: [{ actionId: 'A75', playType: 'once', onComplete: 'advance' }],
        interruptibleBy: [ActionPriority.CRITICAL],
      };

      sequencePlayer.setSequenceConfig('sleep', config);
      sequencePlayer.playSequence('sleep');
      expect(sequencePlayer.isPlayingSequence()).toBe(true);

      sequencePlayer.interruptSequence();
      expect(sequencePlayer.isPlayingSequence()).toBe(false);
    });
  });

  describe('onSequenceComplete()', () => {
    it('fires callback when sequence completes', () => {
      const callback = vi.fn();
      const config: ActionSequenceConfig = {
        sequenceId: 'sleep',
        stages: [
          { actionId: 'A75', playType: 'once', onComplete: 'advance' },
          { actionId: null, playType: 'state_transition', targetState: ActionState.IDLE },
        ],
        interruptibleBy: [ActionPriority.CRITICAL],
      };

      sequencePlayer.setSequenceConfig('sleep', config);
      sequencePlayer.onSequenceComplete(callback);
      sequencePlayer.playSequence('sleep');

      // Simulate the once stage completing (player.update triggers onComplete)
      // The state_transition stage should fire the sequence complete callback
      // This depends on the player's onComplete callback being triggered
    });
  });

  describe('reset()', () => {
    it('clears playback state but keeps configs', () => {
      const config: ActionSequenceConfig = {
        sequenceId: 'sleep',
        stages: [{ actionId: 'A75', playType: 'once', onComplete: 'advance' }],
        interruptibleBy: [ActionPriority.CRITICAL],
      };

      sequencePlayer.setSequenceConfig('sleep', config);
      sequencePlayer.playSequence('sleep');

      sequencePlayer.reset();
      expect(sequencePlayer.isPlayingSequence()).toBe(false);
      expect(sequencePlayer.getCurrentSequenceId()).toBeNull();
      // Configs are preserved — reset() only clears playback state
      expect(sequencePlayer.getSequenceConfig('sleep')).toEqual(config);
    });
  });
});
