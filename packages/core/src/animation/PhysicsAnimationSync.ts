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

    this.subscribed = true;
  }

  private handleGrounded(_event: PhysicsSyncEvent): void {
    if (!this.stateMachine) return;
    // When pet lands, force transition to LAND state
    this.stateMachine.forceTransition(ActionState.LAND);
  }

  private handleAirborne(_event: PhysicsSyncEvent): void {
    if (!this.stateMachine) return;
    // When pet leaves ground, transition to AIRBORNE
    this.stateMachine.forceTransition(ActionState.AIRBORNE);
  }

  private handleFalling(_event: PhysicsSyncEvent): void {
    if (!this.stateMachine) return;
    // When pet is falling, transition to FALL
    this.stateMachine.forceTransition(ActionState.FALL);
  }

  private handleVelocityReversed(_event: PhysicsSyncEvent): void {
    if (!this.stateMachine) return;
    // Velocity reversed (going up → going down), transition to FALL
    this.stateMachine.forceTransition(ActionState.FALL);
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
    }
  }

  dispose(): void {
    // EventBus.clear() is called by PetRuntime.dispose(), so we just drop references
    this.subscribed = false;
    this.eventBus = null;
    this.stateMachine = null;
  }
}
