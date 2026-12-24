import { CANVAS_LOGICAL_SIZE } from '@pocket-pet/shared';
import type { PetState, FoodObject, Size } from '@pocket-pet/shared';
import type { AnimationController } from '@pocket-pet/core';

export class CanvasRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private logicalSize: Size = CANVAS_LOGICAL_SIZE;
  private scale = 1;
  private animationController: AnimationController | null = null;
  private usePlaceholder = true;

  initialize(canvas: HTMLCanvasElement, logicalSize?: Size): void {
    this.canvas = canvas;
    this.logicalSize = logicalSize ?? CANVAS_LOGICAL_SIZE;

    canvas.width = this.logicalSize.width;
    canvas.height = this.logicalSize.height;

    // Display size: use CSS to control visible size, set a reasonable default
    const displaySize = 320;
    canvas.style.width = `${displaySize}px`;
    canvas.style.height = `${displaySize}px`;
    this.scale = displaySize / this.logicalSize.width;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D rendering context');
    }
    this.ctx = ctx;
    ctx.imageSmoothingEnabled = false;
  }

  setAnimationController(controller: AnimationController): void {
    this.animationController = controller;
    this.usePlaceholder = false;
  }

  render(state: PetState, foods: FoodObject[] = []): void {
    if (!this.ctx || !this.canvas) return;

    const ctx = this.ctx;
    const w = this.logicalSize.width;
    const h = this.logicalSize.height;

    // Clear canvas
    ctx.clearRect(0, 0, w, h);

    // Draw background - grass field
    ctx.fillStyle = '#7ec850';
    ctx.fillRect(0, 0, w, h);

    // Draw ground area
    const groundY = h - 20;
    ctx.fillStyle = '#5da840';
    ctx.fillRect(0, groundY, w, 20);

    // Draw subtle grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= w; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
    }
    for (let i = 0; i <= h; i += 24) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }

    // Draw food objects
    for (const food of foods) {
      this.drawFood(ctx, food);
    }

    // Draw pet character
    if (this.animationController && !this.usePlaceholder) {
      this.drawAnimatedPet(ctx, state);
    } else {
      this.drawPlaceholderPet(ctx, state);
    }
  }

  private drawAnimatedPet(ctx: CanvasRenderingContext2D, state: PetState): void {
    const frameImg = this.animationController!.getCurrentFrameImage();
    const anchor = this.animationController!.getAnchor();

    if (frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
      const x = state.position.x - (anchor?.x ?? 32);
      const y = state.position.y - (anchor?.y ?? 32);
      ctx.drawImage(frameImg, x, y, 64, 64);
    } else {
      // Frame not loaded yet, draw placeholder
      this.drawPlaceholderPet(ctx, state);
    }
  }

  private drawPlaceholderPet(ctx: CanvasRenderingContext2D, state: PetState): void {
    const x = state.position.x;
    const y = state.position.y;

    // Body - yellow ellipse
    ctx.fillStyle = '#ffd700';
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 14, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head - yellow circle
    ctx.fillStyle = '#ffd700';
    ctx.beginPath();
    ctx.arc(x, y - 6, 12, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    ctx.fillStyle = '#ffd700';
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 14);
    ctx.lineTo(x - 12, y - 26);
    ctx.lineTo(x - 4, y - 16);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + 8, y - 14);
    ctx.lineTo(x + 12, y - 26);
    ctx.lineTo(x + 4, y - 16);
    ctx.closePath();
    ctx.fill();

    // Black ear tips
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 22);
    ctx.lineTo(x - 12, y - 26);
    ctx.lineTo(x - 7, y - 20);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + 10, y - 22);
    ctx.lineTo(x + 12, y - 26);
    ctx.lineTo(x + 7, y - 20);
    ctx.closePath();
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(x - 4, y - 7, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 4, y - 7, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Eye shine
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x - 3.5, y - 7.5, 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 4.5, y - 7.5, 0.8, 0, Math.PI * 2);
    ctx.fill();

    // Cheeks
    ctx.fillStyle = '#ff4444';
    ctx.beginPath();
    ctx.arc(x - 10, y - 3, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 10, y - 3, 3, 0, Math.PI * 2);
    ctx.fill();

    // Mouth
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y - 2, 2, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  private drawFood(ctx: CanvasRenderingContext2D, food: FoodObject): void {
    const x = food.position.x;
    const y = food.position.y;

    // Apple
    ctx.fillStyle = '#e74c3c';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();

    // Shine
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(x - 1, y - 1, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Stem
    ctx.fillStyle = '#27ae60';
    ctx.fillRect(x - 0.5, y - 5, 1, 2);
  }

  dispose(): void {
    this.canvas = null;
    this.ctx = null;
    this.animationController = null;
  }
}
