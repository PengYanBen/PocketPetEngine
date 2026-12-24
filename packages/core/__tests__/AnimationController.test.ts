import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AnimationController } from '../src/animation/AnimationController';
import type { AnimationDefinition } from '@pocket-pet/shared';

// Mock Image that simulates async loading via microtask
class MockImage {
  private _src = '';
  onload: (() => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  naturalWidth = 64;
  naturalHeight = 64;
  width = 64;
  height = 64;

  get src(): string {
    return this._src;
  }

  set src(value: string) {
    this._src = value;
    // Simulate async load — fire onload on next microtask
    Promise.resolve().then(() => {
      if (this.onload) {
        this.onload();
      }
    });
  }
}

// Mock Image that always fails to load
class MockImageError {
  private _src = '';
  onload: (() => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  naturalWidth = 0;
  naturalHeight = 0;
  width = 0;
  height = 0;

  get src(): string {
    return this._src;
  }

  set src(value: string) {
    this._src = value;
    // Simulate async load failure — fire onerror on next microtask
    Promise.resolve().then(() => {
      if (this.onerror) {
        this.onerror(new ErrorEvent('error'));
      }
    });
  }
}

// Mock Image that loads but has naturalWidth = 0 (corrupt image)
class MockImageZeroWidth {
  private _src = '';
  onload: (() => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  naturalWidth = 0;
  naturalHeight = 0;
  width = 0;
  height = 0;

  get src(): string {
    return this._src;
  }

  set src(value: string) {
    this._src = value;
    Promise.resolve().then(() => {
      if (this.onload) {
        this.onload();
      }
    });
  }
}

function makeDefinition(overrides: Partial<AnimationDefinition> = {}): AnimationDefinition {
  return {
    id: 'test',
    frames: ['frame-0.svg', 'frame-1.svg', 'frame-2.svg'],
    fps: 6,
    loop: true,
    priority: 1,
    interruptible: true,
    nextAnimation: null,
    anchorX: 32,
    anchorY: 32,
    ...overrides,
  };
}

describe('AnimationController', () => {
  let controller: AnimationController;

  beforeEach(() => {
    (global as any).Image = MockImage;
    controller = new AnimationController();
  });

  it('loadAnimations stores definitions', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    expect(controller.hasAnimation('idle')).toBe(true);
  });

  it('loadAnimations sets loadStatus to ready on success', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    expect(controller.getLoadStatus()).toBe('ready');
  });

  it('loadAnimations sets loadStatus to error on failure', async () => {
    (global as any).Image = MockImageError;
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    expect(controller.getLoadStatus()).toBe('error');
    expect(controller.getLoadError()).toContain('idle');
  });

  it('loadAnimations detects naturalWidth = 0 as error', async () => {
    (global as any).Image = MockImageZeroWidth;
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    expect(controller.getLoadStatus()).toBe('error');
    expect(controller.getLoadError()).toContain('naturalWidth is 0');
  });

  it('loadStatus is idle before any load', () => {
    expect(controller.getLoadStatus()).toBe('idle');
  });

  it('loadError is null before any load', () => {
    expect(controller.getLoadError()).toBeNull();
  });

  it('isAnimationReady returns true for loaded animation', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    expect(controller.isAnimationReady('idle')).toBe(true);
  });

  it('isAnimationReady returns false for unloaded animation', async () => {
    (global as any).Image = MockImageError;
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    expect(controller.isAnimationReady('idle')).toBe(false);
  });

  it('isAnimationReady returns false for unknown animation', () => {
    expect(controller.isAnimationReady('unknown')).toBe(false);
  });

  it('hasAnimation returns false for unknown animation', () => {
    expect(controller.hasAnimation('unknown')).toBe(false);
  });

  it('play returns true for existing animation', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    expect(controller.play('idle')).toBe(true);
  });

  it('play returns false for unknown animation', () => {
    expect(controller.play('unknown')).toBe(false);
  });

  it('getCurrentAnimationId returns null initially', () => {
    expect(controller.getCurrentAnimationId()).toBeNull();
  });

  it('getCurrentAnimationId returns current after play', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    controller.play('idle');
    expect(controller.getCurrentAnimationId()).toBe('idle');
  });

  it('getCurrentFrame starts at 0', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    controller.play('idle');
    expect(controller.getCurrentFrame()).toBe(0);
  });

  it('update advances frame based on fps', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle', fps: 10 })]);
    controller.play('idle');
    // 10 fps = 100ms per frame
    controller.update(100);
    expect(controller.getCurrentFrame()).toBe(1);
  });

  it('update loops animation when loop is true', async () => {
    await controller.loadAnimations([
      makeDefinition({ id: 'idle', fps: 10, frames: ['a', 'b'], loop: true }),
    ]);
    controller.play('idle');
    controller.update(100); // frame 0 -> 1
    controller.update(100); // frame 1 -> 0 (loop)
    expect(controller.getCurrentFrame()).toBe(0);
  });

  it('update does not loop when loop is false', async () => {
    await controller.loadAnimations([
      makeDefinition({ id: 'eat', fps: 10, frames: ['a', 'b'], loop: false, nextAnimation: null }),
    ]);
    controller.play('eat');
    controller.update(100); // frame 0 -> 1
    controller.update(100); // animation complete
    expect(controller.getCurrentAnimationId()).toBeNull();
  });

  it('onComplete callback fires when non-loop animation finishes', async () => {
    await controller.loadAnimations([
      makeDefinition({ id: 'eat', fps: 10, frames: ['a', 'b'], loop: false }),
    ]);
    const onComplete = vi.fn();
    controller.play('eat', onComplete);
    controller.update(100);
    controller.update(100);
    expect(onComplete).toHaveBeenCalled();
  });

  it('nextAnimation auto-plays after non-loop animation completes', async () => {
    await controller.loadAnimations([
      makeDefinition({ id: 'eat', fps: 10, frames: ['a', 'b'], loop: false, nextAnimation: 'idle' }),
      makeDefinition({ id: 'idle', fps: 10, frames: ['c', 'd'], loop: true }),
    ]);
    controller.play('eat');
    controller.update(100);
    controller.update(100); // eat completes, should auto-play idle
    expect(controller.getCurrentAnimationId()).toBe('idle');
  });

  it('high priority interrupts low priority animation', async () => {
    await controller.loadAnimations([
      makeDefinition({ id: 'idle', priority: 1, interruptible: true }),
      makeDefinition({ id: 'scared', priority: 5, interruptible: false }),
    ]);
    controller.play('idle');
    expect(controller.play('scared')).toBe(true);
    expect(controller.getCurrentAnimationId()).toBe('scared');
  });

  it('low priority cannot interrupt high priority non-interruptible animation', async () => {
    await controller.loadAnimations([
      makeDefinition({ id: 'eat', priority: 5, interruptible: false }),
      makeDefinition({ id: 'idle', priority: 1, interruptible: true }),
    ]);
    controller.play('eat');
    expect(controller.play('idle')).toBe(false);
    expect(controller.getCurrentAnimationId()).toBe('eat');
  });

  it('same animation play returns true without restarting', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    controller.play('idle');
    controller.update(100);
    const frameBefore = controller.getCurrentFrame();
    controller.play('idle');
    expect(controller.getCurrentFrame()).toBe(frameBefore);
  });

  it('pause stops animation advancement', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle', fps: 10 })]);
    controller.play('idle');
    controller.pause();
    controller.update(100);
    expect(controller.getCurrentFrame()).toBe(0);
  });

  it('resume continues animation', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle', fps: 10 })]);
    controller.play('idle');
    controller.pause();
    controller.update(100);
    controller.resume();
    controller.update(100);
    expect(controller.getCurrentFrame()).toBe(1);
  });

  it('stop resets animation state', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    controller.play('idle');
    controller.update(100);
    controller.stop();
    expect(controller.getCurrentAnimationId()).toBeNull();
    expect(controller.getCurrentFrame()).toBe(0);
  });

  it('setFPS changes current animation fps', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle', fps: 6 })]);
    controller.play('idle');
    controller.setFPS(20);
    controller.update(50); // at 20fps, 50ms = 1 frame
    expect(controller.getCurrentFrame()).toBe(1);
  });

  it('setLoop changes current animation loop behavior', async () => {
    await controller.loadAnimations([
      makeDefinition({ id: 'idle', fps: 10, frames: ['a', 'b'], loop: true }),
    ]);
    controller.play('idle');
    controller.setLoop(false);
    controller.update(100);
    controller.update(100);
    expect(controller.getCurrentAnimationId()).toBeNull();
  });

  it('getAnchor returns anchor from definition', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle', anchorX: 16, anchorY: 24 })]);
    controller.play('idle');
    const anchor = controller.getAnchor();
    expect(anchor).toEqual({ x: 16, y: 24 });
  });

  it('getAnchor returns default 32,32 when not specified', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle', anchorX: undefined, anchorY: undefined })]);
    controller.play('idle');
    const anchor = controller.getAnchor();
    expect(anchor).toEqual({ x: 32, y: 32 });
  });

  it('getAnchor returns null when no animation playing', () => {
    expect(controller.getAnchor()).toBeNull();
  });

  it('getLoadedAnimationIds returns loaded animation ids', async () => {
    await controller.loadAnimations([
      makeDefinition({ id: 'idle' }),
      makeDefinition({ id: 'walk' }),
    ]);
    const ids = controller.getLoadedAnimationIds();
    expect(ids).toContain('idle');
    expect(ids).toContain('walk');
  });

  it('getCurrentFrameImage returns null when no animation playing', () => {
    expect(controller.getCurrentFrameImage()).toBeNull();
  });

  it('loadAnimations clears previous animations on re-load', async () => {
    await controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    expect(controller.hasAnimation('idle')).toBe(true);
    await controller.loadAnimations([makeDefinition({ id: 'walk' })]);
    expect(controller.hasAnimation('idle')).toBe(false);
    expect(controller.hasAnimation('walk')).toBe(true);
  });
});
