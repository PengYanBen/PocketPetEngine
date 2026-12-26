import type { SensorFrame } from '@pocket-pet/shared';

/**
 * SensorInputFilter — 传感器输入过滤层
 *
 * 职责：
 * - 死区处理：roll/pitch 绝对值小于死区阈值时归零，防止微小漂移影响重力方向
 * - 限幅：限制 roll/pitch 最大值，防止极端输入
 * - 加速度/角速度低通滤波：平滑传感器噪声，用于摇晃强度计算
 * - 变化速度检测：计算输入变化速率，用于区分瞬时和持续摇晃
 * - 持续/瞬时摇晃区分：基于变化速率的持续时间判断
 *
 * 设计原则：
 * - roll/pitch 即时响应（只做死区+限幅），不做低通滤波
 *   → PetRuntime.update 中的 smoothGravityDirection 负责持续平滑过渡
 * - 加速度/角速度经过低通滤波，用于摇晃强度计算
 *   → 摇晃强度需要平滑，不能闪烁
 *
 * 不负责：
 * - 手势识别（GestureRecognizer 的职责）
 * - 物理力计算（PetRuntime 的职责）
 * - 动画状态切换（ActionStateMachine 的职责）
 */
export interface SensorInputFilterConfig {
  /** 死区阈值（度），roll/pitch 绝对值小于此值时归零 */
  deadZone: number;
  /** 加速度/角速度低通滤波系数 (0-1)，越大越平滑（响应越慢） */
  smoothing: number;
  /** roll 限幅（度） */
  rollLimit: number;
  /** pitch 限幅（度） */
  pitchLimit: number;
}

const DEFAULT_CONFIG: SensorInputFilterConfig = {
  deadZone: 3,
  smoothing: 0.25,
  rollLimit: 180,
  pitchLimit: 180,
};

export interface FilteredSensorInput {
  /** 滤波后的 roll（度），已通过死区和限幅（即时响应，无低通滤波） */
  roll: number;
  /** 滤波后的 pitch（度），已通过死区和限幅（即时响应，无低通滤波） */
  pitch: number;
  /** roll 变化速率（度/帧） */
  rollRate: number;
  /** pitch 变化速率（度/帧） */
  pitchRate: number;
  /** 摇晃强度 (0-1)，基于加速度变化和角速度（经过低通滤波） */
  shakeIntensity: number;
  /** 是否正在持续摇晃（连续多帧高变化速率） */
  isContinuousShake: boolean;
  /** 瞬时摇晃强度 (0-1)，单帧突变 */
  impulseIntensity: number;
  /** 滤波后的加速度 X */
  accelerationX: number;
  /** 滤波后的加速度 Y */
  accelerationY: number;
  /** 滤波后的加速度 Z */
  accelerationZ: number;
  /** 滤波后的角速度 X */
  gyroscopeX: number;
  /** 滤波后的角速度 Y */
  gyroscopeY: number;
  /** 滤波后的角速度 Z */
  gyroscopeZ: number;
  /** 时间戳 */
  timestamp: number;
}

export class SensorInputFilter {
  private config: SensorInputFilterConfig;
  private prevRoll = 0;
  private prevPitch = 0;
  private prevAccelX = 0;
  private prevAccelY = 0;
  private prevAccelZ = 1;
  private prevGyroX = 0;
  private prevGyroY = 0;
  private prevGyroZ = 0;
  private smoothedAccelX = 0;
  private smoothedAccelY = 0;
  private smoothedAccelZ = 1;
  private smoothedGyroX = 0;
  private smoothedGyroY = 0;
  private smoothedGyroZ = 0;
  private initialized = false;
  private continuousShakeFrames = 0;
  private shakeIntensitySmoothed = 0;

  constructor(config?: Partial<SensorInputFilterConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  updateConfig(config: Partial<SensorInputFilterConfig>): void {
    this.config = { ...this.config, ...config };
  }

  getConfig(): SensorInputFilterConfig {
    return { ...this.config };
  }

  reset(): void {
    this.prevRoll = 0;
    this.prevPitch = 0;
    this.prevAccelX = 0;
    this.prevAccelY = 0;
    this.prevAccelZ = 1;
    this.prevGyroX = 0;
    this.prevGyroY = 0;
    this.prevGyroZ = 0;
    this.smoothedAccelX = 0;
    this.smoothedAccelY = 0;
    this.smoothedAccelZ = 1;
    this.smoothedGyroX = 0;
    this.smoothedGyroY = 0;
    this.smoothedGyroZ = 0;
    this.initialized = false;
    this.continuousShakeFrames = 0;
    this.shakeIntensitySmoothed = 0;
  }

  process(frame: SensorFrame): FilteredSensorInput {
    const alpha = this.config.smoothing;

    // 1. roll/pitch：死区处理 + 限幅（即时响应，无低通滤波）
    const deadZoneRoll = this.applyDeadZone(frame.roll);
    const deadZonePitch = this.applyDeadZone(frame.pitch);
    const finalRoll = this.clampRoll(deadZoneRoll);
    const finalPitch = this.clampPitch(deadZonePitch);

    // 2. 加速度/角速度：低通滤波（用于摇晃强度计算）
    if (!this.initialized) {
      this.smoothedAccelX = frame.accelerationX;
      this.smoothedAccelY = frame.accelerationY;
      this.smoothedAccelZ = frame.accelerationZ;
      this.smoothedGyroX = frame.gyroscopeX;
      this.smoothedGyroY = frame.gyroscopeY;
      this.smoothedGyroZ = frame.gyroscopeZ;
      this.initialized = true;
    } else {
      this.smoothedAccelX = alpha * frame.accelerationX + (1 - alpha) * this.smoothedAccelX;
      this.smoothedAccelY = alpha * frame.accelerationY + (1 - alpha) * this.smoothedAccelY;
      this.smoothedAccelZ = alpha * frame.accelerationZ + (1 - alpha) * this.smoothedAccelZ;
      this.smoothedGyroX = alpha * frame.gyroscopeX + (1 - alpha) * this.smoothedGyroX;
      this.smoothedGyroY = alpha * frame.gyroscopeY + (1 - alpha) * this.smoothedGyroY;
      this.smoothedGyroZ = alpha * frame.gyroscopeZ + (1 - alpha) * this.smoothedGyroZ;
    }

    // 3. 计算变化速率
    const rollRate = Math.abs(finalRoll - this.prevRoll);
    const pitchRate = Math.abs(finalPitch - this.prevPitch);

    // 4. 摇晃强度计算：基于加速度变化和角速度
    const accelDelta = Math.sqrt(
      Math.pow(this.smoothedAccelX - this.prevAccelX, 2) +
      Math.pow(this.smoothedAccelY - this.prevAccelY, 2) +
      Math.pow(this.smoothedAccelZ - this.prevAccelZ, 2)
    );
    const gyroMagnitude = Math.sqrt(
      Math.pow(this.smoothedGyroX, 2) +
      Math.pow(this.smoothedGyroY, 2) +
      Math.pow(this.smoothedGyroZ, 2)
    );
    const rawShakeIntensity = Math.min(1, (accelDelta * 0.3 + gyroMagnitude * 0.002));

    // 5. 摇晃强度平滑（防止闪烁）
    this.shakeIntensitySmoothed = alpha * rawShakeIntensity + (1 - alpha) * this.shakeIntensitySmoothed;

    // 6. 持续摇晃检测：连续多帧高变化速率
    const rateThreshold = 2.0;
    if (rollRate > rateThreshold || pitchRate > rateThreshold) {
      this.continuousShakeFrames++;
    } else {
      this.continuousShakeFrames = Math.max(0, this.continuousShakeFrames - 1);
    }
    const isContinuousShake = this.continuousShakeFrames >= 5;

    // 7. 瞬时摇晃强度：单帧突变
    const impulseIntensity = Math.min(1, accelDelta * 0.5);

    // 更新历史值
    this.prevRoll = finalRoll;
    this.prevPitch = finalPitch;
    this.prevAccelX = this.smoothedAccelX;
    this.prevAccelY = this.smoothedAccelY;
    this.prevAccelZ = this.smoothedAccelZ;
    this.prevGyroX = this.smoothedGyroX;
    this.prevGyroY = this.smoothedGyroY;
    this.prevGyroZ = this.smoothedGyroZ;

    return {
      roll: finalRoll,
      pitch: finalPitch,
      rollRate,
      pitchRate,
      shakeIntensity: this.shakeIntensitySmoothed,
      isContinuousShake,
      impulseIntensity,
      accelerationX: this.smoothedAccelX,
      accelerationY: this.smoothedAccelY,
      accelerationZ: this.smoothedAccelZ,
      gyroscopeX: this.smoothedGyroX,
      gyroscopeY: this.smoothedGyroY,
      gyroscopeZ: this.smoothedGyroZ,
      timestamp: frame.timestamp,
    };
  }

  /** 死区处理：绝对值小于阈值的归零，大角度值不受影响 */
  private applyDeadZone(value: number): number {
    if (Math.abs(value) < this.config.deadZone) return 0;
    return value;
  }

  /** roll 限幅 */
  private clampRoll(value: number): number {
    return Math.max(-this.config.rollLimit, Math.min(this.config.rollLimit, value));
  }

  /** pitch 限幅 */
  private clampPitch(value: number): number {
    return Math.max(-this.config.pitchLimit, Math.min(this.config.pitchLimit, value));
  }
}
