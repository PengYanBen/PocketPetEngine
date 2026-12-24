'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import { PetRuntime, ErrorLogManager } from '@pocket-pet/core';
import { MockSensorProvider } from '@pocket-pet/sensor';
import type { PetState, SensorFrame, GestureEvent, AnimationLoadStatus } from '@pocket-pet/shared';
import { UI_UPDATE_INTERVAL_MS, CANVAS_LOGICAL_SIZE, SENSOR_FRAME_INTERVAL_MS, InteractionType } from '@pocket-pet/shared';
import type { LogEntry } from '@pocket-pet/core';
import type { GestureRecognizerConfig } from '@pocket-pet/core';
import type { PetSensorPacket } from '@pocket-pet/core';

export function usePetRuntime() {
  const runtimeRef = useRef<PetRuntime | null>(null);
  const sensorProviderRef = useRef<MockSensorProvider | null>(null);
  const [state, setState] = useState<PetState | null>(null);
  const [paused, setPaused] = useState(false);
  const [events, setEvents] = useState<string[]>([]);
  const [gestures, setGestures] = useState<GestureEvent[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [fps, setFps] = useState(60);
  const [sensorFrame, setSensorFrame] = useState<SensorFrame | null>(null);
  const [animationStatus, setAnimationStatus] = useState<AnimationLoadStatus>('idle');
  const [animationError, setAnimationError] = useState<string | null>(null);
  const [gestureConfig, setGestureConfig] = useState<GestureRecognizerConfig | null>(null);
  const fpsCounterRef = useRef({ frames: 0, lastUpdate: 0 });
  const lastSensorUIUpdateRef = useRef(0);
  // While set in the future, incoming sensor frames update the Sensor Lab DISPLAY only and
  // are NOT fed into the runtime (used to replay Action-Preset sensor values without
  // double-driving the directly-applied physics).
  const suppressSensorUntilRef = useRef(0);

  useEffect(() => {
    const runtime = new PetRuntime();
    runtime.initialize();
    runtimeRef.current = runtime;

    // Dev-only debug handle for e2e/manual verification (no effect in production builds).
    if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
      (window as unknown as { __pocketPet?: { runtime: PetRuntime } }).__pocketPet = { runtime };
    }

    // Load animation resources asynchronously
    setAnimationStatus('loading');
    runtime.loadPetAnimations('pikachu')
      .then(() => {
        setAnimationStatus(runtime.animationControllerInstance.getLoadStatus());
      })
      .catch((err: unknown) => {
        setAnimationStatus('error');
        setAnimationError(err instanceof Error ? err.message : String(err));
      });

    const sensorProvider = new MockSensorProvider();
    sensorProvider.start();
    sensorProviderRef.current = sensorProvider;

    // Subscribe to sensor frames — update both Runtime and React UI state
    sensorProvider.onFrame((frame) => {
      // During a display-only replay of an Action Preset, update the Sensor Lab readouts but
      // do NOT feed these frames into the runtime (physics is driven directly by the preset).
      if (performance.now() >= suppressSensorUntilRef.current) {
        runtime.handleSensorFrame(frame);
      }
      // Throttle UI updates to avoid excessive re-renders (every ~200ms)
      const now = performance.now();
      if (now - lastSensorUIUpdateRef.current >= UI_UPDATE_INTERVAL_MS) {
        lastSensorUIUpdateRef.current = now;
        setSensorFrame(frame);
      }
    });

    // Subscribe to events
    runtime.eventBusInstance.on<GestureEvent>('gesture', (data) => {
      setGestures((prev) => [...prev.slice(-50), data]);
      setEvents((prev) => [...prev.slice(-50), `Gesture: ${data.gesture}`]);
    });
    runtime.eventBusInstance.on('interaction', (data: unknown) => {
      const interaction = data as { type: string };
      setEvents((prev) => [...prev.slice(-50), `Interaction: ${interaction.type}`]);
    });

    // Set initial state
    setState(runtime.getState());

    // Initialize gesture recognizer config from runtime
    setGestureConfig(runtime.gestureRecognizerInstance.getConfig());

    // Initial sensor frame
    setSensorFrame(sensorProvider.getSensorFrame());

    // Log polling
    const logInterval = setInterval(() => {
      const errorLog = runtime.errorLogInstance;
      setLogs(errorLog.query({ limit: 50 }));
    }, 1000);

    return () => {
      clearInterval(logInterval);
      sensorProvider.stop();
      runtime.dispose();
      runtimeRef.current = null;
      sensorProviderRef.current = null;
    };
  }, []);

  const handleStateUpdate = useCallback((newState: PetState) => {
    setState(newState);
  }, []);

  const handleFpsUpdate = useCallback((newFps: number) => {
    setFps(newFps);
  }, []);

  const togglePause = useCallback(() => {
    setPaused((p) => {
      const newPaused = !p;
      if (runtimeRef.current) {
        runtimeRef.current.setPaused(newPaused);
      }
      return newPaused;
    });
  }, []);

  const reset = useCallback(() => {
    if (runtimeRef.current) {
      runtimeRef.current.initialize();
      setState(runtimeRef.current.getState());
      setEvents([]);
      setGestures([]);
    }
    // Reset sensor provider — cancel any active sequence and restore rest frame
    if (sensorProviderRef.current) {
      sensorProviderRef.current.cancelSequence();
      sensorProviderRef.current.resetToRest();
      setSensorFrame(sensorProviderRef.current.getSensorFrame());
    }
    // Refresh gesture config after reset
    if (runtimeRef.current) {
      setGestureConfig(runtimeRef.current.gestureRecognizerInstance.getConfig());
    }
  }, []);

  const feed = useCallback(() => {
    if (runtimeRef.current) {
      runtimeRef.current.handleInteraction({ type: InteractionType.FEED });
    }
  }, []);

  const jump = useCallback(() => {
    if (runtimeRef.current) {
      runtimeRef.current.jump();
    }
  }, []);

  // Drive a physics Action Preset directly (bypasses the sensor→gesture path, which does
  // not reliably recognise SHAKE_STRONG, so the violent shake never fired before).
  const applyActionPreset = useCallback((presetId: string): boolean => {
    if (runtimeRef.current) {
      return runtimeRef.current.applyActionPreset(presetId);
    }
    return false;
  }, []);

  // Unified sensor entry (device controller / future hardware) → PetBridge → runtime.
  const pushSensor = useCallback((pkt: PetSensorPacket) => {
    const rt = runtimeRef.current;
    if (!rt) return;
    const frame = rt.pushSensor(pkt);
    setSensorFrame(frame);
  }, []);

  // Reverse-inertia impulse from a whip gesture.
  const whip = useCallback((vx: number, vy: number) => {
    runtimeRef.current?.applyImpulse(vx, vy);
  }, []);

  // Physics Action Preset by key or protocol name (SHAKE_HARD / SHAKE_SOFT / TAP_SOFT / TAP_HARD).
  const triggerActionPreset = useCallback((name: string): boolean => {
    return runtimeRef.current?.triggerActionPreset(name) ?? false;
  }, []);

  const handleSensorFrameChange = useCallback((frame: Partial<SensorFrame>) => {
    if (sensorProviderRef.current) {
      sensorProviderRef.current.setSensorFrame(frame);
      setSensorFrame(sensorProviderRef.current.getSensorFrame());
    }
  }, []);

  const handlePresetTrigger = useCallback(
    (frames: SensorFrame[], type: 'hold' | 'transient', displayOnly = false) => {
      if (!sensorProviderRef.current) return;
      sensorProviderRef.current.injectSequence(frames, type);
      if (displayOnly) {
        // Replay the action's sensor values into the Sensor Lab for DISPLAY only. Physics is
        // driven separately via applyActionPreset, so suppress feeding these frames to the
        // runtime for the sequence duration (avoid double-driving the pet).
        const lastTs = frames.length ? frames[frames.length - 1].timestamp : 0;
        suppressSensorUntilRef.current = performance.now() + lastTs + SENSOR_FRAME_INTERVAL_MS * 2;
      }
    },
    []
  );

  const handleResetSensor = useCallback(() => {
    if (sensorProviderRef.current) {
      sensorProviderRef.current.resetToRest();
      setSensorFrame(sensorProviderRef.current.getSensorFrame());
    }
  }, []);

  const handleConfigChange = useCallback((partial: Partial<GestureRecognizerConfig>) => {
    if (runtimeRef.current) {
      runtimeRef.current.gestureRecognizerInstance.updateConfig(partial);
      setGestureConfig(runtimeRef.current.gestureRecognizerInstance.getConfig());
    }
  }, []);

  return {
    runtimeRef,
    sensorProviderRef,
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
  };
}
