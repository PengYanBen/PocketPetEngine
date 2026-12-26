import type { FilteredSensorInput } from '../sensor/SensorInputFilter';

/**
 * PetMotionController — 宠物运动表现控制器
 *
 * 职责：
 * - 管理身体表现参数（倾斜、压缩、拉伸、摇晃、反冲、恢复、四肢动作）
 * - 使用弹簧阻尼系统实现平滑动态响应
 * - 外力消失后动作逐渐恢复到默认值
 * - 身体变形不影响真实物理碰撞体（纯视觉层）
 * - 统一管理所有视觉变换参数，避免多模块冲突
 *
 * 不负责：
 * - 物理碰撞计算（PhysicsWorld 的职责）
 * - 动画帧选择（AnimationPlayer / ActionStateMachine 的职责）
 * - 传感器数据处理（SensorInputFilter 的职责）
 */

/** 弹簧阻尼参数 */
interface SpringParams {
  /** 弹簧刚度（越大响应越快） */
  stiffness: number;
  /** 阻尼系数（越大振荡衰减越快） */
  damping: number;
}

/** 单个弹簧状态 */
interface SpringState {
  current: number;
  velocity: number;
  target: number;
}

/** 运动表现参数快照，供渲染层使用 */
export interface MotionParams {
  /** 身体倾斜角度（弧度），正值=右倾，负值=左倾 */
  bodyTilt: number;
  /** 身体旋转角度（弧度），基于物理翻滚 */
  bodyRotation: number;
  /** 身体垂直压缩 (0-1)，1=正常，<1=压缩 */
  squashY: number;
  /** 身体水平压缩 (0-1)，1=正常，<1=压缩 */
  squashX: number;
  /** 身体垂直拉伸 (1+)，1=正常，>1=拉伸 */
  stretchY: number;
  /** 身体水平拉伸 (1+)，1=正常，>1=拉伸 */
  stretchX: number;
  /** 失衡摇晃幅度 (0-1)，0=平衡，1=严重失衡 */
  wobble: number;
  /** 摇晃相位（弧度），用于驱动摇晃方向 */
  wobblePhase: number;
  /** 受力反冲位移 X（像素），正=向右反冲 */
  recoilX: number;
  /** 受力反冲位移 Y（像素），正=向下反冲 */
  recoilY: number;
  /** 恢复平衡进度 (0-1)，0=未恢复，1=完全恢复 */
  recovery: number;
  /** 四肢动作强度 (0-1)，0=静止，1=剧烈 */
  limbMotion: number;
  /** 头部延迟偏移 X（像素） */
  headOffsetX: number;
  /** 头部延迟偏移 Y（像素） */
  headOffsetY: number;
}

// 默认弹簧参数：不同参数使用不同的刚度/阻尼以获得自然的动态感
const SPRING_PARAMS = {
  // bodyTilt：较快的响应，适度阻尼
  bodyTilt: { stiffness: 80, damping: 12 },
  // bodyRotation：跟随物理角度，较快
  bodyRotation: { stiffness: 120, damping: 18 },
  // squashY：快速响应碰撞，快速恢复
  squashY: { stiffness: 200, damping: 22 },
  // squashX：与 squashY 联动
  squashX: { stiffness: 200, damping: 22 },
  // stretchY：较慢响应，自然拉伸感
  stretchY: { stiffness: 150, damping: 18 },
  // stretchX：与 stretchY 联动
  stretchX: { stiffness: 150, damping: 18 },
  // wobble：较慢响应，摇晃感
  wobble: { stiffness: 40, damping: 8 },
  // recoilX/Y：快速响应碰撞，较快恢复
  recoilX: { stiffness: 300, damping: 30 },
  recoilY: { stiffness: 300, damping: 30 },
  // recovery：慢响应，自然恢复感
  recovery: { stiffness: 20, damping: 6 },
  // limbMotion：中等响应
  limbMotion: { stiffness: 60, damping: 10 },
  // headOffset：慢响应，延迟跟随感
  headOffsetX: { stiffness: 30, damping: 5 },
  headOffsetY: { stiffness: 30, damping: 5 },
} satisfies Record<string, SpringParams>;

export class PetMotionController {
  // 弹簧状态
  private bodyTiltSpring: SpringState = { current: 0, velocity: 0, target: 0 };
  private bodyRotationSpring: SpringState = { current: 0, velocity: 0, target: 0 };
  private squashYSpring: SpringState = { current: 1, velocity: 0, target: 1 };
  private squashXSpring: SpringState = { current: 1, velocity: 0, target: 1 };
  private stretchYSpring: SpringState = { current: 1, velocity: 0, target: 1 };
  private stretchXSpring: SpringState = { current: 1, velocity: 0, target: 1 };
  private wobbleSpring: SpringState = { current: 0, velocity: 0, target: 0 };
  private recoilXSpring: SpringState = { current: 0, velocity: 0, target: 0 };
  private recoilYSpring: SpringState = { current: 0, velocity: 0, target: 0 };
  private recoverySpring: SpringState = { current: 1, velocity: 0, target: 1 };
  private limbMotionSpring: SpringState = { current: 0, velocity: 0, target: 0 };
  private headOffsetXSpring: SpringState = { current: 0, velocity: 0, target: 0 };
  private headOffsetYSpring: SpringState = { current: 0, velocity: 0, target: 0 };

  // 摇晃相位振荡器
  private wobblePhase = 0;
  private wobblePhaseVelocity = 0;

  // 外部输入状态
  private physicsAngle = 0;
  private gravityX = 0;
  private gravityY = 1;
  private isGrounded = false;
  private speed = 0;
  private shakeIntensity = 0;
  private isContinuousShake = false;
  private impulseIntensity = 0;
  private isShaking = false;

  // 碰撞反冲输入
  private pendingCollisionIntensity = 0;
  private pendingCollisionNormalX = 0;
  private pendingCollisionNormalY = 0;

  // 恢复平衡状态
  private wasShaking = false;
  private recoveryTimer = 0;

  reset(): void {
    this.bodyTiltSpring = { current: 0, velocity: 0, target: 0 };
    this.bodyRotationSpring = { current: 0, velocity: 0, target: 0 };
    this.squashYSpring = { current: 1, velocity: 0, target: 1 };
    this.squashXSpring = { current: 1, velocity: 0, target: 1 };
    this.stretchYSpring = { current: 1, velocity: 0, target: 1 };
    this.stretchXSpring = { current: 1, velocity: 0, target: 1 };
    this.wobbleSpring = { current: 0, velocity: 0, target: 0 };
    this.recoilXSpring = { current: 0, velocity: 0, target: 0 };
    this.recoilYSpring = { current: 0, velocity: 0, target: 0 };
    this.recoverySpring = { current: 1, velocity: 0, target: 1 };
    this.limbMotionSpring = { current: 0, velocity: 0, target: 0 };
    this.headOffsetXSpring = { current: 0, velocity: 0, target: 0 };
    this.headOffsetYSpring = { current: 0, velocity: 0, target: 0 };
    this.wobblePhase = 0;
    this.wobblePhaseVelocity = 0;
    this.physicsAngle = 0;
    this.gravityX = 0;
    this.gravityY = 1;
    this.isGrounded = false;
    this.speed = 0;
    this.shakeIntensity = 0;
    this.isContinuousShake = false;
    this.impulseIntensity = 0;
    this.isShaking = false;
    this.pendingCollisionIntensity = 0;
    this.pendingCollisionNormalX = 0;
    this.pendingCollisionNormalY = 0;
    this.wasShaking = false;
    this.recoveryTimer = 0;
  }

  /** 设置物理状态（每帧由 PetRuntime 调用） */
  setPhysicsState(params: {
    angle: number;
    gravityX: number;
    gravityY: number;
    isGrounded: boolean;
    speed: number;
    isShaking: boolean;
  }): void {
    this.physicsAngle = params.angle;
    this.gravityX = params.gravityX;
    this.gravityY = params.gravityY;
    this.isGrounded = params.isGrounded;
    this.speed = params.speed;
    this.isShaking = params.isShaking;
  }

  /** 设置传感器过滤输入（每帧由 PetRuntime 调用） */
  setSensorInput(input: FilteredSensorInput): void {
    this.shakeIntensity = input.shakeIntensity;
    this.isContinuousShake = input.isContinuousShake;
    this.impulseIntensity = input.impulseIntensity;
  }

  /** 注入碰撞事件（由 PetRuntime 的碰撞回调调用） */
  injectCollision(intensity: number, normalX: number, normalY: number): void {
    // 只保留最强的碰撞，避免连续小碰撞叠加
    if (intensity > this.pendingCollisionIntensity) {
      this.pendingCollisionIntensity = Math.min(1, intensity);
      this.pendingCollisionNormalX = normalX;
      this.pendingCollisionNormalY = normalY;
    }
  }

  /**
   * 更新所有运动参数（每帧调用）
   * @param dtSec 时间步长（秒）
   */
  update(dtSec: number): void {
    // === 1. 计算各参数的目标值 ===

    // bodyTilt：基于重力水平分量，宠物向重力方向倾斜
    // 重力向右 → 身体向右倾斜（正值）
    const tiltTarget = Math.atan2(this.gravityX, Math.abs(this.gravityY)) * 0.6;

    // bodyRotation：基于物理翻滚角度，但限制范围
    // 摇晃时跟随物理角度，非摇晃时趋向0（站立）
    const rotationTarget = this.isShaking ? this.physicsAngle : 0;

    // squashY：碰撞/落地时压缩
    let squashYTarget = 1;
    if (this.pendingCollisionIntensity > 0) {
      squashYTarget = 1 - this.pendingCollisionIntensity * 0.25;
    }
    // 摇晃时也有轻微压缩
    if (this.shakeIntensity > 0.3) {
      squashYTarget = Math.min(squashYTarget, 1 - this.shakeIntensity * 0.1);
    }

    // squashX：与 squashY 联动（压缩时水平膨胀）
    const squashXTarget = 1 + (1 - squashYTarget) * 0.5;

    // stretchY：跳跃/下落时拉伸
    let stretchYTarget = 1;
    if (!this.isGrounded && this.speed > 50) {
      stretchYTarget = 1 + Math.min(0.2, this.speed * 0.001);
    }
    // 摇晃时也有轻微拉伸
    if (this.shakeIntensity > 0.5) {
      stretchYTarget = Math.max(stretchYTarget, 1 + this.shakeIntensity * 0.08);
    }

    // stretchX：与 stretchY 联动（拉伸时水平收缩）
    const stretchXTarget = 1 - (stretchYTarget - 1) * 0.4;

    // wobble：摇晃强度直接映射
    const wobbleTarget = this.shakeIntensity;

    // recoil：碰撞反冲（方向与法向量相同，即远离墙壁的方向）
    let recoilXTarget = 0;
    let recoilYTarget = 0;
    if (this.pendingCollisionIntensity > 0) {
      recoilXTarget = this.pendingCollisionNormalX * this.pendingCollisionIntensity * 6;
      recoilYTarget = this.pendingCollisionNormalY * this.pendingCollisionIntensity * 6;
    }

    // recovery：摇晃结束后开始恢复
    if (this.isShaking) {
      this.recoverySpring.target = 0;
      this.wasShaking = true;
      this.recoveryTimer = 0;
    } else if (this.wasShaking) {
      this.recoveryTimer += dtSec;
      // 恢复进度从0逐渐到1
      this.recoverySpring.target = Math.min(1, this.recoveryTimer / 1.5);
      if (this.recoverySpring.target >= 0.99) {
        this.wasShaking = false;
      }
    } else {
      this.recoverySpring.target = 1;
    }

    // limbMotion：基于速度和摇晃强度
    const limbMotionTarget = Math.min(1, this.speed * 0.005 + this.shakeIntensity * 0.5);

    // headOffset：基于身体倾斜的延迟跟随（头部比身体慢）
    const headOffsetXTarget = -tiltTarget * 3;
    const headOffsetYTarget = this.shakeIntensity * 2;

    // === 2. 更新弹簧 ===

    this.updateSpring(this.bodyTiltSpring, tiltTarget, SPRING_PARAMS.bodyTilt, dtSec);
    this.updateSpring(this.bodyRotationSpring, rotationTarget, SPRING_PARAMS.bodyRotation, dtSec);
    this.updateSpring(this.squashYSpring, squashYTarget, SPRING_PARAMS.squashY, dtSec);
    this.updateSpring(this.squashXSpring, squashXTarget, SPRING_PARAMS.squashX, dtSec);
    this.updateSpring(this.stretchYSpring, stretchYTarget, SPRING_PARAMS.stretchY, dtSec);
    this.updateSpring(this.stretchXSpring, stretchXTarget, SPRING_PARAMS.stretchX, dtSec);
    this.updateSpring(this.wobbleSpring, wobbleTarget, SPRING_PARAMS.wobble, dtSec);
    this.updateSpring(this.recoilXSpring, recoilXTarget, SPRING_PARAMS.recoilX, dtSec);
    this.updateSpring(this.recoilYSpring, recoilYTarget, SPRING_PARAMS.recoilY, dtSec);
    this.updateSpring(this.recoverySpring, this.recoverySpring.target, SPRING_PARAMS.recovery, dtSec);
    this.updateSpring(this.limbMotionSpring, limbMotionTarget, SPRING_PARAMS.limbMotion, dtSec);
    this.updateSpring(this.headOffsetXSpring, headOffsetXTarget, SPRING_PARAMS.headOffsetX, dtSec);
    this.updateSpring(this.headOffsetYSpring, headOffsetYTarget, SPRING_PARAMS.headOffsetY, dtSec);

    // === 3. 摇晃相位振荡器 ===
    // 使用阻尼振荡器驱动摇晃方向，频率与摇晃强度相关
    if (this.wobbleSpring.current > 0.01) {
      const targetFreq = 8 + this.wobbleSpring.current * 12; // 8-20 rad/s
      const drivingForce = targetFreq * targetFreq * Math.sin(this.wobblePhase) * this.wobbleSpring.current;
      this.wobblePhaseVelocity += (-drivingForce - 4 * this.wobblePhaseVelocity) * dtSec;
      this.wobblePhase += this.wobblePhaseVelocity * dtSec;
    } else {
      // 摇晃强度低时，相位振荡器衰减归零
      this.wobblePhaseVelocity *= Math.exp(-5 * dtSec);
      this.wobblePhase *= Math.exp(-3 * dtSec);
    }

    // === 4. 清除已处理的碰撞 ===
    this.pendingCollisionIntensity = 0;
    this.pendingCollisionNormalX = 0;
    this.pendingCollisionNormalY = 0;
  }

  /** 获取当前运动参数快照 */
  getParams(): MotionParams {
    return {
      bodyTilt: this.bodyTiltSpring.current,
      bodyRotation: this.bodyRotationSpring.current,
      squashY: this.squashYSpring.current,
      squashX: this.squashXSpring.current,
      stretchY: this.stretchYSpring.current,
      stretchX: this.stretchXSpring.current,
      wobble: this.wobbleSpring.current,
      wobblePhase: this.wobblePhase,
      recoilX: this.recoilXSpring.current,
      recoilY: this.recoilYSpring.current,
      recovery: this.recoverySpring.current,
      limbMotion: this.limbMotionSpring.current,
      headOffsetX: this.headOffsetXSpring.current,
      headOffsetY: this.headOffsetYSpring.current,
    };
  }

  /**
   * 弹簧阻尼更新公式
   * F = -k * (x - target) - c * v
   * v += F * dt
   * x += v * dt
   */
  private updateSpring(spring: SpringState, target: number, params: SpringParams, dtSec: number): void {
    const force = -params.stiffness * (spring.current - target) - params.damping * spring.velocity;
    spring.velocity += force * dtSec;
    spring.current += spring.velocity * dtSec;
  }
}
