import { describe, it, expect, beforeEach } from 'vitest';
import { PetRuntime } from '../src/runtime/PetRuntime';
import { ActionState, AnimationCategory } from '@pocket-pet/shared';

describe('PetRuntime — animation interfaces', () => {
  let runtime: PetRuntime;

  beforeEach(() => {
    runtime = new PetRuntime();
    runtime.initialize();
  });

  afterEach(() => {
    runtime.dispose();
  });

  describe('playById()', () => {
    it('returns false when not in sprite sheet mode (no animations loaded)', () => {
      expect(runtime.playById('A01')).toBe(false);
    });
  });

  describe('playByState()', () => {
    it('returns false when not initialized', () => {
      const rt = new PetRuntime();
      expect(rt.playByState(ActionState.IDLE)).toBe(false);
    });

    it('returns true when initialized (even without animations loaded)', () => {
      // playByState delegates to actionStateMachine.requestAction
      // which will try to resolve an asset and may degrade to IDLE
      // The return value is true because the call was accepted
      expect(runtime.playByState(ActionState.IDLE)).toBe(true);
    });
  });

  describe('playSequence()', () => {
    it('returns false for unknown sequence', () => {
      expect(runtime.playSequence('unknown')).toBe(false);
    });

    it('returns true for configured sleep sequence', () => {
      // Sleep sequence is configured during initialize()
      // But without animations loaded, the player may not actually play
      // The sequence config exists, so playSequence should return true
      expect(runtime.playSequence('sleep')).toBe(true);
    });

    it('returns true for configured eat sequence', () => {
      expect(runtime.playSequence('eat')).toBe(true);
    });
  });

  describe('queryByCategory()', () => {
    it('returns empty array when not in sprite sheet mode', () => {
      expect(runtime.queryByCategory('idle' as AnimationCategory)).toEqual([]);
    });

    it('returns empty array for any category when no animations loaded', () => {
      expect(runtime.queryByCategory('sleep' as AnimationCategory)).toEqual([]);
      expect(runtime.queryByCategory('movement' as AnimationCategory)).toEqual([]);
    });
  });

  describe('dispose()', () => {
    it('cleans up actionDispatcher and actionSequencePlayer', () => {
      // After dispose, playSequence should return false
      runtime.dispose();
      expect(runtime.playSequence('sleep')).toBe(false);
      expect(runtime.playByState(ActionState.IDLE)).toBe(false);
    });
  });
});
