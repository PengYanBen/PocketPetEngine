import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AnimationController } from '../src/animation/AnimationController';
import { AnimationPlayer } from '../src/animation/AnimationPlayer';
import { AnimationAssetRegistry } from '../src/animation/AnimationAssetRegistry';
import { SpriteSheetLoader } from '../src/animation/SpriteSheetLoader';
import { ManifestParser } from '../src/animation/ManifestParser';
import { ActionStateMachine } from '../src/animation/ActionStateMachine';
import { ActionStateMapper } from '../src/animation/ActionStateMapper';
import { ActionState, ActionPriority } from '@pocket-pet/shared';
import type { AnimationAsset, ActionsManifest, FrameSlice } from '@pocket-pet/shared';

// === Mock Image for Sprite Sheet (512×256, 4 columns × 2 rows) ===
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

class MockImageError {
  private _src = '';
  onload: (() => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  naturalWidth = 0;
  naturalHeight = 0;
  width = 0;
  height = 0;
  complete = false;

  get src(): string {
    return this._src;
  }

  set src(value: string) {
    this._src = value;
    Promise.resolve().then(() => {
      if (this.onerror) this.onerror(new ErrorEvent('error'));
    });
  }
}

// === Build a mock ActionsManifest with a subset of actions ===
function makeMockManifest(): ActionsManifest {
  return {
    character: { name: 'Pikachu', masterSprite: 'pikachu.png', size: { width: 128, height: 128 }, format: 'RGBA PNG' },
    spriteSheetSpec: {
      frameSize: { width: 128, height: 128 },
      framesPerSheet: 8,
      grid: { columns: 4, rows: 2 },
      sheetSize: { width: 512, height: 256 },
      format: 'RGBA PNG',
      transparentBackground: true,
    },
    actions: [
      { id: 'A01', name: 'idle_breathing', status: 'generated', sheet: 'sheets/A01.png', category: 'idle' },
      { id: 'A12', name: 'slow_walk', status: 'generated', sheet: 'sheets/A12.png', category: 'movement' },
      { id: 'A14', name: 'fast_trot', status: 'generated', sheet: 'sheets/A14.png', category: 'movement' },
      { id: 'A21', name: 'jump_crouch', status: 'generated', sheet: 'sheets/A21.png', category: 'jump' },
      { id: 'A22', name: 'small_hop', status: 'generated', sheet: 'sheets/A22.png', category: 'jump' },
      { id: 'A24', name: 'jump_rising', status: 'generated', sheet: 'sheets/A24.png', category: 'jump' },
      { id: 'A25', name: 'airborne_hover', status: 'generated', sheet: 'sheets/A25.png', category: 'jump' },
      { id: 'A26', name: 'jump_falling', status: 'generated', sheet: 'sheets/A26.png', category: 'jump' },
      { id: 'A27', name: 'land_two_feet', status: 'generated', sheet: 'sheets/A27.png', category: 'jump' },
      { id: 'A29', name: 'lose_balance', status: 'generated', sheet: 'sheets/A29.png', category: 'jump' },
      { id: 'A31', name: 'happy_smile', status: 'generated', sheet: 'sheets/A31.png', category: 'emotion' },
      { id: 'A36', name: 'scared_shiver', status: 'generated', sheet: 'sheets/A36.png', category: 'emotion' },
      { id: 'A41', name: 'find_food', status: 'generated', sheet: 'sheets/A41.png', category: 'eating' },
      { id: 'A51', name: 'notice_user', status: 'generated', sheet: 'sheets/A51.png', category: 'interaction' },
      { id: 'A75', name: 'sleepy_yawn', status: 'generated', sheet: 'sheets/A75.png', category: 'sleep' },
    ],
  };
}

// ============================================================
// ManifestParser tests
// ============================================================
describe('ManifestParser', () => {
  it('parse converts actions to AnimationAsset[]', () => {
    const parser = new ManifestParser();
    const manifest = makeMockManifest();
    const assets = parser.parse(manifest);

    expect(assets.length).toBe(15);
    expect(assets[0].id).toBe('A01');
    expect(assets[0].name).toBe('idle_breathing');
    expect(assets[0].category).toBe('idle');
    expect(assets[0].frameCount).toBe(8);
    expect(assets[0].columns).toBe(4);
    expect(assets[0].rows).toBe(2);
    expect(assets[0].frameWidth).toBe(128);
    expect(assets[0].frameHeight).toBe(128);
    expect(assets[0].fps).toBe(12);
    expect(assets[0].imagePath).toBe('/sheets/A01.png');
  });

  it('inferPlayType returns loop for idle/movement categories and sleep_breathing', () => {
    const parser = new ManifestParser();
    const manifest = makeMockManifest();
    const assets = parser.parse(manifest);

    const idle = assets.find((a) => a.id === 'A01')!;
    const walk = assets.find((a) => a.id === 'A12')!;
    const sleepYawn = assets.find((a) => a.id === 'A75')!;

    expect(idle.loop).toBe(true);
    expect(walk.loop).toBe(true);
    // sleepy_yawn is now 'once' — only sleep_breathing is loop in sleep category
    expect(sleepYawn.loop).toBe(false);
  });

  it('inferPlayType returns once for jump/emotion/eating/interaction categories', () => {
    const parser = new ManifestParser();
    const manifest = makeMockManifest();
    const assets = parser.parse(manifest);

    const jump = assets.find((a) => a.id === 'A21')!;
    const emotion = assets.find((a) => a.id === 'A31')!;
    const eating = assets.find((a) => a.id === 'A41')!;
    const interaction = assets.find((a) => a.id === 'A51')!;

    expect(jump.loop).toBe(false);
    expect(emotion.loop).toBe(false);
    expect(eating.loop).toBe(false);
    expect(interaction.loop).toBe(false);
  });

  it('inferPlayType returns loop for sustained-state names (jump_rising, airborne_hover, jump_falling)', () => {
    const parser = new ManifestParser();
    const manifest = makeMockManifest();
    const assets = parser.parse(manifest);

    const rising = assets.find((a) => a.name === 'jump_rising')!;
    const hover = assets.find((a) => a.name === 'airborne_hover')!;
    const falling = assets.find((a) => a.name === 'jump_falling')!;

    expect(rising.loop).toBe(true);
    expect(hover.loop).toBe(true);
    expect(falling.loop).toBe(true);
  });

  it('parse filters out non-generated actions', () => {
    const parser = new ManifestParser();
    const manifest = makeMockManifest();
    manifest.actions[0].status = 'pending';

    const assets = parser.parse(manifest);
    expect(assets.length).toBe(14);
    expect(assets.find((a) => a.id === 'A01')).toBeUndefined();
  });
});

// ============================================================
// SpriteSheetLoader tests
// ============================================================
describe('SpriteSheetLoader', () => {
  let loader: SpriteSheetLoader;

  beforeEach(() => {
    (global as any).Image = MockSpriteSheetImage;
    loader = new SpriteSheetLoader();
  });

  it('load returns LoadedSpriteSheet with correct frame coords', async () => {
    const sheet = await loader.load('test.png', 4, 2);

    expect(sheet).not.toBeNull();
    expect(sheet!.columns).toBe(4);
    expect(sheet!.rows).toBe(2);
    expect(sheet!.frameWidth).toBe(128);
    expect(sheet!.frameHeight).toBe(128);
    expect(sheet!.frameCount).toBe(8);

    // Frame 0: top-left
    const f0 = sheet!.getFrameCoords(0);
    expect(f0).toEqual({ sx: 0, sy: 0, sw: 128, sh: 128 });

    // Frame 1: next column
    const f1 = sheet!.getFrameCoords(1);
    expect(f1).toEqual({ sx: 128, sy: 0, sw: 128, sh: 128 });

    // Frame 4: second row, first column
    const f4 = sheet!.getFrameCoords(4);
    expect(f4).toEqual({ sx: 0, sy: 128, sw: 128, sh: 128 });

    // Frame 7: second row, last column
    const f7 = sheet!.getFrameCoords(7);
    expect(f7).toEqual({ sx: 384, sy: 128, sw: 128, sh: 128 });
  });

  it('load caches by path — second call returns same instance', async () => {
    const sheet1 = await loader.load('cached.png', 4, 2);
    const sheet2 = await loader.load('cached.png', 4, 2);

    expect(sheet1).toBe(sheet2);
  });

  it('getCached returns null for uncached path', () => {
    expect(loader.getCached('never-loaded.png')).toBeNull();
  });

  it('getCached returns sheet after load', async () => {
    await loader.load('cached2.png', 4, 2);
    const sheet = loader.getCached('cached2.png');
    expect(sheet).not.toBeNull();
    expect(sheet!.columns).toBe(4);
  });

  it('load returns null on image error', async () => {
    (global as any).Image = MockImageError;
    const sheet = await loader.load('error.png', 4, 2);
    expect(sheet).toBeNull();
  });

  it('getFrameCoords wraps around with modulo', async () => {
    const sheet = await loader.load('wrap.png', 4, 2);
    // Frame 8 should wrap to frame 0
    const f8 = sheet!.getFrameCoords(8);
    const f0 = sheet!.getFrameCoords(0);
    expect(f8).toEqual(f0);
  });

  it('dispose clears cache', async () => {
    await loader.load('disposable.png', 4, 2);
    expect(loader.getCached('disposable.png')).not.toBeNull();
    loader.dispose();
    expect(loader.getCached('disposable.png')).toBeNull();
  });
});

// ============================================================
// AnimationAssetRegistry tests
// ============================================================
describe('AnimationAssetRegistry', () => {
  let registry: AnimationAssetRegistry;

  const makeAsset = (id: string, category: string = 'idle'): AnimationAsset => ({
    id,
    name: `test_${id}`,
    category: category as any,
    type: 'loop',
    frameCount: 8,
    columns: 4,
    rows: 2,
    frameWidth: 128,
    frameHeight: 128,
    fps: 12,
    loop: true,
    imagePath: `sheets/${id}.png`,
    anchorX: 32,
    anchorY: 32,
  });

  beforeEach(() => {
    registry = new AnimationAssetRegistry();
  });

  it('register and getById', () => {
    registry.register(makeAsset('A01'));
    expect(registry.getById('A01')).not.toBeNull();
    expect(registry.getById('A01')!.id).toBe('A01');
  });

  it('getById returns null for unknown id', () => {
    expect(registry.getById('unknown')).toBeNull();
  });

  it('registerMany registers multiple assets', () => {
    registry.registerMany([makeAsset('A01'), makeAsset('A02'), makeAsset('A03')]);
    expect(registry.getAll().length).toBe(3);
  });

  it('getByCategory returns assets in that category', () => {
    registry.registerMany([makeAsset('A01', 'idle'), makeAsset('A12', 'movement')]);
    expect(registry.getByCategory('idle').length).toBe(1);
    expect(registry.getByCategory('movement').length).toBe(1);
  });

  it('searchByName finds assets by keyword', () => {
    registry.register(makeAsset('A01'));
    expect(registry.searchByName('test_A01').length).toBe(1);
    expect(registry.searchByName('nonexistent').length).toBe(0);
  });

  it('setLoadStatus and isReady', () => {
    registry.register(makeAsset('A01'));
    expect(registry.isReady('A01')).toBe(false);
    registry.setLoadStatus('A01', 'ready');
    expect(registry.isReady('A01')).toBe(true);
  });

  it('dispose clears all data', () => {
    registry.registerMany([makeAsset('A01'), makeAsset('A02')]);
    registry.dispose();
    expect(registry.getAll().length).toBe(0);
  });
});

// ============================================================
// AnimationController Sprite Sheet mode tests
// ============================================================
describe('AnimationController (Sprite Sheet mode)', () => {
  let controller: AnimationController;

  beforeEach(() => {
    (global as any).Image = MockSpriteSheetImage;
    controller = new AnimationController();
  });

  it('isSpriteSheetMode is false before loadFromManifest', () => {
    expect(controller.isSpriteSheetMode()).toBe(false);
  });

  it('loadFromManifest sets loadStatus to ready on success', async () => {
    await controller.loadFromManifest(makeMockManifest());
    expect(controller.getLoadStatus()).toBe('ready');
    expect(controller.isSpriteSheetMode()).toBe(true);
  });

  it('loadFromManifest sets loadStatus to error on failure', async () => {
    (global as any).Image = MockImageError;
    await controller.loadFromManifest(makeMockManifest());
    expect(controller.getLoadStatus()).toBe('error');
    expect(controller.getLoadError()).toContain('Failed to load');
  });

  it('hasAnimation returns true for registered assets', async () => {
    await controller.loadFromManifest(makeMockManifest());
    expect(controller.hasAnimation('A01')).toBe(true);
    expect(controller.hasAnimation('unknown')).toBe(false);
  });

  it('isAnimationReady returns true for loaded Sprite Sheets', async () => {
    await controller.loadFromManifest(makeMockManifest());
    expect(controller.isAnimationReady('A01')).toBe(true);
  });

  it('play in Sprite Sheet mode delegates to AnimationPlayer', async () => {
    await controller.loadFromManifest(makeMockManifest());
    expect(controller.play('A01')).toBe(true);
    expect(controller.getCurrentAnimationId()).toBe('A01');
  });

  it('play returns false for unknown animation in Sprite Sheet mode', async () => {
    await controller.loadFromManifest(makeMockManifest());
    expect(controller.play('unknown')).toBe(false);
  });

  it('getFrameSlice returns correct slice in Sprite Sheet mode', async () => {
    await controller.loadFromManifest(makeMockManifest());
    controller.play('A01');
    const slice = controller.getFrameSlice();
    expect(slice).not.toBeNull();
    expect(slice!.image).toBeInstanceOf(MockSpriteSheetImage);
    // Frame 0: sx=0, sy=0, sw=128, sh=128
    expect(slice!.sx).toBe(0);
    expect(slice!.sy).toBe(0);
    expect(slice!.sw).toBe(128);
    expect(slice!.sh).toBe(128);
  });

  it('getFrameSlice returns null when no animation playing', async () => {
    await controller.loadFromManifest(makeMockManifest());
    expect(controller.getFrameSlice()).toBeNull();
  });

  it('update advances frame in Sprite Sheet mode', async () => {
    await controller.loadFromManifest(makeMockManifest());
    controller.play('A01'); // fps=12, frameDuration≈83ms
    controller.update(100);
    expect(controller.getCurrentFrame()).toBe(1);
  });

  it('getAnchor returns anchor from asset', async () => {
    await controller.loadFromManifest(makeMockManifest());
    controller.play('A01');
    const anchor = controller.getAnchor();
    expect(anchor).toEqual({ x: 32, y: 32 });
  });

  it('getAnchor returns null when no animation playing', async () => {
    await controller.loadFromManifest(makeMockManifest());
    expect(controller.getAnchor()).toBeNull();
  });

  it('pause and resume work in Sprite Sheet mode', async () => {
    await controller.loadFromManifest(makeMockManifest());
    controller.play('A01');
    controller.pause();
    controller.update(100);
    expect(controller.getCurrentFrame()).toBe(0);
    controller.resume();
    controller.update(100);
    expect(controller.getCurrentFrame()).toBe(1);
  });

  it('stop resets state in Sprite Sheet mode', async () => {
    await controller.loadFromManifest(makeMockManifest());
    controller.play('A01');
    controller.update(100);
    controller.stop();
    expect(controller.getCurrentAnimationId()).toBeNull();
    expect(controller.getCurrentFrame()).toBe(0);
  });

  it('getLoadedAnimationIds returns all ready asset ids', async () => {
    await controller.loadFromManifest(makeMockManifest());
    const ids = controller.getLoadedAnimationIds();
    expect(ids.length).toBe(15);
    expect(ids).toContain('A01');
    expect(ids).toContain('A36');
  });

  it('dispose clears Sprite Sheet mode state', async () => {
    await controller.loadFromManifest(makeMockManifest());
    controller.play('A01');
    controller.dispose();
    expect(controller.isSpriteSheetMode()).toBe(false);
    expect(controller.getLoadStatus()).toBe('idle');
  });

  it('getPlayer returns the internal AnimationPlayer', () => {
    const player = controller.getPlayer();
    expect(player).toBeInstanceOf(AnimationPlayer);
  });

  it('getRegistry returns the internal AnimationAssetRegistry', () => {
    const registry = controller.getRegistry();
    expect(registry).toBeInstanceOf(AnimationAssetRegistry);
  });
});

// ============================================================
// ActionStateMachine tests
// ============================================================
describe('ActionStateMachine', () => {
  let player: AnimationPlayer;
  let registry: AnimationAssetRegistry;
  let loader: SpriteSheetLoader;
  let mapper: ActionStateMapper;
  let stateMachine: ActionStateMachine;

  const makeAsset = (id: string): AnimationAsset => ({
    id,
    name: `test_${id}`,
    category: 'idle',
    type: 'loop',
    frameCount: 8,
    columns: 4,
    rows: 2,
    frameWidth: 128,
    frameHeight: 128,
    fps: 12,
    loop: true,
    imagePath: `sheets/${id}.png`,
    anchorX: 32,
    anchorY: 32,
  });

  beforeEach(() => {
    (global as any).Image = MockSpriteSheetImage;
    registry = new AnimationAssetRegistry();
    loader = new SpriteSheetLoader();
    player = new AnimationPlayer(registry, loader);
    mapper = new ActionStateMapper(registry);
    stateMachine = new ActionStateMachine(player, mapper);

    // Register a minimal set of assets for testing
    registry.registerMany([
      makeAsset('A01'), // idle
      makeAsset('A12'), // walk
      makeAsset('A14'), // run
      makeAsset('A22'), // jump
      makeAsset('A36'), // scared
      makeAsset('A41'), // eat
      makeAsset('A31'), // happy
      makeAsset('A51'), // interact
    ]);
  });

  it('getCurrentState starts at IDLE', () => {
    expect(stateMachine.getCurrentState()).toBe(ActionState.IDLE);
  });

  it('requestAction transitions to WALK', () => {
    expect(stateMachine.requestAction(ActionState.WALK)).toBe(true);
    expect(stateMachine.getCurrentState()).toBe(ActionState.WALK);
  });

  it('requestAction to same state returns true without resetting', () => {
    stateMachine.requestAction(ActionState.WALK);
    expect(stateMachine.requestAction(ActionState.WALK)).toBe(true);
    expect(stateMachine.getCurrentState()).toBe(ActionState.WALK);
  });

  it('CRITICAL (SCARED) can interrupt ONCE_CHAIN (EAT)', () => {
    stateMachine.requestAction(ActionState.EAT);
    expect(stateMachine.isInActionChain()).toBe(true);
    expect(stateMachine.requestAction(ActionState.SCARED)).toBe(true);
    expect(stateMachine.getCurrentState()).toBe(ActionState.SCARED);
  });

  it('LOOP_LOW (IDLE) cannot interrupt ONCE_CHAIN (EAT)', () => {
    stateMachine.requestAction(ActionState.EAT);
    expect(stateMachine.requestAction(ActionState.IDLE)).toBe(false);
    expect(stateMachine.getCurrentState()).toBe(ActionState.EAT);
  });

  it('INTERACTIVE (HAPPY) can interrupt LOOP (WALK)', () => {
    stateMachine.requestAction(ActionState.WALK);
    expect(stateMachine.requestAction(ActionState.HAPPY)).toBe(true);
    expect(stateMachine.getCurrentState()).toBe(ActionState.HAPPY);
  });

  it('INTERACTIVE (HAPPY) cannot interrupt ONCE_CHAIN (EAT)', () => {
    stateMachine.requestAction(ActionState.EAT);
    expect(stateMachine.requestAction(ActionState.HAPPY)).toBe(false);
    expect(stateMachine.getCurrentState()).toBe(ActionState.EAT);
  });

  it('LOOP_HIGH (RUN) can interrupt LOOP_MID (WALK)', () => {
    stateMachine.requestAction(ActionState.WALK);
    expect(stateMachine.requestAction(ActionState.RUN)).toBe(true);
    expect(stateMachine.getCurrentState()).toBe(ActionState.RUN);
  });

  it('LOOP_MID (WALK) cannot interrupt LOOP_HIGH (RUN)', () => {
    stateMachine.requestAction(ActionState.RUN);
    expect(stateMachine.requestAction(ActionState.WALK)).toBe(false);
    expect(stateMachine.getCurrentState()).toBe(ActionState.RUN);
  });

  it('forceTransition bypasses priority checks', () => {
    stateMachine.requestAction(ActionState.EAT);
    stateMachine.forceTransition(ActionState.IDLE);
    expect(stateMachine.getCurrentState()).toBe(ActionState.IDLE);
  });

  it('canInterrupt returns false for same state', () => {
    stateMachine.requestAction(ActionState.WALK);
    expect(stateMachine.canInterrupt(ActionState.WALK)).toBe(false);
  });

  it('canInterrupt returns true for CRITICAL vs anything', () => {
    stateMachine.requestAction(ActionState.EAT);
    expect(stateMachine.canInterrupt(ActionState.SCARED)).toBe(true);
  });

  it('getCurrentPriority returns correct priority', () => {
    stateMachine.requestAction(ActionState.IDLE);
    expect(stateMachine.getCurrentPriority()).toBe(ActionPriority.LOOP_LOW);

    stateMachine.requestAction(ActionState.RUN);
    expect(stateMachine.getCurrentPriority()).toBe(ActionPriority.LOOP_HIGH);

    stateMachine.requestAction(ActionState.SCARED);
    expect(stateMachine.getCurrentPriority()).toBe(ActionPriority.CRITICAL);
  });

  it('onStateChange callback fires on transition', () => {
    const callback = vi.fn();
    stateMachine.onStateChange(callback);
    stateMachine.requestAction(ActionState.WALK);
    expect(callback).toHaveBeenCalledWith(ActionState.WALK, ActionState.IDLE);
  });

  it('setFollowUp and getFollowUp work', () => {
    stateMachine.setFollowUp(ActionState.HAPPY, ActionState.IDLE);
    expect(stateMachine.getFollowUp(ActionState.HAPPY)).toBe(ActionState.IDLE);
  });

  it('getFollowUp returns null for unmapped state', () => {
    expect(stateMachine.getFollowUp(ActionState.WALK)).toBeNull();
  });
});

// ============================================================
// ActionStateMapper tests
// ============================================================
describe('ActionStateMapper', () => {
  let registry: AnimationAssetRegistry;
  let mapper: ActionStateMapper;

  const makeAsset = (id: string, category: string = 'idle'): AnimationAsset => ({
    id,
    name: `test_${id}`,
    category: category as any,
    type: 'loop',
    frameCount: 8,
    columns: 4,
    rows: 2,
    frameWidth: 128,
    frameHeight: 128,
    fps: 12,
    loop: true,
    imagePath: `sheets/${id}.png`,
    anchorX: 32,
    anchorY: 32,
  });

  beforeEach(() => {
    registry = new AnimationAssetRegistry();
    mapper = new ActionStateMapper(registry);
  });

  it('resolvePrimaryAsset returns the first primary asset for IDLE', () => {
    registry.register(makeAsset('A01', 'idle'));
    const asset = mapper.resolvePrimaryAsset(ActionState.IDLE);
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe('A01');
  });

  it('resolvePrimaryAsset returns null when no assets registered', () => {
    expect(mapper.resolvePrimaryAsset(ActionState.IDLE)).toBeNull();
  });

  it('resolveAssets falls back to same category when primary ids missing', () => {
    // Register an idle asset that's NOT in the primary list
    registry.register(makeAsset('A99', 'idle'));
    const assets = mapper.resolveAssets(ActionState.IDLE);
    expect(assets.length).toBeGreaterThan(0);
    // Should find A99 via category fallback
    expect(assets.some((a) => a.id === 'A99')).toBe(true);
  });

  it('getFallbackChain returns primary → category → IDLE fallback', () => {
    registry.register(makeAsset('A01', 'idle'));
    const chain = mapper.getFallbackChain(ActionState.IDLE);
    expect(chain.length).toBeGreaterThan(0);
    expect(chain[0].id).toBe('A01');
  });
});

// ============================================================
// AnimationPlayer tests
// ============================================================
describe('AnimationPlayer', () => {
  let player: AnimationPlayer;
  let registry: AnimationAssetRegistry;
  let loader: SpriteSheetLoader;

  const makeAsset = (id: string, loop: boolean = true): AnimationAsset => ({
    id,
    name: `test_${id}`,
    category: 'idle',
    type: loop ? 'loop' : 'once',
    frameCount: 8,
    columns: 4,
    rows: 2,
    frameWidth: 128,
    frameHeight: 128,
    fps: 12,
    loop,
    imagePath: `sheets/${id}.png`,
    anchorX: 32,
    anchorY: 32,
  });

  beforeEach(() => {
    (global as any).Image = MockSpriteSheetImage;
    registry = new AnimationAssetRegistry();
    loader = new SpriteSheetLoader();
    player = new AnimationPlayer(registry, loader);
  });

  it('play returns false for unknown animation', () => {
    expect(player.play('unknown')).toBe(false);
  });

  it('play returns true for registered animation', () => {
    registry.register(makeAsset('A01'));
    expect(player.play('A01')).toBe(true);
    expect(player.getCurrentAnimationId()).toBe('A01');
  });

  it('same animation play does not reset frame index', () => {
    registry.register(makeAsset('A01'));
    player.play('A01');
    player.update(100); // advance to frame 1
    expect(player.getCurrentFrameIndex()).toBe(1);
    player.play('A01'); // same animation
    expect(player.getCurrentFrameIndex()).toBe(1); // not reset
  });

  it('update advances frame based on fps', () => {
    registry.register(makeAsset('A01')); // fps=12, frameDuration≈83ms
    player.play('A01');
    player.update(100);
    expect(player.getCurrentFrameIndex()).toBe(1);
  });

  it('loop animation wraps around', () => {
    registry.register({ ...makeAsset('A01', true), fps: 10 }); // fps=10, frameDuration=100ms
    player.play('A01');
    // Advance 8 frames (full cycle) — each update(100) = exactly 1 frame at fps=10
    for (let i = 0; i < 8; i++) player.update(100);
    expect(player.getCurrentFrameIndex()).toBe(0); // wrapped
  });

  it('once animation clamps to last frame', () => {
    registry.register(makeAsset('A02', false)); // once
    player.play('A02');
    // Advance past the end
    for (let i = 0; i < 10; i++) player.update(100);
    expect(player.getCurrentFrameIndex()).toBe(7); // last frame
  });

  it('onComplete callback fires for once animation', () => {
    registry.register(makeAsset('A02', false)); // once, 8 frames
    const onComplete = vi.fn();
    player.play('A02', onComplete);
    // Advance past the end
    for (let i = 0; i < 10; i++) player.update(100);
    expect(onComplete).toHaveBeenCalled();
  });

  it('pause stops advancement', () => {
    registry.register(makeAsset('A01'));
    player.play('A01');
    player.pause();
    player.update(100);
    expect(player.getCurrentFrameIndex()).toBe(0);
  });

  it('resume continues advancement', () => {
    registry.register(makeAsset('A01'));
    player.play('A01');
    player.pause();
    player.update(100);
    player.resume();
    player.update(100);
    expect(player.getCurrentFrameIndex()).toBe(1);
  });

  it('stop resets all state', () => {
    registry.register(makeAsset('A01'));
    player.play('A01');
    player.update(100);
    player.stop();
    expect(player.getCurrentAnimationId()).toBeNull();
    expect(player.getCurrentFrameIndex()).toBe(0);
  });

  it('getFrameSlice returns null when no animation playing', () => {
    expect(player.getFrameSlice()).toBeNull();
  });

  it('getFrameSlice returns correct coords for frame 0', async () => {
    registry.register(makeAsset('A01'));
    await loader.load('sheets/A01.png', 4, 2);
    player.play('A01');
    const slice = player.getFrameSlice();
    expect(slice).not.toBeNull();
    expect(slice!.sx).toBe(0);
    expect(slice!.sy).toBe(0);
    expect(slice!.sw).toBe(128);
    expect(slice!.sh).toBe(128);
  });

  it('setFrameIndex manually sets frame index', () => {
    registry.register(makeAsset('A01'));
    player.play('A01');
    player.setFrameIndex(5);
    expect(player.getCurrentFrameIndex()).toBe(5);
  });

  it('setFrameIndex clamps to valid range', () => {
    registry.register(makeAsset('A01'));
    player.play('A01');
    player.setFrameIndex(100);
    expect(player.getCurrentFrameIndex()).toBe(7); // max frame
    player.setFrameIndex(-1);
    expect(player.getCurrentFrameIndex()).toBe(0); // min frame
  });

  it('isPlaying returns true when playing, false when paused', () => {
    registry.register(makeAsset('A01'));
    player.play('A01');
    expect(player.isPlaying()).toBe(true);
    player.pause();
    expect(player.isPlaying()).toBe(false);
  });
});
