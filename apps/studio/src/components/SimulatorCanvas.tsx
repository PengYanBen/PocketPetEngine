'use client';

import { useRef, useEffect, useCallback } from 'react';
import { CanvasRenderer } from '@pocket-pet/renderer';
import { PetRuntime } from '@pocket-pet/core';
import type { PetState, FoodObject } from '@pocket-pet/shared';

interface SimulatorCanvasProps {
  runtimeRef: React.MutableRefObject<PetRuntime | null>;
  onStateUpdate: (state: PetState) => void;
  paused: boolean;
}

export function SimulatorCanvas({ runtimeRef, onStateUpdate, paused }: SimulatorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<CanvasRenderer | null>(null);
  const animationFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const lastUIUpdateRef = useRef<number>(0);
  const foodsRef = useRef<FoodObject[]>([]);

  // Initialize renderer once
  useEffect(() => {
    if (!canvasRef.current) return;

    const renderer = new CanvasRenderer();
    renderer.initialize(canvasRef.current);
    rendererRef.current = renderer;

    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Game loop - independent of React state updates
  useEffect(() => {
    if (paused) {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      return;
    }

    const gameLoop = (timestamp: number) => {
      const runtime = runtimeRef.current;
      const renderer = rendererRef.current;
      if (!runtime || !renderer) {
        animationFrameRef.current = requestAnimationFrame(gameLoop);
        return;
      }

      const deltaTime = lastTimeRef.current ? timestamp - lastTimeRef.current : 16.67;
      lastTimeRef.current = timestamp;

      // Update game logic
      runtime.update(deltaTime);

      // Render
      const state = runtime.getState();
      renderer.render(state, foodsRef.current);

      // Throttle UI updates to 200ms
      if (timestamp - lastUIUpdateRef.current >= 200) {
        lastUIUpdateRef.current = timestamp;
        onStateUpdate(state);
      }

      animationFrameRef.current = requestAnimationFrame(gameLoop);
    };

    animationFrameRef.current = requestAnimationFrame(gameLoop);

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      lastTimeRef.current = 0;
    };
  }, [paused, runtimeRef, onStateUpdate]);

  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const runtime = runtimeRef.current;
    if (!runtime || !canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = 240 / rect.width;
    const scaleY = 240 / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    runtime.handleInteraction({ type: 'PET', position: { x, y } });
  }, [runtimeRef]);

  return (
    <div className="simulator-container">
      <div className="simulator-canvas-wrapper">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          style={{ display: 'block', imageRendering: 'pixelated' }}
        />
      </div>
      <div className="simulator-controls">
        <button
          className={`control-btn ${!paused ? 'active' : ''}`}
          onClick={() => {/* controlled by parent */}}
        >
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button
          className="control-btn"
          onClick={() => {
            const runtime = runtimeRef.current;
            if (runtime) {
              runtime.initialize();
            }
          }}
        >
          Reset
        </button>
        <button
          className="control-btn"
          onClick={() => {
            // Spawn food at random position
            const food: FoodObject = {
              id: `food-${Date.now()}`,
              position: { x: Math.random() * 200 + 20, y: 20 },
              velocity: { x: 0, y: 0 },
              state: 'FALLING' as never,
              type: 'apple',
            };
            foodsRef.current = [...foodsRef.current, food];
          }}
        >
          Feed
        </button>
      </div>
    </div>
  );
}
