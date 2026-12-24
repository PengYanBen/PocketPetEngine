'use client';

import { useState, useRef, useCallback } from 'react';
import type { SensorFrame } from '@pocket-pet/shared';
import { SensorFrameSequence } from '@pocket-pet/sensor';
import type { PresetId } from '@pocket-pet/sensor';
import type { GestureRecognizerConfig } from '@pocket-pet/core';
import { DeviceController } from './DeviceController';

interface SensorLabPanelProps {
  onSensorFrameChange: (frame: Partial<SensorFrame>) => void;
  onPresetTrigger: (frames: SensorFrame[], type: 'hold' | 'transient', displayOnly?: boolean) => void;
  /** Returns true if the preset was handled as a physics impulse (shake/tap/flip). */
  onActionPreset: (id: PresetId) => boolean;
  /** Device controller wiring. */
  devicePet?: { x: number; y: number; angle?: number } | null;
  deviceRoll?: number;
  onRollChange?: (deg: number) => void;
  onWhip?: (vx: number, vy: number) => void;
  onShake?: (type: 'shake_soft' | 'shake_hard') => void;
  onResetSensor: () => void;
  currentFrame: SensorFrame | null;
  gestureConfig: GestureRecognizerConfig | null;
  onConfigChange: (partial: Partial<GestureRecognizerConfig>) => void;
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

// Advanced parameters that can be dynamically modified
const ADVANCED_PARAMS: {
  key: keyof GestureRecognizerConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}[] = [
  { key: 'filterStrength', label: 'Filter Strength', min: 0, max: 1, step: 0.05 },
  { key: 'shakeLightThreshold', label: 'Shake Light Threshold', min: 0.5, max: 5, step: 0.1 },
  { key: 'shakeMediumThreshold', label: 'Shake Medium Threshold', min: 1, max: 8, step: 0.1 },
  { key: 'shakeStrongThreshold', label: 'Shake Strong Threshold', min: 2, max: 12, step: 0.1 },
  { key: 'tiltThreshold', label: 'Tilt Threshold', min: 5, max: 60, step: 1 },
  { key: 'tapLightThreshold', label: 'Tap Light Threshold', min: 1, max: 8, step: 0.1 },
  { key: 'tapHardThreshold', label: 'Tap Hard Threshold', min: 2, max: 15, step: 0.1 },
  { key: 'cooldownTime', label: 'Cooldown (ms)', min: 100, max: 2000, step: 50 },
  { key: 'deadZone', label: 'Dead Zone', min: 0, max: 1, step: 0.05 },
];

export function SensorLabPanel({
  onSensorFrameChange,
  onPresetTrigger,
  onActionPreset,
  devicePet,
  deviceRoll,
  onRollChange,
  onWhip,
  onShake,
  onResetSensor,
  currentFrame,
  gestureConfig,
  onConfigChange,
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
      const type = sequenceRef.current.getPresetType(presetId) ?? 'transient';
      // Physics presets (shake / tap / flip) drive the pet DIRECTLY with real burst impulses
      // so "剧烈摇" actually bounces it off all four walls (they don't reliably flow through
      // the sensor→gesture path). For these we ALSO inject the same sensor frames into the
      // Sensor Lab but display-only, so the readouts reflect the action without double-driving
      // the physics. Non-physics presets (tilt/still/lift/put) inject normally as before.
      const isPhysics = onActionPreset(presetId);
      onPresetTrigger(frames, type, isPhysics);
    },
    [onPresetTrigger, onActionPreset]
  );

  const handleAdvancedParamChange = useCallback(
    (key: keyof GestureRecognizerConfig, value: number) => {
      onConfigChange({ [key]: value } as Partial<GestureRecognizerConfig>);
    },
    [onConfigChange]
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
      <div style={{ display: 'flex', justifyContent: 'center', margin: '8px 0' }}>
        <DeviceController
          pet={devicePet ?? null}
          roll={deviceRoll ?? 0}
          onRollChange={onRollChange ?? (() => {})}
          onWhip={onWhip ?? (() => {})}
          onShake={onShake ?? (() => {})}
        />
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
          {/* Sampling Rate — read-only, not dynamically modifiable */}
          <div className="advanced-param-row">
            <span>Sampling Rate:</span>
            <span>60 Hz (read-only)</span>
          </div>
          {/* Window Size — read-only, not dynamically modifiable */}
          <div className="advanced-param-row">
            <span>Window Size:</span>
            <span>{gestureConfig?.windowSize ?? 10} frames (read-only)</span>
          </div>
          {/* Sensitivity — read-only, not dynamically modifiable */}
          <div className="advanced-param-row">
            <span>Sensitivity:</span>
            <span>{gestureConfig?.sensitivity ?? 1.0} (read-only)</span>
          </div>
          {/* Editable parameters */}
          {ADVANCED_PARAMS.map(param => {
            const value = gestureConfig?.[param.key] ?? 0;
            return (
              <div key={param.key} className="advanced-param-row">
                <span>{param.label}:</span>
                <div className="advanced-param-controls">
                  <input
                    type="range"
                    min={param.min}
                    max={param.max}
                    step={param.step}
                    value={value}
                    onChange={e => handleAdvancedParamChange(param.key, parseFloat(e.target.value))}
                    className="sensor-slider"
                  />
                  <input
                    type="number"
                    min={param.min}
                    max={param.max}
                    step={param.step}
                    value={value.toFixed(2)}
                    onChange={e => handleAdvancedParamChange(param.key, parseFloat(e.target.value) || 0)}
                    className="sensor-number-input"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
