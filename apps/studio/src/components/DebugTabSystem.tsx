'use client';

import { useState } from 'react';
import type { PetState, GestureEvent } from '@pocket-pet/shared';
import type { LogEntry } from '@pocket-pet/core';

type TabId = 'status' | 'animation' | 'behavior' | 'physics' | 'sensor' | 'debug';

interface DebugTabSystemProps {
  state: PetState | null;
  events: string[];
  gestures: GestureEvent[];
  logs: LogEntry[];
  physicsData: {
    position: { x: number; y: number };
    velocity: { x: number; y: number };
    gravity: { x: number; y: number };
    currentStep: number;
  } | null;
  sensorData: {
    accelerationX: number;
    accelerationY: number;
    accelerationZ: number;
    gyroscopeX: number;
    gyroscopeY: number;
    gyroscopeZ: number;
    roll: number;
    pitch: number;
  } | null;
  animationData: {
    currentAnimation: string | null;
    currentFrame: number;
    fps: number;
    loop: boolean;
  } | null;
}

const TAB_LABELS: Record<TabId, string> = {
  status: 'Pet Status',
  animation: 'Animation',
  behavior: 'Behavior',
  physics: 'Physics',
  sensor: 'Sensor',
  debug: 'Debug',
};

export function DebugTabSystem({
  state,
  events,
  gestures,
  logs,
  physicsData,
  sensorData,
  animationData,
}: DebugTabSystemProps) {
  const [activeTab, setActiveTab] = useState<TabId>('status');

  return (
    <div className="debug-tab-system">
      <div className="tab-headers">
        {(Object.keys(TAB_LABELS) as TabId[]).map(tabId => (
          <button
            key={tabId}
            className={`tab-header ${activeTab === tabId ? 'active' : ''}`}
            onClick={() => setActiveTab(tabId)}
          >
            {TAB_LABELS[tabId]}
          </button>
        ))}
      </div>

      <div className="tab-content">
        {activeTab === 'status' && <StatusTab state={state} />}
        {activeTab === 'animation' && <AnimationTab data={animationData} />}
        {activeTab === 'behavior' && <BehaviorTab state={state} events={events} />}
        {activeTab === 'physics' && <PhysicsTab data={physicsData} />}
        {activeTab === 'sensor' && <SensorTab data={sensorData} gestures={gestures} />}
        {activeTab === 'debug' && <DebugTab logs={logs} events={events} />}
      </div>
    </div>
  );
}

function StatusTab({ state }: { state: PetState | null }) {
  if (!state) return <div className="tab-empty">Initializing...</div>;

  const stats = state.stats;
  const statItems = [
    { label: 'Satiety', value: stats.satiety, color: '#4caf50' },
    { label: 'Energy', value: stats.energy, color: '#2196f3' },
    { label: 'Mood', value: stats.mood, color: '#ff9800' },
    { label: 'Health', value: stats.health, color: '#e91e63' },
    { label: 'Affection', value: stats.affection, color: '#9c27b0' },
    { label: 'Trust', value: stats.trust, color: '#00bcd4' },
    { label: 'Experience', value: stats.experience, color: '#ffd700', max: 1000 },
  ];

  return (
    <div className="status-tab">
      <div className="stats-grid">
        {statItems.map(item => (
          <div key={item.label} className="stat-item">
            <span className="stat-label">{item.label}</span>
            <span className="stat-value">{Math.round(item.value)}</span>
            <div className="stat-bar">
              <div
                className="stat-bar-fill"
                style={{
                  width: `${Math.min(100, (item.value / (item.max ?? 100)) * 100)}%`,
                  background: item.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AnimationTab({ data }: { data: DebugTabSystemProps['animationData'] }) {
  if (!data) return <div className="tab-empty">No animation data</div>;

  return (
    <div className="animation-tab">
      <div className="debug-row">
        <span>Current Animation:</span>
        <span>{data.currentAnimation ?? 'none'}</span>
      </div>
      <div className="debug-row">
        <span>Current Frame:</span>
        <span>{data.currentFrame}</span>
      </div>
      <div className="debug-row">
        <span>FPS:</span>
        <span>{data.fps}</span>
      </div>
      <div className="debug-row">
        <span>Loop:</span>
        <span>{data.loop ? 'Yes' : 'No'}</span>
      </div>
    </div>
  );
}

function BehaviorTab({ state, events }: { state: PetState | null; events: string[] }) {
  if (!state) return <div className="tab-empty">No behavior data</div>;

  return (
    <div className="behavior-tab">
      <div className="debug-row">
        <span>Current Behavior:</span>
        <span>{state.currentBehavior}</span>
      </div>
      <div className="debug-row">
        <span>Animation:</span>
        <span>{state.currentAnimation}</span>
      </div>
      <div className="debug-row">
        <span>Position:</span>
        <span>({Math.round(state.position.x)}, {Math.round(state.position.y)})</span>
      </div>
      <div className="debug-row">
        <span>Velocity:</span>
        <span>({state.velocity.x.toFixed(1)}, {state.velocity.y.toFixed(1)})</span>
      </div>
      <div className="event-log-section">
        <div className="section-title">Event Log</div>
        <div className="event-log">
          {events.length === 0 ? (
            <div className="tab-empty">No events yet...</div>
          ) : (
            events.map((event, i) => (
              <div key={i} className="event-log-entry">{event}</div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function PhysicsTab({ data }: { data: DebugTabSystemProps['physicsData'] }) {
  if (!data) return <div className="tab-empty">No physics data</div>;

  return (
    <div className="physics-tab">
      <div className="debug-row">
        <span>Position:</span>
        <span>({data.position.x.toFixed(1)}, {data.position.y.toFixed(1)})</span>
      </div>
      <div className="debug-row">
        <span>Velocity:</span>
        <span>({data.velocity.x.toFixed(2)}, {data.velocity.y.toFixed(2)})</span>
      </div>
      <div className="debug-row">
        <span>Gravity Dir:</span>
        <span>({data.gravity.x.toFixed(2)}, {data.gravity.y.toFixed(2)})</span>
      </div>
      <div className="debug-row">
        <span>Physics Step:</span>
        <span>{data.currentStep}</span>
      </div>
    </div>
  );
}

function SensorTab({
  data,
  gestures,
}: {
  data: DebugTabSystemProps['sensorData'];
  gestures: GestureEvent[];
}) {
  if (!data) return <div className="tab-empty">No sensor data</div>;

  const sensorItems = [
    { label: 'Accel X', value: data.accelerationX, unit: 'g' },
    { label: 'Accel Y', value: data.accelerationY, unit: 'g' },
    { label: 'Accel Z', value: data.accelerationZ, unit: 'g' },
    { label: 'Gyro X', value: data.gyroscopeX, unit: '°/s' },
    { label: 'Gyro Y', value: data.gyroscopeY, unit: '°/s' },
    { label: 'Gyro Z', value: data.gyroscopeZ, unit: '°/s' },
    { label: 'Roll', value: data.roll, unit: '°' },
    { label: 'Pitch', value: data.pitch, unit: '°' },
  ];

  return (
    <div className="sensor-tab">
      <div className="sensor-values">
        {sensorItems.map(item => (
          <div key={item.label} className="debug-row">
            <span>{item.label}:</span>
            <span>{item.value.toFixed(2)} {item.unit}</span>
          </div>
        ))}
      </div>
      <div className="gesture-log-section">
        <div className="section-title">Recent Gestures</div>
        <div className="gesture-log">
          {gestures.length === 0 ? (
            <div className="tab-empty">No gestures detected</div>
          ) : (
            gestures.slice(-10).map((g, i) => (
              <div key={i} className="gesture-log-entry">
                {g.gesture} (intensity: {g.intensity.toFixed(2)})
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function DebugTab({ logs, events }: { logs: LogEntry[]; events: string[] }) {
  return (
    <div className="debug-tab">
      <div className="section-title">Error Logs</div>
      <div className="log-list">
        {logs.length === 0 ? (
          <div className="tab-empty">No logs</div>
        ) : (
          logs.slice(-20).map((log, i) => (
            <div key={i} className={`log-entry log-${log.level.toLowerCase()}`}>
              <span className="log-time">{log.timestamp.slice(11, 19)}</span>
              <span className="log-level">{log.level}</span>
              <span className="log-module">[{log.module}]</span>
              <span className="log-message">{log.message}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
