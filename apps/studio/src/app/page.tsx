'use client';

import { useState } from 'react';
import { SimulatorCanvas } from '../components/SimulatorCanvas';
import { StatsPanel } from '../components/StatsPanel';
import { PetSelector } from '../components/PetSelector';
import { usePetRuntime } from '../hooks/usePetRuntime';

export default function HomePage() {
  const { runtimeRef, state, paused, events, handleStateUpdate, togglePause, reset } = usePetRuntime();
  const [selectedPet, setSelectedPet] = useState('pikachu');

  const handleSelectPet = (petId: string) => {
    setSelectedPet(petId);
    if (runtimeRef.current) {
      runtimeRef.current.initialize();
    }
  };

  // Override pause button behavior
  const handlePauseToggle = () => {
    togglePause();
  };

  return (
    <div className="studio-layout">
      <PetSelector selectedPet={selectedPet} onSelectPet={handleSelectPet} />

      <div className="center-panel">
        <SimulatorCanvas
          runtimeRef={runtimeRef}
          onStateUpdate={handleStateUpdate}
          paused={paused}
        />
        <div className="simulator-controls" style={{ marginTop: '8px' }}>
          <button
            className={`control-btn ${!paused ? 'active' : ''}`}
            onClick={handlePauseToggle}
          >
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button className="control-btn" onClick={reset}>
            Reset
          </button>
        </div>
      </div>

      <StatsPanel state={state} events={events} />
    </div>
  );
}
