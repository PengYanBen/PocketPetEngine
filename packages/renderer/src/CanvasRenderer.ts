import { CANVAS_LOGICAL_SIZE } from '@pocket-pet/shared';
import type { PetState, FoodObject, Size } from '@pocket-pet/shared';
import type { AnimationController } from '@pocket-pet/core';

export class CanvasRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private logicalSize: Size = CANVAS_LOGICAL_SIZE;
  private scale = 1;
  private animationController: AnimationController | null = null;
  private loadAnimTime = 0;

  initialize(canvas: HTMLCanvasElement, logicalSize?: Size): void {
    this.canvas = canvas;
    this.logicalSize = logicalSize ?? CANVAS_LOGICAL_SIZE;

    canvas.width = this.logicalSize.width;
    canvas.height = this.logicalSize.height;

    const displaySize = 480;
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
  }

  render(state: PetState, foods: FoodObject[] = [], deltaTimeMs = 16): void {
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
    this.drawPet(ctx, state, deltaTimeMs);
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

    // loadStatus === 'ready' — draw the animated pet
    const frameImg = this.animationController.getCurrentFrameImage();
    const anchor = this.animationController.getAnchor();

    if (frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
      const x = state.position.x - (anchor?.x ?? 32);
      const y = state.position.y - (anchor?.y ?? 32);
      ctx.drawImage(frameImg, x, y, 64, 64);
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
