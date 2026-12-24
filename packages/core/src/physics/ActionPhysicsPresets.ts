import type { PetBehavior } from '@pocket-pet/shared';

/**
 * Physics impulse configuration for the "violent shake → four-wall gravity bounce"
 * experience. The table is intentionally PLAIN and JSON-serializable (numbers/strings only)
 * so the exact same config can travel over a future "PetBridge" transport to an
 * ESP32-C3 Mini + MPU6050 without re-encoding. Keep this contract stable.
 */
export interface ShakePhysicsConfig {
  /** Behavior / animation mode shown while the impulse plays. */
  mode: 'DIZZY' | 'SCARED' | 'HAPPY';
  /** How long the shake lasts, in seconds (the pet is near-weightless during this). */
  durationSec: number;
  /** Base burst power in px/s; individual bursts scale this slightly. */
  speed: number;
  /** Initial gravity scale at the moment of impact (≈0.15 = almost weightless). */
  gravityScale: number;
  /** Number of impulse bursts spread across the shake window (the "burstQueue"). */
  bursts: number;
  /** Wall bounce elasticity (0.72–0.85 keeps energy bounded but lively). */
  restitution: number;
}

/** Named Action Preset → physics impulse config (PetBridge-compatible shape). */
export const ACTION_PHYSICS_PRESETS: Record<string, ShakePhysicsConfig> = {
  // --- Spec-named presets (device controller / PetBridge use these) ---
  shake_soft: { mode: 'HAPPY', durationSec: 1.0, speed: 170, gravityScale: 0.35, bursts: 2, restitution: 0.78 },
  shake_hard: { mode: 'DIZZY', durationSec: 2.5, speed: 360, gravityScale: 0.15, bursts: 4, restitution: 0.78 },
  tap_soft: { mode: 'HAPPY', durationSec: 0.4, speed: 140, gravityScale: 0.9, bursts: 1, restitution: 0.6 },
  tap_hard: { mode: 'SCARED', durationSec: 1.2, speed: 280, gravityScale: 0.35, bursts: 1, restitution: 0.78 },
  // --- Legacy keys (kept for backward compatibility with existing studio presets) ---
  shake_light: { mode: 'HAPPY', durationSec: 1.0, speed: 140, gravityScale: 0.35, bursts: 1, restitution: 0.72 },
  shake_medium: { mode: 'SCARED', durationSec: 1.6, speed: 240, gravityScale: 0.25, bursts: 2, restitution: 0.75 },
  shake_strong: { mode: 'DIZZY', durationSec: 2.5, speed: 340, gravityScale: 0.15, bursts: 4, restitution: 0.78 },
  tap_light: { mode: 'HAPPY', durationSec: 0.3, speed: 130, gravityScale: 0.9, bursts: 1, restitution: 0.6 },
  flip: { mode: 'DIZZY', durationSec: 1.4, speed: 220, gravityScale: 0.2, bursts: 2, restitution: 0.78 },
};

/** UPPERCASE protocol-style names → preset key (PetBridge / hardware may send these). */
const PRESET_ALIASES: Record<string, string> = {
  SHAKE_SOFT: 'shake_soft',
  SHAKE_HARD: 'shake_hard',
  TAP_SOFT: 'tap_soft',
  TAP_HARD: 'tap_hard',
  SHAKE_LIGHT: 'shake_light',
  SHAKE_MEDIUM: 'shake_medium',
  SHAKE_STRONG: 'shake_strong',
  TAP_LIGHT: 'tap_light',
  FLIP: 'flip',
};

/** Resolve a preset name (lowercase key OR UPPERCASE protocol name) to a table key. */
export function resolvePresetKey(name: string): string | null {
  if (!name) return null;
  if (ACTION_PHYSICS_PRESETS[name]) return name;
  const alias = PRESET_ALIASES[name] ?? PRESET_ALIASES[name.toUpperCase()];
  return alias && ACTION_PHYSICS_PRESETS[alias] ? alias : null;
}

export interface ShakeBurst {
  /** Seconds after shake start when this impulse fires. */
  delay: number;
  /** Direction of the impulse in radians (screen space; sin<0 = upward). */
  angle: number;
  /** Impulse magnitude in px/s. */
  power: number;
}

/**
 * Deterministic burst schedule (the "multi-segment burstQueue"). Directions are spread
 * around the full circle so the pet visibly ricochets off left, right and top walls,
 * without random flakiness in tests. The per-burst power grows slightly to sustain the
 * bounce. (Randomized per-burst jitter can be layered on top by the caller / PetBridge.)
 */
export function buildShakeBursts(cfg: ShakePhysicsConfig): ShakeBurst[] {
  const n = Math.max(1, cfg.bursts);
  const bursts: ShakeBurst[] = [];
  for (let i = 0; i < n; i++) {
    const angle = (i * (Math.PI * 2)) / n + 0.35;
    const power = cfg.speed * (0.85 + 0.12 * i);
    bursts.push({ delay: i * 0.28, angle, power });
  }
  return bursts;
}

export type { PetBehavior };
