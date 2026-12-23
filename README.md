# Pocket Pet Engine

A universal virtual pet engine for HTML5 browsers, designed for future migration to ESP32-C3 + MPU6050 + ST7789 hardware.

## Current Phase: P1.1 — Engineering Skeleton & Minimal Simulator

### What's Working

- **pnpm workspace monorepo** with 7 core packages and 1 Next.js Studio app
- **240×240 logical canvas** rendering with program-drawn placeholder Pikachu
- **PetRuntime** core engine with stats decay, FSM skeleton, EventBus
- **MockProvider** for AI image generation (no API key required)
- **MockSensorProvider** for simulated MPU6050 sensor input
- **IndexedDB storage** adapter for persistence
- **Zod schema validation** for all pet configuration data
- **Three-panel Studio UI**: pet selector, simulator canvas, stats/debug panel

### Architecture

```
packages/
  shared/     — Shared types, enums, constants
  schema/     — Zod validation schemas
  core/       — PetRuntime, EventBus, FSM, PetStats, Vector2
  renderer/   — CanvasRenderer with program-drawn placeholder character
  sensor/     — SensorInputProvider interface + MockSensorProvider
  provider/   — ImageProvider interface + MockProvider
  storage/    — StorageAdapter interface + IndexedDBAdapter

apps/studio/  — Next.js 15 Studio with three-panel layout
pets/pikachu/ — Pikachu template configuration (JSON)
```

### Key Design Principles

1. **React/Canvas separation** — Canvas game loop runs via `requestAnimationFrame`, independent of React lifecycle
2. **Configuration-driven** — Pet templates are JSON, no hardcoded character traits in engine
3. **Provider architecture** — Mock providers always work; real AI APIs are optional
4. **Sensor interface compatibility** — Mock and real MPU6050 use same `SensorInputProvider` interface
5. **Core logic independence** — All packages can be imported and tested without React

### Getting Started

```bash
# Install dependencies
pnpm install

# Run tests
pnpm test

# Start dev server
pnpm dev
# Open http://localhost:3000
```

### Placeholder Character

The Pikachu shown in the simulator is **program-drawn using Canvas 2D API**, not AI-generated art. It is explicitly labeled as "PLACEHOLDER" on screen. This is intentional — the engine skeleton must work without depending on external image resources.

### Tech Stack

| Technology | Purpose |
|---|---|
| Next.js 15 | Web Studio |
| React 19 | Editor UI |
| TypeScript | Core language |
| HTML5 Canvas | Pet rendering |
| Zustand | UI state (planned) |
| IndexedDB | Persistence |
| Zod | Config validation |
| Vitest | Testing |
| pnpm | Workspace management |

### Future Phases

- **P1.2**: Animation engine & resource import
- **P1.3**: Pet runtime & gameplay (FSM, physics, food, interactions)
- **P1.4**: Sensor simulation lab
- **P1.5**: Pet Studio editor
- **P1.6**: AI image generation & full acceptance

### License

Personal prototype — not for public distribution.
