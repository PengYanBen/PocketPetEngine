import type { AnimationDefinition, AnimationLoadStatus } from '@pocket-pet/shared';

interface LoadedAnimation {
  definition: AnimationDefinition;
  frames: HTMLImageElement[];
  loaded: boolean;
  error: string | null;
}

export class AnimationController {
  private animations = new Map<string, LoadedAnimation>();
  private currentAnimationId: string | null = null;
  private currentFrameIndex = 0;
  private frameTimer = 0;
  private isPaused = false;
  private interruptedStack: string[] = [];
  private onCompleteCallbacks = new Map<string, () => void>();
  private loadStatus: AnimationLoadStatus = 'idle';
  private loadError: string | null = null;

  getLoadStatus(): AnimationLoadStatus {
    return this.loadStatus;
  }

  getLoadError(): string | null {
    return this.loadError;
  }

  /**
   * Asynchronously load all animation frames, verifying each Image has
   * naturalWidth > 0 (i.e. the browser actually decoded the image data).
   * Sets loadStatus to 'ready' on success or 'error' on failure.
   */
  async loadAnimations(definitions: AnimationDefinition[]): Promise<void> {
    this.loadStatus = 'loading';
    this.loadError = null;
    this.animations.clear();

    for (const def of definitions) {
      const frames: HTMLImageElement[] = new Array(def.frames.length);
      const errors: string[] = [];

      await Promise.all(
        def.frames.map((framePath, index) => {
          return new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              if (img.naturalWidth > 0) {
                frames[index] = img;
              } else {
                errors.push(`Frame ${framePath}: naturalWidth is 0`);
                frames[index] = img;
              }
              resolve();
            };
            img.onerror = () => {
              errors.push(`Frame ${framePath}: load failed`);
              frames[index] = img;
              resolve();
            };
            img.src = framePath;
          });
        })
      );

      const hasErrors = errors.length > 0;
      this.animations.set(def.id, {
        definition: def,
        frames,
        loaded: !hasErrors,
        error: hasErrors ? errors.join('; ') : null,
      });
    }

    // Determine overall status
    const allLoaded = Array.from(this.animations.values()).every((a) => a.loaded);
    if (allLoaded) {
      this.loadStatus = 'ready';
    } else {
      this.loadStatus = 'error';
      const failedAnims = Array.from(this.animations.values())
        .filter((a) => !a.loaded)
        .map((a) => `${a.definition.id}: ${a.error}`);
      this.loadError = failedAnims.join('; ');
    }
  }

  /**
   * Returns true if the animation is registered AND all its frames loaded
   * successfully (naturalWidth > 0).
   */
  isAnimationReady(animationId: string): boolean {
    const anim = this.animations.get(animationId);
    return !!anim && anim.loaded;
  }

  play(animationId: string, onComplete?: () => void): boolean {
    const anim = this.animations.get(animationId);
    if (!anim) {
      return false;
    }

    // Priority check: can interrupt current animation?
    if (this.currentAnimationId !== null) {
      const currentAnim = this.animations.get(this.currentAnimationId);
      if (currentAnim && anim.definition.priority > currentAnim.definition.priority) {
        // High priority interrupts low priority
        if (currentAnim.definition.interruptible) {
          this.interruptedStack.push(this.currentAnimationId);
        }
      } else if (this.currentAnimationId === animationId) {
        // Same animation, just continue
        return true;
      } else {
        // Lower or equal priority, can't interrupt
        return false;
      }
    }

    this.currentAnimationId = animationId;
    this.currentFrameIndex = 0;
    this.frameTimer = 0;
    this.isPaused = false;

    if (onComplete) {
      this.onCompleteCallbacks.set(animationId, onComplete);
    }

    return true;
  }

  /**
   * Force-play an animation, bypassing the priority/interruptibility check.
   * Used when the behavior system has already decided which animation should
   * play (e.g. DIZZY → ANGRY → IDLE transitions) and the AnimationController's
   * own priority guard would otherwise block the switch.
   */
  forcePlay(animationId: string): boolean {
    const anim = this.animations.get(animationId);
    if (!anim) {
      return false;
    }
    this.interruptedStack = [];
    this.currentAnimationId = animationId;
    this.currentFrameIndex = 0;
    this.frameTimer = 0;
    this.isPaused = false;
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
    this.currentFrameIndex = 0;
    this.frameTimer = 0;
    this.interruptedStack = [];
  }

  update(deltaTimeMs: number): void {
    if (this.isPaused || this.currentAnimationId === null) return;

    const anim = this.animations.get(this.currentAnimationId);
    if (!anim || !anim.loaded) return;

    this.frameTimer += deltaTimeMs;
    const frameDuration = 1000 / anim.definition.fps;

    while (this.frameTimer >= frameDuration) {
      this.frameTimer -= frameDuration;
      this.currentFrameIndex++;

      if (this.currentFrameIndex >= anim.frames.length) {
        if (anim.definition.loop) {
          this.currentFrameIndex = 0;
        } else {
          // Animation complete
          const callback = this.onCompleteCallbacks.get(this.currentAnimationId);
          this.onCompleteCallbacks.delete(this.currentAnimationId);

          // Check for nextAnimation
          if (anim.definition.nextAnimation) {
            // Clear current state first so priority check doesn't block transition
            this.currentAnimationId = null;
            this.currentFrameIndex = 0;
            this.play(anim.definition.nextAnimation);
          } else if (this.interruptedStack.length > 0) {
            // Restore interrupted animation
            const restoredId = this.interruptedStack.pop()!;
            this.play(restoredId);
          } else {
            this.currentAnimationId = null;
            this.currentFrameIndex = 0;
          }

          if (callback) callback();
          return;
        }
      }
    }
  }

  setFPS(fps: number): void {
    if (this.currentAnimationId === null) return;
    const anim = this.animations.get(this.currentAnimationId);
    if (anim) {
      anim.definition.fps = fps;
    }
  }

  setLoop(loop: boolean): void {
    if (this.currentAnimationId === null) return;
    const anim = this.animations.get(this.currentAnimationId);
    if (anim) {
      anim.definition.loop = loop;
    }
  }

  getCurrentFrame(): number {
    return this.currentFrameIndex;
  }

  getCurrentAnimationId(): string | null {
    return this.currentAnimationId;
  }

  getCurrentFrameImage(): HTMLImageElement | null {
    if (this.currentAnimationId === null) return null;
    const anim = this.animations.get(this.currentAnimationId);
    if (!anim || !anim.loaded) return null;
    return anim.frames[this.currentFrameIndex] || null;
  }

  getAnchor(): { x: number; y: number } | null {
    if (this.currentAnimationId === null) return null;
    const anim = this.animations.get(this.currentAnimationId);
    if (!anim) return null;
    const def = anim.definition as AnimationDefinition & { anchorX?: number; anchorY?: number };
    return {
      x: def.anchorX ?? 32,
      y: def.anchorY ?? 32,
    };
  }

  hasAnimation(animationId: string): boolean {
    return this.animations.has(animationId);
  }

  getLoadedAnimationIds(): string[] {
    return Array.from(this.animations.values())
      .filter((a) => a.loaded)
      .map((a) => a.definition.id);
  }
}
