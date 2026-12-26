import type { AnimationDefinition, AnimationLoadStatus, AnimationAsset, FrameSlice, ActionsManifest } from '@pocket-pet/shared';
import { AnimationPlayer } from './AnimationPlayer';
import { AnimationAssetRegistry } from './AnimationAssetRegistry';
import { SpriteSheetLoader } from './SpriteSheetLoader';
import { ManifestParser } from './ManifestParser';

interface LoadedAnimation {
  definition: AnimationDefinition;
  frames: HTMLImageElement[];
  loaded: boolean;
  error: string | null;
}

export class AnimationController {
  // === Legacy mode (per-frame loading) ===
  private animations = new Map<string, LoadedAnimation>();
  private currentAnimationId: string | null = null;
  private currentFrameIndex = 0;
  private frameTimer = 0;
  private isPaused = false;
  private interruptedStack: string[] = [];
  private onCompleteCallbacks = new Map<string, () => void>();

  // === Shared state ===
  private loadStatus: AnimationLoadStatus = 'idle';
  private loadError: string | null = null;

  // === Sprite Sheet mode ===
  private useSpriteSheet = false;
  private registry = new AnimationAssetRegistry();
  private loader = new SpriteSheetLoader();
  private player: AnimationPlayer;
  private parser = new ManifestParser();

  constructor() {
    this.player = new AnimationPlayer(this.registry, this.loader);
  }

  getLoadStatus(): AnimationLoadStatus {
    return this.loadStatus;
  }

  getLoadError(): string | null {
    return this.loadError;
  }

  // ============================================================
  // Legacy mode: per-frame loading (backward compatible)
  // ============================================================

  /**
   * Asynchronously load all animation frames, verifying each Image has
   * naturalWidth > 0 (i.e. the browser actually decoded the image data).
   * Sets loadStatus to 'ready' on success or 'error' on failure.
   *
   * @deprecated Use loadFromManifest() for Sprite Sheet mode.
   */
  async loadAnimations(definitions: AnimationDefinition[]): Promise<void> {
    this.useSpriteSheet = false;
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

  // ============================================================
  // Sprite Sheet mode: new animation system
  // ============================================================

  /**
   * Load animations from an ActionsManifest (Sprite Sheet format).
   * This is the primary entry point for the new animation system.
   */
  async loadFromManifest(manifest: ActionsManifest): Promise<void> {
    this.useSpriteSheet = true;
    this.loadStatus = 'loading';
    this.loadError = null;

    // Clear legacy state
    this.animations.clear();
    this.currentAnimationId = null;
    this.currentFrameIndex = 0;
    this.frameTimer = 0;
    this.interruptedStack = [];
    this.onCompleteCallbacks.clear();

    // Parse manifest into AnimationAsset[]
    const assets = this.parser.parse(manifest);

    // Register all assets
    this.registry.dispose();
    this.registry.registerMany(assets);

    // Load all Sprite Sheet images
    const loadPromises: Promise<void>[] = [];
    for (const asset of assets) {
      loadPromises.push(
        this.loader.load(asset.imagePath, asset.columns, asset.rows).then((sheet) => {
          if (sheet) {
            this.registry.setLoadStatus(asset.id, 'ready');
          } else {
            this.registry.setLoadStatus(asset.id, 'failed');
          }
        })
      );
    }

    await Promise.all(loadPromises);

    // Determine overall status
    const allReady = assets.every((a) => this.registry.isReady(a.id));
    if (allReady) {
      this.loadStatus = 'ready';
    } else {
      this.loadStatus = 'error';
      const failed = assets.filter((a) => !this.registry.isReady(a.id));
      this.loadError = `Failed to load Sprite Sheets: ${failed.map((a) => a.id).join(', ')}`;
    }
  }

  /**
   * Returns true if the animation is registered AND loaded successfully.
   */
  isAnimationReady(animationId: string): boolean {
    if (this.useSpriteSheet) {
      return this.registry.isReady(animationId);
    }
    const anim = this.animations.get(animationId);
    return !!anim && anim.loaded;
  }

  // ============================================================
  // Playback control — delegates to the appropriate mode
  // ============================================================

  play(animationId: string, onComplete?: () => void): boolean {
    if (this.useSpriteSheet) {
      return this.player.play(animationId, onComplete);
    }

    // Legacy mode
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
    if (this.useSpriteSheet) {
      return this.player.play(animationId);
    }

    // Legacy mode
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
    if (this.useSpriteSheet) {
      this.player.pause();
      return;
    }
    this.isPaused = true;
  }

  resume(): void {
    if (this.useSpriteSheet) {
      this.player.resume();
      return;
    }
    this.isPaused = false;
  }

  stop(): void {
    if (this.useSpriteSheet) {
      this.player.stop();
      return;
    }
    this.currentAnimationId = null;
    this.currentFrameIndex = 0;
    this.frameTimer = 0;
    this.interruptedStack = [];
  }

  update(deltaTimeMs: number): void {
    if (this.useSpriteSheet) {
      this.player.update(deltaTimeMs);
      return;
    }

    // Legacy mode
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
    if (this.useSpriteSheet) {
      this.player.setFPS(fps);
      return;
    }
    if (this.currentAnimationId === null) return;
    const anim = this.animations.get(this.currentAnimationId);
    if (anim) {
      anim.definition.fps = fps;
    }
  }

  setLoop(loop: boolean): void {
    if (this.useSpriteSheet) {
      this.player.setLoop(loop);
      return;
    }
    if (this.currentAnimationId === null) return;
    const anim = this.animations.get(this.currentAnimationId);
    if (anim) {
      anim.definition.loop = loop;
    }
  }

  // ============================================================
  // Frame access — supports both modes
  // ============================================================

  getCurrentFrame(): number {
    if (this.useSpriteSheet) {
      return this.player.getCurrentFrameIndex();
    }
    return this.currentFrameIndex;
  }

  getCurrentAnimationId(): string | null {
    if (this.useSpriteSheet) {
      return this.player.getCurrentAnimationId();
    }
    return this.currentAnimationId;
  }

  /**
   * Returns the current frame's image for backward compatibility.
   * In legacy mode: returns the specific frame's HTMLImageElement.
   * In Sprite Sheet mode: returns the entire Sprite Sheet image
   * (use getFrameSlice() for proper frame slicing).
   */
  getCurrentFrameImage(): HTMLImageElement | null {
    if (this.useSpriteSheet) {
      const slice = this.player.getFrameSlice();
      return slice?.image ?? null;
    }

    // Legacy mode
    if (this.currentAnimationId === null) return null;
    const anim = this.animations.get(this.currentAnimationId);
    if (!anim || !anim.loaded) return null;
    return anim.frames[this.currentFrameIndex] || null;
  }

  /**
   * Returns the current frame's slice parameters for 9-param drawImage.
   * In legacy mode: returns the full image as a single frame.
   * In Sprite Sheet mode: returns the proper sub-rectangle of the Sprite Sheet.
   */
  getFrameSlice(): FrameSlice | null {
    if (this.useSpriteSheet) {
      return this.player.getFrameSlice();
    }

    // Legacy mode — treat the whole image as one frame
    const img = this.getCurrentFrameImage();
    if (!img) return null;
    return {
      image: img,
      sx: 0,
      sy: 0,
      sw: img.naturalWidth,
      sh: img.naturalHeight,
    };
  }

  getAnchor(): { x: number; y: number } | null {
    if (this.useSpriteSheet) {
      const animId = this.player.getCurrentAnimationId();
      if (!animId) return null;
      const asset = this.registry.getById(animId);
      if (!asset) return null;
      return {
        x: asset.anchorX ?? 32,
        y: asset.anchorY ?? 32,
      };
    }

    // Legacy mode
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
    if (this.useSpriteSheet) {
      return this.registry.getById(animationId) !== null;
    }
    return this.animations.has(animationId);
  }

  getLoadedAnimationIds(): string[] {
    if (this.useSpriteSheet) {
      return this.registry.getAll()
        .filter((a) => this.registry.isReady(a.id))
        .map((a) => a.id);
    }
    return Array.from(this.animations.values())
      .filter((a) => a.loaded)
      .map((a) => a.definition.id);
  }

  // ============================================================
  // Sprite Sheet mode — expose internal components
  // ============================================================

  /**
   * Get the internal AnimationPlayer (for ActionStateMachine integration).
   * Only valid in Sprite Sheet mode.
   */
  getPlayer(): AnimationPlayer {
    return this.player;
  }

  /**
   * Get the internal AnimationAssetRegistry (for ActionStateMapper integration).
   * Only valid in Sprite Sheet mode.
   */
  getRegistry(): AnimationAssetRegistry {
    return this.registry;
  }

  /**
   * Whether the controller is in Sprite Sheet mode.
   */
  isSpriteSheetMode(): boolean {
    return this.useSpriteSheet;
  }

  /**
   * Clean up all resources (both modes).
   */
  dispose(): void {
    // Legacy mode cleanup
    this.animations.clear();
    this.currentAnimationId = null;
    this.currentFrameIndex = 0;
    this.frameTimer = 0;
    this.interruptedStack = [];
    this.onCompleteCallbacks.clear();

    // Sprite Sheet mode cleanup
    this.player.stop();
    this.registry.dispose();
    this.loader.dispose();

    this.useSpriteSheet = false;
    this.loadStatus = 'idle';
    this.loadError = null;
  }
}
