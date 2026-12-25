// Core geometric types
export interface Vector2 {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

// Pet gesture enumeration - matches sensor-detected motions
export enum PetGesture {
  SHAKE_LIGHT = 'SHAKE_LIGHT',
  SHAKE_MEDIUM = 'SHAKE_MEDIUM',
  SHAKE_STRONG = 'SHAKE_STRONG',
  TILT_LEFT = 'TILT_LEFT',
  TILT_RIGHT = 'TILT_RIGHT',
  TILT_FORWARD = 'TILT_FORWARD',
  TILT_BACKWARD = 'TILT_BACKWARD',
  TAP_LIGHT = 'TAP_LIGHT',
  TAP_HARD = 'TAP_HARD',
  LIFT_UP = 'LIFT_UP',
  PUT_DOWN = 'PUT_DOWN',
  FLIP = 'FLIP',
  STILL = 'STILL',
  SUDDEN_MOTION = 'SUDDEN_MOTION',
}

// User interaction types (mouse/touch)
export enum InteractionType {
  PET = 'PET',
  FEED = 'FEED',
}

// Pet behavior states for FSM
export enum PetBehavior {
  IDLE = 'IDLE',
  LOOK_AROUND = 'LOOK_AROUND',
  WALK = 'WALK',
  RUN = 'RUN',
  CHASE_FOOD = 'CHASE_FOOD',
  JUMP = 'JUMP',
  EAT = 'EAT',
  SLEEP = 'SLEEP',
  SCARED = 'SCARED',
  DIZZY = 'DIZZY',
  HAPPY = 'HAPPY',
  ANGRY = 'ANGRY',
  PETTED = 'PETTED',
  SLIDE_LEFT = 'SLIDE_LEFT',
  SLIDE_RIGHT = 'SLIDE_RIGHT',
  ROLL_LEFT = 'ROLL_LEFT',
  ROLL_RIGHT = 'ROLL_RIGHT',
}

// Food object states
export enum FoodState {
  FALLING = 'FALLING',
  ROLLING = 'ROLLING',
  EATEN = 'EATEN',
  DISAPPEARING = 'DISAPPEARING',
}

// Sensor frame data structure - shared between mock and real MPU6050
export interface SensorFrame {
  timestamp: number;
  accelerationX: number; // g
  accelerationY: number; // g
  accelerationZ: number; // g
  gyroscopeX: number; // °/s
  gyroscopeY: number; // °/s
  gyroscopeZ: number; // °/s
  roll: number; // degree
  pitch: number; // degree
}

// Gesture event emitted by GestureRecognizer
export interface GestureEvent {
  id: string;
  gesture: PetGesture;
  intensity: number; // [0, 1]
  confidence: number; // [0, 1] - threshold-based, not ML probability
  timestamp: number;
  durationMs: number;
}

// Animation source type
export type AnimationSource = 'AI_GENERATED' | 'MOCK' | 'PLACEHOLDER';

// Animation definition
export interface AnimationDefinition {
  id: string;
  frames: string[]; // file paths or data URLs
  fps: number;
  loop: boolean;
  priority: number; // [0, 10]
  interruptible: boolean;
  nextAnimation: string | null;
  anchorX?: number;
  anchorY?: number;
  source?: AnimationSource;
}

// Pet stats
export interface PetStats {
  satiety: number; // [0, 100]
  energy: number; // [0, 100]
  mood: number; // [0, 100]
  health: number; // [0, 100]
  affection: number; // [0, 100]
  trust: number; // [0, 100]
  experience: number; // [0, ∞)
}

// Pet personality (hidden traits)
export interface PetPersonality {
  courage: number; // [0, 1]
  activity: number; // [0, 1]
  curiosity: number; // [0, 1]
  sensitivity: number; // [0, 1]
  attachment: number; // [0, 1]
}

// Pet template manifest
export interface PetTemplateManifest {
  id: string;
  name: string;
  version: string;
  canvasSize: Size;
  statsConfig: string;
  personalityConfig: string;
  behaviorsConfig: string;
  sensorRulesConfig: string;
  evolutionConfig: string;
  animationsDir: string;
}

// Pet runtime state snapshot
export interface PetState {
  position: Vector2;
  velocity: Vector2;
  currentAnimation: string;
  currentBehavior: PetBehavior;
  stats: PetStats;
  personality: PetPersonality;
  /** Visual tumble angle in radians (0 = upright). Owned by physics, not the renderer. */
  angle?: number;
  /** Angular velocity (rad/s) for tumble. */
  angularVelocity?: number;
  lastUpdateTime: number;
}

// Physics object for physics engine
export interface PhysicsObject {
  id: string;
  position: Vector2;
  velocity: Vector2;
  acceleration: Vector2;
  mass: number;
  gravityScale: number;
  friction: number;
  restitution: number;
  collisionRadius: number;
  /** Optional box half-extents; when set, four-wall collision uses a box instead of a circle. */
  halfWidth?: number;
  halfHeight?: number;
  /** Optional angular state for visual tumbling during a violent shake. */
  angularVelocity?: number;
  angle?: number;
  /** Optional per-object speed cap (px/s). Falls back to the world maxSpeed. */
  maxSpeed?: number;
  /** Per-frame velocity retention while airborne (e.g. 0.992). Falls back to world air drag. */
  airDrag?: number;
  /** Per-frame horizontal velocity retention while grounded (e.g. 0.88). */
  floorFriction?: number;
  /** Full hit-box width/height in px (half = hitW/2). Falls back to collisionRadius. */
  hitW?: number;
  hitH?: number;
  type: 'pet' | 'food';
}

// Food object in the world
export interface FoodObject {
  id: string;
  position: Vector2;
  velocity: Vector2;
  acceleration: Vector2;
  collisionRadius: number;
  nutritionValue: number;
  state: FoodState;
  type: string;
}

// Animation loading status
export type AnimationLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

// Animation manifest (loaded from /pets/{petId}/animations/manifest.json)
export interface AnimationManifest {
  animations: AnimationDefinition[];
}

// Contact surface info — unified model for grounded detection and movement axes.
// Shared between PhysicsWorld (computes) and BehaviorSystem (consumes) so both
// layers use the same direction rules, eliminating inconsistent if/else branches.
export interface ContactSurfaceInfo {
  /** Whether the object is touching any boundary at all. */
  isContacting: boolean;
  /** Which wall the object is resting on, or null when airborne. */
  contactSide: 'bottom' | 'top' | 'left' | 'right' | null;
  /** Contact normal unit vector (pointing from the surface into the object). */
  contactNormal: { x: number; y: number };
  /** Movement tangent unit vector (along the contact surface). */
  movementTangent: { x: number; y: number };
  /** Whether gravity is pressing the object toward this contact surface. */
  gravityPressesToSurface: boolean;
  /** Whether the object is in stable support (grounded AND near-zero normal velocity). */
  isStableSupport: boolean;
  /** Axis along the ground: "x" for floor/ceiling, "y" for left/right walls. */
  alongGroundAxis: 'x' | 'y';
  /** Axis away from ground (jump direction). */
  awayAxis: 'x' | 'y';
  /** Sign for away direction: -1 or +1. */
  awaySign: number;
}
