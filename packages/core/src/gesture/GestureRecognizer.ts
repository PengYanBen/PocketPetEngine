import { PetGesture } from '@pocket-pet/shared';
import type { SensorFrame, GestureEvent } from '@pocket-pet/shared';

export interface GestureRecognizerConfig {
  filterStrength: number; // 0-1, low-pass filter coefficient
  shakeLightThreshold: number; // acceleration magnitude for light shake
  shakeMediumThreshold: number;
  shakeStrongThreshold: number;
  tiltThreshold: number; // degrees for tilt detection
  tapLightThreshold: number; // acceleration spike for light tap
  tapHardThreshold: number;
  cooldownTime: number; // ms between same gesture
  sensitivity: number; // 0.1-2.0, multiplier for thresholds
  deadZone: number; // minimum acceleration magnitude to consider
  windowSize: number; // number of frames in analysis window
}

const DEFAULT_CONFIG: GestureRecognizerConfig = {
  filterStrength: 0.3,
  shakeLightThreshold: 2.0,
  shakeMediumThreshold: 4.0,
  shakeStrongThreshold: 6.0,
  tiltThreshold: 25,
  tapLightThreshold: 3.0,
  tapHardThreshold: 6.0,
  cooldownTime: 500,
  sensitivity: 1.0,
  deadZone: 0.1,
  windowSize: 10,
};

interface FilteredFrame {
  accelerationX: number;
  accelerationY: number;
  accelerationZ: number;
  gyroscopeX: number;
  gyroscopeY: number;
  gyroscopeZ: number;
  roll: number;
  pitch: number;
  timestamp: number;
}

export class GestureRecognizer {
  private config: GestureRecognizerConfig;
  private frameBuffer: FilteredFrame[] = [];
  private lastGestureTime = new Map<PetGesture, number>();
  private lastFiltered: FilteredFrame | null = null;
  private recentGestures: GestureEvent[] = [];

  constructor(config?: Partial<GestureRecognizerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  initialize(): void {
    this.frameBuffer = [];
    this.lastGestureTime.clear();
    this.lastFiltered = null;
    this.recentGestures = [];
  }

  updateConfig(config: Partial<GestureRecognizerConfig>): void {
    this.config = { ...this.config, ...config };
  }

  getConfig(): GestureRecognizerConfig {
    return { ...this.config };
  }

  processFrame(frame: SensorFrame): GestureEvent | null {
    // Validate input
    if (this.hasInvalidValues(frame)) {
      // Use last valid frame instead
      if (this.lastFiltered) {
        return this.analyzeBuffer();
      }
      return null;
    }

    // Apply low-pass filter
    const filtered = this.applyFilter(frame);
    this.lastFiltered = filtered;

    // Add to buffer
    this.frameBuffer.push(filtered);
    if (this.frameBuffer.length > this.config.windowSize) {
      this.frameBuffer.shift();
    }

    return this.analyzeBuffer();
  }

  private hasInvalidValues(frame: SensorFrame): boolean {
    return (
      Number.isNaN(frame.accelerationX) || Number.isNaN(frame.accelerationY) ||
      Number.isNaN(frame.accelerationZ) || Number.isNaN(frame.gyroscopeX) ||
      Number.isNaN(frame.gyroscopeY) || Number.isNaN(frame.gyroscopeZ) ||
      Number.isNaN(frame.roll) || Number.isNaN(frame.pitch) ||
      !Number.isFinite(frame.accelerationX) || !Number.isFinite(frame.accelerationY) ||
      !Number.isFinite(frame.accelerationZ) || !Number.isFinite(frame.gyroscopeX) ||
      !Number.isFinite(frame.gyroscopeY) || !Number.isFinite(frame.gyroscopeZ) ||
      !Number.isFinite(frame.roll) || !Number.isFinite(frame.pitch)
    );
  }

  private applyFilter(frame: SensorFrame): FilteredFrame {
    const alpha = this.config.filterStrength;

    if (!this.lastFiltered) {
      return {
        accelerationX: frame.accelerationX,
        accelerationY: frame.accelerationY,
        accelerationZ: frame.accelerationZ,
        gyroscopeX: frame.gyroscopeX,
        gyroscopeY: frame.gyroscopeY,
        gyroscopeZ: frame.gyroscopeZ,
        roll: frame.roll,
        pitch: frame.pitch,
        timestamp: frame.timestamp,
      };
    }

    return {
      accelerationX: alpha * frame.accelerationX + (1 - alpha) * this.lastFiltered.accelerationX,
      accelerationY: alpha * frame.accelerationY + (1 - alpha) * this.lastFiltered.accelerationY,
      accelerationZ: alpha * frame.accelerationZ + (1 - alpha) * this.lastFiltered.accelerationZ,
      gyroscopeX: alpha * frame.gyroscopeX + (1 - alpha) * this.lastFiltered.gyroscopeX,
      gyroscopeY: alpha * frame.gyroscopeY + (1 - alpha) * this.lastFiltered.gyroscopeY,
      gyroscopeZ: alpha * frame.gyroscopeZ + (1 - alpha) * this.lastFiltered.gyroscopeZ,
      roll: alpha * frame.roll + (1 - alpha) * this.lastFiltered.roll,
      pitch: alpha * frame.pitch + (1 - alpha) * this.lastFiltered.pitch,
      timestamp: frame.timestamp,
    };
  }

  private analyzeBuffer(): GestureEvent | null {
    if (this.frameBuffer.length < 3) return null;

    const latest = this.frameBuffer[this.frameBuffer.length - 1];
    const sensitivity = this.config.sensitivity;

    // Check for STILL (all values near zero)
    const accelMag = Math.sqrt(
      latest.accelerationX ** 2 + latest.accelerationY ** 2 + (latest.accelerationZ - 1) ** 2
    );
    if (accelMag < this.config.deadZone && Math.abs(latest.roll) < 5 && Math.abs(latest.pitch) < 5) {
      return this.tryEmitGesture(PetGesture.STILL, 0.1, 0.9, latest.timestamp, 0);
    }

    // Check for tilt
    if (Math.abs(latest.roll) > this.config.tiltThreshold * sensitivity) {
      if (latest.roll > 0) {
        return this.tryEmitGesture(PetGesture.TILT_RIGHT, Math.min(1, Math.abs(latest.roll) / 90), 0.8, latest.timestamp, 0);
      } else {
        return this.tryEmitGesture(PetGesture.TILT_LEFT, Math.min(1, Math.abs(latest.roll) / 90), 0.8, latest.timestamp, 0);
      }
    }

    if (Math.abs(latest.pitch) > this.config.tiltThreshold * sensitivity) {
      if (latest.pitch > 0) {
        return this.tryEmitGesture(PetGesture.TILT_FORWARD, Math.min(1, Math.abs(latest.pitch) / 90), 0.8, latest.timestamp, 0);
      } else {
        return this.tryEmitGesture(PetGesture.TILT_BACKWARD, Math.min(1, Math.abs(latest.pitch) / 90), 0.8, latest.timestamp, 0);
      }
    }

    // Check for shake (multiple frames with high acceleration variation)
    const shakeMagnitude = this.calculateShakeMagnitude();
    if (shakeMagnitude > this.config.shakeStrongThreshold * sensitivity) {
      return this.tryEmitGesture(PetGesture.SHAKE_STRONG, Math.min(1, shakeMagnitude / 10), 0.9, latest.timestamp, this.getWindowDuration());
    } else if (shakeMagnitude > this.config.shakeMediumThreshold * sensitivity) {
      return this.tryEmitGesture(PetGesture.SHAKE_MEDIUM, Math.min(1, shakeMagnitude / 8), 0.85, latest.timestamp, this.getWindowDuration());
    } else if (shakeMagnitude > this.config.shakeLightThreshold * sensitivity) {
      return this.tryEmitGesture(PetGesture.SHAKE_LIGHT, Math.min(1, shakeMagnitude / 6), 0.8, latest.timestamp, this.getWindowDuration());
    }

    // Check for tap (sudden acceleration spike in a single frame)
    const tapMagnitude = this.calculateTapMagnitude();
    if (tapMagnitude > this.config.tapHardThreshold * sensitivity) {
      return this.tryEmitGesture(PetGesture.TAP_HARD, Math.min(1, tapMagnitude / 10), 0.75, latest.timestamp, 50);
    } else if (tapMagnitude > this.config.tapLightThreshold * sensitivity) {
      return this.tryEmitGesture(PetGesture.TAP_LIGHT, Math.min(1, tapMagnitude / 6), 0.7, latest.timestamp, 50);
    }

    // Check for flip (large gyroscope rotation accumulated)
    const flipMagnitude = this.calculateFlipMagnitude();
    if (flipMagnitude > 180) {
      return this.tryEmitGesture(PetGesture.FLIP, Math.min(1, flipMagnitude / 360), 0.7, latest.timestamp, this.getWindowDuration());
    }

    // Check for lift up (acceleration Z suddenly increases beyond gravity)
    if (latest.accelerationZ > 1.5 && this.frameBuffer.length >= 2) {
      const prev = this.frameBuffer[this.frameBuffer.length - 2];
      if (prev.accelerationZ < 1.2) {
        return this.tryEmitGesture(PetGesture.LIFT_UP, Math.min(1, (latest.accelerationZ - 1) / 2), 0.7, latest.timestamp, 200);
      }
    }

    // Check for put down (acceleration Z suddenly decreases)
    if (latest.accelerationZ < 0.5 && this.frameBuffer.length >= 2) {
      const prev = this.frameBuffer[this.frameBuffer.length - 2];
      if (prev.accelerationZ > 0.8) {
        return this.tryEmitGesture(PetGesture.PUT_DOWN, Math.min(1, (1 - latest.accelerationZ) / 2), 0.7, latest.timestamp, 200);
      }
    }

    return null;
  }

  private calculateShakeMagnitude(): number {
    if (this.frameBuffer.length < 3) return 0;

    let totalVariation = 0;
    for (let i = 1; i < this.frameBuffer.length; i++) {
      const prev = this.frameBuffer[i - 1];
      const curr = this.frameBuffer[i];
      const dx = curr.accelerationX - prev.accelerationX;
      const dy = curr.accelerationY - prev.accelerationY;
      const dz = curr.accelerationZ - prev.accelerationZ;
      totalVariation += Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    return totalVariation / (this.frameBuffer.length - 1);
  }

  private calculateTapMagnitude(): number {
    if (this.frameBuffer.length < 2) return 0;

    const latest = this.frameBuffer[this.frameBuffer.length - 1];
    const prev = this.frameBuffer[this.frameBuffer.length - 2];

    const dx = latest.accelerationX - prev.accelerationX;
    const dy = latest.accelerationY - prev.accelerationY;
    const dz = latest.accelerationZ - prev.accelerationZ;

    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  private calculateFlipMagnitude(): number {
    if (this.frameBuffer.length < 2) return 0;

    let totalRotation = 0;
    for (let i = 1; i < this.frameBuffer.length; i++) {
      const prev = this.frameBuffer[i - 1];
      const curr = this.frameBuffer[i];
      const dz = Math.abs(curr.gyroscopeZ - prev.gyroscopeZ);
      totalRotation += dz;
    }

    return totalRotation;
  }

  private getWindowDuration(): number {
    if (this.frameBuffer.length < 2) return 0;
    return this.frameBuffer[this.frameBuffer.length - 1].timestamp - this.frameBuffer[0].timestamp;
  }

  private tryEmitGesture(
    gesture: PetGesture,
    intensity: number,
    confidence: number,
    timestamp: number,
    durationMs: number
  ): GestureEvent | null {
    const lastTime = this.lastGestureTime.get(gesture);
    if (lastTime !== undefined && timestamp - lastTime < this.config.cooldownTime) {
      return null; // Still in cooldown
    }

    this.lastGestureTime.set(gesture, timestamp);

    const event: GestureEvent = {
      id: `gesture-${timestamp}-${gesture}`,
      gesture,
      intensity: Math.max(0, Math.min(1, intensity)),
      confidence: Math.max(0, Math.min(1, confidence)),
      timestamp,
      durationMs,
    };

    this.recentGestures.push(event);
    if (this.recentGestures.length > 50) {
      this.recentGestures.shift();
    }

    return event;
  }

  getRecentGestures(): GestureEvent[] {
    return [...this.recentGestures];
  }

  reset(): void {
    this.frameBuffer = [];
    this.lastGestureTime.clear();
    this.lastFiltered = null;
    this.recentGestures = [];
  }
}
