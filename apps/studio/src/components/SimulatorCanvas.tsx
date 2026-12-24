'use client';

import { useRef, useEffect, useCallback } from 'react';
import { CanvasRenderer } from '@pocket-pet/renderer';
import { PetRuntime } from '@pocket-pet/core';
import type { PetState } from '@pocket-pet/shared';
import { CANVAS_LOGICAL_SIZE, UI_UPDATE_INTERVAL_MS, MAX_FRAME_DELTA_MS, InteractionType } from '@pocket-pet/shared';

interface SimulatorCanvasProps {
  runtimeRef: React.MutableRefObject<PetRuntime | null>;
  onStateUpdate: (state: PetState) => void;
  onFpsUpdate: (fps: number) => void;
  paused: boolean;
}

export function SimulatorCanvas({
  runtimeRef,
  onStateUpdate,
  onFpsUpdate,
  paused,
}: SimulatorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<CanvasRenderer | null>(null);
  const animationFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const lastUIUpdateRef = useRef<number>(0);
  const fpsCounterRef = useRef({ frames: 0, lastUpdate: 0 });
  const debugBoundsRef = useRef(false);

  useEffect(() => {
    if (!canvasRef.current) return;

    const renderer = new CanvasRenderer();
    renderer.initialize(canvasRef.current);

    // Connect animation controller from runtime
    if (runtimeRef.current) {
      renderer.setAnimationController(runtimeRef.current.animationControllerInstance);
    }

    rendererRef.current = renderer;

    // ResizeObserver for responsive canvas sizing
    const resizeObserver = new ResizeObserver(() => {
      if (canvasRef.current && rendererRef.current) {
        rendererRef.current.updateDisplaySize(canvasRef.current);
      }
    });
    if (canvasRef.current.parentElement) {
      resizeObserver.observe(canvasRef.current.parentElement);
    }

    return () => {
      resizeObserver.disconnect();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [runtimeRef]);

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

      // Ensure animation controller is connected — fixes race condition where
      // runtimeRef.current was null during initial useEffect (child useEffect
      // runs before parent useEffect in React).
      renderer.setAnimationController(runtime.animationControllerInstance);

      const rawDelta = lastTimeRef.current ? timestamp - lastTimeRef.current : 16.67;
      // Hard-cap the frame delta so a background-tab resume / long stall cannot feed a
      // multi-second step into the simulation (PetRuntime clamps again defensively).
      const deltaTime = Math.min(rawDelta, MAX_FRAME_DELTA_MS);
      lastTimeRef.current = timestamp;

      // Update game logic
      runtime.update(deltaTime);

      // Render
      const state = runtime.getState();
      const foods = runtime.getFoods();
      renderer.setDebugBounds(debugBoundsRef.current ? runtime.physicsWorldInstance.getBounds() : null);
      renderer.render(state, foods, deltaTime);

      // FPS counter
      fpsCounterRef.current.frames++;
      if (timestamp - fpsCounterRef.current.lastUpdate >= 1000) {
        const currentFps = fpsCounterRef.current.frames;
        fpsCounterRef.current.frames = 0;
        fpsCounterRef.current.lastUpdate = timestamp;
        onFpsUpdate(currentFps);
      }

      // Throttle UI updates
      if (timestamp - lastUIUpdateRef.current >= UI_UPDATE_INTERVAL_MS) {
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
  }, [paused, runtimeRef, onStateUpdate, onFpsUpdate]);

  // When the tab becomes visible again after being hidden, reset the frame clock so the
  // first frame after resume uses a normal delta instead of the whole hidden duration.
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        lastTimeRef.current = 0;
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // Press 'b' to toggle the four-wall bounds debug outline.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'b' || e.key === 'B') debugBoundsRef.current = !debugBoundsRef.current;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const runtime = runtimeRef.current;
      if (!runtime || !canvasRef.current) return;

      const rect = canvasRef.current.getBoundingClientRect();
      const scaleX = CANVAS_LOGICAL_SIZE.width / rect.width;
      const scaleY = CANVAS_LOGICAL_SIZE.height / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;

      runtime.handleInteraction({ type: InteractionType.PET, position: { x, y } });
    },
    [runtimeRef]
  );

  return (
    <div className="simulator-canvas-wrapper" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', width: '100%', height: '100%' }}>
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        style={{ display: 'block', imageRendering: 'pixelated' }}
      />
    </div>
  );
}
