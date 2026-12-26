# Pocket Pet Engine

A universal virtual pet engine for HTML5 browsers, designed for future migration to ESP32-C3 + MPU6050 + ST7789 hardware.

## Current Phase: Increment 3.1 — Animation Behavior Integration

### What's Working

- **pnpm workspace monorepo** with 7 core packages and 1 Next.js Studio app
- **240×240 logical canvas** rendering with Sprite Sheet-based pet animations
- **PetRuntime** core engine with stats decay, FSM, EventBus, physics, behavior system
- **100 Sprite Sheet animations** across 13 categories (idle, movement, jump, emotion, eating, rest, interaction, play, grooming, sleep, reaction, electric, special)
- **Animation system** with ActionDispatcher (multi-variant random selection), ActionSequencePlayer (sleep/eat sequences), and PathNormalizer
- **Animation Gallery** for debugging and verifying all 100 actions
- **Physics system** with gravity, collision, jump, shake, and roll mechanics
- **Sensor simulation** via MockSensorProvider and PetBridge
- **Gesture recognition** (shake, tilt, tap, flip, lift)
- **Behavior system** with 15+ behaviors (IDLE, WALK, RUN, JUMP, EAT, SLEEP, SCARED, HAPPY, PETTED, DIZZY, SLIDE, ROLL, CHASE_FOOD, LOOK_AROUND)
- **IndexedDB storage** adapter for persistence
- **Zod schema validation** for all pet configuration data

### Architecture

```
packages/
  shared/     — Shared types, enums, constants (ActionState, ActionPriority, AnimationAsset, etc.)
  schema/     — Zod validation schemas
  core/       — PetRuntime, EventBus, FSM, PetStats, Vector2, AnimationController,
                ActionDispatcher, ActionSequencePlayer, ActionStateMachine, ActionStateMapper,
                AnimationPlayer, AnimationAssetRegistry, SpriteSheetLoader, ManifestParser,
                PhysicsAnimationSync, PathNormalizer, SharedAnimationResources
  renderer/   — CanvasRenderer with 9-param drawImage Sprite Sheet rendering
  sensor/     — SensorInputProvider interface + MockSensorProvider
  provider/   — ImageProvider interface + MockProvider
  storage/    — StorageAdapter interface + IndexedDBAdapter

apps/studio/  — Next.js 15 Studio with three-panel layout + Animation Gallery
pets/pikachu/ — Pikachu template configuration (JSON)
```

### Animation System

The animation system uses **Sprite Sheets** (512×256 PNG, 4×2 grid, 128×128 frames) with 100 actions:

| Category | Count | Examples |
|----------|-------|----------|
| idle | 11 | A01-A11 (breathing, blinking, looking around) |
| movement | 9 | A12-A20 (walk, run, sprint, slide) |
| jump | 10 | A21-A30 (crouch, hop, airborne, land, recover) |
| emotion | 10 | A31-A40 (smile, angry, sad, surprised) |
| eating | 8 | A41-A48 (find, approach, chew, drink, satisfied) |
| rest | 2 | A49-A50 (yawn, stretch) |
| interaction | 10 | A51-A60 (notice, approach, petted, nuzzle) |
| play | 10 | A61-A70 (bounce, pounce, chase, tired) |
| grooming | 4 | A71-A74 (lick, scratch, clean) |
| sleep | 6 | A75-A80 (yawn, lie down, curl, breathe, twitch, wake) |
| reaction | 10 | A81-A90 (scared, dizzy, shocked, faint) |
| electric | 8 | A91-A98 (spark, charge, thunder) |
| special | 2 | A99-A100 (celebration, transformation) |

**Key modules:**

- **ActionDispatcher** — Multi-variant random selection with cooldown, avoid-repeat, weight-based probability, and switch-timing constraints. Replaces the old `resolvePrimaryAsset()` that always returned `assets[0]`.
- **ActionSequencePlayer** — Config-driven sequence orchestrator for multi-stage actions like sleep (A75→A76→A77→A78→A79→A80→IDLE) and eat (A41→...→A48→IDLE).
- **PathNormalizer** — Ensures Sprite Sheet paths start with `/` for correct loading under any Next.js route.
- **SharedAnimationResources** — Module-level singleton for sharing Registry/Loader between PetRuntime and Gallery.

### PetRuntime Unified Interfaces

```typescript
// Play by action ID (bypasses state machine)
runtime.playById("A12");

// Play by semantic state (goes through priority check + variant dispatch)
runtime.playByState(ActionState.IDLE);

// Play a pre-configured sequence
runtime.playSequence("sleep");

// Query assets by category
runtime.queryByCategory("sleep");
```

### Animation Gallery

The Animation Gallery is available at `/gallery` in the Studio app. It provides:
- All 100 actions grouped by category
- Search by ID, name, or category
- Canvas preview with play/pause, frame stepping, FPS control
- Frame slice parameters (9-param drawImage) and anchor info
- Uses shared Registry instance with PetRuntime (no duplicate loading)

### Getting Started

```bash
# Install dependencies
pnpm install

# Run tests
pnpm test

# Start dev server
pnpm dev
# Open http://localhost:3000 for simulator
# Open http://localhost:3000/gallery for Gallery
```

### Tech Stack

| Technology | Purpose |
|---|---|
| Next.js 15 | Web Studio |
| React 19 | Editor UI |
| TypeScript | Core language |
| HTML5 Canvas | Pet rendering |
| IndexedDB | Persistence |
| Zod | Config validation |
| Vitest | Testing |
| pnpm | Workspace management |

### Feature Status

| Feature | Status |
|---------|--------|
| Sprite Sheet animation system (100 actions) | ✅ Complete |
| ActionDispatcher (multi-variant selection) | ✅ Complete |
| ActionSequencePlayer (sleep/eat sequences) | ✅ Complete |
| Physics system (gravity, collision, jump) | ✅ Complete |
| Behavior system (15+ behaviors) | ✅ Complete |
| Gesture recognition | ✅ Complete |
| Animation Gallery | ✅ Complete |
| Play action chains (jump, walk/run, interact) | ✅ Complete |
| Play action chains (toy discovery) | ⏳ Pending behavior system integration |
| Autonomous life system | ⏳ Future roadmap |

### License

Personal prototype — not for public distribution.
