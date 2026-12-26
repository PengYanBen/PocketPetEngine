'use client';

import { useState, useEffect, useRef } from 'react';

interface ToolbarProps {
  petName: string;
  paused: boolean;
  fps: number;
  onTogglePause: () => void;
  onReset: () => void;
  onFeed: () => void;
  onJump: () => void;
}

export function Toolbar({ petName, paused, fps, onTogglePause, onReset, onFeed, onJump }: ToolbarProps) {
  const [showSettings, setShowSettings] = useState(false);

  return (
    <div className="toolbar">
      <div className="toolbar-left">
        <span className="toolbar-title">Pocket Pet Engine</span>
        <span className="toolbar-pet-name">{petName}</span>
        <span className={`toolbar-status ${paused ? 'paused' : 'running'}`}>
          {paused ? '⏸ Paused' : '▶ Running'}
        </span>
      </div>

      <div className="toolbar-center">
        <span className="toolbar-fps">FPS: {Math.round(fps)}</span>
      </div>

      <div className="toolbar-right">
        <button className="toolbar-btn" onClick={onFeed} title="投喂">
          🍎 Feed
        </button>
        <button className="toolbar-btn" onClick={onJump} title="跳跃">
          🦘 Jump
        </button>
        <button className="toolbar-btn" onClick={onTogglePause} title="暂停/继续">
          {paused ? '▶ Resume' : '⏸ Pause'}
        </button>
        <button className="toolbar-btn" onClick={onReset} title="重置">
          ↻ Reset
        </button>
        <a href="/gallery" className="toolbar-btn" title="Animation Gallery">
          🎬 Gallery
        </a>
        <button
          className="toolbar-btn"
          onClick={() => setShowSettings(s => !s)}
          title="设置"
        >
          ⚙ Settings
        </button>
      </div>

      {showSettings && (
        <div className="settings-dropdown">
          <div className="settings-row">
            <span>Animation FPS:</span>
            <span>Auto</span>
          </div>
          <div className="settings-row">
            <span>Physics Step:</span>
            <span>16.67ms</span>
          </div>
          <div className="settings-row">
            <span>Log Level:</span>
            <span>WARNING</span>
          </div>
        </div>
      )}
    </div>
  );
}
