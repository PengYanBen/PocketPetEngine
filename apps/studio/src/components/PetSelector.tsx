'use client';

interface PetSelectorProps {
  selectedPet: string;
  onSelectPet: (petId: string) => void;
}

const AVAILABLE_PETS = [
  { id: 'pikachu', name: 'Pikachu', description: 'Electric mouse Pokemon' },
];

export function PetSelector({ selectedPet, onSelectPet }: PetSelectorProps) {
  return (
    <div className="left-panel">
      <div className="panel-title">Pets</div>
      <div className="pet-selector">
        {AVAILABLE_PETS.map(pet => (
          <div
            key={pet.id}
            className={`pet-card ${selectedPet === pet.id ? 'active' : ''}`}
            onClick={() => onSelectPet(pet.id)}
          >
            <div className="pet-card-name">{pet.name}</div>
            <div className="pet-card-id">{pet.id}</div>
          </div>
        ))}
      </div>

      <div className="panel-title" style={{ marginTop: '24px' }}>Resources</div>
      <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
        <div style={{ padding: '4px 0' }}>Animations: 0 loaded</div>
        <div style={{ padding: '4px 0' }}>Food items: 1 (apple)</div>
        <div style={{ padding: '4px 0' }}>Sensor: Mock (idle)</div>
      </div>

      <div className="panel-title" style={{ marginTop: '24px' }}>About</div>
      <div style={{ color: 'var(--text-secondary)', fontSize: '11px' }}>
        <p style={{ marginBottom: '8px' }}>
          Pocket Pet Engine v0.1.0
        </p>
        <p style={{ marginBottom: '8px' }}>
          Phase 1.1 - Skeleton &amp; minimal simulator
        </p>
        <p>
          Character shown is a program-drawn placeholder, not AI-generated art.
        </p>
      </div>
    </div>
  );
}
