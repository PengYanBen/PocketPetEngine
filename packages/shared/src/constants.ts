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
