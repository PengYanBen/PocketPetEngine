'use client';

import { useState } from 'react';
import { Toolbar } from '../components/Toolbar';
import { SimulatorCanvas } from '../components/SimulatorCanvas';
import { DebugTabSystem } from '../components/DebugTabSystem';
import { SensorLabPanel } from '../components/SensorLabPanel';
import { usePetRuntime } from '../hooks/usePetRuntime';
import type { PetState, GestureEvent, SensorFrame } from '@pocket-pet/shared';
import type { LogEntry } from '@pocket-pet/core';

export default function HomePage() {
  const {
    runtimeRef,
    state,
    paused,
    events,
    gestures,
    logs,
    fps,
    sensorFrame,
    animationStatus,
    animationError,
    gestureConfig,
    handleStateUpdate,
    handleFpsUpdate,
    togglePause,
    reset,
    feed,
    jump,
    applyActionPreset,
    pushSensor,
    whip,
    triggerActionPreset,
    handleSensorFrameChange,
    handlePresetTrigger,
    handleResetSensor,
    handleConfigChange,
  } = usePetRuntime();

  const [selectedPet, setSelectedPet] = useState('pikachu');

  const handleSelectPet = (petId: string) => {
    setSelectedPet(petId);
    if (runtimeRef.current) {
      runtimeRef.current.initialize();
    }
  };

  // Compute physics data for debug tab
  const physicsData = state
    ? {
        position: state.position,
        velocity: state.velocity,
        gravity: runtimeRef.current?.physicsWorldInstance.getGravityDirection() ?? { x: 0, y: 1 },
        currentStep: runtimeRef.current?.physicsWorldInstance.getCurrentStep() ?? 0,
      }
    : null;

  // Compute animation data for debug tab
  const animationData = runtimeRef.current
    ? {
        currentAnimation: runtimeRef.current.animationControllerInstance.getCurrentAnimationId(),
        currentFrame: runtimeRef.current.animationControllerInstance.getCurrentFrame(),
        fps: 6,
        loop: true,
      }
    : null;

  // Animation status display text
  const animationStatusText =
    animationStatus === 'loading' ? 'Loading...' :
    animationStatus === 'ready' ?
      `${runtimeRef.current?.animationControllerInstance.getLoadedAnimationIds().length ?? 0} loaded` :
    animationStatus === 'error' ? 'Error' :
    'Not loaded';

  // Format stat value for display
  const fmtStat = (v: number) => Math.round(v).toString();

  return (
    <div className="app-layout">
      <Toolbar
        petName={selectedPet === 'pikachu' ? 'Pikachu' : selectedPet}
        paused={paused}
        fps={fps}
        onTogglePause={togglePause}
        onReset={reset}
        onFeed={feed}
        onJump={jump}
      />

      <div className="main-content">
        {/* Left panel */}
        <div className="left-panel">
          <div className="panel-section-title">Pets</div>
          <div className="pet-selector">
            <div
              className={`pet-card ${selectedPet === 'pikachu' ? 'active' : ''}`}
              onClick={() => handleSelectPet('pikachu')}
            >
              <div className="pet-card-name">Pikachu</div>
              <div className="pet-card-id">pikachu</div>
            </div>
          </div>

          <div className="panel-section-title" style={{ marginTop: '16px' }}>
            Live Status
          </div>
          <div className="resource-list">
            <div className="resource-item">
              Behavior: {state?.currentBehavior ?? '—'}
            </div>
            <div className="resource-item">
              Animation: {state?.currentAnimation ?? '—'}
            </div>
            <div className="resource-item">
              Satiety: {state ? fmtStat(state.stats.satiety) : '—'}
            </div>
            <div className="resource-item">
              Energy: {state ? fmtStat(state.stats.energy) : '—'}
            </div>
            <div className="resource-item">
              Mood: {state ? fmtStat(state.stats.mood) : '—'}
            </div>
            <div className="resource-item">
              Health: {state ? fmtStat(state.stats.health) : '—'}
            </div>
          </div>

          <div className="panel-section-title" style={{ marginTop: '16px' }}>
            Resources
          </div>
          <div className="resource-list">
            <div className={`resource-item ${animationStatus === 'error' ? 'resource-item-error' : ''}`}>
              Animations: {animationStatusText}
            </div>
            {animationStatus === 'error' && animationError && (
              <div className="resource-item-error-detail">
                {animationError}
              </div>
            )}
            <div className="resource-item">Food items: 1 (apple)</div>
            <div className="resource-item">Sensor: Mock (controllable)</div>
          </div>

          <div className="panel-section-title" style={{ marginTop: '16px' }}>
            Scene
          </div>
          <div className="resource-list">
            <div className="resource-item">Canvas: 240×240</div>
            <div className="resource-item">
              Pet pos: {state ? `(${Math.round(state.position.x)}, ${Math.round(state.position.y)})` : '—'}
            </div>
            <div className="resource-item">
              Velocity: {state ? `(${Math.round(state.velocity.x)}, ${Math.round(state.velocity.y)})` : '—'}
            </div>
          </div>
        </div>

        {/* Center game area */}
        <div className="center-panel">
          <SimulatorCanvas
            runtimeRef={runtimeRef}
            onStateUpdate={handleStateUpdate}
            onFpsUpdate={handleFpsUpdate}
            paused={paused}
          />
        </div>

        {/* Right panel - Debug tabs */}
        <div className="right-panel">
          <DebugTabSystem
            state={state}
            events={events}
            gestures={gestures}
            logs={logs}
            physicsData={physicsData}
            sensorData={sensorFrame}
            animationData={animationData}
          />
        </div>
      </div>

      {/* Bottom panel - Sensor Lab */}
      <div className="sensor-lab-container">
        <SensorLabPanel
          onSensorFrameChange={handleSensorFrameChange}
          onPresetTrigger={handlePresetTrigger}
          onActionPreset={applyActionPreset}
          devicePet={state ? { x: state.position.x, y: state.position.y, angle: state.angle } : null}
          deviceRoll={sensorFrame?.roll ?? 0}
          onRollChange={(deg) => handleSensorFrameChange({ roll: deg })}
          onWhip={whip}
          onShake={(type) => triggerActionPreset(type)}
          onResetSensor={handleResetSensor}
          currentFrame={sensorFrame}
          gestureConfig={gestureConfig}
          onConfigChange={handleConfigChange}
        />
      </div>
    </div>
  );
}
