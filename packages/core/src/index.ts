export { Vector2 } from './physics/Vector2';
export { PhysicsWorld } from './physics/PhysicsWorld';
export type { CollisionEvent, PhysicsWorldConfig } from './physics/PhysicsWorld';
export { EventBus } from './events/EventBus';
export { PetStats } from './stats/PetStats';
export { PetPersonality } from './personality/PetPersonality';
export { FSM } from './fsm/FSM';
export { PetBehavior } from './fsm/states';
export { PetRuntime } from './runtime/PetRuntime';
export type { PetState } from './runtime/types';
export { AnimationController } from './animation/AnimationController';
export { AnimationPlayer } from './animation/AnimationPlayer';
export { AnimationAssetRegistry } from './animation/AnimationAssetRegistry';
export { SpriteSheetLoader } from './animation/SpriteSheetLoader';
export { ManifestParser } from './animation/ManifestParser';
export { ActionStateMachine } from './animation/ActionStateMachine';
export { ActionStateMapper } from './animation/ActionStateMapper';
export { PhysicsAnimationSync } from './animation/PhysicsAnimationSync';
export { PathNormalizer } from './animation/PathNormalizer';
export { ActionDispatcher } from './animation/ActionDispatcher';
export { ActionSequencePlayer } from './animation/ActionSequencePlayer';
export {
  getSharedRegistry,
  getSharedLoader,
  disposeSharedResources,
} from './animation/SharedAnimationResources';
export { GestureRecognizer } from './gesture/GestureRecognizer';
export type { GestureRecognizerConfig } from './gesture/GestureRecognizer';
export { BehaviorSystem } from './behavior/BehaviorSystem';
export type { BehaviorContext, BehaviorDefinition } from './behavior/BehaviorSystem';
export { ErrorLogManager } from './logging/ErrorLogManager';
export { PetBridge, PET_SENSOR_PACKET_VERSION } from './bridge/PetBridge';
export type { PetSensorPacket, SensorFrameSink } from './bridge/PetBridge';
export type { PhysicsBounds } from './physics/PhysicsWorld';
export { ACTION_PHYSICS_PRESETS, resolvePresetKey, buildShakeBursts } from './physics/ActionPhysicsPresets';
export type { ShakePhysicsConfig, ShakeBurst } from './physics/ActionPhysicsPresets';
export type { LogLevel, LogEntry } from './logging/ErrorLogManager';
