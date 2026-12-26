import type { PhysicsSyncEvent } from '@pocket-pet/shared';
import { ActionState } from '@pocket-pet/shared';
import type { EventBus } from '../events/EventBus';
import { ActionStateMachine } from './ActionStateMachine';

/**
 * PhysicsAnimationSync — listens to physics state change events
 * and drives ActionState transitions.
 *
 * Constraint: physics → animation is one-way. The animation system
 * must never modify physics state (position, velocity, etc).
 */
export class PhysicsAnimationSync {
  private eventBus: EventBus | null = null;
  private stateMachine: ActionStateMachine | null = null;
  private subscribed = false;
  /** Last collision-triggered animation switch timestamp (ms) for cooldown */
  private lastCollisionAnimSwitch = 0;
  /** Cooldown: minimum ms between collision-triggered animation switches */
  private static readonly COLLISION_ANIM_COOLDOWN_MS = 300;

  /** States that cannot be interrupted by collision feedback */
  private static readonly UNINTERRUPTIBLE_STATES = new Set<ActionState>([
    ActionState.EAT,
    ActionState.SLEEP,
    ActionState.INTERACT,
    ActionState.INTERACT_PET_HEAD,
    ActionState.INTERACT_PET_HAPPY,
  ]);

  initialize(eventBus: EventBus, stateMachine: ActionStateMachine): void {
    this.eventBus = eventBus;
    this.stateMachine = stateMachine;

    eventBus.on('physics:grounded', (event: PhysicsSyncEvent) => {
      this.handleGrounded(event);
    });
    eventBus.on('physics:airborne', (event: PhysicsSyncEvent) => {
      this.handleAirborne(event);
    });
    eventBus.on('physics:falling', (event: PhysicsSyncEvent) => {
      this.handleFalling(event);
    });
    eventBus.on('physics:velocity_reversed', (event: PhysicsSyncEvent) => {
      this.handleVelocityReversed(event);
    });
    eventBus.on('physics:collision', (event: PhysicsSyncEvent) => {
      this.handleCollision(event);
    });

    this.subscribed = true;
  }

  private handleGrounded(_event: PhysicsSyncEvent): void {
    if (!this.stateMachine) return;
    this.stateMachine.forceTransition(ActionState.LAND);
  }

  private handleAirborne(_event: PhysicsSyncEvent): void {
    if (!this.stateMachine) return;
    this.stateMachine.forceTransition(ActionState.AIRBORNE);
  }

  private handleFalling(_event: PhysicsSyncEvent): void {
    if (!this.stateMachine) return;
    this.stateMachine.forceTransition(ActionState.FALL);
  }

  private handleVelocityReversed(_event: PhysicsSyncEvent): void {
    if (!this.stateMachine) return;
    this.stateMachine.forceTransition(ActionState.FALL);
  }

  /**
   * Handle collision events: drive animation state transitions based on
   * collision level (light/medium/heavy) with cooldown and interrupt rules.
   */
  private handleCollision(event: PhysicsSyncEvent): void {
    if (!this.stateMachine) return;

    const level = event.collisionLevel;
    if (!level) return;

    // Light collisions never trigger animation switches
    if (level === 'light') return;

    // Check cooldown
    const now = event.timestamp;
    if (now - this.lastCollisionAnimSwitch < PhysicsAnimationSync.COLLISION_ANIM_COOLDOWN_MS) {
      return;
    }

    // Get current state
    const currentState = this.stateMachine.getCurrentState();

    // Check if current state is uninterruptible
    if (PhysicsAnimationSync.UNINTERRUPTIBLE_STATES.has(currentState)) {
      return; // Don't interrupt uninterruptible states
    }

    // Heavy collision: force transition to RECOVER (if current state is interruptible)
    if (level === 'heavy') {
      this.stateMachine.forceTransition(ActionState.RECOVER);
      this.lastCollisionAnimSwitch = now;
      return;
    }

    // Medium collision: only switch to RECOVER if currently IDLE
    if (level === 'medium' && currentState === ActionState.IDLE) {
      this.stateMachine.forceTransition(ActionState.RECOVER);
      this.lastCollisionAnimSwitch = now;
      return;
    }
  }

  onPhysicsStateChange(event: PhysicsSyncEvent): void {
    switch (event.type) {
      case 'grounded':
        this.handleGrounded(event);
        break;
      case 'airborne':
        this.handleAirborne(event);
        break;
      case 'falling':
        this.handleFalling(event);
        break;
      case 'velocity_reversed':
        this.handleVelocityReversed(event);
        break;
      case 'collision':
        this.handleCollision(event);
        break;
    }
  }

  dispose(): void {
    this.subscribed = false;
    this.eventBus = null;
    this.stateMachine = null;
    this.lastCollisionAnimSwitch = 0;
  }
}
