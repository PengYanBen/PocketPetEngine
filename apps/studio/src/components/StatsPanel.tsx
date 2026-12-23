'use client';

import type { PetState } from '@pocket-pet/shared';

interface StatsPanelProps {
  state: PetState | null;
  events: string[];
}

export function StatsPanel({ state, events }: StatsPanelProps) {
  if (!state) {
    return (
      <div className="right-panel">
        <div className="panel-title">Status</div>
        <div style={{ color: 'var(--text-secondary)' }}>Initializing...</div>
      </div>
    );
  }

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
    <div className="right-panel">
      <div className="panel-title">Pet Status</div>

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

      <div className="panel-title">Debug Info</div>
      <div className="debug-info">
        <div className="debug-info-row">
          <span>Behavior:</span>
          <span>{state.currentBehavior}</span>
        </div>
        <div className="debug-info-row">
          <span>Animation:</span>
          <span>{state.currentAnimation}</span>
        </div>
        <div className="debug-info-row">
          <span>Position:</span>
          <span>({Math.round(state.position.x)}, {Math.round(state.position.y)})</span>
        </div>
        <div className="debug-info-row">
          <span>Velocity:</span>
          <span>({state.velocity.x.toFixed(1)}, {state.velocity.y.toFixed(1)})</span>
        </div>
      </div>

      <div className="panel-title">Event Log</div>
      <div className="event-log">
        {events.length === 0 ? (
          <div style={{ color: 'var(--text-secondary)' }}>No events yet...</div>
        ) : (
          events.map((event, i) => (
            <div key={i} className="event-log-entry">{event}</div>
          ))
        )}
      </div>
    </div>
  );
}
