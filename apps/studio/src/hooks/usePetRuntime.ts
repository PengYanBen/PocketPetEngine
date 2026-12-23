'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import { PetRuntime } from '@pocket-pet/core';
import type { PetState } from '@pocket-pet/shared';
import { UI_UPDATE_INTERVAL_MS } from '@pocket-pet/shared';

export function usePetRuntime() {
  const runtimeRef = useRef<PetRuntime | null>(null);
  const [state, setState] = useState<PetState | null>(null);
  const [paused, setPaused] = useState(false);
  const [events, setEvents] = useState<string[]>([]);

  // Initialize runtime once
  useEffect(() => {
    const runtime = new PetRuntime();
    runtime.initialize();
    runtimeRef.current = runtime;

    // Subscribe to events
    runtime.eventBusInstance.on('gesture', (data: unknown) => {
      setEvents(prev => [...prev.slice(-50), `Gesture: ${JSON.stringify(data).slice(0, 80)}`]);
    });
    runtime.eventBusInstance.on('interaction', (data: unknown) => {
      setEvents(prev => [...prev.slice(-50), `Interaction: ${JSON.stringify(data).slice(0, 80)}`]);
    });

    // Set initial state
    setState(runtime.getState());

    return () => {
      runtime.dispose();
      runtimeRef.current = null;
    };
  }, []);

  const handleStateUpdate = useCallback((newState: PetState) => {
    setState(newState);
  }, []);

  const togglePause = useCallback(() => {
    setPaused(p => !p);
  }, []);

  const reset = useCallback(() => {
    if (runtimeRef.current) {
      runtimeRef.current.initialize();
      setState(runtimeRef.current.getState());
      setEvents([]);
    }
  }, []);

  return {
    runtimeRef,
    state,
    paused,
    events,
    handleStateUpdate,
    togglePause,
    reset,
  };
}
