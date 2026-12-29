import { CANVAS_LOGICAL_SIZE, PetBehavior } from '@pocket-pet/shared';
import type { PetState, FoodObject, Size, MotionParams } from '@pocket-pet/shared';
import type { AnimationController } from '@pocket-pet/core';

// Verified: the raw sprite-sheet art faces LEFT when un-mirrored, so we mirror the art
// when the pet faces RIGHT (and leave it as-is when facing LEFT). One switch governs all actions.
const BASE_FACES_RIGHT = false;

export class CanvasRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private logicalSize: Size = CANVAS_LOGICAL_SIZE;
  private scale = 1;
  private animationController: AnimationController | null = null;
  private loadAnimTime = 0;
  private renderTime = 0;
  private debugBounds: { left: number; top: number; right: number; bottom: number } | null = null;
  private petRenderSize = 64;

  initialize(canvas: HTMLCanvasElement, logicalSize?: Size): void {
    this.canvas = canvas;
    this.logicalSize = logicalSize ?? CANVAS_LOGICAL_SIZE;

    canvas.width = this.logicalSize.width;
    canvas.height = this.logicalSize.height;

    this.updateDisplaySize(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D rendering context');
    }
    this.ctx = ctx;
    ctx.imageSmoothingEnabled = false;
  }

  /** Set the pet's render size in logical pixels (default 64). */
  setPetRenderSize(size: number): void {
    this.petRenderSize = Math.max(16, Math.min(192, size));
  }

  getPetRenderSize(): number {
    return this.petRenderSize;
  }

  /**
   * Update canvas display size to fit container while maintaining
   * an integer scale ratio for crisp pixel-art rendering.
   */
  updateDisplaySize(canvas: HTMLCanvasElement): void {
    const parent = canvas.parentElement;
    if (!parent) {
      const displaySize = 480;
      canvas.style.width = `${displaySize}px`;
      canvas.style.height = `${displaySize}px`;
      this.scale = displaySize / this.logicalSize.width;
      return;
    }

    const maxSize = Math.min(parent.clientWidth, parent.clientHeight);
    if (maxSize <= 0) {
      const displaySize = 480;
      canvas.style.width = `${displaySize}px`;
      canvas.style.height = `${displaySize}px`;
      this.scale = displaySize / this.logicalSize.width;
      return;
    }

    // Use integer scale for crisp pixels, at least 1x
    const intScale = Math.max(1, Math.floor(maxSize / this.logicalSize.width));
    const displaySize = intScale * this.logicalSize.width;
    canvas.style.width = `${displaySize}px`;
    canvas.style.height = `${displaySize}px`;
    this.scale = intScale;
  }

  setAnimationController(controller: AnimationController): void {
    this.animationController = controller;
  }

  /** Optional: draw the four-wall collision box (debug only). Never mutates physics. */
  setDebugBounds(bounds: { left: number; top: number; right: number; bottom: number } | null): void {
    this.debugBounds = bounds;
  }

  render(state: PetState, foods: FoodObject[] = [], deltaTimeMs = 16): void {
    if (!this.ctx || !this.canvas) return;

    this.renderTime += deltaTimeMs;
    const ctx = this.ctx;
    const w = this.logicalSize.width;
    const h = this.logicalSize.height;

    // Clear canvas
    ctx.clearRect(0, 0, w, h);

    // === Scene Layer 1: Sky gradient ===
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h - 20);
    skyGrad.addColorStop(0, '#87ceeb');
    skyGrad.addColorStop(0.6, '#a8d8a0');
    skyGrad.addColorStop(1, '#7ec850');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h - 20);

    // === Scene Layer 2: Clouds ===
    this.drawClouds(ctx, w);

    // === Scene Layer 3: Ground ===
    const groundY = h - 20;
    ctx.fillStyle = '#5da840';
    ctx.fillRect(0, groundY, w, 20);

    // Ground texture - grass tufts
    ctx.fillStyle = '#4a9036';
    for (let i = 0; i < w; i += 8) {
      const tuftH = 2 + ((i * 7) % 3);
      ctx.fillRect(i, groundY, 2, tuftH);
      ctx.fillRect(i + 4, groundY, 1, tuftH + 1);
    }

    // Ground top edge highlight
    ctx.fillStyle = '#6db84e';
    ctx.fillRect(0, groundY, w, 2);

    // === Scene Layer 4: Food shadows ===
    for (const food of foods) {
      this.drawFoodShadow(ctx, food, groundY);
    }

    // === Scene Layer 5: Pet shadow ===
    this.drawPetShadow(ctx, state, groundY);

    // === Scene Layer 6: Food objects ===
    for (const food of foods) {
      this.drawFood(ctx, food);
    }

    // === Scene Layer 7: Pet character ===
    this.drawPet(ctx, state, deltaTimeMs);

    // === Debug: four-wall collision bounds (toggled from the canvas sim) ===
    if (this.debugBounds) {
      const b = this.debugBounds;
      ctx.strokeStyle = 'rgba(255, 60, 60, 0.9)';
      ctx.lineWidth = 1;
      ctx.strokeRect(b.left, b.top, b.right - b.left, b.bottom - b.top);
    }
  }

  private drawClouds(ctx: CanvasRenderingContext2D, w: number): void {
    // Two slowly drifting clouds
    const cloudOffset = (this.renderTime * 0.005) % (w + 40);

    this.drawCloud(ctx, ((20 + cloudOffset) % (w + 40)) - 20, 30);
    this.drawCloud(ctx, ((120 + cloudOffset * 0.7) % (w + 40)) - 20, 50);
  }

  private drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.arc(x + 8, y - 2, 6, 0, Math.PI * 2);
    ctx.arc(x + 14, y, 7, 0, Math.PI * 2);
    ctx.arc(x + 6, y + 3, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPetShadow(
    ctx: CanvasRenderingContext2D,
    state: PetState,
    groundY: number,
  ): void {
    // Shadow on the ground beneath the pet
    const shadowY = groundY + 2;
    const distFromGround = Math.max(0, groundY - state.position.y);
    // Shadow gets smaller when pet is higher (jumping)
    const shadowScale = Math.max(0.3, 1 - distFromGround / 100);
    const shadowW = 14 * shadowScale;
    const shadowH = 3 * shadowScale;

    ctx.fillStyle = `rgba(0, 0, 0, ${0.25 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(state.position.x, shadowY, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawFoodShadow(
    ctx: CanvasRenderingContext2D,
    food: FoodObject,
    groundY: number,
  ): void {
    const shadowY = groundY + 2;
    const distFromGround = Math.max(0, groundY - food.position.y);
    const shadowScale = Math.max(0.3, 1 - distFromGround / 100);
    const shadowW = 4 * shadowScale;
    const shadowH = 1.5 * shadowScale;

    ctx.fillStyle = `rgba(0, 0, 0, ${0.2 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(food.position.x, shadowY, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPet(ctx: CanvasRenderingContext2D, state: PetState, deltaTimeMs: number): void {
    if (!this.animationController) {
      this.drawLoadingIndicator(ctx, state, 'No controller');
      return;
    }

    const loadStatus = this.animationController.getLoadStatus();

    if (loadStatus === 'loading' || loadStatus === 'idle') {
      this.drawLoadingIndicator(ctx, state, 'Loading...');
      return;
    }

    if (loadStatus === 'error') {
      this.drawErrorIndicator(ctx, state);
      return;
    }

    // loadStatus === 'ready' — draw the animated pet with procedural deformation
    const slice = this.animationController.getFrameSlice();
    const anchor = this.animationController.getAnchor();

    if (slice && slice.image.complete && slice.image.naturalWidth > 0) {
      const ax = (anchor?.x ?? 32) * (this.petRenderSize / 64);
      const ay = (anchor?.y ?? 32) * (this.petRenderSize / 64);
      const sz = this.petRenderSize;
      const mp = state.motionParams;

      // Godot-style flip_h: mirror the SAME art horizontally to face the movement direction.
      const facingSign = state.facing ?? 1;
      const flip = BASE_FACES_RIGHT ? facingSign < 0 : facingSign >= 0;

      ctx.save();

      // 1. Translate to pet position + recoil offset
      const posX = state.position.x + (mp?.recoilX ?? 0);
      const posY = state.position.y + (mp?.recoilY ?? 0);
      ctx.translate(posX, posY);

      // 2. Apply body rotation (physics tumble + visual tilt)
      const physicsAngle = state.angle ?? 0;
      const bodyTilt = mp?.bodyTilt ?? 0;
      const bodyRotation = mp?.bodyRotation ?? 0;
      // Grip states (SLIDE_LEFT/RIGHT, CLING): the pet is lying ON the slope, so align it
      // with the full slope angle (petAngle) and skip bodyTilt — otherwise bodyTilt (which
      // leans the OTHER way) partly cancels the alignment and the pet looks only half-tilted.
      const beh = state.currentBehavior;
      const isGripState =
        beh === PetBehavior.SLIDE_LEFT ||
        beh === PetBehavior.SLIDE_RIGHT ||
        beh === PetBehavior.CLING;
      // When shaking, use bodyRotation (follows physics angle); otherwise use physicsAngle + bodyTilt
      const totalRotation = (mp?.wobble ?? 0) > 0.01
        ? bodyRotation + bodyTilt
        : physicsAngle + (isGripState ? 0 : bodyTilt);
      if (totalRotation !== 0) {
        ctx.rotate(totalRotation);
      }

      // 3. Apply wobble oscillation (shake-induced swaying)
      const wobble = mp?.wobble ?? 0;
      const wobblePhase = mp?.wobblePhase ?? 0;
      if (wobble > 0.01) {
        const wobbleOffsetX = Math.sin(wobblePhase) * wobble * 4;
        const wobbleOffsetY = Math.cos(wobblePhase * 1.3) * wobble * 2;
        ctx.translate(wobbleOffsetX, wobbleOffsetY);
      }

      // 4. Apply squash/stretch deformation
      const squashY = mp?.squashY ?? 1;
      const squashX = mp?.squashX ?? 1;
      const stretchY = mp?.stretchY ?? 1;
      const stretchX = mp?.stretchX ?? 1;
      // Combine squash and stretch: they are complementary
      const scaleY = squashY * stretchY;
      const scaleX = squashX * stretchX;
      if (scaleX !== 1 || scaleY !== 1) {
        ctx.scale(scaleX, scaleY);
      }

      // 4b. Apply directional collision deformation (rotate-scale-rotate)
      const collisionNormalX = mp?.collisionNormalX ?? 0;
      const collisionNormalY = mp?.collisionNormalY ?? 0;
      const collisionSquashRatio = mp?.collisionSquashRatio ?? 0;
      if (collisionSquashRatio > 0.005 &&
          (Math.abs(collisionNormalX) > 0.01 || Math.abs(collisionNormalY) > 0.01)) {
        // Rotate to normal direction, scale along/perpendicular, rotate back
        const normalAngle = Math.atan2(collisionNormalY, collisionNormalX);
        ctx.rotate(normalAngle);
        // Along normal (X' axis): compression
        const scaleAlong = 1 - collisionSquashRatio;
        // Perpendicular (Y' axis): expansion (area ~conserved)
        const scalePerp = 1 + collisionSquashRatio * 0.2;
        ctx.scale(scaleAlong, scalePerp);
        ctx.rotate(-normalAngle);
      }

      // 4c. Horizontal mirror (Godot flip_h) about the sprite box center when facing left.
      if (flip) {
        const flipCenterX = -ax + sz / 2;
        ctx.translate(flipCenterX, 0);
        ctx.scale(-1, 1);
        ctx.translate(-flipCenterX, 0);
      }

      // 5. Draw the sprite frame centered on the anchor point
      ctx.drawImage(
        slice.image, slice.sx, slice.sy, slice.sw, slice.sh,
        -ax, -ay, sz, sz,
      );

      ctx.restore();

      // 6. Draw head offset overlay (delayed follow effect)
      // The head offset creates a subtle "lag" effect where the head trails behind the body
      // We achieve this by drawing a slightly offset, semi-transparent copy of the current frame
      const headOffsetX = mp?.headOffsetX ?? 0;
      const headOffsetY = mp?.headOffsetY ?? 0;
      if (Math.abs(headOffsetX) > 0.5 || Math.abs(headOffsetY) > 0.5) {
        ctx.save();
        ctx.globalAlpha = 0.3;
        ctx.translate(state.position.x + headOffsetX, state.position.y + headOffsetY);
        if (totalRotation !== 0) ctx.rotate(totalRotation);
        if (flip) {
          const fx = -ax + (sz * 0.6) / 2;
          ctx.translate(fx, 0);
          ctx.scale(-1, 1);
          ctx.translate(-fx, 0);
        }
        ctx.drawImage(
          slice.image, slice.sx, slice.sy, slice.sw, slice.sh,
          -ax, -ay - sz * 0.2, sz * 0.6, sz * 0.6,
        );
        ctx.restore();
      }
    } else {
      // Frame image not yet decoded — show a subtle loading dot
      this.drawLoadingIndicator(ctx, state, '');
    }
  }

  private drawLoadingIndicator(
    ctx: CanvasRenderingContext2D,
    state: PetState,
    label: string,
  ): void {
    this.loadAnimTime += 1;
    const x = state.position.x;
    const y = state.position.y;

    // Simple pulsing circle to indicate loading
    const pulse = Math.sin(this.loadAnimTime * 0.1) * 0.3 + 0.7;
    ctx.fillStyle = `rgba(255, 215, 0, ${pulse * 0.5})`;
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();

    if (label) {
      ctx.fillStyle = '#333';
      ctx.font = '6px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, x, y + 2);
    }
  }

  private drawErrorIndicator(ctx: CanvasRenderingContext2D, state: PetState): void {
    const x = state.position.x;
    const y = state.position.y;

    // Red X to indicate error
    ctx.strokeStyle = '#ff0000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 6);
    ctx.lineTo(x + 6, y + 6);
    ctx.moveTo(x + 6, y - 6);
    ctx.lineTo(x - 6, y + 6);
    ctx.stroke();

    ctx.fillStyle = '#ff0000';
    ctx.font = '5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ERR', x, y + 14);
  }

  private drawFood(ctx: CanvasRenderingContext2D, food: FoodObject): void {
    const x = food.position.x;
    const y = food.position.y;

    // Apple body
    ctx.fillStyle = '#e74c3c';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();

    // Apple shine
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(x - 1, y - 1, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Stem
    ctx.fillStyle = '#27ae60';
    ctx.fillRect(x - 0.5, y - 5, 1, 2);

    // Leaf
    ctx.fillStyle = '#2ecc71';
    ctx.beginPath();
    ctx.ellipse(x + 1.5, y - 4, 1.5, 0.8, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  dispose(): void {
    this.canvas = null;
    this.ctx = null;
    this.animationController = null;
  }
}
