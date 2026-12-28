import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ActionState } from '@pocket-pet/shared';
import { ManifestParser } from '../src/animation/ManifestParser';
import { AnimationAssetRegistry } from '../src/animation/AnimationAssetRegistry';
import { ActionStateMapper } from '../src/animation/ActionStateMapper';
import { ActionStateMachine } from '../src/animation/ActionStateMachine';

// Fake player: records the currently playing asset id; no real image loading needed.
class FakePlayer {
  current: string | null = null;
  play(id: string, _cb?: () => void): boolean { this.current = id; return true; }
  update(_dt?: number): void {}
  stop(): void { this.current = null; }
  pause(): void {}
  resume(): void {}
}

function build() {
  const manifestPath = resolve(process.cwd(), 'spriteSheet/manifests/actions.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  const assets = new ManifestParser().parse(manifest);
  const registry = new AnimationAssetRegistry();
  registry.registerMany(assets);
  const mapper = new ActionStateMapper(registry);
  const player = new FakePlayer();
  const machine = new ActionStateMachine(player as any, mapper);
  return { registry, mapper, player, machine };
}

describe('Animation <-> ActionState mapping correctness', () => {
  it('maps each core state to an asset of the correct category', () => {
    const { mapper } = build();
    const expected: Array<[ActionState, string]> = [
      [ActionState.IDLE, 'idle'],
      [ActionState.WALK, 'movement'],
      [ActionState.RUN, 'movement'],
      [ActionState.JUMP, 'jump'],
      [ActionState.HAPPY, 'emotion'],
      [ActionState.SCARED, 'emotion'],
      [ActionState.SLEEP, 'sleep'],
      [ActionState.EAT, 'eating'],
      [ActionState.INTERACT, 'interaction'],
    ];
    for (const [state, cat] of expected) {
      const asset = mapper.resolvePrimaryAsset(state);
      expect(asset, `${state} should resolve an asset`).toBeTruthy();
      expect(asset!.category, `${state} category`).toBe(cat);
    }
  });

  it('WALK resolves to a walk animation (A12/A13), NOT look_around', () => {
    const { mapper } = build();
    const walk = mapper.resolvePrimaryAsset(ActionState.WALK)!;
    expect(['A12', 'A13']).toContain(walk.id);
    const run = mapper.resolvePrimaryAsset(ActionState.RUN)!;
    expect(['A14', 'A15']).toContain(run.id);
  });

  it('REGRESSION: forceTransition re-syncs after a stale direct-play (WALK must not stay on look_around)', () => {
    const { player, machine, registry } = build();
    machine.forceTransition(ActionState.WALK);
    expect(['A12', 'A13']).toContain(player.current);

    // Simulate a LOOK_AROUND behavior directly playing A20 (bypassing the state machine)
    // which used to leave the machine stale and the walk animation stuck on look_around.
    player.play('A20');

    // With the fix, syncAnimationToBehavior forces WALK again on behavior change -> re-plays walk.
    machine.forceTransition(ActionState.WALK);
    expect(['A12', 'A13']).toContain(player.current);

    // And downgrades work correctly (WALK -> IDLE must actually switch to idle).
    machine.forceTransition(ActionState.IDLE);
    expect(registry.getById(player.current!)!.category).toBe('idle');
  });

  it('REGRESSION: requestAction cannot downgrade WALK->IDLE (this is why we forceTransition)', () => {
    const { machine } = build();
    expect(machine.requestAction(ActionState.WALK)).toBe(true);
    // IDLE is lower priority than WALK -> rejected by the old path (root cause of stuck anims)
    expect(machine.requestAction(ActionState.IDLE)).toBe(false);
  });
});
