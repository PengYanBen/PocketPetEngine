import { PetStats, PetPersonality, Size } from './types';

// Canvas logical resolution - all game logic uses this coordinate space
export const CANVAS_LOGICAL_SIZE: Size = { width: 240, height: 240 };

// Default pet stats for a new pet
export const DEFAULT_STATS: PetStats = {
  satiety: 70,
  energy: 80,
  mood: 60,
  health: 90,
  affection: 20,
  trust: 10,
  experience: 0,
};

// Default personality - balanced middle values
export const DEFAULT_PERSONALITY: PetPersonality = {
  courage: 0.5,
  activity: 0.5,
  curiosity: 0.5,
  sensitivity: 0.5,
  attachment: 0.5,
};

// UI update interval - throttle React state updates from game loop
export const UI_UPDATE_INTERVAL_MS = 200;

// Auto-save interval
export const AUTOSAVE_INTERVAL_MS = 30000;

// Stats boundaries
export const STATS_MIN = 0;
export const STATS_MAX = 100;

// Energy threshold for low energy behavior
export const LOW_ENERGY_THRESHOLD = 20;

// Satiety threshold for full
export const FULL_SATIETY_THRESHOLD = 95;

// Fixed timestep for physics updates (ms)
export const FIXED_TIMESTEP_MS = 16.67; // ~60fps

// Hard cap on the frame delta fed into a single simulation update (ms).
// Anything larger (background-tab resume, GC pause, long stall) is clamped so the
// engine drops the excess wall-clock time in a BOUNDED way instead of either
// simulating seconds of catch-up (freeze / "spiral of death") or teleporting the pet.
export const MAX_FRAME_DELTA_MS = 250;

// Sensor frame interval (ms)
export const SENSOR_FRAME_INTERVAL_MS = 16.67;

// Gesture recognition cooldown (ms)
export const GESTURE_COOLDOWN_MS = 500;

// --- Pet viewport bounds (240x240 canvas; leaves room for the top status bar + side margins) ---
// The pet/food collide with all four of these edges (no hard-coded fixed floor line).
export const PET_VIEWPORT_BOUNDS = { left: 12, top: 26, right: 228, bottom: 220 } as const;

// Device tilt (roll) is clamped to +/- this many degrees before it is fed to gravity.
export const ROLL_LIMIT_DEG = 180;

// Default "feel" for the pet physics body.
export const PET_PHYSICS_DEFAULTS = {
  restitution: 0.78,
  airDrag: 0.992,
  floorFriction: 0.95,
  hitW: 28,
  hitH: 28,
  renderSize: 64,
} as const;

// --- ROLL (slope tumbling) physics constants ---
// When |gx| exceeds ROLL_THRESHOLD, SLIDE transitions to ROLL (pet tumbles instead of sliding).
export const ROLL_THRESHOLD = 0.7; // ~roll 45° — steep enough that sliding becomes tumbling
// Angular velocity while rolling: base + (|gx| - threshold) * scale, capped at MAX.
export const ROLL_ANGULAR_VELOCITY_BASE = 8;  // rad/s — minimum spin when rolling starts
export const ROLL_ANGULAR_VELOCITY_MAX = 15;  // rad/s — hard cap to prevent runaway spin
// Rolling friction (per-frame velocity retention) — higher than SLIDE's 0.95 means less
// friction, so the pet rolls faster than it slides (rolling friction < sliding friction).
export const ROLL_FRICTION = 0.96;

// === Sprite Sheet Specification ===
export const SPRITE_SHEET_SPEC = {
  frameSize: { width: 128, height: 128 },
  framesPerSheet: 8,
  grid: { columns: 4, rows: 2 },
  sheetSize: { width: 512, height: 256 },
  format: 'RGBA PNG',
  transparentBackground: true,
} as const;
