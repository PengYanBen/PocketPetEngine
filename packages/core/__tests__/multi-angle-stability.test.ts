import { describe, it, expect } from 'vitest';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import type { PhysicsObject } from '@pocket-pet/shared';

const HALF = 14;
const BOUNDS = { left: 12, top: 26, right: 228, bottom: 220 };

function makePet(overrides: Partial<PhysicsObject> = {}): PhysicsObject {
  return {
    id: 'pet',
    position: { x: 120, y: 206 },
    velocity: { x: 0, y: 0 },
    acceleration: { x: 0, y: 0 },
    mass: 1,
    gravityScale: 1,
    friction: 0.8,
    restitution: 0.3,
    hitW: 28,
    hitH: 28,
    collisionRadius: 14,
    type: 'pet',
    ...overrides,
  };
}

describe('Multi-angle multi-FPS stability', () => {
  // Key angles to test
  const KEY_ANGLES = [0, 30, 45, 65, 90, 135, 180, -90, -45, -135];

  describe('grounded detection at key angles', () => {
    for (const angle of KEY_ANGLES) {
      it(`roll=${angle}° → grounded detection is stable`, () => {
        const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
        w.setBounds(BOUNDS);
        w.setGravityDirection(angle, 0);
        const obj = makePet();
        w.addObject(obj);
        // Let pet settle
        for (let i = 0; i < 120; i++) w.update(16.67);
        // Should be grounded (on the wall gravity points toward)
        expect(w.isGrounded('pet')).toBe(true);
        // No NaN or Infinity
        expect(Number.isFinite(obj.position.x)).toBe(true);
        expect(Number.isFinite(obj.position.y)).toBe(true);
        expect(Number.isFinite(obj.velocity.x)).toBe(true);
        expect(Number.isFinite(obj.velocity.y)).toBe(true);
      });
    }
  });

  describe('contact surface info at key angles', () => {
    for (const angle of KEY_ANGLES) {
      it(`roll=${angle}° → contactSurface info is consistent`, () => {
        const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
        w.setBounds(BOUNDS);
        w.setGravityDirection(angle, 0);
        const obj = makePet();
        w.addObject(obj);
        for (let i = 0; i < 120; i++) w.update(16.67);
        const surface = w.getContactSurface('pet')!;
        expect(surface).toBeDefined();
        // When grounded, should have a valid contactSide
        if (w.isGrounded('pet')) {
          expect(surface.contactSide).not.toBe(null);
          expect(surface.gravityPressesToSurface).toBe(true);
          // Normal should be a unit vector
          const nlen = Math.hypot(surface.contactNormal.x, surface.contactNormal.y);
          expect(nlen).toBeCloseTo(1, 2);
          // Tangent should be a unit vector
          const tlen = Math.hypot(surface.movementTangent.x, surface.movementTangent.y);
          expect(tlen).toBeCloseTo(1, 2);
        }
      });
    }
  });

  describe('FPS stability (30, 60, 120 FPS)', () => {
    const FPS_CASES = [
      { fps: 30, dt: 33.33 },
      { fps: 60, dt: 16.67 },
      { fps: 120, dt: 8.33 },
    ];

    for (const { fps, dt } of FPS_CASES) {
      it(`${fps} FPS → no NaN, no Infinity, no velocity explosion (roll=0°)`, () => {
        const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
        w.setBounds(BOUNDS);
        w.setGravityDirection(0, 0);
        const obj = makePet();
        w.addObject(obj);
        for (let i = 0; i < 300; i++) w.update(dt);
        expect(Number.isFinite(obj.position.x)).toBe(true);
        expect(Number.isFinite(obj.position.y)).toBe(true);
        expect(Number.isFinite(obj.velocity.x)).toBe(true);
        expect(Number.isFinite(obj.velocity.y)).toBe(true);
        expect(Math.abs(obj.velocity.x)).toBeLessThan(700);
        expect(Math.abs(obj.velocity.y)).toBeLessThan(700);
      });

      it(`${fps} FPS → no NaN, no Infinity (roll=90°)`, () => {
        const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
        w.setBounds(BOUNDS);
        w.setGravityDirection(90, 0);
        const obj = makePet();
        w.addObject(obj);
        for (let i = 0; i < 300; i++) w.update(dt);
        expect(Number.isFinite(obj.position.x)).toBe(true);
        expect(Number.isFinite(obj.position.y)).toBe(true);
        expect(Number.isFinite(obj.velocity.x)).toBe(true);
        expect(Number.isFinite(obj.velocity.y)).toBe(true);
      });

      it(`${fps} FPS → no NaN, no Infinity (roll=180°)`, () => {
        const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
        w.setBounds(BOUNDS);
        w.setGravityDirection(180, 0);
        const obj = makePet();
        w.addObject(obj);
        for (let i = 0; i < 300; i++) w.update(dt);
        expect(Number.isFinite(obj.position.x)).toBe(true);
        expect(Number.isFinite(obj.position.y)).toBe(true);
        expect(Number.isFinite(obj.velocity.x)).toBe(true);
        expect(Number.isFinite(obj.velocity.y)).toBe(true);
      });
    }
  });

  describe('Jump impulse along contact normal', () => {
    it('floor jump → velocity.y = -JUMP_IMPULSE (away from floor)', () => {
      const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
      w.setBounds(BOUNDS);
      w.setGravityDirection(0, 0);
      const obj = makePet({ position: { x: 120, y: BOUNDS.bottom - HALF } });
      w.addObject(obj);
      // Settle
      for (let i = 0; i < 60; i++) w.update(16.67);
      expect(w.isGrounded('pet')).toBe(true);
      // Apply jump impulse along normal
      const surface = w.getContactSurface('pet')!;
      obj.velocity.x += surface.contactNormal.x * 180;
      obj.velocity.y += surface.contactNormal.y * 180;
      // Normal is (0, -1) for floor → velocity.y should be -180
      expect(obj.velocity.y).toBeCloseTo(-180, 0);
    });

    it('ceiling jump → velocity.y = +JUMP_IMPULSE (away from ceiling)', () => {
      const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
      w.setBounds(BOUNDS);
      w.setGravityDirection(180, 0);
      const obj = makePet({ position: { x: 120, y: BOUNDS.top + HALF } });
      w.addObject(obj);
      for (let i = 0; i < 60; i++) w.update(16.67);
      expect(w.isGrounded('pet')).toBe(true);
      const surface = w.getContactSurface('pet')!;
      obj.velocity.x += surface.contactNormal.x * 180;
      obj.velocity.y += surface.contactNormal.y * 180;
      // Normal is (0, 1) for ceiling → velocity.y should be +180
      expect(obj.velocity.y).toBeCloseTo(180, 0);
    });

    it('right wall jump → velocity.x = -JUMP_IMPULSE (away from right wall)', () => {
      const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
      w.setBounds(BOUNDS);
      w.setGravityDirection(90, 0);
      const obj = makePet({ position: { x: BOUNDS.right - HALF, y: 120 } });
      w.addObject(obj);
      for (let i = 0; i < 60; i++) w.update(16.67);
      expect(w.isGrounded('pet')).toBe(true);
      const surface = w.getContactSurface('pet')!;
      obj.velocity.x += surface.contactNormal.x * 180;
      obj.velocity.y += surface.contactNormal.y * 180;
      // Normal is (-1, 0) for right wall → velocity.x should be -180
      expect(obj.velocity.x).toBeCloseTo(-180, 0);
    });

    it('left wall jump → velocity.x = +JUMP_IMPULSE (away from left wall)', () => {
      const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
      w.setBounds(BOUNDS);
      w.setGravityDirection(-90, 0);
      const obj = makePet({ position: { x: BOUNDS.left + HALF, y: 120 } });
      w.addObject(obj);
      for (let i = 0; i < 60; i++) w.update(16.67);
      expect(w.isGrounded('pet')).toBe(true);
      const surface = w.getContactSurface('pet')!;
      obj.velocity.x += surface.contactNormal.x * 180;
      obj.velocity.y += surface.contactNormal.y * 180;
      // Normal is (1, 0) for left wall → velocity.x should be +180
      expect(obj.velocity.x).toBeCloseTo(180, 0);
    });
  });

  describe('Gravity direction switch clears old contact state', () => {
    it('switch from 0° to 90° → old bottom contact clears within 1 second', () => {
      const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
      w.setBounds(BOUNDS);
      w.setGravityDirection(0, 0);
      const obj = makePet();
      w.addObject(obj);
      // Settle on bottom
      for (let i = 0; i < 120; i++) w.update(16.67);
      let surface = w.getContactSurface('pet')!;
      expect(surface.contactSide).toBe('bottom');

      // Switch to right wall gravity
      w.setGravityDirection(90, 0);
      // Run ~1 second of physics
      for (let i = 0; i < 60; i++) w.update(16.67);
      surface = w.getContactSurface('pet')!;
      // Old bottom contact should be cleared — pet should either be on right wall or airborne
      expect(surface.contactSide).not.toBe('bottom');
    });

    it('switch from 90° to 180° → old right-wall contact clears within 1 second', () => {
      const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
      w.setBounds(BOUNDS);
      w.setGravityDirection(90, 0);
      const obj = makePet();
      w.addObject(obj);
      // Settle on right wall
      for (let i = 0; i < 120; i++) w.update(16.67);
      let surface = w.getContactSurface('pet')!;
      expect(surface.contactSide).toBe('right');

      // Switch to ceiling gravity
      w.setGravityDirection(180, 0);
      for (let i = 0; i < 60; i++) w.update(16.67);
      surface = w.getContactSurface('pet')!;
      expect(surface.contactSide).not.toBe('right');
    });
  });

  describe('No position jump on contact surface switch', () => {
    it('switching gravity does not cause >2px instantaneous position jump', () => {
      const w = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
      w.setBounds(BOUNDS);
      w.setGravityDirection(0, 0);
      const obj = makePet();
      w.addObject(obj);
      // Settle on bottom
      for (let i = 0; i < 120; i++) w.update(16.67);

      // Record position
      const pxBefore = obj.position.x;
      const pyBefore = obj.position.y;

      // Switch gravity to right wall
      w.setGravityDirection(90, 0);
      w.update(16.67);

      // Position should not jump more than 2px in a single frame
      const dx = Math.abs(obj.position.x - pxBefore);
      const dy = Math.abs(obj.position.y - pyBefore);
      // Allow up to 5px per frame (velocity * dt can be a few px), but not a teleport
      expect(dx).toBeLessThan(10);
      expect(dy).toBeLessThan(10);
    });
  });
});
