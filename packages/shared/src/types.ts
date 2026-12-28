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
  CLING = 'CLING',
  HURT = 'HURT',
  FALL_DOWN = 'FALL_DOWN',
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

// Motion parameters for procedural body deformation (visual-only, does not affect physics)
export interface MotionParams {
  bodyTilt: number;
  bodyRotation: number;
  squashY: number;
  squashX: number;
  stretchY: number;
  stretchX: number;
  wobble: number;
  wobblePhase: number;
  recoilX: number;
  recoilY: number;
  recovery: number;
  limbMotion: number;
  headOffsetX: number;
  headOffsetY: number;
  /** 碰撞法向量 X [-1,1]，无碰撞时 0 */
  collisionNormalX?: number;
  /** 碰撞法向量 Y [-1,1]，无碰撞时 0 */
  collisionNormalY?: number;
  /** 碰撞压缩比例 [0, 0.35]，无碰撞时 0。渲染层据此做方向性变形 */
  collisionSquashRatio?: number;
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
  /** Procedural motion parameters for body deformation (visual-only). */
  motionParams?: MotionParams;
  /** Horizontal facing for sprite mirroring (Godot flip_h): +1 = base art (right), -1 = mirrored (left). */
  facing?: number;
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
  type: 'pet' | 'food' | 'wall';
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

// === Sprite Sheet Animation System Types ===

// Animation category — matches the 13 categories in actions.json
export type AnimationCategory =
  | 'idle' | 'movement' | 'jump' | 'emotion' | 'eating'
  | 'rest' | 'interaction' | 'play' | 'grooming' | 'sleep'
  | 'reaction' | 'electric' | 'special';

// Animation play type — loop or once
export type AnimationPlayType = 'loop' | 'once';

// ActionState — logical action states for state machine
// Core 14 states + chain sub-states for sleep/eat/interact sequences
export enum ActionState {
  // Core states (original 14)
  IDLE = 'IDLE',
  WALK = 'WALK',
  RUN = 'RUN',
  JUMP_PREPARE = 'JUMP_PREPARE',
  JUMP = 'JUMP',
  AIRBORNE = 'AIRBORNE',
  FALL = 'FALL',
  LAND = 'LAND',
  RECOVER = 'RECOVER',
  SLEEP = 'SLEEP',
  EAT = 'EAT',
  HAPPY = 'HAPPY',
  SCARED = 'SCARED',
  INTERACT = 'INTERACT',
  // Sleep chain sub-states
  SLEEP_YAWN = 'SLEEP_YAWN',
  SLEEP_LIE_DOWN = 'SLEEP_LIE_DOWN',
  SLEEP_WAKE_UP = 'SLEEP_WAKE_UP',
  // Eat chain sub-states
  EAT_NOTICE = 'EAT_NOTICE',
  EAT_APPROACH = 'EAT_APPROACH',
  EAT_CHEW = 'EAT_CHEW',
  EAT_SATISFIED = 'EAT_SATISFIED',
  // Interact chain sub-states
  INTERACT_NOTICE = 'INTERACT_NOTICE',
  INTERACT_PET_HEAD = 'INTERACT_PET_HEAD',
  INTERACT_PET_HAPPY = 'INTERACT_PET_HAPPY',
}

// ActionPriority — 6-level priority system for action transitions
export enum ActionPriority {
  CRITICAL = 100,    // SCARED — can interrupt anything
  INTERACTIVE = 80,  // INTERACT, HAPPY — can interrupt loops
  ONCE_CHAIN = 60,   // Jump chain, EAT — only CRITICAL can interrupt
  LOOP_HIGH = 40,    // RUN
  LOOP_MID = 30,     // WALK
  LOOP_LOW = 20,     // IDLE, SLEEP
}

// AnimationAsset — unified description of a Sprite Sheet animation asset
export interface AnimationAsset {
  id: string;              // "A01"~"A100"
  name: string;            // "idle_breathing"
  category: AnimationCategory;
  type: AnimationPlayType; // "loop" | "once"
  frameCount: number;      // 8
  columns: number;         // 4
  rows: number;            // 2
  frameWidth: number;      // 128
  frameHeight: number;     // 128
  fps: number;             // default 12
  loop: boolean;           // type === "loop"
  imagePath: string;       // "spriteSheet/sheets/A01_idle_breathing.png"
  anchorX?: number;        // default 32
  anchorY?: number;        // default 32
}

// FrameCoord — source coordinates for slicing a frame from a Sprite Sheet
export interface FrameCoord {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

// FrameSlice — the actual image + coordinates for rendering a frame
export interface FrameSlice {
  image: HTMLImageElement;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

// AssetLoadStatus — tracks loading state of each animation asset
export type AssetLoadStatus = 'pending' | 'loading' | 'ready' | 'failed';

// LoadedSpriteSheet — a loaded Sprite Sheet with frame coordinate mapping
export interface LoadedSpriteSheet {
  image: HTMLImageElement;
  columns: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  getFrameCoords(frameIndex: number): FrameCoord;
}

// SpriteSheetSpec — constant specification for Sprite Sheet format
export interface SpriteSheetSpec {
  frameSize: Size;
  framesPerSheet: number;
  grid: { columns: number; rows: number };
  sheetSize: Size;
  format: string;
  transparentBackground: boolean;
}

// ActionsManifest — the format of spriteSheet/manifests/actions.json
export interface ActionsManifest {
  character: { name: string; masterSprite: string; size: Size; format: string };
  spriteSheetSpec: SpriteSheetSpec;
  actions: ManifestAction[];
}

export interface ManifestAction {
  id: string;
  name: string;
  status: string;
  sheet?: string;
  framesDir?: string;
  category: AnimationCategory;
  promptFile?: string;
}

// ActionStateMapping — maps an ActionState to AnimationAssets with structured fallback
// primaryAssetId: the main animation for this state (loop for sustained states, once for transitions)
// variantAssetIds: alternative assets for conditional selection (e.g. walk speed variants)
// randomIdleAssetIds: random idle micro-actions (blink, ear wiggle, tail sway) — IDLE only
// randomProbability: chance per dispatch to pick a random idle variant (0-1, default 0)
// randomCooldownMs: minimum ms between random idle variants (default 5000)
export interface ActionStateMapping {
  primaryAssetId: string;
  variantAssetIds?: string[];
  randomIdleAssetIds?: string[];
  randomProbability?: number;
  randomCooldownMs?: number;
  fallbackCategory?: AnimationCategory;
  fallbackState?: ActionState;
}

// PhysicsSyncEvent — event for physics → animation synchronization
export interface PhysicsSyncEvent {
  type: 'grounded' | 'airborne' | 'falling' | 'velocity_reversed' | 'collision';
  isGrounded: boolean;
  velocityY: number;
  timestamp: number;
  /** 碰撞等级（仅 type='collision' 时有效） */
  collisionLevel?: 'light' | 'medium' | 'heavy';
  /** 冲击力 (px/s)（仅 type='collision' 时有效） */
  impactForce?: number;
  /** 碰撞法向量 X [-1,1]（仅 type='collision' 时有效） */
  normalX?: number;
  /** 碰撞法向量 Y [-1,1]（仅 type='collision' 时有效） */
  normalY?: number;
}

// Animation manifest (loaded from /pets/{petId}/animations/manifest.json)
export interface AnimationManifest {
  animations: AnimationDefinition[];
}

// === Increment 3.1: Action Dispatch & Sequence Types ===

// ActionVariantConfig — configures multi-variant random selection for an ActionState
export interface ActionVariantConfig {
  assetIds: string[];
  weights?: Record<string, number>;       // default: all weight=1
  cooldownMs?: number;                     // default: 3000
  avoidRepeat?: boolean;                   // default: true
  switchTiming?: 'cycle_complete' | 'action_complete'; // default: 'cycle_complete'
}

// SequenceStage — one stage in an action sequence
export interface SequenceStage {
  actionId: string | null;                 // null = state_transition stage
  playType: 'once' | 'loop' | 'state_transition';
  durationMs?: number;                     // for loop stages
  optional?: boolean;                      // default: false
  optionalProbability?: number;            // default: 0.3
  onComplete?: 'advance' | 'wait';         // default: 'advance'
  targetState?: ActionState;               // for state_transition stages
  degradeActionId?: string;                // fallback if actionId asset missing
}

// ActionSequenceConfig — defines a full action sequence (e.g. sleep, eat)
export interface ActionSequenceConfig {
  sequenceId: string;
  stages: SequenceStage[];
  interruptibleBy?: ActionPriority[];      // default: [CRITICAL]
}

// DispatchLogEntry — records each dispatch decision for debugging
export interface DispatchLogEntry {
  timestamp: number;
  state: ActionState;
  selectedId: string;
  reason: string;
  candidates: string[];
  excludedByCooldown: string[];
  excludedByRepeat: string | null;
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
