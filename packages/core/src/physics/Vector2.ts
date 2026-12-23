import type { Vector2 as IVector2 } from '@pocket-pet/shared';

export class Vector2 implements IVector2 {
  x: number;
  y: number;

  constructor(x: number = 0, y: number = 0) {
    this.x = x;
    this.y = y;
  }

  add(v: Vector2): Vector2 {
    return new Vector2(this.x + v.x, this.y + v.y);
  }

  sub(v: Vector2): Vector2 {
    return new Vector2(this.x - v.x, this.y - v.y);
  }

  mul(scalar: number): Vector2 {
    return new Vector2(this.x * scalar, this.y * scalar);
  }

  normalize(): Vector2 {
    const len = this.length();
    if (len === 0) {
      return new Vector2(0, 0);
    }
    return new Vector2(this.x / len, this.y / len);
  }

  clamp(min: Vector2, max: Vector2): Vector2 {
    return new Vector2(
      Math.max(min.x, Math.min(max.x, this.x)),
      Math.max(min.y, Math.min(max.y, this.y)),
    );
  }

  length(): number {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  }

  distanceTo(v: Vector2): number {
    const dx = this.x - v.x;
    const dy = this.y - v.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  copy(): Vector2 {
    return new Vector2(this.x, this.y);
  }

  set(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }

  addInPlace(v: Vector2): void {
    this.x += v.x;
    this.y += v.y;
  }

  subInPlace(v: Vector2): void {
    this.x -= v.x;
    this.y -= v.y;
  }

  mulInPlace(scalar: number): void {
    this.x *= scalar;
    this.y *= scalar;
  }

  clampInPlace(min: Vector2, max: Vector2): void {
    this.x = Math.max(min.x, Math.min(max.x, this.x));
    this.y = Math.max(min.y, Math.min(max.y, this.y));
  }
}
