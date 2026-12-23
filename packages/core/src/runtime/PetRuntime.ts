import { PetBehavior, CANVAS_LOGICAL_SIZE, DEFAULT_STATS, DEFAULT_PERSONALITY } from '@pocket-pet/shared';
import type { PetTemplateManifest, GestureEvent } from '@pocket-pet/shared';
import { Vector2 } from '../physics/Vector2.js';
import { EventBus } from '../events/EventBus.js';
import { PetStats } from '../stats/PetStats.js';
import { PetPersonality } from '../personality/PetPersonality.js';
import { FSM } from '../fsm/FSM.js';
import type { PetState } from './types.js';

export class PetRuntime {
  private position = new Vector2(CANVAS_LOGICAL_SIZE.width / 2, CANVAS_LOGICAL_SIZE.height / 2);
  private velocity = new Vector2(0, 0);
  private stats: PetStats = new PetStats();
  private personality: PetPersonality = new PetPersonality();
  private fsm = new FSM();
  private eventBus = new EventBus();
  private currentAnimation = 'idle';
  private lastUpdateTime = 0;
  private initialized = false;

  get eventBusInstance(): EventBus {
    return this.eventBus;
  }

  initialize(template?: PetTemplateManifest): void {
    this.position = new Vector2(CANVAS_LOGICAL_SIZE.width / 2, CANVAS_LOGICAL_SIZE.height / 2);
    this.velocity = new Vector2(0, 0);
    this.stats = new PetStats();
    this.personality = new PetPersonality();
    this.fsm = new FSM();
    this.currentAnimation = 'idle';
    this.lastUpdateTime = performance.now();
    this.initialized = true;

    if (template) {
      // Load template-specific configuration
      // P1.1: minimal - just validate the template exists
    }
  }

  update(deltaTime: number): void {
    if (!this.initialized) return;

    // P1.1: basic stats decay (IDLE rates)
    this.stats.decay(0.5, 0.3, 0.2, deltaTime / 1000);
    this.lastUpdateTime = performance.now();
  }

  handleGesture(event: GestureEvent): void {
    if (!this.initialized) return;
    // P1.1: log only, no complex behavior
    this.eventBus.emit('gesture', event);
  }

  handleInteraction(event: { type: string; position?: Vector2 }): void {
    if (!this.initialized) return;
    // P1.1: log only, no complex behavior
    this.eventBus.emit('interaction', event);
  }

  getState(): PetState {
    return {
      position: { x: this.position.x, y: this.position.y },
      velocity: { x: this.velocity.x, y: this.velocity.y },
      currentAnimation: this.currentAnimation,
      currentBehavior: this.fsm.currentState,
      stats: this.stats.toSnapshot(),
      personality: this.personality.toSnapshot(),
      lastUpdateTime: this.lastUpdateTime,
    };
  }

  save(): Promise<void> {
    return Promise.resolve();
  }

  dispose(): void {
    this.eventBus.clear();
    this.initialized = false;
  }
}
