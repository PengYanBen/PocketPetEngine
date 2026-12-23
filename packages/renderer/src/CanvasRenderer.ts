import { CANVAS_LOGICAL_SIZE } from '@pocket-pet/shared';
import type { PetState, FoodObject, Size } from '@pocket-pet/shared';

export class CanvasRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private logicalSize: Size = CANVAS_LOGICAL_SIZE;
  private scale = 1;

  initialize(canvas: HTMLCanvasElement, logicalSize?: Size): void {
    this.canvas = canvas;
    this.logicalSize = logicalSize ?? CANVAS_LOGICAL_SIZE;

    // Set canvas internal resolution to logical size
    canvas.width = this.logicalSize.width;
    canvas.height = this.logicalSize.height;

    // Scale up for display while keeping logical coordinates
    const displaySize = 480; // 2x scale for editor
    canvas.style.width = `${displaySize}px`;
    canvas.style.height = `${displaySize}px`;
    this.scale = displaySize / this.logicalSize.width;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D rendering context');
    }
    this.ctx = ctx;
    ctx.imageSmoothingEnabled = false; // pixel art style
  }

  render(state: PetState, foods: FoodObject[] = []): void {
    if (!this.ctx || !this.canvas) return;

    const ctx = this.ctx;
    const w = this.logicalSize.width;
    const h = this.logicalSize.height;

    // Clear canvas
    ctx.clearRect(0, 0, w, h);

    // Draw background - light green field
    ctx.fillStyle = '#e8f5e9';
    ctx.fillRect(0, 0, w, h);

    // Draw subtle grid for debugging
    ctx.strokeStyle = '#c8e6c9';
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

    // Draw placeholder pikachu character
    this.drawPlaceholderPikachu(ctx, state);
  }

  private drawPlaceholderPikachu(ctx: CanvasRenderingContext2D, state: PetState): void {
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

    // Ears - yellow triangles with black tips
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

    // Eyes - black circles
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

    // Cheeks - red circles
    ctx.fillStyle = '#ff4444';
    ctx.beginPath();
    ctx.arc(x - 10, y - 3, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 10, y - 3, 3, 0, Math.PI * 2);
    ctx.fill();

    // Mouth - small arc
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y - 2, 2, 0.2, Math.PI - 0.2);
    ctx.stroke();

    // Label: "PLACEHOLDER PIKACHU" for honesty
    ctx.fillStyle = '#666';
    ctx.font = '6px monospace';
    ctx.fillText('PLACEHOLDER', x - 18, y + 28);
  }

  private drawFood(ctx: CanvasRenderingContext2D, food: FoodObject): void {
    const x = food.position.x;
    const y = food.position.y;

    // Simple food representation - orange circle
    ctx.fillStyle = '#ff9800';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();

    // Food shine
    ctx.fillStyle = '#ffb74d';
    ctx.beginPath();
    ctx.arc(x - 1, y - 1, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  dispose(): void {
    this.canvas = null;
    this.ctx = null;
  }
}
