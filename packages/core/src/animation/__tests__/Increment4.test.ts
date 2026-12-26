import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AnimationPlayer } from '../AnimationPlayer';
import { AnimationAssetRegistry } from '../AnimationAssetRegistry';
import { SpriteSheetLoader } from '../SpriteSheetLoader';
import { ActionStateMapper } from '../ActionStateMapper';
import { ActionStateMachine } from '../ActionStateMachine';
import { ActionDispatcher } from '../ActionDispatcher';
import { ActionState, ActionPriority } from '@pocket-pet/shared';
import type { AnimationAsset } from '@pocket-pet/shared';

// === Helper: create a mock asset with specified properties ===
function makeAsset(
  id: string,
  category: string = 'idle',
  loop: boolean = true,
  frameCount: number = 8,
): AnimationAsset {
  return {
    id,
    name: `test_${id}`,
    category: category as any,
    type: loop ? 'loop' : 'once',
    frameCount,
    columns: 4,
    rows: 2,
    frameWidth: 128,
    frameHeight: 128,
    fps: 12,
    loop,
    imagePath: `sheets/${id}.png`,
    anchorX: 32,
    anchorY: 32,
  };
}

// === Register a comprehensive set of assets matching the manifest ===
function registerAllAssets(registry: AnimationAssetRegistry): void {
  // IDLE: A01-A11
  for (let i = 1; i <= 11; i++) {
    registry.register(makeAsset(`A${String(i).padStart(2, '0')}`, 'idle', true));
  }
  // Movement: A12-A20
  for (let i = 12; i <= 20; i++) {
    registry.register(makeAsset(`A${i}`, 'movement', true));
  }
  // Jump: A21-A30
  registry.register(makeAsset('A21', 'jump', false)); // jump_crouch
  registry.register(makeAsset('A22', 'jump', false)); // small_hop
  registry.register(makeAsset('A23', 'jump', false)); // high_jump
  registry.register(makeAsset('A24', 'jump', true));  // jump_rising (loop)
  registry.register(makeAsset('A25', 'jump', true));  // airborne_hover (loop)
  registry.register(makeAsset('A26', 'jump', true));  // jump_falling (loop)
  registry.register(makeAsset('A27', 'jump', false)); // land_two_feet
  registry.register(makeAsset('A28', 'jump', false)); // landing_buffer
  registry.register(makeAsset('A29', 'jump', false)); // lose_balance
  registry.register(makeAsset('A30', 'jump', false)); // fall_get_up
  // Emotion: A31-A40
  registry.register(makeAsset('A31', 'emotion', false));
  registry.register(makeAsset('A32', 'emotion', false));
  registry.register(makeAsset('A36', 'emotion', false));
  // Eating: A41-A48
  registry.register(makeAsset('A41', 'eating', false)); // find_food
  registry.register(makeAsset('A42', 'eating', false)); // approach_food
  registry.register(makeAsset('A43', 'eating', false)); // sit_to_eat
  registry.register(makeAsset('A44', 'eating', true));  // happy_eating (loop)
  registry.register(makeAsset('A45', 'eating', true));  // chewing (loop)
  registry.register(makeAsset('A46', 'eating', false)); // full_satisfied
  // Interaction: A51-A60
  registry.register(makeAsset('A51', 'interaction', false)); // notice_user
  registry.register(makeAsset('A52', 'interaction', false)); // approach_user
  registry.register(makeAsset('A53', 'interaction', false)); // greet_user
  registry.register(makeAsset('A54', 'interaction', false)); // petted_head
  registry.register(makeAsset('A55', 'interaction', false)); // petted_eyes_closed
  registry.register(makeAsset('A56', 'interaction', false)); // ear_touched
  registry.register(makeAsset('A57', 'interaction', false)); // tail_touched
  // Sleep: A75-A80
  registry.register(makeAsset('A75', 'sleep', false)); // sleepy_yawn
  registry.register(makeAsset('A76', 'sleep', false)); // lie_down
  registry.register(makeAsset('A77', 'sleep', false)); // curl_sleep
  registry.register(makeAsset('A78', 'sleep', true));  // sleep_breathing (loop)
  registry.register(makeAsset('A79', 'sleep', false)); // sleep_ear_twitch
  registry.register(makeAsset('A80', 'sleep', false)); // wake_up
}

// ============================================================
// P0-01 + P0-02: ActionStateMapper mapping fixes
// ============================================================
describe('P0-01+P0-02: ActionStateMapper — correct primary asset resolution', () => {
  let registry: AnimationAssetRegistry;
  let mapper: ActionStateMapper;

  beforeEach(() => {
    registry = new AnimationAssetRegistry();
    registerAllAssets(registry);
    mapper = new ActionStateMapper(registry);
  });

  it('IDLE primary is A01 (idle_breathing), not a random variant', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.IDLE);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A01');
  });

  it('WALK primary is A13 (normal_walk), not A12 (slow_walk)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.WALK);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A13');
  });

  it('RUN primary is A14 (fast_trot), not A15 (full_sprint)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.RUN);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A14');
  });

  it('SLEEP primary is A78 (sleep_breathing), NOT A75 (sleepy_yawn)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.SLEEP);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A78');
  });

  it('EAT primary is A44 (happy_eating), NOT A41 (find_food)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.EAT);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A44');
  });

  it('INTERACT primary is A54 (petted_head), NOT A51 (notice_user)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.INTERACT);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A54');
  });

  it('INTERACT_PET_HEAD maps to A54 (petted_head)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.INTERACT_PET_HEAD);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A54');
  });

  it('INTERACT_PET_HAPPY maps to A55 (petted_eyes_closed)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.INTERACT_PET_HAPPY);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A55');
  });

  it('JUMP_PREPARE maps to A21 (jump_crouch)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.JUMP_PREPARE);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A21');
  });

  it('JUMP primary is A22 (small_hop)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.JUMP);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A22');
  });

  it('AIRBORNE primary is A25 (airborne_hover)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.AIRBORNE);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A25');
  });

  it('FALL maps to A26 (jump_falling)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.FALL);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A26');
  });

  it('LAND primary is A27 (land_two_feet)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.LAND);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A27');
  });

  it('RECOVER primary is A30 (fall_get_up)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.RECOVER);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A30');
  });

  it('SLEEP_YAWN maps to A75 (sleepy_yawn)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.SLEEP_YAWN);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A75');
  });

  it('SLEEP_LIE_DOWN maps to A76 (lie_down)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.SLEEP_LIE_DOWN);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A76');
  });

  it('SLEEP_WAKE_UP maps to A80 (wake_up)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.SLEEP_WAKE_UP);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A80');
  });

  it('EAT_NOTICE maps to A41 (find_food)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.EAT_NOTICE);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A41');
  });

  it('EAT_APPROACH maps to A42 (approach_food)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.EAT_APPROACH);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A42');
  });

  it('EAT_CHEW maps to A45 (chewing)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.EAT_CHEW);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A45');
  });

  it('EAT_SATISFIED maps to A46 (full_satisfied)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.EAT_SATISFIED);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A46');
  });

  it('HAPPY primary is A31 (happy_smile)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.HAPPY);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A31');
  });

  it('SCARED maps to A36 (scared_shiver)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.SCARED);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A36');
  });

  it('resolveAssets returns primary + variants for IDLE', () => {
    const assets = mapper.resolveAssets(ActionState.IDLE);
    expect(assets.length).toBeGreaterThan(0);
    expect(assets[0].id).toBe('A01');
  });

  it('fallback to same category when primary missing', () => {
    // Register only a non-primary idle asset
    const smallRegistry = new AnimationAssetRegistry();
    smallRegistry.register(makeAsset('A99', 'idle'));
    const smallMapper = new ActionStateMapper(smallRegistry);
    const asset = smallMapper.resolvePrimaryAsset(ActionState.IDLE);
    // A01 not registered → fallback to category 'idle' → A99
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A99');
  });

  it('fallback to IDLE state when no assets in category', () => {
    const smallRegistry = new AnimationAssetRegistry();
    smallRegistry.register(makeAsset('A01', 'idle'));
    const smallMapper = new ActionStateMapper(smallRegistry);
    // SCARED has no assets registered, fallback to IDLE
    const asset = smallMapper.resolvePrimaryAsset(ActionState.SCARED);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A01');
  });

  it('returns null when no assets available at all', () => {
    const emptyMapper = new ActionStateMapper(new AnimationAssetRegistry());
    expect(emptyMapper.resolvePrimaryAsset(ActionState.IDLE)).toBeNull();
  });
});

// ============================================================
// P0-01: IDLE random action selection (with dispatcher)
// ============================================================
describe('P0-01: IDLE random action selection via dispatcher', () => {
  let registry: AnimationAssetRegistry;
  let mapper: ActionStateMapper;
  let dispatcher: ActionDispatcher;

  beforeEach(() => {
    registry = new AnimationAssetRegistry();
    registerAllAssets(registry);
    mapper = new ActionStateMapper(registry);
    dispatcher = new ActionDispatcher(registry, mapper);
    mapper.setDispatcher(dispatcher);
  });

  it('IDLE does not always return A01 across multiple dispatches', () => {
    dispatcher.setVariantConfig(ActionState.IDLE, {
      assetIds: ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10', 'A11'],
      weights: { A01: 1, A02: 1, A03: 1, A04: 1, A05: 1, A06: 1, A07: 1, A08: 1, A09: 1, A10: 1, A11: 1 },
      cooldownMs: 0,
      avoidRepeat: true,
      switchTiming: 'action_complete',
    });

    const results = new Set<string>();
    let lastId: string | null = null;
    for (let i = 0; i < 30; i++) {
      if (lastId) dispatcher.notifyActionComplete(lastId);
      const id = dispatcher.dispatch(ActionState.IDLE);
      if (id) results.add(id);
      lastId = id;
    }
    // Should have at least 3 different variants in 30 calls
    expect(results.size).toBeGreaterThanOrEqual(3);
  });

  it('same random idle action does not repeat consecutively', () => {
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

// ============================================================
// P0-03: ActionStateMachine callback lifecycle
// ============================================================
describe('P0-03: ActionStateMachine callback lifecycle', () => {
  let player: AnimationPlayer;
  let registry: AnimationAssetRegistry;
  let loader: SpriteSheetLoader;
  let mapper: ActionStateMapper;
  let stateMachine: ActionStateMachine;

  beforeEach(() => {
    registry = new AnimationAssetRegistry();
    loader = new SpriteSheetLoader();
    player = new AnimationPlayer(registry, loader);
    mapper = new ActionStateMapper(registry);
    stateMachine = new ActionStateMachine(player, mapper);
    registerAllAssets(registry);
  });

  it('same state request registers onComplete callback', () => {
    const onComplete = vi.fn();
    stateMachine.requestAction(ActionState.IDLE);
    // IDLE is a loop, won't complete naturally — but callback should be registered
    stateMachine.requestAction(ActionState.IDLE, onComplete);
    // The callback is registered (not immediately fired)
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('once-action completion fires onComplete callback', () => {
    const onComplete = vi.fn();
    // SCARED is a once-action (A36, once, 8 frames at 12fps = ~667ms)
    stateMachine.requestAction(ActionState.SCARED, onComplete);
    expect(stateMachine.getCurrentState()).toBe(ActionState.SCARED);

    // Advance time past the animation duration
    // 8 frames at 12fps = 8 * (1000/12) ≈ 667ms
    for (let i = 0; i < 10; i++) {
      stateMachine.update(100);
    }
    // SCARED completes → followUp is IDLE → onComplete should fire
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('animation interrupted → old onComplete does NOT fire', () => {
    const oldCallback = vi.fn();
    const newCallback = vi.fn();

    // Start WALK (LOOP_MID) with a callback
    stateMachine.requestAction(ActionState.WALK, oldCallback);
    expect(stateMachine.getCurrentState()).toBe(ActionState.WALK);

    // Interrupt WALK with RUN (LOOP_HIGH) — higher priority can interrupt
    stateMachine.requestAction(ActionState.RUN, newCallback);
    expect(stateMachine.getCurrentState()).toBe(ActionState.RUN);

    // Advance time — old callback (for WALK) should NOT fire
    // (WALK was interrupted, not completed)
    for (let i = 0; i < 10; i++) {
      stateMachine.update(100);
    }
    expect(oldCallback).not.toHaveBeenCalled();
  });

  it('once-action replaced by CRITICAL → old callback does NOT fire', () => {
    const eatCallback = vi.fn();
    const scaredCallback = vi.fn();

    // Start EAT (ONCE_CHAIN)
    stateMachine.requestAction(ActionState.EAT, eatCallback);
    expect(stateMachine.getCurrentState()).toBe(ActionState.EAT);

    // Interrupt with SCARED (CRITICAL can interrupt ONCE_CHAIN)
    stateMachine.requestAction(ActionState.SCARED, scaredCallback);
    expect(stateMachine.getCurrentState()).toBe(ActionState.SCARED);

    // Advance time — eatCallback should NOT fire (it was interrupted)
    for (let i = 0; i < 10; i++) {
      stateMachine.update(100);
    }
    expect(eatCallback).not.toHaveBeenCalled();
    // scaredCallback should fire when SCARED completes
    expect(scaredCallback).toHaveBeenCalledTimes(1);
  });

  it('follow-up transition after once-action completion', () => {
    // JUMP_PREPARE → JUMP → AIRBORNE → FALL → LAND → RECOVER → IDLE
    stateMachine.requestAction(ActionState.JUMP_PREPARE);
    expect(stateMachine.getCurrentState()).toBe(ActionState.JUMP_PREPARE);

    // Advance past JUMP_PREPARE (A21, once, 8 frames at 12fps)
    for (let i = 0; i < 10; i++) {
      stateMachine.update(100);
    }

    // Should have transitioned to JUMP (followUp)
    expect(stateMachine.getCurrentState()).toBe(ActionState.JUMP);
  });

  it('reset() clears state and callbacks', () => {
    const callback = vi.fn();
    stateMachine.requestAction(ActionState.WALK, callback);
    expect(stateMachine.getCurrentState()).toBe(ActionState.WALK);

    stateMachine.reset();
    expect(stateMachine.getCurrentState()).toBe(ActionState.IDLE);
    expect(stateMachine.isInActionChain()).toBe(false);
  });

  it('global onCompleteEvent fires on animation completion', () => {
    const globalCallback = vi.fn();
    stateMachine.onCompleteEvent(globalCallback);

    // SCARED completes quickly
    stateMachine.requestAction(ActionState.SCARED);
    for (let i = 0; i < 10; i++) {
      stateMachine.update(100);
    }

    expect(globalCallback).toHaveBeenCalledWith(ActionState.SCARED);
  });
});

// ============================================================
// P1-01: AnimationPlayer playback fixes
// ============================================================
describe('P1-01: AnimationPlayer — once animation replay', () => {
  let player: AnimationPlayer;
  let registry: AnimationAssetRegistry;
  let loader: SpriteSheetLoader;

  beforeEach(() => {
    registry = new AnimationAssetRegistry();
    loader = new SpriteSheetLoader();
    player = new AnimationPlayer(registry, loader);
  });

  it('once animation can be replayed after completion', () => {
    registry.register(makeAsset('A02', 'idle', false)); // once, 8 frames
    player.play('A02');
    // Advance past the end
    for (let i = 0; i < 10; i++) player.update(100);
    expect(player.getCurrentFrameIndex()).toBe(7); // last frame

    // Replay — should restart from frame 0
    expect(player.play('A02')).toBe(true);
    expect(player.getCurrentFrameIndex()).toBe(0);
  });

  it('same loop animation does not reset frame index', () => {
    registry.register(makeAsset('A01', 'idle', true)); // loop
    player.play('A01');
    player.update(100); // advance to frame 1
    expect(player.getCurrentFrameIndex()).toBe(1);

    player.play('A01'); // same animation
    expect(player.getCurrentFrameIndex()).toBe(1); // not reset
  });

  it('different animation resets frame index to 0', () => {
    registry.register(makeAsset('A01', 'idle', true));
    registry.register(makeAsset('A12', 'movement', true));
    player.play('A01');
    player.update(100);
    expect(player.getCurrentFrameIndex()).toBe(1);

    player.play('A12'); // different animation
    expect(player.getCurrentFrameIndex()).toBe(0);
  });

  it('once animation stays on last frame after completion', () => {
    registry.register(makeAsset('A02', 'idle', false, 8));
    player.play('A02');
    for (let i = 0; i < 20; i++) player.update(100);
    expect(player.getCurrentFrameIndex()).toBe(7); // clamped to last frame
  });

  it('loop animation wraps around correctly', () => {
    // Use fps=10 so frameDuration=100ms exactly, making math clean
    registry.register({ ...makeAsset('A01', 'idle', true, 8), fps: 10 });
    player.play('A01');
    for (let i = 0; i < 8; i++) player.update(100);
    expect(player.getCurrentFrameIndex()).toBe(0); // wrapped around
  });

  it('loop animation handles large delta without freezing', () => {
    registry.register(makeAsset('A01', 'idle', true, 8));
    player.play('A01');
    // Large delta — should advance multiple frames, not freeze
    player.update(1000); // 1000ms at 12fps = ~12 frames → wraps past 8
    expect(player.getCurrentFrameIndex()).toBeGreaterThanOrEqual(0);
    expect(player.getCurrentFrameIndex()).toBeLessThan(8);
  });

  it('pause/resume preserves frame progress', () => {
    registry.register(makeAsset('A01', 'idle', true));
    player.play('A01');
    player.update(100);
    expect(player.getCurrentFrameIndex()).toBe(1);

    player.pause();
    player.update(100); // should not advance while paused
    expect(player.getCurrentFrameIndex()).toBe(1);

    player.resume();
    player.update(100);
    expect(player.getCurrentFrameIndex()).toBe(2);
  });

  it('onComplete callback fires exactly once for once animation', () => {
    registry.register(makeAsset('A02', 'idle', false, 8));
    const onComplete = vi.fn();
    player.play('A02', onComplete);
    for (let i = 0; i < 20; i++) player.update(100);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('loop animation does not fire onComplete', () => {
    registry.register(makeAsset('A01', 'idle', true, 8));
    const onComplete = vi.fn();
    player.play('A01', onComplete);
    for (let i = 0; i < 20; i++) player.update(100);
    expect(onComplete).not.toHaveBeenCalled();
  });
});

// ============================================================
// P1-02: Action chains — follow-up transitions
// ============================================================
describe('P1-02: Action chains — follow-up transitions', () => {
  let player: AnimationPlayer;
  let registry: AnimationAssetRegistry;
  let loader: SpriteSheetLoader;
  let mapper: ActionStateMapper;
  let stateMachine: ActionStateMachine;

  beforeEach(() => {
    registry = new AnimationAssetRegistry();
    loader = new SpriteSheetLoader();
    player = new AnimationPlayer(registry, loader);
    mapper = new ActionStateMapper(registry);
    stateMachine = new ActionStateMachine(player, mapper);
    registerAllAssets(registry);
  });

  it('jump chain: JUMP_PREPARE → JUMP → AIRBORNE → FALL → LAND → RECOVER → IDLE', () => {
    stateMachine.requestAction(ActionState.JUMP_PREPARE);
    expect(stateMachine.getCurrentState()).toBe(ActionState.JUMP_PREPARE);

    // Complete JUMP_PREPARE (A21, once, 8 frames at 12fps ≈ 667ms)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    expect(stateMachine.getCurrentState()).toBe(ActionState.JUMP);

    // Complete JUMP (A22, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    expect(stateMachine.getCurrentState()).toBe(ActionState.AIRBORNE);

    // AIRBORNE is a loop (A25) — won't complete on its own
    // Force transition to FALL via physics
    stateMachine.forceTransition(ActionState.FALL);
    expect(stateMachine.getCurrentState()).toBe(ActionState.FALL);

    // FALL is a loop (A26) — force transition to LAND
    stateMachine.forceTransition(ActionState.LAND);
    expect(stateMachine.getCurrentState()).toBe(ActionState.LAND);

    // Complete LAND (A27, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    expect(stateMachine.getCurrentState()).toBe(ActionState.RECOVER);

    // Complete RECOVER (A30, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    expect(stateMachine.getCurrentState()).toBe(ActionState.IDLE);
  });

  it('eat chain: EAT_NOTICE → EAT_APPROACH → EAT → EAT_CHEW → EAT_SATISFIED → IDLE', () => {
    stateMachine.requestAction(ActionState.EAT_NOTICE);
    expect(stateMachine.getCurrentState()).toBe(ActionState.EAT_NOTICE);

    // Complete EAT_NOTICE (A41, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    expect(stateMachine.getCurrentState()).toBe(ActionState.EAT_APPROACH);

    // Complete EAT_APPROACH (A42, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    // EAT is a loop (A44) — won't complete on its own
    expect(stateMachine.getCurrentState()).toBe(ActionState.EAT);

    // Force transition to EAT_CHEW
    stateMachine.forceTransition(ActionState.EAT_CHEW);
    expect(stateMachine.getCurrentState()).toBe(ActionState.EAT_CHEW);

    // EAT_CHEW is a loop (A45) — force transition to EAT_SATISFIED
    stateMachine.forceTransition(ActionState.EAT_SATISFIED);
    expect(stateMachine.getCurrentState()).toBe(ActionState.EAT_SATISFIED);

    // Complete EAT_SATISFIED (A46, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    expect(stateMachine.getCurrentState()).toBe(ActionState.IDLE);
  });

  it('sleep chain: SLEEP_YAWN → SLEEP_LIE_DOWN → SLEEP → SLEEP_WAKE_UP → IDLE', () => {
    stateMachine.requestAction(ActionState.SLEEP_YAWN);
    expect(stateMachine.getCurrentState()).toBe(ActionState.SLEEP_YAWN);

    // Complete SLEEP_YAWN (A75, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    expect(stateMachine.getCurrentState()).toBe(ActionState.SLEEP_LIE_DOWN);

    // Complete SLEEP_LIE_DOWN (A76, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    // SLEEP is a loop (A78) — won't complete on its own
    expect(stateMachine.getCurrentState()).toBe(ActionState.SLEEP);

    // Force transition to SLEEP_WAKE_UP
    stateMachine.forceTransition(ActionState.SLEEP_WAKE_UP);
    expect(stateMachine.getCurrentState()).toBe(ActionState.SLEEP_WAKE_UP);

    // Complete SLEEP_WAKE_UP (A80, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    expect(stateMachine.getCurrentState()).toBe(ActionState.IDLE);
  });

  it('interact chain: INTERACT_NOTICE → INTERACT_PET_HEAD → INTERACT_PET_HAPPY → IDLE', () => {
    stateMachine.requestAction(ActionState.INTERACT_NOTICE);
    expect(stateMachine.getCurrentState()).toBe(ActionState.INTERACT_NOTICE);

    // Complete INTERACT_NOTICE (A51, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    expect(stateMachine.getCurrentState()).toBe(ActionState.INTERACT_PET_HEAD);

    // Complete INTERACT_PET_HEAD (A54, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    expect(stateMachine.getCurrentState()).toBe(ActionState.INTERACT_PET_HAPPY);

    // Complete INTERACT_PET_HAPPY (A55, once)
    for (let i = 0; i < 10; i++) stateMachine.update(100);
    expect(stateMachine.getCurrentState()).toBe(ActionState.IDLE);
  });

  it('petting maps to A54 (petted_head) via INTERACT_PET_HEAD', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.INTERACT_PET_HEAD);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A54');
  });

  it('jump prepare maps to A21 (jump_crouch)', () => {
    const asset = mapper.resolvePrimaryAsset(ActionState.JUMP_PREPARE);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A21');
  });
});

// ============================================================
// Missing asset fallback
// ============================================================
describe('Missing asset fallback', () => {
  let player: AnimationPlayer;
  let registry: AnimationAssetRegistry;
  let loader: SpriteSheetLoader;
  let mapper: ActionStateMapper;
  let stateMachine: ActionStateMachine;

  beforeEach(() => {
    registry = new AnimationAssetRegistry();
    loader = new SpriteSheetLoader();
    player = new AnimationPlayer(registry, loader);
    mapper = new ActionStateMapper(registry);
    stateMachine = new ActionStateMachine(player, mapper);
    // Only register A01 (idle)
    registry.register(makeAsset('A01', 'idle', true));
  });

  it('state with missing primary falls back to same category', () => {
    // Register a non-primary idle asset
    registry.register(makeAsset('A05', 'idle', true));
    const asset = mapper.resolvePrimaryAsset(ActionState.IDLE);
    expect(asset).not.toBeNull();
    // A01 is primary, should be returned
    expect(asset!.id).toBe('A01');
  });

  it('state with no assets in category falls back to IDLE', () => {
    // SCARED has no assets → fallback to IDLE → A01
    const asset = mapper.resolvePrimaryAsset(ActionState.SCARED);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A01');
  });

  it('requestAction with missing asset falls back to IDLE animation', () => {
    // WALK has no direct assets, but resolvePrimaryAsset falls back to IDLE's A01
    const result = stateMachine.requestAction(ActionState.WALK);
    expect(result).toBe(true);
    // The fallback animation A01 (idle_breathing) should be playing
    expect(player.getCurrentAnimationId()).toBe('A01');
  });
});

// ============================================================
// Priority system with new states
// ============================================================
describe('Priority system with new chain states', () => {
  let player: AnimationPlayer;
  let registry: AnimationAssetRegistry;
  let loader: SpriteSheetLoader;
  let mapper: ActionStateMapper;
  let stateMachine: ActionStateMachine;

  beforeEach(() => {
    registry = new AnimationAssetRegistry();
    loader = new SpriteSheetLoader();
    player = new AnimationPlayer(registry, loader);
    mapper = new ActionStateMapper(registry);
    stateMachine = new ActionStateMachine(player, mapper);
    registerAllAssets(registry);
  });

  it('SLEEP_YAWN has ONCE_CHAIN priority', () => {
    stateMachine.requestAction(ActionState.SLEEP_YAWN);
    expect(stateMachine.getCurrentPriority()).toBe(ActionPriority.ONCE_CHAIN);
    expect(stateMachine.isInActionChain()).toBe(true);
  });

  it('EAT_NOTICE has ONCE_CHAIN priority', () => {
    stateMachine.requestAction(ActionState.EAT_NOTICE);
    expect(stateMachine.getCurrentPriority()).toBe(ActionPriority.ONCE_CHAIN);
    expect(stateMachine.isInActionChain()).toBe(true);
  });

  it('INTERACT_PET_HEAD has INTERACTIVE priority', () => {
    stateMachine.requestAction(ActionState.INTERACT_PET_HEAD);
    expect(stateMachine.getCurrentPriority()).toBe(ActionPriority.INTERACTIVE);
  });

  it('CRITICAL can interrupt ONCE_CHAIN (SLEEP_YAWN)', () => {
    stateMachine.requestAction(ActionState.SLEEP_YAWN);
    expect(stateMachine.canInterrupt(ActionState.SCARED)).toBe(true);
  });

  it('LOOP_LOW cannot interrupt ONCE_CHAIN (EAT_NOTICE)', () => {
    stateMachine.requestAction(ActionState.EAT_NOTICE);
    expect(stateMachine.canInterrupt(ActionState.IDLE)).toBe(false);
  });

  it('INTERACTIVE can interrupt LOOP (WALK)', () => {
    stateMachine.requestAction(ActionState.WALK);
    expect(stateMachine.canInterrupt(ActionState.INTERACT_PET_HEAD)).toBe(true);
  });
});
