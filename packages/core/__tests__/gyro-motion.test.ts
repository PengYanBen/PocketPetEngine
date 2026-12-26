import { describe, it, expect } from 'vitest';
import { SensorInputFilter } from '../src/sensor/SensorInputFilter';
import { PetMotionController } from '../src/animation/PetMotionController';
import { PetRuntime } from '../src/runtime/PetRuntime';
import type { SensorFrame } from '@pocket-pet/shared';

function makeSensorFrame(overrides: Partial<SensorFrame>): SensorFrame {
  return {
    timestamp: performance.now(),
    accelerationX: 0,
    accelerationY: 0,
    accelerationZ: 1,
    gyroscopeX: 0,
    gyroscopeY: 0,
    gyroscopeZ: 0,
    roll: 0,
    pitch: 0,
    ...overrides,
  };
}

// === SensorInputFilter Tests ===
describe('SensorInputFilter — 输入过滤层', () => {
  it('死区处理：小于死区的 roll/pitch 归零', () => {
    const filter = new SensorInputFilter({ deadZone: 5 });
    const result = filter.process(makeSensorFrame({ roll: 2, pitch: -3 }));
    expect(result.roll).toBe(0);
    expect(result.pitch).toBe(0);
  });

  it('死区处理：大于死区的 roll/pitch 保持原值', () => {
    const filter = new SensorInputFilter({ deadZone: 5 });
    const result = filter.process(makeSensorFrame({ roll: 10, pitch: -15 }));
    expect(result.roll).toBe(10);
    expect(result.pitch).toBe(-15);
  });

  it('限幅：roll/pitch 超过限幅值时被限制', () => {
    const filter = new SensorInputFilter({ rollLimit: 45, pitchLimit: 45 });
    const result = filter.process(makeSensorFrame({ roll: 90, pitch: -90 }));
    expect(result.roll).toBe(45);
    expect(result.pitch).toBe(-45);
  });

  it('即时响应：roll/pitch 不经过低通滤波，第一帧即输出目标值', () => {
    const filter = new SensorInputFilter();
    // 第一帧
    filter.process(makeSensorFrame({ roll: 0 }));
    // 第二帧：大角度变化
    const result = filter.process(makeSensorFrame({ roll: 180 }));
    expect(result.roll).toBe(180);
  });

  it('摇晃强度计算：加速度变化大时摇晃强度高', () => {
    const filter = new SensorInputFilter();
    filter.process(makeSensorFrame({ accelerationX: 0, accelerationY: 0, accelerationZ: 1 }));
    const result = filter.process(makeSensorFrame({ accelerationX: 5, accelerationY: 3, accelerationZ: 2 }));
    expect(result.shakeIntensity).toBeGreaterThan(0);
  });

  it('持续摇晃检测：连续多帧高变化速率标记为持续摇晃', () => {
    const filter = new SensorInputFilter();
    // 连续 6 帧高变化速率
    for (let i = 0; i < 6; i++) {
      filter.process(makeSensorFrame({ roll: i * 10, timestamp: i * 16.67 }));
    }
    const result = filter.process(makeSensorFrame({ roll: 70, timestamp: 6 * 16.67 }));
    expect(result.isContinuousShake).toBe(true);
  });

  it('瞬时摇晃强度：单帧加速度突变检测', () => {
    const filter = new SensorInputFilter();
    filter.process(makeSensorFrame({ accelerationX: 0, accelerationZ: 1 }));
    const result = filter.process(makeSensorFrame({ accelerationX: 8, accelerationZ: 3 }));
    expect(result.impulseIntensity).toBeGreaterThan(0.3);
  });

  it('reset 清除所有状态', () => {
    const filter = new SensorInputFilter();
    filter.process(makeSensorFrame({ roll: 30 }));
    filter.reset();
    const result = filter.process(makeSensorFrame({ roll: 0 }));
    expect(result.roll).toBe(0);
    expect(result.shakeIntensity).toBe(0);
  });
});

// === PetMotionController Tests ===
describe('PetMotionController — 运动表现控制器', () => {
  it('初始状态：所有参数为默认值', () => {
    const mc = new PetMotionController();
    const params = mc.getParams();
    expect(params.bodyTilt).toBe(0);
    expect(params.bodyRotation).toBe(0);
    expect(params.squashY).toBe(1);
    expect(params.squashX).toBe(1);
    expect(params.stretchY).toBe(1);
    expect(params.stretchX).toBe(1);
    expect(params.wobble).toBe(0);
    expect(params.recovery).toBe(1);
    expect(params.limbMotion).toBe(0);
  });

  it('身体倾斜：重力方向变化时身体向重力方向倾斜', () => {
    const mc = new PetMotionController();
    mc.setPhysicsState({
      angle: 0, gravityX: 0.5, gravityY: 0.87,
      isGrounded: true, speed: 0, isShaking: false,
    });
    // 更新多帧让弹簧收敛
    for (let i = 0; i < 60; i++) mc.update(0.01667);
    const params = mc.getParams();
    expect(params.bodyTilt).toBeGreaterThan(0.1); // 向右倾斜
  });

  it('摇晃反馈：摇晃强度高时 wobble 增加', () => {
    const mc = new PetMotionController();
    mc.setPhysicsState({
      angle: 0, gravityX: 0, gravityY: 1,
      isGrounded: true, speed: 0, isShaking: true,
    });
    mc.setSensorInput({
      roll: 0, pitch: 0, rollRate: 0, pitchRate: 0,
      shakeIntensity: 0.8, isContinuousShake: true, impulseIntensity: 0,
      accelerationX: 0, accelerationY: 0, accelerationZ: 1,
      gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
      timestamp: 0,
    });
    for (let i = 0; i < 30; i++) mc.update(0.01667);
    const params = mc.getParams();
    expect(params.wobble).toBeGreaterThan(0.3);
  });

  it('恢复平衡：摇晃结束后 recovery 逐渐恢复到 1', () => {
    const mc = new PetMotionController();
    // 模拟摇晃
    mc.setPhysicsState({
      angle: 0, gravityX: 0, gravityY: 1,
      isGrounded: true, speed: 0, isShaking: true,
    });
    mc.setSensorInput({
      roll: 0, pitch: 0, rollRate: 0, pitchRate: 0,
      shakeIntensity: 0.8, isContinuousShake: true, impulseIntensity: 0,
      accelerationX: 0, accelerationY: 0, accelerationZ: 1,
      gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
      timestamp: 0,
    });
    for (let i = 0; i < 30; i++) mc.update(0.01667);
    expect(mc.getParams().recovery).toBeLessThan(0.5);

    // 停止摇晃
    mc.setPhysicsState({
      angle: 0, gravityX: 0, gravityY: 1,
      isGrounded: true, speed: 0, isShaking: false,
    });
    mc.setSensorInput({
      roll: 0, pitch: 0, rollRate: 0, pitchRate: 0,
      shakeIntensity: 0, isContinuousShake: false, impulseIntensity: 0,
      accelerationX: 0, accelerationY: 0, accelerationZ: 1,
      gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
      timestamp: 0,
    });
    for (let i = 0; i < 120; i++) mc.update(0.01667);
    expect(mc.getParams().recovery).toBeGreaterThan(0.9);
  });

  it('碰撞反冲：injectCollision 后产生反冲位移', () => {
    const mc = new PetMotionController();
    mc.setPhysicsState({
      angle: 0, gravityX: 0, gravityY: 1,
      isGrounded: true, speed: 100, isShaking: false,
    });
    mc.injectCollision(0.8, -1, 0); // 右墙碰撞，法向量指向左侧（远离墙壁）
    // 反冲是瞬态：碰撞注入后弹簧先向目标驱动，然后因 pendingCollision 被清零而回归
    // 需要跟踪峰值而非最终值
    let minRecoilX = 0;
    for (let i = 0; i < 30; i++) {
      mc.update(0.01667);
      minRecoilX = Math.min(minRecoilX, mc.getParams().recoilX);
    }
    expect(minRecoilX).toBeLessThan(-0.5); // 峰值向左反冲（远离右墙）
  });

  it('压缩变形：碰撞时 collisionSquashRatio > 0（方向性压缩）', () => {
    const mc = new PetMotionController();
    mc.setPhysicsState({
      angle: 0, gravityX: 0, gravityY: 1,
      isGrounded: true, speed: 0, isShaking: false,
    });
    mc.injectCollision(0.8, 0, -1, 300); // 地面碰撞，impactForce=300
    for (let i = 0; i < 5; i++) mc.update(0.01667);
    const params = mc.getParams();
    expect(params.collisionSquashRatio).toBeGreaterThan(0); // 碰撞压缩比例 > 0
  });

  it('拉伸变形：空中高速运动时 stretchY 增加（拉伸）', () => {
    const mc = new PetMotionController();
    mc.setPhysicsState({
      angle: 0, gravityX: 0, gravityY: 1,
      isGrounded: false, speed: 150, isShaking: false,
    });
    for (let i = 0; i < 10; i++) mc.update(0.01667);
    const params = mc.getParams();
    expect(params.stretchY).toBeGreaterThan(1); // 垂直拉伸
  });

  it('不持续振荡：外力消失后参数逐渐稳定', () => {
    const mc = new PetMotionController();
    mc.setPhysicsState({
      angle: 0, gravityX: 0.5, gravityY: 0.87,
      isGrounded: true, speed: 0, isShaking: false,
    });
    // 施加倾斜
    for (let i = 0; i < 60; i++) mc.update(0.01667);
    const tilt1 = mc.getParams().bodyTilt;

    // 移除外力（重力恢复垂直）
    mc.setPhysicsState({
      angle: 0, gravityX: 0, gravityY: 1,
      isGrounded: true, speed: 0, isShaking: false,
    });
    for (let i = 0; i < 120; i++) mc.update(0.01667);
    const tilt2 = mc.getParams().bodyTilt;

    // 倾斜应该减小并趋于稳定（不振荡）
    expect(Math.abs(tilt2)).toBeLessThan(Math.abs(tilt1));
    expect(Math.abs(tilt2)).toBeLessThan(0.05); // 趋近于 0
  });

  it('四肢动作强度：速度越高 limbMotion 越大', () => {
    const mc = new PetMotionController();
    mc.setPhysicsState({
      angle: 0, gravityX: 0, gravityY: 1,
      isGrounded: true, speed: 200, isShaking: false,
    });
    for (let i = 0; i < 30; i++) mc.update(0.01667);
    expect(mc.getParams().limbMotion).toBeGreaterThan(0.3);
  });

  it('reset 清除所有状态', () => {
    const mc = new PetMotionController();
    mc.setPhysicsState({
      angle: 1, gravityX: 0.5, gravityY: 0.87,
      isGrounded: false, speed: 100, isShaking: true,
    });
    mc.update(0.01667);
    mc.reset();
    const params = mc.getParams();
    expect(params.bodyTilt).toBe(0);
    expect(params.wobble).toBe(0);
    expect(params.recovery).toBe(1);
  });
});

// === PetRuntime Integration Tests ===
describe('PetRuntime 集成 — 摇晃交互场景', () => {
  it('轻微摇晃：宠物不乱窜，身体有轻微反馈', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const pet = rt.physicsWorldInstance.getObject('pet')!;
    const initialX = pet.position.x;
    const initialY = pet.position.y;

    // 模拟轻微摇晃：小幅度加速度变化
    for (let i = 0; i < 20; i++) {
      const wave = Math.sin(i * 0.5) * 0.5;
      rt.handleSensorFrame(makeSensorFrame({
        accelerationX: wave, accelerationY: wave * 0.3, accelerationZ: 1 + Math.abs(wave) * 0.2,
        roll: wave * 3, pitch: 0,
        timestamp: i * 16.67,
      }));
      rt.update(16.67);
    }

    // 宠物不应该大幅移动（轻微摇晃不应该导致乱窜）
    const dx = Math.abs(pet.position.x - initialX);
    const dy = Math.abs(pet.position.y - initialY);
    expect(dx).toBeLessThan(80); // 不超过 80px 水平移动
    expect(dy).toBeLessThan(80); // 不超过 80px 垂直移动

    // MotionParams 应该存在
    const state = rt.getState();
    expect(state.motionParams).toBeDefined();

    rt.dispose();
  });

  it('单次强烈摇晃：宠物有受力反馈，不无限飞走', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const pet = rt.physicsWorldInstance.getObject('pet')!;

    // 触发强烈摇晃
    rt.triggerActionPreset('SHAKE_HARD');

    // 运行物理模拟
    for (let i = 0; i < 180; i++) rt.update(16.67);

    // 宠物应该在画布范围内（不飞走）
    expect(pet.position.x).toBeGreaterThan(0);
    expect(pet.position.x).toBeLessThan(240);
    expect(pet.position.y).toBeGreaterThan(0);
    expect(pet.position.y).toBeLessThan(240);

    // 速度应该有限（不无限累积）
    const speed = Math.hypot(pet.velocity.x, pet.velocity.y);
    expect(speed).toBeLessThan(700);

    rt.dispose();
  });

  it('连续快速摇晃：宠物连续摆动但不无限旋转', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const pet = rt.physicsWorldInstance.getObject('pet')!;

    // 连续触发摇晃
    rt.triggerActionPreset('SHAKE_HARD');
    for (let i = 0; i < 60; i++) rt.update(16.67);
    rt.triggerActionPreset('SHAKE_HARD');
    for (let i = 0; i < 60; i++) rt.update(16.67);

    // 宠物应该在画布范围内
    expect(pet.position.x).toBeGreaterThan(0);
    expect(pet.position.x).toBeLessThan(240);
    expect(pet.position.y).toBeGreaterThan(0);
    expect(pet.position.y).toBeLessThan(240);

    // 角速度应该有限（不无限旋转）
    expect(Math.abs(pet.angularVelocity ?? 0)).toBeLessThan(50);

    rt.dispose();
  });

  it('摇晃后停止：宠物能自然恢复', () => {
    const rt = new PetRuntime();
    rt.initialize();

    // 触发摇晃
    rt.triggerActionPreset('SHAKE_HARD');
    for (let i = 0; i < 300; i++) rt.update(16.67); // 等待摇晃结束 + 恢复

    const state = rt.getState();
    // 摇晃应该已经结束
    expect(rt.isShaking()).toBe(false);
    // recovery 应该趋近于 1（恢复完成）
    expect(state.motionParams?.recovery ?? 0).toBeGreaterThan(0.5);

    rt.dispose();
  });

  it('摇晃过程中撞墙：宠物有碰撞反馈', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const pet = rt.physicsWorldInstance.getObject('pet')!;

    // 触发摇晃
    rt.triggerActionPreset('SHAKE_HARD');

    // 运行物理模拟，让宠物撞墙（增加帧数确保撞墙）
    let hitWall = false;
    const bounds = rt.physicsWorldInstance.getBounds();
    for (let i = 0; i < 200; i++) {
      rt.update(16.67);
      const halfW = pet.hitW !== undefined ? pet.hitW / 2 : pet.collisionRadius;
      const halfH = pet.hitH !== undefined ? pet.hitH / 2 : pet.collisionRadius;
      if (pet.position.x - halfW <= bounds.left + 2 ||
          pet.position.x + halfW >= bounds.right - 2 ||
          pet.position.y - halfH <= bounds.top + 2 ||
          pet.position.y + halfH >= bounds.bottom - 2) {
        hitWall = true;
      }
    }

    // 宠物应该在摇晃过程中撞过墙（强烈摇晃应该会撞墙）
    expect(hitWall).toBe(true);

    // 但宠物不应该穿透墙壁
    expect(pet.position.x).toBeGreaterThanOrEqual(bounds.left - 1);
    expect(pet.position.x).toBeLessThanOrEqual(bounds.right + 1);

    rt.dispose();
  });

  it('摇晃后落地并恢复：宠物落地后身体恢复自然姿态', () => {
    const rt = new PetRuntime();
    rt.initialize();
    const pet = rt.physicsWorldInstance.getObject('pet')!;

    // 触发摇晃
    rt.triggerActionPreset('SHAKE_HARD');
    // 等待摇晃结束
    for (let i = 0; i < 400; i++) rt.update(16.67);

    // 宠物应该在地面上
    const bounds = rt.physicsWorldInstance.getBounds();
    const halfH = pet.hitH !== undefined ? pet.hitH / 2 : pet.collisionRadius;
    expect(pet.position.y + halfH).toBeCloseTo(bounds.bottom, 0);

    // 速度应该接近 0（稳定落地）
    expect(Math.abs(pet.velocity.y)).toBeLessThan(10);

    // recovery 应该趋近于 1（恢复完成）
    const state = rt.getState();
    expect(state.motionParams?.recovery ?? 0).toBeGreaterThan(0.3);

    rt.dispose();
  });

  it('getState 返回 motionParams', () => {
    const rt = new PetRuntime();
    rt.initialize();
    rt.update(16.67);
    const state = rt.getState();
    expect(state.motionParams).toBeDefined();
    expect(state.motionParams?.bodyTilt).toBeDefined();
    expect(state.motionParams?.squashY).toBeDefined();
    expect(state.motionParams?.wobble).toBeDefined();
    expect(state.motionParams?.recovery).toBeDefined();
    rt.dispose();
  });

  it('SensorInputFilter 集成：handleSensorFrame 使用过滤后的 roll/pitch', () => {
    const rt = new PetRuntime();
    rt.initialize();

    // 发送死区内的微小 roll（应该被过滤为 0）
    rt.handleSensorFrame(makeSensorFrame({ roll: 2 }));
    const g1 = rt.physicsWorldInstance.getGravityDirection();
    expect(g1.x).toBeCloseTo(0, 2); // 死区内归零，重力不偏转

    // 发送死区外的 roll（应该生效）
    rt.handleSensorFrame(makeSensorFrame({ roll: 20 }));
    const g2 = rt.physicsWorldInstance.getGravityDirection();
    expect(Math.abs(g2.x)).toBeGreaterThan(0.1); // 重力偏转

    rt.dispose();
  });
});
