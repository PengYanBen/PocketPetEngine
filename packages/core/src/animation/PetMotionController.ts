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
  stiffness: number;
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
  bodyTilt: number;
  bodyRotation: number;
  squashY: number;
  squashX: number;
  stretchY: number;
  stretchX: number;
  wobble: number;
  wobblePhase: number;
  recoilX: number;
  recoilY: number;
  recovery: number;
  limbMotion: number;
  headOffsetX: number;
  headOffsetY: number;
  /** 碰撞法向量 X [-1,1]，无碰撞时 0 */
  collisionNormalX: number;
  /** 碰撞法向量 Y [-1,1]，无碰撞时 0 */
  collisionNormalY: number;
  /** 碰撞压缩比例 [0, 0.35]，无碰撞时 0。渲染层据此做方向性变形 */
  collisionSquashRatio: number;
}

// === 碰撞强度分级参数 ===
type CollisionGrade = 'light' | 'medium' | 'heavy';

interface GradeParams {
  squashRatio: [number, number];
  recoilPx: [number, number];
  tiltRad: [number, number];
}

const COLLISION_GRADE_PARAMS = {
  lightThreshold: 80,
  mediumThreshold: 200,
  light: {
    squashRatio: [0.05, 0.10] as [number, number],
    recoilPx: [1, 2] as [number, number],
    tiltRad: [0.035, 0.087] as [number, number],
  },
  medium: {
    squashRatio: [0.10, 0.20] as [number, number],
    recoilPx: [2, 5] as [number, number],
    tiltRad: [0.087, 0.21] as [number, number],
  },
  heavy: {
    squashRatio: [0.20, 0.35] as [number, number],
    recoilPx: [5, 10] as [number, number],
    tiltRad: [0.21, 0.35] as [number, number],
  },
  decayRate: 0.7,
  maxRecoveryMs: 800,
  accumulationCap: 1.5,
  minImpactForce: 10,
} as const;

function getCollisionGrade(impactForce: number): CollisionGrade | null {
  if (impactForce < COLLISION_GRADE_PARAMS.minImpactForce) return null;
  if (impactForce < COLLISION_GRADE_PARAMS.lightThreshold) return 'light';
  if (impactForce < COLLISION_GRADE_PARAMS.mediumThreshold) return 'medium';
  return 'heavy';
}

function getGradeParams(grade: CollisionGrade): GradeParams {
  return COLLISION_GRADE_PARAMS[grade];
}

/** 在 [min, max] 范围内线性插值，t ∈ [0, 1] */
function lerpRange(range: [number, number], t: number): number {
  return range[0] + (range[1] - range[0]) * Math.max(0, Math.min(1, t));
}

// === 落地缓冲参数 ===
const LANDING_BUFFER_PARAMS = {
  lightVelocityThreshold: 50,
  mediumVelocityThreshold: 150,
  lightSquashRatio: [0.05, 0.08] as [number, number],
  mediumSquashRatio: [0.10, 0.18] as [number, number],
  heavySquashRatio: [0.18, 0.30] as [number, number],
  decayRate: 0.75,
} as const;

// === 碰撞衰减状态 ===
interface CollisionDecayState {
  // 当前衰减值（每帧递减）
  squashDecay: number;
  recoilDecayX: number;
  recoilDecayY: number;
  tiltDecay: number;
  // 峰值（用于累积上限）
  peakSquash: number;
  peakRecoilX: number;
  peakRecoilY: number;
  peakTilt: number;
  // 碰撞法向量（合成方向）
  normalX: number;
  normalY: number;
  // 是否活跃
  isActive: boolean;
}

// === 落地缓冲状态 ===
interface LandingBufferState {
  isLanding: boolean;
  squashDecay: number;
  peakSquash: number;
}

// 默认弹簧参数
const SPRING_PARAMS = {
  bodyTilt: { stiffness: 80, damping: 12 },
  bodyRotation: { stiffness: 120, damping: 18 },
  squashY: { stiffness: 200, damping: 22 },
  squashX: { stiffness: 200, damping: 22 },
  stretchY: { stiffness: 150, damping: 18 },
  stretchX: { stiffness: 150, damping: 18 },
  wobble: { stiffness: 40, damping: 8 },
  recoilX: { stiffness: 300, damping: 30 },
  recoilY: { stiffness: 300, damping: 30 },
  recovery: { stiffness: 20, damping: 6 },
  limbMotion: { stiffness: 60, damping: 10 },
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

  // 碰撞衰减状态
  private collisionDecay: CollisionDecayState = {
    squashDecay: 0,
    recoilDecayX: 0,
    recoilDecayY: 0,
    tiltDecay: 0,
    peakSquash: 0,
    peakRecoilX: 0,
    peakRecoilY: 0,
    peakTilt: 0,
    normalX: 0,
    normalY: 0,
    isActive: false,
  };

  // 落地缓冲状态
  private landingBuffer: LandingBufferState = {
    isLanding: false,
    squashDecay: 0,
    peakSquash: 0,
  };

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
    this.collisionDecay = {
      squashDecay: 0, recoilDecayX: 0, recoilDecayY: 0, tiltDecay: 0,
      peakSquash: 0, peakRecoilX: 0, peakRecoilY: 0, peakTilt: 0,
      normalX: 0, normalY: 0, isActive: false,
    };
    this.landingBuffer = { isLanding: false, squashDecay: 0, peakSquash: 0 };
    this.wasShaking = false;
    this.recoveryTimer = 0;
  }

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

  setSensorInput(input: FilteredSensorInput): void {
    this.shakeIntensity = input.shakeIntensity;
    this.isContinuousShake = input.isContinuousShake;
    this.impulseIntensity = input.impulseIntensity;
  }

  /**
   * 注入碰撞事件（叠加模式，支持多方向碰撞）
   * @param intensity 碰撞强度 [0, 1]
   * @param normalX 法向量 X 分量
   * @param normalY 法向量 Y 分量
   * @param impactForce 冲击力 (px/s)，用于碰撞强度分级
   */
  injectCollision(intensity: number, normalX: number, normalY: number, impactForce?: number): void {
    const clampedIntensity = Math.max(0, Math.min(1, intensity));
    if (clampedIntensity < 0.02) return;

    // 确定 impactForce（如果未提供则从 intensity 推算）
    const force = impactForce ?? clampedIntensity * 200;
    const grade = getCollisionGrade(force);
    if (!grade) return;

    const params = getGradeParams(grade);
    // 根据强度在等级范围内线性插值
    const t = clampedIntensity;
    const squashRatio = lerpRange(params.squashRatio, t);
    const recoilPx = lerpRange(params.recoilPx, t);
    const tiltRad = lerpRange(params.tiltRad, t);

    // 叠加到当前衰减值（不从默认值开始）
    // 累积上限 = 当前等级最大压缩值 * accumulationCap，防止连续碰撞失控
    const cap = COLLISION_GRADE_PARAMS.accumulationCap;
    const maxSquashAllowed = params.squashRatio[1] * cap;
    const maxRecoilAllowed = params.recoilPx[1] * cap;
    const maxTiltAllowed = params.tiltRad[1] * cap;
    const cd = this.collisionDecay;

    // 碰撞倾斜方向：向受力反方向倾斜（被右侧撞 → 向左倾斜）
    const tiltSign = normalX !== 0 ? -Math.sign(normalX) : -Math.sign(normalY);

    cd.squashDecay = Math.min(maxSquashAllowed, squashRatio + cd.squashDecay);
    cd.recoilDecayX = Math.min(maxRecoilAllowed, recoilPx * normalX + cd.recoilDecayX);
    cd.recoilDecayY = Math.min(maxRecoilAllowed, recoilPx * normalY + cd.recoilDecayY);
    cd.tiltDecay = Math.min(maxTiltAllowed, tiltRad + cd.tiltDecay);

    // 更新峰值
    cd.peakSquash = Math.max(cd.peakSquash, cd.squashDecay);
    cd.peakRecoilX = Math.max(cd.peakRecoilX, Math.abs(cd.recoilDecayX));
    cd.peakRecoilY = Math.max(cd.peakRecoilY, Math.abs(cd.recoilDecayY));
    cd.peakTilt = Math.max(cd.peakTilt, cd.tiltDecay);

    // 法向量取合成向量方向（多方向碰撞叠加）
    if (cd.isActive) {
      // 合成法向量：加权平均
      const mag = Math.sqrt(normalX * normalX + normalY * normalY);
      if (mag > 0) {
        const blend = 0.5; // 新旧各占一半
        cd.normalX = cd.normalX * (1 - blend) + (normalX / mag) * blend;
        cd.normalY = cd.normalY * (1 - blend) + (normalY / mag) * blend;
        const newMag = Math.sqrt(cd.normalX * cd.normalX + cd.normalY * cd.normalY);
        if (newMag > 0) {
          cd.normalX /= newMag;
          cd.normalY /= newMag;
        }
      }
    } else {
      const mag = Math.sqrt(normalX * normalX + normalY * normalY);
      if (mag > 0) {
        cd.normalX = normalX / mag;
        cd.normalY = normalY / mag;
      } else {
        cd.normalX = 0;
        cd.normalY = -1; // 默认向上
      }
    }

    cd.isActive = true;
  }

  /**
   * 触发落地缓冲
   * @param velocityY 落地时的垂直速度 (px/s)
   */
  triggerLanding(velocityY: number): void {
    const absVy = Math.abs(velocityY);
    if (absVy < 10) return; // 太慢不触发

    let squashRatio: number;
    if (absVy < LANDING_BUFFER_PARAMS.lightVelocityThreshold) {
      squashRatio = lerpRange(LANDING_BUFFER_PARAMS.lightSquashRatio, absVy / LANDING_BUFFER_PARAMS.lightVelocityThreshold);
    } else if (absVy < LANDING_BUFFER_PARAMS.mediumVelocityThreshold) {
      squashRatio = lerpRange(LANDING_BUFFER_PARAMS.mediumSquashRatio,
        (absVy - LANDING_BUFFER_PARAMS.lightVelocityThreshold) / (LANDING_BUFFER_PARAMS.mediumVelocityThreshold - LANDING_BUFFER_PARAMS.lightVelocityThreshold));
    } else {
      squashRatio = lerpRange(LANDING_BUFFER_PARAMS.heavySquashRatio, Math.min(1, (absVy - LANDING_BUFFER_PARAMS.mediumVelocityThreshold) / 200));
    }

    const lb = this.landingBuffer;
    const maxLandingSquash = LANDING_BUFFER_PARAMS.heavySquashRatio[1] * COLLISION_GRADE_PARAMS.accumulationCap;
    lb.squashDecay = Math.min(maxLandingSquash, squashRatio + lb.squashDecay);
    lb.peakSquash = Math.max(lb.peakSquash, lb.squashDecay);
    lb.isLanding = true;

    // 直接施加瞬时压缩到弹簧当前值（落地是瞬时事件，不应等弹簧慢慢压缩）
    this.squashYSpring.current = Math.min(this.squashYSpring.current, 1 - lb.squashDecay);
    this.squashXSpring.current = Math.max(this.squashXSpring.current, 1 + lb.squashDecay * 0.2);
  }

  update(dtSec: number): void {
    const cd = this.collisionDecay;
    const lb = this.landingBuffer;

    // === 1. 碰撞衰减 ===
    if (cd.isActive) {
      cd.squashDecay *= COLLISION_GRADE_PARAMS.decayRate;
      cd.recoilDecayX *= COLLISION_GRADE_PARAMS.decayRate;
      cd.recoilDecayY *= COLLISION_GRADE_PARAMS.decayRate;
      cd.tiltDecay *= COLLISION_GRADE_PARAMS.decayRate;

      // 当衰减值足够小时，标记为完全恢复
      if (cd.squashDecay < 0.005 && Math.abs(cd.recoilDecayX) < 0.05 &&
          Math.abs(cd.recoilDecayY) < 0.05 && cd.tiltDecay < 0.005) {
        cd.isActive = false;
        cd.squashDecay = 0;
        cd.recoilDecayX = 0;
        cd.recoilDecayY = 0;
        cd.tiltDecay = 0;
        cd.peakSquash = 0;
        cd.peakRecoilX = 0;
        cd.peakRecoilY = 0;
        cd.peakTilt = 0;
        cd.normalX = 0;
        cd.normalY = 0;
      }
    }

    // === 2. 落地缓冲衰减 ===
    if (lb.isLanding) {
      lb.squashDecay *= LANDING_BUFFER_PARAMS.decayRate;
      if (lb.squashDecay < 0.005) {
        lb.isLanding = false;
        lb.squashDecay = 0;
        lb.peakSquash = 0;
      }
    }

    // === 3. 计算各参数的目标值 ===

    // bodyTilt：重力倾斜 + 碰撞倾斜（独立叠加）
    const gravityTilt = Math.atan2(this.gravityX, Math.abs(this.gravityY)) * 0.6;
    const collisionTilt = cd.isActive ? cd.tiltDecay * Math.sign(cd.normalX || 0.001) * -1 : 0;
    const tiltTarget = gravityTilt + collisionTilt;

    // bodyRotation
    const rotationTarget = this.isShaking ? this.physicsAngle : 0;

    // squashY/squashX：非碰撞压缩（落地缓冲+摇晃），碰撞压缩通过 collisionSquashRatio 单独输出
    let squashYTarget = 1;
    let squashXTarget = 1;

    // 落地缓冲：只有垂直压缩（squashY 降低 + squashX 膨胀）
    if (lb.isLanding) {
      const lbSq = lb.squashDecay;
      squashYTarget = Math.min(squashYTarget, 1 - lbSq);
      squashXTarget = Math.max(squashXTarget, 1 + lbSq * 0.2);
    }

    // 摇晃时也有轻微压缩
    if (this.shakeIntensity > 0.3) {
      squashYTarget = Math.min(squashYTarget, 1 - this.shakeIntensity * 0.05);
    }

    // stretchY：跳跃/下落时拉伸
    let stretchYTarget = 1;
    if (!this.isGrounded && this.speed > 50) {
      stretchYTarget = 1 + Math.min(0.2, this.speed * 0.001);
    }
    if (this.shakeIntensity > 0.5) {
      stretchYTarget = Math.max(stretchYTarget, 1 + this.shakeIntensity * 0.08);
    }

    const stretchXTarget = 1 - (stretchYTarget - 1) * 0.4;

    // wobble
    const wobbleTarget = this.shakeIntensity;

    // recoil：碰撞反冲（沿法向量方向）
    let recoilXTarget = 0;
    let recoilYTarget = 0;
    if (cd.isActive) {
      recoilXTarget = cd.recoilDecayX;
      recoilYTarget = cd.recoilDecayY;
    }

    // recovery
    if (this.isShaking) {
      this.recoverySpring.target = 0;
      this.wasShaking = true;
      this.recoveryTimer = 0;
    } else if (this.wasShaking) {
      this.recoveryTimer += dtSec;
      this.recoverySpring.target = Math.min(1, this.recoveryTimer / 1.5);
      if (this.recoverySpring.target >= 0.99) {
        this.wasShaking = false;
      }
    } else {
      this.recoverySpring.target = 1;
    }

    // limbMotion
    const limbMotionTarget = Math.min(1, this.speed * 0.005 + this.shakeIntensity * 0.5);

    // headOffset
    const headOffsetXTarget = -tiltTarget * 3;
    const headOffsetYTarget = this.shakeIntensity * 2;

    // === 4. 更新弹簧 ===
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

    // === 5. 摇晃相位振荡器 ===
    if (this.wobbleSpring.current > 0.01) {
      const targetFreq = 8 + this.wobbleSpring.current * 12;
      const drivingForce = targetFreq * targetFreq * Math.sin(this.wobblePhase) * this.wobbleSpring.current;
      this.wobblePhaseVelocity += (-drivingForce - 4 * this.wobblePhaseVelocity) * dtSec;
      this.wobblePhase += this.wobblePhaseVelocity * dtSec;
    } else {
      this.wobblePhaseVelocity *= Math.exp(-5 * dtSec);
      this.wobblePhase *= Math.exp(-3 * dtSec);
    }
  }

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
      collisionNormalX: this.collisionDecay.isActive ? this.collisionDecay.normalX : 0,
      collisionNormalY: this.collisionDecay.isActive ? this.collisionDecay.normalY : 0,
      collisionSquashRatio: this.collisionDecay.isActive ? this.collisionDecay.squashDecay : 0,
    };
  }

  private updateSpring(spring: SpringState, target: number, params: SpringParams, dtSec: number): void {
    const force = -params.stiffness * (spring.current - target) - params.damping * spring.velocity;
    spring.velocity += force * dtSec;
    spring.current += spring.velocity * dtSec;
  }
}
