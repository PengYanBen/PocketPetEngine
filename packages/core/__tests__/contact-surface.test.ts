import { describe, it, expect, beforeEach } from 'vitest';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import type { PhysicsObject, ContactSurfaceInfo } from '@pocket-pet/shared';

const HALF = 14; // PET_PHYSICS_DEFAULTS.hitW / 2
const BOUNDS = { left: 12, top: 26, right: 228, bottom: 220 };

function makePet(overrides: Partial<PhysicsObject> = {}): PhysicsObject {
  return {
    id: 'pet',
    position: { x: 120, y: 206 }, // resting on bottom floor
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

describe('ContactSurfaceInfo — computeContactSurface', () => {
  let world: PhysicsWorld;

  beforeEach(() => {
    world = new PhysicsWorld({ width: 240, height: 240, groundY: 220, gravity: 300 });
    world.setBounds(BOUNDS);
  });

  it('roll=0° bottom floor → contactSide=bottom, normal=(0,-1), tangent=(1,0)', () => {
    world.setGravityDirection(0, 0); // gd = (0, 1)
    const obj = makePet({ position: { x: 120, y: BOUNDS.bottom - HALF } });
    world.addObject(obj);
    world.update(16.67); // run a step to populate cache
    const surface = world.getContactSurface('pet')!;
    expect(surface).toBeDefined();
    expect(surface.isContacting).toBe(true);
    expect(surface.contactSide).toBe('bottom');
    expect(surface.contactNormal.x).toBe(0);
    expect(surface.contactNormal.y).toBe(-1);
    expect(surface.movementTangent.x).toBe(1);
    expect(surface.movementTangent.y).toBe(0);
    expect(surface.gravityPressesToSurface).toBe(true);
    expect(surface.alongGroundAxis).toBe('x');
    expect(surface.awayAxis).toBe('y');
    expect(surface.awaySign).toBe(-1);
  });

  it('roll=180° ceiling → contactSide=top, normal=(0,1), tangent=(1,0)', () => {
    world.setGravityDirection(180, 0); // gd = (0, -1)
    const obj = makePet({ position: { x: 120, y: BOUNDS.top + HALF } });
    world.addObject(obj);
    world.update(16.67);
    const surface = world.getContactSurface('pet')!;
    expect(surface.isContacting).toBe(true);
    expect(surface.contactSide).toBe('top');
    expect(surface.contactNormal.x).toBe(0);
    expect(surface.contactNormal.y).toBe(1);
    expect(surface.movementTangent.x).toBe(1);
    expect(surface.movementTangent.y).toBe(0);
    expect(surface.gravityPressesToSurface).toBe(true);
    expect(surface.alongGroundAxis).toBe('x');
    expect(surface.awayAxis).toBe('y');
    expect(surface.awaySign).toBe(1);
  });

  it('roll=90° right wall → contactSide=right, normal=(-1,0), tangent=(0,1)', () => {
    world.setGravityDirection(90, 0); // gd = (1, 0)
    const obj = makePet({ position: { x: BOUNDS.right - HALF, y: 120 } });
    world.addObject(obj);
    world.update(16.67);
    const surface = world.getContactSurface('pet')!;
    expect(surface.isContacting).toBe(true);
    expect(surface.contactSide).toBe('right');
    expect(surface.contactNormal.x).toBe(-1);
    expect(surface.contactNormal.y).toBe(0);
    expect(surface.movementTangent.x).toBe(0);
    expect(surface.movementTangent.y).toBe(1);
    expect(surface.gravityPressesToSurface).toBe(true);
    expect(surface.alongGroundAxis).toBe('y');
    expect(surface.awayAxis).toBe('x');
    expect(surface.awaySign).toBe(-1);
  });

  it('roll=-90° left wall → contactSide=left, normal=(1,0), tangent=(0,1)', () => {
    world.setGravityDirection(-90, 0); // gd = (-1, 0)
    const obj = makePet({ position: { x: BOUNDS.left + HALF, y: 120 } });
    world.addObject(obj);
    world.update(16.67);
    const surface = world.getContactSurface('pet')!;
    expect(surface.isContacting).toBe(true);
    expect(surface.contactSide).toBe('left');
    expect(surface.contactNormal.x).toBe(1);
    expect(surface.contactNormal.y).toBe(0);
    expect(surface.movementTangent.x).toBe(0);
    expect(surface.movementTangent.y).toBe(1);
    expect(surface.gravityPressesToSurface).toBe(true);
    expect(surface.alongGroundAxis).toBe('y');
    expect(surface.awayAxis).toBe('x');
    expect(surface.awaySign).toBe(1);
  });

  it('airborne → contactSide=null, isContacting=false', () => {
    world.setGravityDirection(0, 0);
    const obj = makePet({ position: { x: 120, y: 100 } }); // in the air
    world.addObject(obj);
    world.update(16.67);
    const surface = world.getContactSurface('pet')!;
    expect(surface.isContacting).toBe(false);
    expect(surface.contactSide).toBe(null);
    expect(surface.gravityPressesToSurface).toBe(false);
  });

  it('roll=30° touching bottom and left → only bottom is contact surface', () => {
    world.setGravityDirection(30, 0); // |gd.y| > |gd.x| → bottom is candidate
    const obj = makePet({
      position: { x: BOUNDS.left + HALF, y: BOUNDS.bottom - HALF },
    });
    world.addObject(obj);
    world.update(16.67);
    const surface = world.getContactSurface('pet')!;
    expect(surface.contactSide).toBe('bottom');
    expect(surface.gravityPressesToSurface).toBe(true);
  });

  it('roll=45° touching bottom and left → bottom is contact (|gd.y| >= |gd.x|)', () => {
    world.setGravityDirection(45, 0);
    const gd = world.getGravityDirection();
    // At 45°, |gd.y| should be >= |gd.x| (boundary case)
    expect(Math.abs(gd.y)).toBeGreaterThanOrEqual(Math.abs(gd.x));

    const obj = makePet({
      position: { x: BOUNDS.left + HALF, y: BOUNDS.bottom - HALF },
    });
    world.addObject(obj);
    world.update(16.67);
    const surface = world.getContactSurface('pet')!;
    expect(surface.contactSide).toBe('bottom');
  });

  it('isStableSupport=true when grounded with near-zero normal velocity', () => {
    world.setGravityDirection(0, 0);
    const obj = makePet({
      position: { x: 120, y: BOUNDS.bottom - HALF },
      velocity: { x: 0, y: 0 },
    });
    world.addObject(obj);
    world.update(16.67);
    const surface = world.getContactSurface('pet')!;
    expect(surface.isStableSupport).toBe(true);
  });

  it('isStableSupport=false when moving along normal direction (bouncing)', () => {
    world.setGravityDirection(0, 0);
    const obj = makePet({
      position: { x: 120, y: BOUNDS.bottom - HALF },
      velocity: { x: 0, y: -50 }, // moving away from floor
      restitution: 0.8,
    });
    world.addObject(obj);
    world.update(16.67);
    const surface = world.getContactSurface('pet')!;
    // Either not contacting or contacting but not stable
    if (surface.isContacting) {
      expect(surface.isStableSupport).toBe(false);
    }
  });

  it('rapid gravity direction switches update contact surface correctly', () => {
    world.setGravityDirection(0, 0);
    const obj = makePet({ position: { x: 120, y: 120 } });
    world.addObject(obj);

    // 0° → settle on bottom
    world.setGravityDirection(0, 0);
    for (let i = 0; i < 60; i++) world.update(16.67);
    let surface = world.getContactSurface('pet')!;
    expect(surface.contactSide).toBe('bottom');

    // 90° → settle on right wall
    world.setGravityDirection(90, 0);
    for (let i = 0; i < 60; i++) world.update(16.67);
    surface = world.getContactSurface('pet')!;
    expect(surface.contactSide).toBe('right');

    // 180° → settle on ceiling
    world.setGravityDirection(180, 0);
    for (let i = 0; i < 120; i++) world.update(16.67);
    surface = world.getContactSurface('pet')!;
    expect(surface.contactSide).toBe('top');

    // -90° → settle on left wall
    world.setGravityDirection(-90, 0);
    for (let i = 0; i < 120; i++) world.update(16.67);
    surface = world.getContactSurface('pet')!;
    expect(surface.contactSide).toBe('left');
  });

  it('isGrounded() uses contactSurfaceCache and matches contactSurface info', () => {
    world.setGravityDirection(0, 0);
    const obj = makePet({ position: { x: 120, y: BOUNDS.bottom - HALF } });
    world.addObject(obj);
    world.update(16.67);
    const surface = world.getContactSurface('pet')!;
    const grounded = world.isGrounded('pet');
    expect(grounded).toBe(surface.isContacting && surface.gravityPressesToSurface);
    expect(grounded).toBe(true);
  });

  it('isGrounded()=false when airborne', () => {
    world.setGravityDirection(0, 0);
    const obj = makePet({ position: { x: 120, y: 100 } });
    world.addObject(obj);
    world.update(16.67);
    expect(world.isGrounded('pet')).toBe(false);
  });

  it('computeContactSurface returns safe defaults for unknown object', () => {
    const result = world.computeContactSurface('nonexistent');
    expect(result.isContacting).toBe(false);
    expect(result.contactSide).toBe(null);
    expect(result.alongGroundAxis).toBe('x');
    expect(result.awayAxis).toBe('y');
    expect(result.awaySign).toBe(-1);
  });
});
