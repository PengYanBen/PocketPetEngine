import type { SensorFrame } from '@pocket-pet/shared';

export type PresetId =
  | 'still'
  | 'shake_light'
  | 'shake_medium'
  | 'shake_strong'
  | 'tilt_left'
  | 'tilt_right'
  | 'tilt_forward'
  | 'tilt_backward'
  | 'tap_light'
  | 'tap_hard'
  | 'flip'
  | 'lift_up'
  | 'put_down';

interface PresetDefinition {
  id: PresetId;
  name: string;
  durationMs: number;
  frameCount: number;
  type: 'hold' | 'transient';
  generate: (frameIndex: number, totalFrames: number) => Partial<SensorFrame>;
}

const PRESETS: PresetDefinition[] = [
  {
    id: 'still',
    name: '静止',
    durationMs: 1000,
    frameCount: 10,
    type: 'hold',
    generate: () => ({
      accelerationX: 0, accelerationY: 0, accelerationZ: 1,
      gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
      roll: 0, pitch: 0,
    }),
  },
  {
    id: 'shake_light',
    name: '轻微摇晃',
    durationMs: 800,
    frameCount: 12,
    type: 'transient',
    generate: (i, total) => {
      const t = i / total;
      const wave = Math.sin(t * Math.PI * 4) * 1.5;
      return {
        accelerationX: wave, accelerationY: wave * 0.5, accelerationZ: 1 + Math.abs(wave) * 0.3,
        gyroscopeX: wave * 30, gyroscopeY: 0, gyroscopeZ: 0,
        roll: wave * 5, pitch: 0,
      };
    },
  },
  {
    id: 'shake_medium',
    name: '中度摇晃',
    durationMs: 800,
    frameCount: 12,
    type: 'transient',
    generate: (i, total) => {
      const t = i / total;
      const wave = Math.sin(t * Math.PI * 6) * 3;
      return {
        accelerationX: wave, accelerationY: wave * 0.7, accelerationZ: 1 + Math.abs(wave) * 0.5,
        gyroscopeX: wave * 60, gyroscopeY: wave * 20, gyroscopeZ: 0,
        roll: wave * 10, pitch: wave * 5,
      };
    },
  },
  {
    id: 'shake_strong',
    name: '剧烈摇晃',
    durationMs: 600,
    frameCount: 15,
    type: 'transient',
    generate: (i, total) => {
      const t = i / total;
      const wave = Math.sin(t * Math.PI * 8) * 5;
      const noise = (Math.random() - 0.5) * 2;
      return {
        accelerationX: wave + noise, accelerationY: (wave + noise) * 0.8, accelerationZ: 1 + Math.abs(wave) * 0.8,
        gyroscopeX: (wave + noise) * 100, gyroscopeY: wave * 40, gyroscopeZ: noise * 30,
        roll: (wave + noise) * 15, pitch: wave * 8,
      };
    },
  },
  {
    id: 'tilt_left',
    name: '左倾',
    durationMs: 1500,
    frameCount: 15,
    type: 'hold',
    generate: (i, total) => {
      const t = i / total;
      const angle = -30 * Math.min(1, t * 2);
      return {
        accelerationX: Math.sin(angle * Math.PI / 180) * 0.5,
        accelerationY: 0,
        accelerationZ: Math.cos(angle * Math.PI / 180),
        gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: -20 * t,
        roll: angle, pitch: 0,
      };
    },
  },
  {
    id: 'tilt_right',
    name: '右倾',
    durationMs: 1500,
    frameCount: 15,
    type: 'hold',
    generate: (i, total) => {
      const t = i / total;
      const angle = 30 * Math.min(1, t * 2);
      return {
        accelerationX: Math.sin(angle * Math.PI / 180) * 0.5,
        accelerationY: 0,
        accelerationZ: Math.cos(angle * Math.PI / 180),
        gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 20 * t,
        roll: angle, pitch: 0,
      };
    },
  },
  {
    id: 'tilt_forward',
    name: '前倾',
    durationMs: 1500,
    frameCount: 15,
    type: 'hold',
    generate: (i, total) => {
      const t = i / total;
      const angle = 25 * Math.min(1, t * 2);
      return {
        accelerationX: 0,
        accelerationY: Math.sin(angle * Math.PI / 180) * 0.5,
        accelerationZ: Math.cos(angle * Math.PI / 180),
        gyroscopeX: 20 * t, gyroscopeY: 0, gyroscopeZ: 0,
        roll: 0, pitch: angle,
      };
    },
  },
  {
    id: 'tilt_backward',
    name: '后倾',
    durationMs: 1500,
    frameCount: 15,
    type: 'hold',
    generate: (i, total) => {
      const t = i / total;
      const angle = -25 * Math.min(1, t * 2);
      return {
        accelerationX: 0,
        accelerationY: Math.sin(angle * Math.PI / 180) * 0.5,
        accelerationZ: Math.cos(angle * Math.PI / 180),
        gyroscopeX: -20 * t, gyroscopeY: 0, gyroscopeZ: 0,
        roll: 0, pitch: angle,
      };
    },
  },
  {
    id: 'tap_light',
    name: '轻拍',
    durationMs: 200,
    frameCount: 6,
    type: 'transient',
    generate: (i, total) => {
      if (i === Math.floor(total / 2)) {
        return {
          accelerationX: 0, accelerationY: 0, accelerationZ: 1 + 2,
          gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
          roll: 0, pitch: 0,
        };
      }
      return {
        accelerationX: 0, accelerationY: 0, accelerationZ: 1,
        gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
        roll: 0, pitch: 0,
      };
    },
  },
  {
    id: 'tap_hard',
    name: '重拍',
    durationMs: 200,
    frameCount: 6,
    type: 'transient',
    generate: (i, total) => {
      if (i === Math.floor(total / 2)) {
        return {
          accelerationX: (Math.random() - 0.5) * 3,
          accelerationY: (Math.random() - 0.5) * 3,
          accelerationZ: 1 + 5,
          gyroscopeX: (Math.random() - 0.5) * 50,
          gyroscopeY: (Math.random() - 0.5) * 50,
          gyroscopeZ: 0,
          roll: (Math.random() - 0.5) * 10,
          pitch: (Math.random() - 0.5) * 10,
        };
      }
      return {
        accelerationX: 0, accelerationY: 0, accelerationZ: 1,
        gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
        roll: 0, pitch: 0,
      };
    },
  },
  {
    id: 'flip',
    name: '翻转',
    durationMs: 1000,
    frameCount: 20,
    type: 'transient',
    generate: (i, total) => {
      const t = i / total;
      const rotation = t * 360;
      return {
        accelerationX: Math.sin(rotation * Math.PI / 180) * 0.5,
        accelerationY: 0,
        accelerationZ: Math.cos(rotation * Math.PI / 180),
        gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 360 / 1, // 360°/s
        roll: 0, pitch: 0,
      };
    },
  },
  {
    id: 'lift_up',
    name: '抬起',
    durationMs: 500,
    frameCount: 10,
    type: 'transient',
    generate: (i, total) => {
      const t = i / total;
      if (t < 0.3) {
        return {
          accelerationX: 0, accelerationY: 0, accelerationZ: 1 + t * 4,
          gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
          roll: 0, pitch: 0,
        };
      }
      return {
        accelerationX: 0, accelerationY: 0, accelerationZ: 1.8,
        gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
        roll: 0, pitch: 0,
      };
    },
  },
  {
    id: 'put_down',
    name: '放下',
    durationMs: 500,
    frameCount: 10,
    type: 'transient',
    generate: (i, total) => {
      const t = i / total;
      if (t < 0.3) {
        return {
          accelerationX: 0, accelerationY: 0, accelerationZ: 1 - t * 2,
          gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
          roll: 0, pitch: 0,
        };
      }
      return {
        accelerationX: 0, accelerationY: 0, accelerationZ: 0.3,
        gyroscopeX: 0, gyroscopeY: 0, gyroscopeZ: 0,
        roll: 0, pitch: 0,
      };
    },
  },
];

export class SensorFrameSequence {
  private presets = new Map<PresetId, PresetDefinition>();

  constructor() {
    for (const preset of PRESETS) {
      this.presets.set(preset.id, preset);
    }
  }

  generate(presetId: PresetId): SensorFrame[] {
    const preset = this.presets.get(presetId);
    if (!preset) {
      throw new Error(`Unknown preset: ${presetId}`);
    }

    const frames: SensorFrame[] = [];
    const frameInterval = preset.durationMs / preset.frameCount;

    for (let i = 0; i < preset.frameCount; i++) {
      const partial = preset.generate(i, preset.frameCount);
      frames.push({
        timestamp: i * frameInterval, // relative timestamp from sequence start
        accelerationX: partial.accelerationX ?? 0,
        accelerationY: partial.accelerationY ?? 0,
        accelerationZ: partial.accelerationZ ?? 1,
        gyroscopeX: partial.gyroscopeX ?? 0,
        gyroscopeY: partial.gyroscopeY ?? 0,
        gyroscopeZ: partial.gyroscopeZ ?? 0,
        roll: partial.roll ?? 0,
        pitch: partial.pitch ?? 0,
      });
    }

    return frames;
  }

  getPresetType(presetId: PresetId): 'hold' | 'transient' | undefined {
    const preset = this.presets.get(presetId);
    return preset?.type;
  }

  getAvailablePresets(): { id: PresetId; name: string }[] {
    return Array.from(this.presets.values()).map(p => ({ id: p.id, name: p.name }));
  }

  addPreset(preset: PresetDefinition): void {
    this.presets.set(preset.id, preset);
  }
}
