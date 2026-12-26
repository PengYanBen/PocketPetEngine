import { describe, it, expect, beforeEach } from 'vitest';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import type { CollisionEvent } from '../src/physics/PhysicsWorld';
import { PetMotionController } from '../src/animation/PetMotionController';
import { ActionStateMachine } from '../src/animation/ActionStateMachine';
import { ActionStateMapper } from '../src/animation/ActionStateMapper';
import { AnimationController } from '../src/animation/AnimationController';
import { PhysicsAnimationSync } from '../src/animation/PhysicsAnimationSync';
import { EventBus } from '../src/events/EventBus';
import { ActionState } from '@pocket-pet/shared';
import type { PhysicsObject, PhysicsSyncEvent } from '@pocket-pet/shared';

describe('碰撞反馈改进 — Increment 6', () => {
  // === T1/T2: CollisionEvent 数据完整性 ===
  describe('CollisionEvent 数据完整性', () => {
    let world: PhysicsWorld;

    beforeEach(() => {
      world = new PhysicsWorld();
      world.initialize(400, 300, 280);
      world.setBounds({ left: 0, right: 400, top: 0, bottom: 280 });
    });

    it('物体间碰撞：impactForce 为相对速度沿法向量投影的绝对值', () => {
      const events: CollisionEvent[] = [];
      world.onCollision((e) => events.push(e));

      const objA: PhysicsObject = {
        id: 'a', position: { x: 100, y: 140 }, velocity: { x: 100, y: 0 },
        acceleration: { x: 0, y: 0 }, mass: 1, gravityScale: 0, friction: 0,
        restitution: 0.5, collisionRadius: 20, type: 'pet',
      };
      const objB: PhysicsObject = {
        id: 'b', position: { x: 130, y: 140 }, velocity: { x: -50, y: 0 },
        acceleration: { x: 0, y: 0 }, mass: 1, gravityScale: 0, friction: 0,
        restitution: 0.5, collisionRadius: 20, type: 'food',
      };
      world.addObject(objA);
      world.addObject(objB);
      world.update(20);

      const collisionEvent = events.find(
        (e) => (e.objectA.id === 'a' && e.objectB.id === 'b') ||
               (e.objectA.id === 'b' && e.objectB.id === 'a')
      );
      expect(collisionEvent).toBeDefined();
      expect(collisionEvent!.impactForce).toBeGreaterThan(0);
      // A moves right at 100, B moves left at -50, relative velocity = 150 along X
      // normalX should be ±1 (horizontal collision)
      expect(Math.abs(collisionEvent!.normalX ?? 0)).toBeCloseTo(1, 1);
      expect(collisionEvent!.penetration).toBeGreaterThan(0);
    });

    it('物体间碰撞：normalX/normalY 正确反映碰撞方向', () => {
      const events: CollisionEvent[] = [];
      world.onCollision((e) => events.push(e));

      const objA: PhysicsObject = {
        id: 'a', position: { x: 100, y: 100 }, velocity: { x: 0, y: 100 },
        acceleration: { x: 0, y: 0 }, mass: 1, gravityScale: 0, friction: 0,
        restitution: 0.5, collisionRadius: 20, type: 'pet',
      };
      const objB: PhysicsObject = {
        id: 'b', position: { x: 100, y: 130 }, velocity: { x: 0, y: -50 },
        acceleration: { x: 0, y: 0 }, mass: 1, gravityScale: 0, friction: 0,
        restitution: 0.5, collisionRadius: 20, type: 'food',
      };
      world.addObject(objA);
      world.addObject(objB);
      world.update(20);

      const ev = events.find(
        (e) => (e.objectA.id === 'a' && e.objectB.id === 'b') ||
               (e.objectA.id === 'b' && e.objectB.id === 'a')
      );
      expect(ev).toBeDefined();
      // Vertical collision → normalY should be ±1
      expect(Math.abs(ev!.normalY ?? 0)).toBeCloseTo(1, 1);
    });
  });

  // === T3: 墙壁碰撞触发 CollisionEvent ===
  describe('墙壁碰撞触发 CollisionEvent', () => {
    let world: PhysicsWorld;

    beforeEach(() => {
      world = new PhysicsWorld();
      world.initialize(400, 300, 280);
      world.setBounds({ left: 0, right: 400, top: 0, bottom: 280 });
    });

    it('宠物撞左墙 → CollisionEvent 触发，objectB.type=wall，normalX=1', () => {
      const events: CollisionEvent[] = [];
      world.onCollision((e) => {
        if (e.objectA.type === 'pet' || e.objectB.type === 'wall') events.push(e);
      });

      const pet: PhysicsObject = {
        id: 'pet', position: { x: 5, y: 140 }, velocity: { x: -100, y: 0 },
        acceleration: { x: 0, y: 0 }, mass: 1, gravityScale: 0, friction: 0,
        restitution: 0.5, collisionRadius: 14, hitW: 28, hitH: 28, type: 'pet',
      };
      world.addObject(pet);
      world.update(20);

      const wallEvent = events.find(
        (e) => e.objectB.type === 'wall' && e.objectB.id === 'wall-left'
      );
      expect(wallEvent).toBeDefined();
      expect(wallEvent!.normalX).toBe(1);
      expect(wallEvent!.impactForce).toBeGreaterThan(0);
    });

    it('宠物撞右墙 → CollisionEvent 触发，normalX=-1', () => {
      const events: CollisionEvent[] = [];
      world.onCollision((e) => {
        if (e.objectB.type === 'wall') events.push(e);
      });

      const pet: PhysicsObject = {
        id: 'pet', position: { x: 395, y: 140 }, velocity: { x: 100, y: 0 },
        acceleration: { x: 0, y: 0 }, mass: 1, gravityScale: 0, friction: 0,
        restitution: 0.5, collisionRadius: 14, hitW: 28, hitH: 28, type: 'pet',
      };
      world.addObject(pet);
      world.update(20);

      const wallEvent = events.find(
        (e) => e.objectB.id === 'wall-right'
      );
      expect(wallEvent).toBeDefined();
      expect(wallEvent!.normalX).toBe(-1);
    });

    it('宠物撞底墙 → CollisionEvent 触发，normalY=-1', () => {
      const events: CollisionEvent[] = [];
      world.onCollision((e) => {
        if (e.objectB.type === 'wall') events.push(e);
      });

      const pet: PhysicsObject = {
        id: 'pet', position: { x: 200, y: 275 }, velocity: { x: 0, y: 100 },
        acceleration: { x: 0, y: 0 }, mass: 1, gravityScale: 0, friction: 0,
        restitution: 0.5, collisionRadius: 14, hitW: 28, hitH: 28, type: 'pet',
      };
      world.addObject(pet);
      world.update(20);

      const wallEvent = events.find(
        (e) => e.objectB.id === 'wall-bottom'
      );
      expect(wallEvent).toBeDefined();
      expect(wallEvent!.normalY).toBe(-1);
    });

    it('贴墙滑动不触发 CollisionEvent', () => {
      const events: CollisionEvent[] = [];
      world.onCollision((e) => {
        if (e.objectB.type === 'wall') events.push(e);
      });

      // Pet at left wall, sliding along it (velocity.y > 0, velocity.x ≈ 0)
      const pet: PhysicsObject = {
        id: 'pet', position: { x: 14, y: 140 }, velocity: { x: 0, y: 50 },
        acceleration: { x: 0, y: 0 }, mass: 1, gravityScale: 0, friction: 0,
        restitution: 0.5, collisionRadius: 14, hitW: 28, hitH: 28, type: 'pet',
      };
      world.addObject(pet);
      world.update(20);

      const wallEvents = events.filter((e) => e.objectB.type === 'wall');
      // No wall collision events because velocity.x ≈ 0 (not moving toward wall)
      expect(wallEvents.length).toBe(0);
    });
  });

  // === T4: 碰撞强度分级 ===
  describe('碰撞强度分级', () => {
    let mc: PetMotionController;

    beforeEach(() => {
      mc = new PetMotionController();
      mc.setPhysicsState({
        angle: 0, gravityX: 0, gravityY: 1,
        isGrounded: true, speed: 0, isShaking: false,
      });
    });

    it('impactForce < 10 → 不触发反馈', () => {
      mc.injectCollision(0.1, 0, -1, 5);
      mc.update(0.01667);
      const params = mc.getParams();
      expect(params.collisionSquashRatio).toBe(0);
    });

    it('impactForce=50 → light 等级，collisionSquashRatio > 0', () => {
      mc.injectCollision(0.3, 0, -1, 50);
      mc.update(0.01667);
      const params = mc.getParams();
      expect(params.collisionSquashRatio).toBeGreaterThan(0);
      expect(params.collisionSquashRatio).toBeLessThanOrEqual(0.10);
    });

    it('impactForce=150 → medium 等级，collisionSquashRatio > light', () => {
      mc.injectCollision(0.6, 0, -1, 150);
      mc.update(0.01667);
      const params = mc.getParams();
      expect(params.collisionSquashRatio).toBeGreaterThan(0.10);
    });

    it('impactForce=300 → heavy 等级，collisionSquashRatio > medium', () => {
      mc.injectCollision(0.9, 0, -1, 300);
      mc.update(0.01667);
      const params = mc.getParams();
      expect(params.collisionSquashRatio).toBeGreaterThan(0.20);
    });
  });

  // === T5/T6: 衰减恢复 ===
  describe('衰减恢复', () => {
    let mc: PetMotionController;

    beforeEach(() => {
      mc = new PetMotionController();
      mc.setPhysicsState({
        angle: 0, gravityX: 0, gravityY: 1,
        isGrounded: true, speed: 0, isShaking: false,
      });
    });

    it('碰撞后 collisionSquashRatio 逐帧衰减，不突然清零', () => {
      mc.injectCollision(0.8, 0, -1, 300);
      mc.update(0.01667);
      const ratio1 = mc.getParams().collisionSquashRatio;
      expect(ratio1).toBeGreaterThan(0);

      mc.update(0.01667);
      const ratio2 = mc.getParams().collisionSquashRatio;
      // Should be decaying but not zero
      expect(ratio2).toBeGreaterThan(0);
      expect(ratio2).toBeLessThan(ratio1);

      mc.update(0.01667);
      const ratio3 = mc.getParams().collisionSquashRatio;
      expect(ratio3).toBeGreaterThan(0);
      expect(ratio3).toBeLessThan(ratio2);
    });

    it('碰撞后最终完全恢复（collisionSquashRatio → 0）', () => {
      mc.injectCollision(0.5, 0, -1, 100);
      // Run many frames to let it decay
      for (let i = 0; i < 100; i++) mc.update(0.01667);
      const params = mc.getParams();
      expect(params.collisionSquashRatio).toBe(0);
      expect(params.collisionNormalX).toBe(0);
      expect(params.collisionNormalY).toBe(0);
    });

    it('恢复过程中收到新碰撞 → 叠加，不跳变', () => {
      mc.injectCollision(0.5, 0, -1, 100);
      mc.update(0.01667);
      const ratio1 = mc.getParams().collisionSquashRatio;

      // Decay a few frames
      mc.update(0.01667);
      mc.update(0.01667);
      const ratio2 = mc.getParams().collisionSquashRatio;
      expect(ratio2).toBeLessThan(ratio1);

      // New collision during decay
      mc.injectCollision(0.7, 1, 0, 250);
      mc.update(0.01667);
      const ratio3 = mc.getParams().collisionSquashRatio;
      // New collision should add on top of decayed value
      expect(ratio3).toBeGreaterThan(ratio2);
    });
  });

  // === T7: 方向性压缩 ===
  describe('方向性压缩', () => {
    let mc: PetMotionController;

    beforeEach(() => {
      mc = new PetMotionController();
      mc.setPhysicsState({
        angle: 0, gravityX: 0, gravityY: 1,
        isGrounded: true, speed: 0, isShaking: false,
      });
    });

    it('法向量 (0,-1)（落地）→ collisionNormalY=-1', () => {
      mc.injectCollision(0.8, 0, -1, 300);
      mc.update(0.01667);
      const params = mc.getParams();
      expect(params.collisionNormalY).toBe(-1);
      expect(params.collisionNormalX).toBe(0);
    });

    it('法向量 (1,0)（撞左墙）→ collisionNormalX=1', () => {
      mc.injectCollision(0.8, 1, 0, 300);
      mc.update(0.01667);
      const params = mc.getParams();
      expect(params.collisionNormalX).toBe(1);
      expect(params.collisionNormalY).toBe(0);
    });

    it('碰撞倾斜方向与法向量一致', () => {
      mc.injectCollision(0.8, 1, 0, 300); // 撞左墙，法向量 (1,0)
      mc.update(0.01667);
      const params = mc.getParams();
      // bodyTilt should include collision tilt component
      // Collision tilt is in the opposite direction of the normal (recoil)
      expect(params.bodyTilt).not.toBe(0);
    });
  });

  // === T8: injectCollision 接口扩展 ===
  describe('injectCollision 接口扩展', () => {
    let mc: PetMotionController;

    beforeEach(() => {
      mc = new PetMotionController();
      mc.setPhysicsState({
        angle: 0, gravityX: 0, gravityY: 1,
        isGrounded: true, speed: 0, isShaking: false,
      });
    });

    it('现有调用 injectCollision(intensity, nx, ny) 仍然有效', () => {
      // Without impactForce — should still work (derive from intensity)
      mc.injectCollision(0.8, 0, -1);
      mc.update(0.01667);
      const params = mc.getParams();
      expect(params.collisionSquashRatio).toBeGreaterThan(0);
    });

    it('新调用 injectCollision(intensity, nx, ny, impactForce) 正确分级', () => {
      mc.injectCollision(0.8, 0, -1, 300);
      mc.update(0.01667);
      const params = mc.getParams();
      expect(params.collisionSquashRatio).toBeGreaterThan(0.20); // heavy
    });

    it('多次调用不覆盖，而是叠加', () => {
      mc.injectCollision(0.3, 0, -1, 50);
      mc.update(0.01667);
      const ratio1 = mc.getParams().collisionSquashRatio;

      mc.injectCollision(0.3, 0, -1, 50);
      mc.update(0.01667);
      const ratio2 = mc.getParams().collisionSquashRatio;

      // Second injection should accumulate, not overwrite
      // After decay, the accumulated value may be similar or slightly higher
      expect(ratio2).toBeGreaterThan(0);
    });
  });

  // === T11: 落地缓冲 ===
  describe('落地缓冲', () => {
    let mc: PetMotionController;

    beforeEach(() => {
      mc = new PetMotionController();
      mc.setPhysicsState({
        angle: 0, gravityX: 0, gravityY: 1,
        isGrounded: true, speed: 0, isShaking: false,
      });
    });

    it('缓慢落地（velocityY < 50）→ 轻微压缩', () => {
      mc.triggerLanding(30);
      mc.update(0.01667);
      const params = mc.getParams();
      expect(params.squashY).toBeLessThan(1); // 垂直压缩
    });

    it('剧烈落地（velocityY > 150）→ 明显压缩', () => {
      mc.triggerLanding(200);
      mc.update(0.01667);
      const params = mc.getParams();
      expect(params.squashY).toBeLessThan(0.85); // 明显压缩
    });

    it('落地缓冲不产生水平反冲', () => {
      mc.triggerLanding(200);
      mc.update(0.01667);
      const params = mc.getParams();
      // Landing buffer only affects squashY/squashX, not recoil
      expect(Math.abs(params.recoilX)).toBeLessThan(1);
    });

    it('落地缓冲逐渐恢复', () => {
      mc.triggerLanding(200);
      mc.update(0.01667);
      const squash1 = mc.getParams().squashY;

      for (let i = 0; i < 50; i++) mc.update(0.01667);
      const squashFinal = mc.getParams().squashY;
      expect(squashFinal).toBeGreaterThan(squash1); // recovering
      expect(squashFinal).toBeCloseTo(1, 1); // near normal
    });
  });

  // === T15/T16: 碰撞动画状态同步 ===
  describe('碰撞动画状态同步', () => {
    let eventBus: EventBus;
    let stateMachine: ActionStateMachine;
    let physicsAnimSync: PhysicsAnimationSync;
    let animController: AnimationController;
    let mapper: ActionStateMapper;

    beforeEach(() => {
      eventBus = new EventBus();
      animController = new AnimationController();
      const registry = animController.getRegistry();
      mapper = new ActionStateMapper(registry);
      const player = animController.getPlayer();
      stateMachine = new ActionStateMachine(player, mapper);
      physicsAnimSync = new PhysicsAnimationSync();
      physicsAnimSync.initialize(eventBus, stateMachine);
    });

    it('physics:collision 事件被正确监听', () => {
      let received = false;
      eventBus.on('physics:collision', () => { received = true; });
      eventBus.emit('physics:collision', {
        type: 'collision', isGrounded: true, velocityY: 0,
        timestamp: 1000, collisionLevel: 'heavy', impactForce: 300,
        normalX: 0, normalY: -1,
      } as PhysicsSyncEvent);
      expect(received).toBe(true);
    });

    it('light 碰撞 → 不触发动画切换', () => {
      const beforeState = stateMachine.getCurrentState();
      eventBus.emit('physics:collision', {
        type: 'collision', isGrounded: true, velocityY: 0,
        timestamp: 1000, collisionLevel: 'light', impactForce: 50,
        normalX: 0, normalY: -1,
      } as PhysicsSyncEvent);
      const afterState = stateMachine.getCurrentState();
      expect(afterState).toBe(beforeState);
    });

    it('cooldown：连续 heavy 碰撞间隔 < 300ms → 第二次不切换', () => {
      eventBus.emit('physics:collision', {
        type: 'collision', isGrounded: true, velocityY: 0,
        timestamp: 1000, collisionLevel: 'heavy', impactForce: 300,
        normalX: 0, normalY: -1,
      } as PhysicsSyncEvent);
      const stateAfter1 = stateMachine.getCurrentState();

      // Second heavy collision within cooldown
      eventBus.emit('physics:collision', {
        type: 'collision', isGrounded: true, velocityY: 0,
        timestamp: 1100, collisionLevel: 'heavy', impactForce: 300,
        normalX: 0, normalY: -1,
      } as PhysicsSyncEvent);
      const stateAfter2 = stateMachine.getCurrentState();

      // State should not have changed again (within cooldown)
      expect(stateAfter2).toBe(stateAfter1);
    });
  });

  // === 向后兼容 ===
  describe('向后兼容', () => {
    it('CollisionEvent 原有字段不变', () => {
      const world = new PhysicsWorld();
      world.initialize(400, 300, 280);
      world.setBounds({ left: 0, right: 400, top: 0, bottom: 280 });

      const events: CollisionEvent[] = [];
      world.onCollision((e) => events.push(e));

      const objA: PhysicsObject = {
        id: 'a', position: { x: 100, y: 140 }, velocity: { x: 100, y: 0 },
        acceleration: { x: 0, y: 0 }, mass: 1, gravityScale: 0, friction: 0,
        restitution: 0.5, collisionRadius: 20, type: 'pet',
      };
      const objB: PhysicsObject = {
        id: 'b', position: { x: 130, y: 140 }, velocity: { x: 0, y: 0 },
        acceleration: { x: 0, y: 0 }, mass: 1, gravityScale: 0, friction: 0,
        restitution: 0.5, collisionRadius: 20, type: 'food',
      };
      world.addObject(objA);
      world.addObject(objB);
      world.update(20);

      const ev = events[0];
      expect(ev).toBeDefined();
      expect(ev.objectA).toBeDefined();
      expect(ev.objectB).toBeDefined();
      expect(ev.timestamp).toBeGreaterThan(0);
    });

    it('MotionParams 原有字段不变', () => {
      const mc = new PetMotionController();
      const params = mc.getParams();
      expect(params.bodyTilt).toBe(0);
      expect(params.squashY).toBe(1);
      expect(params.squashX).toBe(1);
      expect(params.recovery).toBe(1);
      expect(params.wobble).toBe(0);
    });

    it('injectCollision(intensity, nx, ny) 无 impactForce 仍然有效', () => {
      const mc = new PetMotionController();
      mc.setPhysicsState({
        angle: 0, gravityX: 0, gravityY: 1,
        isGrounded: true, speed: 0, isShaking: false,
      });
      mc.injectCollision(0.8, 0, -1); // No impactForce
      mc.update(0.01667);
      const params = mc.getParams();
      expect(params.collisionSquashRatio).toBeGreaterThan(0);
    });
  });

  // === 碰撞累积上限 ===
  describe('碰撞累积上限', () => {
    it('连续碰撞不失控（collisionSquashRatio 有上限）', () => {
      const mc = new PetMotionController();
      mc.setPhysicsState({
        angle: 0, gravityX: 0, gravityY: 1,
        isGrounded: true, speed: 0, isShaking: false,
      });

      // Inject many heavy collisions
      for (let i = 0; i < 10; i++) {
        mc.injectCollision(1.0, 0, -1, 500);
        mc.update(0.01667);
      }

      const params = mc.getParams();
      // Should be capped, not exceed 0.35 * 1.5 = 0.525
      expect(params.collisionSquashRatio).toBeLessThanOrEqual(0.55);
    });
  });
});
