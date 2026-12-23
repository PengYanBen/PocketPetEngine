import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AnimationController } from '../src/animation/AnimationController';
import type { AnimationDefinition } from '@pocket-pet/shared';

// Mock Image constructor for Node environment
class MockImage {
  src = '';
  onload: (() => void) | null = null;
  width = 64;
  height = 64;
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
    // Mock global Image
    (global as any).Image = MockImage;
    controller = new AnimationController();
  });

  it('loadAnimations stores definitions', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    expect(controller.hasAnimation('idle')).toBe(true);
  });

  it('hasAnimation returns false for unknown animation', () => {
    expect(controller.hasAnimation('unknown')).toBe(false);
  });

  it('play returns true for existing animation', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    expect(controller.play('idle')).toBe(true);
  });

  it('play returns false for unknown animation', () => {
    expect(controller.play('unknown')).toBe(false);
  });

  it('getCurrentAnimationId returns null initially', () => {
    expect(controller.getCurrentAnimationId()).toBeNull();
  });

  it('getCurrentAnimationId returns current after play', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    controller.play('idle');
    expect(controller.getCurrentAnimationId()).toBe('idle');
  });

  it('getCurrentFrame starts at 0', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    controller.play('idle');
    expect(controller.getCurrentFrame()).toBe(0);
  });

  it('update advances frame based on fps', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle', fps: 10 })]);
    controller.play('idle');
    // 10 fps = 100ms per frame
    controller.update(100);
    expect(controller.getCurrentFrame()).toBe(1);
  });

  it('update loops animation when loop is true', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle', fps: 10, frames: ['a', 'b'], loop: true })]);
    controller.play('idle');
    controller.update(100); // frame 0 -> 1
    controller.update(100); // frame 1 -> 0 (loop)
    expect(controller.getCurrentFrame()).toBe(0);
  });

  it('update does not loop when loop is false', () => {
    controller.loadAnimations([makeDefinition({ id: 'eat', fps: 10, frames: ['a', 'b'], loop: false, nextAnimation: null })]);
    controller.play('eat');
    controller.update(100); // frame 0 -> 1
    controller.update(100); // animation complete
    expect(controller.getCurrentAnimationId()).toBeNull();
  });

  it('onComplete callback fires when non-loop animation finishes', () => {
    controller.loadAnimations([makeDefinition({ id: 'eat', fps: 10, frames: ['a', 'b'], loop: false })]);
    const onComplete = vi.fn();
    controller.play('eat', onComplete);
    controller.update(100);
    controller.update(100);
    expect(onComplete).toHaveBeenCalled();
  });

  it('nextAnimation auto-plays after non-loop animation completes', () => {
    controller.loadAnimations([
      makeDefinition({ id: 'eat', fps: 10, frames: ['a', 'b'], loop: false, nextAnimation: 'idle' }),
      makeDefinition({ id: 'idle', fps: 10, frames: ['c', 'd'], loop: true }),
    ]);
    controller.play('eat');
    controller.update(100);
    controller.update(100); // eat completes, should auto-play idle
    expect(controller.getCurrentAnimationId()).toBe('idle');
  });

  it('high priority interrupts low priority animation', () => {
    controller.loadAnimations([
      makeDefinition({ id: 'idle', priority: 1, interruptible: true }),
      makeDefinition({ id: 'scared', priority: 5, interruptible: false }),
    ]);
    controller.play('idle');
    expect(controller.play('scared')).toBe(true);
    expect(controller.getCurrentAnimationId()).toBe('scared');
  });

  it('low priority cannot interrupt high priority non-interruptible animation', () => {
    controller.loadAnimations([
      makeDefinition({ id: 'eat', priority: 5, interruptible: false }),
      makeDefinition({ id: 'idle', priority: 1, interruptible: true }),
    ]);
    controller.play('eat');
    expect(controller.play('idle')).toBe(false);
    expect(controller.getCurrentAnimationId()).toBe('eat');
  });

  it('same animation play returns true without restarting', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    controller.play('idle');
    controller.update(100);
    const frameBefore = controller.getCurrentFrame();
    controller.play('idle');
    expect(controller.getCurrentFrame()).toBe(frameBefore);
  });

  it('pause stops animation advancement', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle', fps: 10 })]);
    controller.play('idle');
    controller.pause();
    controller.update(100);
    expect(controller.getCurrentFrame()).toBe(0);
  });

  it('resume continues animation', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle', fps: 10 })]);
    controller.play('idle');
    controller.pause();
    controller.update(100);
    controller.resume();
    controller.update(100);
    expect(controller.getCurrentFrame()).toBe(1);
  });

  it('stop resets animation state', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle' })]);
    controller.play('idle');
    controller.update(100);
    controller.stop();
    expect(controller.getCurrentAnimationId()).toBeNull();
    expect(controller.getCurrentFrame()).toBe(0);
  });

  it('setFPS changes current animation fps', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle', fps: 6 })]);
    controller.play('idle');
    controller.setFPS(20);
    controller.update(50); // at 20fps, 50ms = 1 frame
    expect(controller.getCurrentFrame()).toBe(1);
  });

  it('setLoop changes current animation loop behavior', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle', fps: 10, frames: ['a', 'b'], loop: true })]);
    controller.play('idle');
    controller.setLoop(false);
    controller.update(100);
    controller.update(100);
    expect(controller.getCurrentAnimationId()).toBeNull();
  });

  it('getAnchor returns anchor from definition', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle', anchorX: 16, anchorY: 24 })]);
    controller.play('idle');
    const anchor = controller.getAnchor();
    expect(anchor).toEqual({ x: 16, y: 24 });
  });

  it('getAnchor returns default 32,32 when not specified', () => {
    controller.loadAnimations([makeDefinition({ id: 'idle', anchorX: undefined, anchorY: undefined })]);
    controller.play('idle');
    const anchor = controller.getAnchor();
    expect(anchor).toEqual({ x: 32, y: 32 });
  });

  it('getAnchor returns null when no animation playing', () => {
    expect(controller.getAnchor()).toBeNull();
  });

  it('getLoadedAnimationIds returns loaded animation ids', () => {
    controller.loadAnimations([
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
});
