import { PetBehavior } from '@pocket-pet/shared';
import type { PetStats, PetPersonality } from '@pocket-pet/shared';

export interface BehaviorContext {
  stats: PetStats;
  personality: PetPersonality;
  position: { x: number; y: number };
  velocity: { x: number; y: number };
  deltaTime: number;
}

export interface BehaviorDefinition {
  id: PetBehavior;
  priority: number;
  interruptible: boolean;
  duration: number | null; // ms, null = indefinite
  nextBehavior: PetBehavior | null;
}

interface BehaviorHandlers {
  enter: (context: BehaviorContext) => void;
  update: (deltaTime: number, context: BehaviorContext) => PetBehavior | null;
  exit: (context: BehaviorContext) => void;
}

const BEHAVIOR_DEFINITIONS: BehaviorDefinition[] = [
  { id: PetBehavior.IDLE, priority: 1, interruptible: true, duration: null, nextBehavior: null },
  { id: PetBehavior.LOOK_AROUND, priority: 1, interruptible: true, duration: 3000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.WALK, priority: 2, interruptible: true, duration: 5000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.RUN, priority: 3, interruptible: true, duration: 3000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.EAT, priority: 5, interruptible: false, duration: 2000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.SLEEP, priority: 1, interruptible: true, duration: null, nextBehavior: null },
  { id: PetBehavior.SCARED, priority: 5, interruptible: false, duration: 1500, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.DIZZY, priority: 4, interruptible: false, duration: 2000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.HAPPY, priority: 5, interruptible: false, duration: 2000, nextBehavior: PetBehavior.IDLE },
  { id: PetBehavior.PETTED, priority: 3, interruptible: true, duration: 1000, nextBehavior: PetBehavior.HAPPY },
];

export class BehaviorSystem {
  private currentBehavior: PetBehavior = PetBehavior.IDLE;
  private previousBehavior: PetBehavior = PetBehavior.IDLE;
  private behaviorTimer = 0;
  private definitions = new Map<PetBehavior, BehaviorDefinition>();
  private handlers = new Map<PetBehavior, BehaviorHandlers>();
  private changeCallbacks = new Set<(behavior: PetBehavior, previous: PetBehavior) => void>();
  private stuckTimer = 0;
  private maxStuckTime = 30000; // 30 seconds without change = stuck

  constructor() {
    for (const def of BEHAVIOR_DEFINITIONS) {
      this.definitions.set(def.id, def);
    }
    this.registerDefaultHandlers();
  }

  private registerDefaultHandlers(): void {
    // IDLE
    this.handlers.set(PetBehavior.IDLE, {
      enter: (ctx) => { ctx.velocity.x = 0; ctx.velocity.y = 0; },
      update: (dt, ctx) => {
        ctx.stats.satiety -= 0.5 * dt / 1000;
        ctx.stats.energy -= 0.3 * dt / 1000;
        ctx.stats.mood -= 0.2 * dt / 1000;
        // Occasionally look around
        if (Math.random() < 0.001 * dt) {
          return PetBehavior.LOOK_AROUND;
        }
        // Low energy → sleep
        if (ctx.stats.energy < 15) {
          return PetBehavior.SLEEP;
        }
        return null;
      },
      exit: () => {},
    });

    // LOOK_AROUND
    this.handlers.set(PetBehavior.LOOK_AROUND, {
      enter: (ctx) => { ctx.velocity.x = 0; ctx.velocity.y = 0; },
      update: (dt, ctx) => {
        ctx.stats.satiety -= 0.3 * dt / 1000;
        ctx.stats.energy -= 0.2 * dt / 1000;
        return null;
      },
      exit: () => {},
    });

    // WALK
    this.handlers.set(PetBehavior.WALK, {
      enter: (ctx) => {
        // Start moving in a random direction
        const angle = Math.random() * Math.PI * 2;
        ctx.velocity.x = Math.cos(angle) * 20;
        ctx.velocity.y = Math.sin(angle) * 20;
      },
      update: (dt, ctx) => {
        ctx.stats.satiety -= 0.8 * dt / 1000;
        ctx.stats.energy -= 0.5 * dt / 1000;
        ctx.stats.mood += 0.1 * dt / 1000;
        return null;
      },
      exit: (ctx) => { ctx.velocity.x = 0; ctx.velocity.y = 0; },
    });

    // RUN
    this.handlers.set(PetBehavior.RUN, {
      enter: (ctx) => {
        const angle = Math.random() * Math.PI * 2;
        ctx.velocity.x = Math.cos(angle) * 50;
        ctx.velocity.y = Math.sin(angle) * 50;
      },
      update: (dt, ctx) => {
        ctx.stats.satiety -= 1.5 * dt / 1000;
        ctx.stats.energy -= 1.2 * dt / 1000;
        ctx.stats.mood += 0.3 * dt / 1000;
        return null;
      },
      exit: (ctx) => { ctx.velocity.x = 0; ctx.velocity.y = 0; },
    });

    // EAT
    this.handlers.set(PetBehavior.EAT, {
      enter: (ctx) => { ctx.velocity.x = 0; ctx.velocity.y = 0; },
      update: (dt, ctx) => {
        ctx.stats.satiety += 10 * dt / 1000;
        ctx.stats.mood += 0.5 * dt / 1000;
        return null;
      },
      exit: () => {},
    });

    // SLEEP
    this.handlers.set(PetBehavior.SLEEP, {
      enter: (ctx) => { ctx.velocity.x = 0; ctx.velocity.y = 0; },
      update: (dt, ctx) => {
        ctx.stats.energy += 5 * dt / 1000;
        ctx.stats.satiety -= 0.1 * dt / 1000;
        // Wake up when energy is restored
        if (ctx.stats.energy > 80) {
          return PetBehavior.IDLE;
        }
        return null;
      },
      exit: () => {},
    });

    // SCARED
    this.handlers.set(PetBehavior.SCARED, {
      enter: (ctx) => {
        // Jump back
        ctx.velocity.x = (Math.random() - 0.5) * 40;
        ctx.velocity.y = -20;
      },
      update: (dt, ctx) => {
        ctx.stats.mood -= 1 * dt / 1000;
        return null;
      },
      exit: (ctx) => { ctx.velocity.x = 0; ctx.velocity.y = 0; },
    });

    // DIZZY
    this.handlers.set(PetBehavior.DIZZY, {
      enter: (ctx) => { ctx.velocity.x = 0; ctx.velocity.y = 0; },
      update: (dt, ctx) => {
        ctx.stats.mood -= 0.5 * dt / 1000;
        return null;
      },
      exit: () => {},
    });

    // HAPPY
    this.handlers.set(PetBehavior.HAPPY, {
      enter: (ctx) => { ctx.velocity.x = 0; ctx.velocity.y = 0; },
      update: (dt, ctx) => {
        ctx.stats.mood += 2 * dt / 1000;
        ctx.stats.affection += 1 * dt / 1000;
        return null;
      },
      exit: () => {},
    });

    // PETTED
    this.handlers.set(PetBehavior.PETTED, {
      enter: (ctx) => { ctx.velocity.x = 0; ctx.velocity.y = 0; },
      update: (dt, ctx) => {
        ctx.stats.affection += 3 * dt / 1000;
        ctx.stats.mood += 1 * dt / 1000;
        ctx.stats.trust += 0.5 * dt / 1000;
        return null;
      },
      exit: () => {},
    });
  }

  initialize(): void {
    this.currentBehavior = PetBehavior.IDLE;
    this.previousBehavior = PetBehavior.IDLE;
    this.behaviorTimer = 0;
    this.stuckTimer = 0;
  }

  update(deltaTime: number, context: BehaviorContext): void {
    const handlers = this.handlers.get(this.currentBehavior);
    const def = this.definitions.get(this.currentBehavior);

    if (!handlers || !def) return;

    this.behaviorTimer += deltaTime;
    this.stuckTimer += deltaTime;

    // Check for stuck state
    if (this.stuckTimer > this.maxStuckTime) {
      this.forceTransition(PetBehavior.IDLE);
      return;
    }

    // Call update handler
    const nextBehavior = handlers.update(deltaTime, context);

    // Check if handler requested a behavior change
    if (nextBehavior !== null && this.canTransitionTo(nextBehavior)) {
      this.transitionTo(nextBehavior, context);
      return;
    }

    // Check if behavior has a duration and it's expired
    if (def.duration !== null && this.behaviorTimer >= def.duration) {
      if (def.nextBehavior !== null) {
        this.transitionTo(def.nextBehavior, context);
      } else if (this.previousBehavior !== this.currentBehavior) {
        this.transitionTo(this.previousBehavior, context);
      } else {
        this.transitionTo(PetBehavior.IDLE, context);
      }
    }
  }

  triggerBehavior(behavior: PetBehavior, context: BehaviorContext): boolean {
    if (!this.canTransitionTo(behavior)) return false;

    const targetDef = this.definitions.get(behavior);
    const currentDef = this.definitions.get(this.currentBehavior);

    if (!targetDef) return false;

    // Priority check: higher priority can interrupt lower
    if (currentDef && targetDef.priority > currentDef.priority) {
      if (!currentDef.interruptible) return false;
    }

    this.transitionTo(behavior, context);
    return true;
  }

  private transitionTo(behavior: PetBehavior, context: BehaviorContext): void {
    const oldHandlers = this.handlers.get(this.currentBehavior);
    const newHandlers = this.handlers.get(behavior);

    if (oldHandlers) {
      oldHandlers.exit(context);
    }

    this.previousBehavior = this.currentBehavior;
    this.currentBehavior = behavior;
    this.behaviorTimer = 0;
    this.stuckTimer = 0;

    if (newHandlers) {
      newHandlers.enter(context);
    }

    // Notify callbacks
    for (const cb of this.changeCallbacks) {
      cb(behavior, this.previousBehavior);
    }
  }

  private forceTransition(behavior: PetBehavior): void {
    this.previousBehavior = this.currentBehavior;
    this.currentBehavior = behavior;
    this.behaviorTimer = 0;
    this.stuckTimer = 0;

    for (const cb of this.changeCallbacks) {
      cb(behavior, this.previousBehavior);
    }
  }

  canTransitionTo(behavior: PetBehavior): boolean {
    const targetDef = this.definitions.get(behavior);
    if (!targetDef) return false;

    // SLEEP → WALK not allowed, SLEEP → IDLE allowed
    if (this.currentBehavior === PetBehavior.SLEEP) {
      if (behavior === PetBehavior.WALK || behavior === PetBehavior.RUN) {
        return false;
      }
      return true;
    }

    // Can't interrupt non-interruptible behaviors with lower priority
    const currentDef = this.definitions.get(this.currentBehavior);
    if (currentDef && !currentDef.interruptible && targetDef.priority <= currentDef.priority) {
      return false;
    }

    return true;
  }

  getCurrentBehavior(): PetBehavior {
    return this.currentBehavior;
  }

  getPreviousBehavior(): PetBehavior {
    return this.previousBehavior;
  }

  onBehaviorChange(callback: (behavior: PetBehavior, previous: PetBehavior) => void): () => void {
    this.changeCallbacks.add(callback);
    return () => {
      this.changeCallbacks.delete(callback);
    };
  }

  getBehaviorTimer(): number {
    return this.behaviorTimer;
  }

  reset(): void {
    this.currentBehavior = PetBehavior.IDLE;
    this.previousBehavior = PetBehavior.IDLE;
    this.behaviorTimer = 0;
    this.stuckTimer = 0;
  }
}
