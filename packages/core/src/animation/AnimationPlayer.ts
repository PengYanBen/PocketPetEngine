import type {
  AnimationAsset,
  FrameSlice,
  AssetLoadStatus,
} from '@pocket-pet/shared';
import { AnimationAssetRegistry } from './AnimationAssetRegistry';
import { SpriteSheetLoader } from './SpriteSheetLoader';
import { ErrorLogManager } from '../logging/ErrorLogManager';

/**
 * AnimationPlayer — animation playback engine.
 * Supports loop/once playback, custom FPS, pause/resume, completion callbacks.
 * Outputs FrameSlice for CanvasRenderer to draw with 9-param drawImage.
 */
export class AnimationPlayer {
  private registry: AnimationAssetRegistry;
  private loader: SpriteSheetLoader;
  private errorLog: ErrorLogManager | null = null;

  private currentAnimationId: string | null = null;
  private currentAsset: AnimationAsset | null = null;
  private currentFrameIndex = 0;
  private frameTimer = 0;
  private isPaused = false;
  private onCompleteCallback: (() => void) | null = null;
  // Track whether a once-animation has finished playing.
  // When true, calling play() with the same ID will restart from frame 0.
  private onceCompleted = false;

  constructor(
    registry: AnimationAssetRegistry,
    loader: SpriteSheetLoader,
  ) {
    this.registry = registry;
    this.loader = loader;
  }

  setErrorLog(errorLog: ErrorLogManager): void {
    this.errorLog = errorLog;
  }

  /**
   * Start playing an animation. Returns false if the animation
   * doesn't exist or its Sprite Sheet hasn't been loaded.
   */
  play(animationId: string, onComplete?: () => void): boolean {
    const asset = this.registry.getById(animationId);
    if (!asset) {
      this.errorLog?.warning(
        'AnimationPlayer',
        `Animation not found: ${animationId}`,
      );
      return false;
    }

    // Same animation already playing — don't reset frame index
    // UNLESS the once-animation has completed (then restart from frame 0)
    if (this.currentAnimationId === animationId && !this.onceCompleted) {
      if (onComplete) this.onCompleteCallback = onComplete;
      return true;
    }

    this.currentAnimationId = animationId;
    this.currentAsset = asset;
    this.currentFrameIndex = 0;
    this.frameTimer = 0;
    this.isPaused = false;
    this.onceCompleted = false;
    this.onCompleteCallback = onComplete ?? null;
    return true;
  }

  pause(): void {
    this.isPaused = true;
  }

  resume(): void {
    this.isPaused = false;
  }

  stop(): void {
    this.currentAnimationId = null;
    this.currentAsset = null;
    this.currentFrameIndex = 0;
    this.frameTimer = 0;
    this.isPaused = false;
    this.onCompleteCallback = null;
  }

  /**
   * Advance the animation by deltaTimeMs.
   * Handles loop wrap-around and once-play completion.
   */
  update(deltaTimeMs: number): void {
    if (this.isPaused || !this.currentAsset) return;

    this.frameTimer += deltaTimeMs;
    const frameDuration = 1000 / this.currentAsset.fps;

    while (this.frameTimer >= frameDuration) {
      this.frameTimer -= frameDuration;
      this.currentFrameIndex++;

      if (this.currentFrameIndex >= this.currentAsset.frameCount) {
        if (this.currentAsset.loop) {
          this.currentFrameIndex = 0;
        } else {
          // Once-play complete — clamp to last frame, fire callback
          this.currentFrameIndex = this.currentAsset.frameCount - 1;
          this.onceCompleted = true;
          const cb = this.onCompleteCallback;
          this.onCompleteCallback = null;
          if (cb) cb();
          return;
        }
      }
    }
  }

  setFPS(fps: number): void {
    if (!this.currentAsset) return;
    this.currentAsset = { ...this.currentAsset, fps: Math.max(1, Math.min(30, fps)) };
  }

  setLoop(loop: boolean): void {
    if (!this.currentAsset) return;
    this.currentAsset = { ...this.currentAsset, loop, type: loop ? 'loop' : 'once' };
  }

  getCurrentFrameIndex(): number {
    return this.currentFrameIndex;
  }

  getCurrentAnimationId(): string | null {
    return this.currentAnimationId;
  }

  isPlaying(): boolean {
    return this.currentAnimationId !== null && !this.isPaused;
  }

  /**
   * Get the current frame's slice parameters for CanvasRenderer.
   * Returns null if no animation is playing or the Sprite Sheet isn't loaded.
   */
  getFrameSlice(): FrameSlice | null {
    if (!this.currentAnimationId || !this.currentAsset) return null;

    const sheet = this.loader.getCached(this.currentAsset.imagePath);
    if (!sheet) return null;

    const coords = sheet.getFrameCoords(this.currentFrameIndex);
    return {
      image: sheet.image,
      sx: coords.sx,
      sy: coords.sy,
      sw: coords.sw,
      sh: coords.sh,
    };
  }

  /**
   * Manually set the frame index (for debug/gallery single-frame stepping).
   */
  setFrameIndex(index: number): void {
    if (!this.currentAsset) return;
    const count = this.currentAsset.frameCount;
    this.currentFrameIndex = Math.max(0, Math.min(count - 1, index));
  }
}
