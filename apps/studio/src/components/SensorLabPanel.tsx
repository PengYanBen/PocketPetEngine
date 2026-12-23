'use client';

import { useState, useRef, useCallback } from 'react';
import type { SensorFrame } from '@pocket-pet/shared';
import { SensorFrameSequence } from '@pocket-pet/sensor';
import type { PresetId } from '@pocket-pet/sensor';

interface SensorLabPanelProps {
  onSensorFrameChange: (frame: Partial<SensorFrame>) => void;
  onPresetTrigger: (frames: SensorFrame[]) => void;
  onResetSensor: () => void;
  currentFrame: SensorFrame | null;
}

const SENSOR_PARAMS = [
  { key: 'accelerationX', label: 'Accel X', unit: 'g', min: -16, max: 16, step: 0.1 },
  { key: 'accelerationY', label: 'Accel Y', unit: 'g', min: -16, max: 16, step: 0.1 },
  { key: 'accelerationZ', label: 'Accel Z', unit: 'g', min: -16, max: 16, step: 0.1 },
  { key: 'gyroscopeX', label: 'Gyro X', unit: '°/s', min: -2000, max: 2000, step: 1 },
  { key: 'gyroscopeY', label: 'Gyro Y', unit: '°/s', min: -2000, max: 2000, step: 1 },
  { key: 'gyroscopeZ', label: 'Gyro Z', unit: '°/s', min: -2000, max: 2000, step: 1 },
  { key: 'roll', label: 'Roll', unit: '°', min: -180, max: 180, step: 1 },
  { key: 'pitch', label: 'Pitch', unit: '°', min: -180, max: 180, step: 1 },
] as const;

const PRESET_BUTTONS: { id: PresetId; name: string }[] = [
  { id: 'still', name: '静止' },
  { id: 'shake_light', name: '轻摇' },
  { id: 'shake_medium', name: '中摇' },
  { id: 'shake_strong', name: '剧烈摇' },
  { id: 'tilt_left', name: '左倾' },
  { id: 'tilt_right', name: '右倾' },
  { id: 'tilt_forward', name: '前倾' },
  { id: 'tilt_backward', name: '后倾' },
  { id: 'tap_light', name: '轻拍' },
  { id: 'tap_hard', name: '重拍' },
  { id: 'flip', name: '翻转' },
  { id: 'lift_up', name: '抬起' },
  { id: 'put_down', name: '放下' },
];

export function SensorLabPanel({
  onSensorFrameChange,
  onPresetTrigger,
  onResetSensor,
  currentFrame,
}: SensorLabPanelProps) {
  const sequenceRef = useRef<SensorFrameSequence | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  if (!sequenceRef.current) {
    sequenceRef.current = new SensorFrameSequence();
  }

  const handleSliderChange = useCallback(
    (key: keyof SensorFrame, value: number) => {
      onSensorFrameChange({ [key]: value } as Partial<SensorFrame>);
    },
    [onSensorFrameChange]
  );

  const handlePresetClick = useCallback(
    (presetId: PresetId) => {
      if (!sequenceRef.current) return;
      const frames = sequenceRef.current.generate(presetId);
      onPresetTrigger(frames);
    },
    [onPresetTrigger]
  );

  return (
    <div className="sensor-lab-panel">
      <div className="panel-section-title">Sensor Lab</div>

      {/* Sensor parameter sliders */}
      <div className="sensor-params">
        {SENSOR_PARAMS.map(param => {
          const value = currentFrame
            ? (currentFrame[param.key as keyof SensorFrame] as number)
            : 0;
          return (
            <div key={param.key} className="sensor-param-row">
              <div className="sensor-param-label">
                {param.label} ({param.unit})
              </div>
              <div className="sensor-param-controls">
                <input
                  type="range"
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  value={value}
                  onChange={e => handleSliderChange(param.key as keyof SensorFrame, parseFloat(e.target.value))}
                  className="sensor-slider"
                />
                <input
                  type="number"
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  value={value.toFixed(2)}
                  onChange={e => handleSliderChange(param.key as keyof SensorFrame, parseFloat(e.target.value) || 0)}
                  className="sensor-number-input"
                />
              </div>
            </div>
          );
        })}
      </div>

      <button className="sensor-reset-btn" onClick={onResetSensor}>
        Reset to Rest
      </button>

      {/* Preset buttons */}
      <div className="panel-section-title" style={{ marginTop: '12px' }}>
        Action Presets
      </div>
      <div className="preset-buttons">
        {PRESET_BUTTONS.map(preset => (
          <button
            key={preset.id}
            className="preset-btn"
            onClick={() => handlePresetClick(preset.id)}
          >
            {preset.name}
          </button>
        ))}
      </div>

      {/* Advanced parameters */}
      <div className="panel-section-title" style={{ marginTop: '12px' }}>
        <button
          className="advanced-toggle"
          onClick={() => setShowAdvanced(s => !s)}
        >
          Advanced Parameters {showAdvanced ? '▼' : '▶'}
        </button>
      </div>
      {showAdvanced && (
        <div className="advanced-params">
          <div className="advanced-param-row">
            <span>Sampling Rate:</span>
            <span>60 Hz</span>
          </div>
          <div className="advanced-param-row">
            <span>Filter Strength:</span>
            <span>0.3</span>
          </div>
          <div className="advanced-param-row">
            <span>Shake Threshold:</span>
            <span>2.0 g</span>
          </div>
          <div className="advanced-param-row">
            <span>Tilt Threshold:</span>
            <span>25°</span>
          </div>
          <div className="advanced-param-row">
            <span>Cooldown:</span>
            <span>500 ms</span>
          </div>
          <div className="advanced-param-row">
            <span>Dead Zone:</span>
            <span>0.1 g</span>
          </div>
        </div>
      )}
    </div>
  );
}
