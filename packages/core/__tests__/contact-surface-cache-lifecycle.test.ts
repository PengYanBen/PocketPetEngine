import { describe, it, expect, beforeEach } from 'vitest';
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

describe('ContactSurfaceInfo cache lifecycle', () => {
  let world: PhysicsWorld;

  beforeEach(() => {
    world = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
    world.setBounds(BOUNDS);
  });

  // Scenario 1 & 2: Pet on bottom → bottom cache, then move to right wall → right cache
  it('pet on bottom generates bottom cache, then right wall generates right cache', () => {
    world.setGravityDirection(0, 0); // gravity down
    const obj = makePet({ position: { x: 120, y: BOUNDS.bottom - HALF } });
    world.addObject(obj);
    world.update(16.67);
    let surface = world.getContactSurface('pet')!;
    expect(surface).toBeDefined();
    expect(surface.contactSide).toBe('bottom');

    // Move pet to right wall and switch gravity to right
    world.removeObject('pet');
    world.setGravityDirection(90, 0); // gravity right
    const obj2 = makePet({ position: { x: BOUNDS.right - HALF, y: 120 } });
    world.addObject(obj2);
    world.update(16.67);
    surface = world.getContactSurface('pet')!;
    expect(surface).toBeDefined();
    expect(surface.contactSide).toBe('right');
  });

  // Scenario 3: initialize() clears all cached contact surface info
  it('initialize() clears stale cache — old bottom cache not readable after re-init', () => {
    world.setGravityDirection(0, 0);
    const obj = makePet({ position: { x: 120, y: BOUNDS.bottom - HALF } });
    world.addObject(obj);
    world.update(16.67);
    // Verify cache exists
    let surface = world.getContactSurface('pet')!;
    expect(surface.contactSide).toBe('bottom');

    // Re-initialize
    world.initialize();
    // Cache should be empty
    expect(world.getContactSurface('pet')).toBeNull();
    // isGrounded should not return true based on stale cache
    expect(world.isGrounded('pet')).toBe(false);
  });

  // Scenario 4: Re-add same ID object after initialize — no stale cache read
  it('re-add same ID after initialize does not read stale cache', () => {
    world.setGravityDirection(0, 0);
    const obj = makePet({ position: { x: 120, y: BOUNDS.bottom - HALF } });
    world.addObject(obj);
    world.update(16.67);
    expect(world.getContactSurface('pet')!.contactSide).toBe('bottom');

    // Re-initialize and add a new object at a different position (airborne)
    world.initialize();
    world.setBounds(BOUNDS);
    world.setGravityDirection(0, 0);
    const obj2 = makePet({ position: { x: 120, y: 100 } }); // in the air
    world.addObject(obj2);
    // Before any step, getContactSurface should be null (no cache yet)
    expect(world.getContactSurface('pet')).toBeNull();
    // isGrounded should compute fresh (airborne → false)
    expect(world.isGrounded('pet')).toBe(false);
    // After a step, cache should reflect the new airborne state
    world.update(16.67);
    const surface = world.getContactSurface('pet')!;
    expect(surface.isContacting).toBe(false);
    expect(surface.contactSide).toBeNull();
  });

  // Scenario 5: removeObject deletes cache — getContactSurface returns null
  it('removeObject deletes cache — getContactSurface returns null', () => {
    world.setGravityDirection(0, 0);
    const obj = makePet({ position: { x: 120, y: BOUNDS.bottom - HALF } });
    world.addObject(obj);
    world.update(16.67);
    expect(world.getContactSurface('pet')!.contactSide).toBe('bottom');

    world.removeObject('pet');
    // Cache should be gone
    expect(world.getContactSurface('pet')).toBeNull();
    // isGrounded should return false (object doesn't exist)
    expect(world.isGrounded('pet')).toBe(false);
  });

  // Scenario 6: isGrounded correct before any physics step (no stale cache)
  it('isGrounded returns correct result before first physics step', () => {
    world.setGravityDirection(0, 0);
    // Pet on the floor, but no step has run yet
    const obj = makePet({ position: { x: 120, y: BOUNDS.bottom - HALF } });
    world.addObject(obj);
    // No update() called — cache is empty, isGrounded should compute on demand
    expect(world.isGrounded('pet')).toBe(true);

    // Pet in the air
    world.removeObject('pet');
    const obj2 = makePet({ position: { x: 120, y: 100 } });
    world.addObject(obj2);
    expect(world.isGrounded('pet')).toBe(false);
  });

  // Scenario 7: reset() then re-initialize — contact surface info is correct
  it('reset + re-initialize produces correct contact surface for new objects', () => {
    // First lifecycle: pet on bottom
    world.setGravityDirection(0, 0);
    const obj = makePet({ position: { x: 120, y: BOUNDS.bottom - HALF } });
    world.addObject(obj);
    world.update(16.67);
    expect(world.getContactSurface('pet')!.contactSide).toBe('bottom');

    // Reset
    world.reset();
    expect(world.getContactSurface('pet')).toBeNull();

    // Re-initialize with different gravity direction (right wall)
    world.initialize();
    world.setBounds(BOUNDS);
    world.setGravityDirection(90, 0);
    const obj2 = makePet({ position: { x: BOUNDS.right - HALF, y: 120 } });
    world.addObject(obj2);
    world.update(16.67);
    const surface = world.getContactSurface('pet')!;
    expect(surface.contactSide).toBe('right');
    expect(surface.contactNormal.x).toBe(-1);
    expect(surface.contactNormal.y).toBe(0);
  });

  // Edge case: addObject with same ID after removeObject should not read old cache
  it('addObject with same ID after removeObject starts with fresh cache', () => {
    world.setGravityDirection(0, 0);
    const obj = makePet({ position: { x: 120, y: BOUNDS.bottom - HALF } });
    world.addObject(obj);
    world.update(16.67);
    expect(world.getContactSurface('pet')!.contactSide).toBe('bottom');

    // Remove and re-add at a different position
    world.removeObject('pet');
    expect(world.getContactSurface('pet')).toBeNull();

    const obj2 = makePet({ position: { x: 120, y: 100 } }); // airborne
    world.addObject(obj2);
    // Cache should still be null (not restored from old entry)
    expect(world.getContactSurface('pet')).toBeNull();
    // After a step, fresh cache should reflect airborne state
    world.update(16.67);
    expect(world.getContactSurface('pet')!.contactSide).toBeNull();
    expect(world.getContactSurface('pet')!.isContacting).toBe(false);
  });
});
