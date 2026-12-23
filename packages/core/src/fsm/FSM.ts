import { PetBehavior } from '@pocket-pet/shared';

export class FSM {
  private _currentState: PetBehavior = PetBehavior.IDLE;
  private _previousState: PetBehavior = PetBehavior.IDLE;
  private transitionRules = new Map<PetBehavior, Set<PetBehavior>>();

  constructor() {
    this.setupDefaultRules();
  }

  private setupDefaultRules(): void {
    // IDLE can transition to anything
    this.transitionRules.set(PetBehavior.IDLE, new Set([
      PetBehavior.IDLE, PetBehavior.LOOK_AROUND, PetBehavior.WALK, PetBehavior.RUN,
      PetBehavior.EAT, PetBehavior.SLEEP, PetBehavior.SCARED, PetBehavior.DIZZY,
      PetBehavior.HAPPY, PetBehavior.PETTED,
    ]));

    // LOOK_AROUND can transition to IDLE, WALK, SCARED
    this.transitionRules.set(PetBehavior.LOOK_AROUND, new Set([
      PetBehavior.IDLE, PetBehavior.WALK, PetBehavior.SCARED,
    ]));

    // WALK can transition to IDLE, RUN, SCARED, EAT, SLEEP
    this.transitionRules.set(PetBehavior.WALK, new Set([
      PetBehavior.IDLE, PetBehavior.RUN, PetBehavior.SCARED, PetBehavior.EAT,
      PetBehavior.SLEEP, PetBehavior.PETTED,
    ]));

    // RUN can transition to IDLE, WALK, SCARED
    this.transitionRules.set(PetBehavior.RUN, new Set([
      PetBehavior.IDLE, PetBehavior.WALK, PetBehavior.SCARED,
    ]));

    // EAT can transition to IDLE, HAPPY
    this.transitionRules.set(PetBehavior.EAT, new Set([
      PetBehavior.IDLE, PetBehavior.HAPPY,
    ]));

    // SLEEP can transition to IDLE only (not WALK/RUN directly)
    this.transitionRules.set(PetBehavior.SLEEP, new Set([
      PetBehavior.IDLE,
    ]));

    // SCARED can transition to IDLE, DIZZY
    this.transitionRules.set(PetBehavior.SCARED, new Set([
      PetBehavior.IDLE, PetBehavior.DIZZY,
    ]));

    // DIZZY can transition to IDLE
    this.transitionRules.set(PetBehavior.DIZZY, new Set([
      PetBehavior.IDLE,
    ]));

    // HAPPY can transition to IDLE
    this.transitionRules.set(PetBehavior.HAPPY, new Set([
      PetBehavior.IDLE,
    ]));

    // PETTED can transition to HAPPY, IDLE
    this.transitionRules.set(PetBehavior.PETTED, new Set([
      PetBehavior.HAPPY, PetBehavior.IDLE,
    ]));
  }

  get currentState(): PetBehavior {
    return this._currentState;
  }

  get previousState(): PetBehavior {
    return this._previousState;
  }

  transitionTo(state: PetBehavior): void {
    if (!this.canTransitionTo(state)) return;
    this._previousState = this._currentState;
    this._currentState = state;
  }

  canTransitionTo(state: PetBehavior): boolean {
    const allowed = this.transitionRules.get(this._currentState);
    if (!allowed) return false;
    return allowed.has(state);
  }

  setTransitionRules(rules: Map<PetBehavior, Set<PetBehavior>>): void {
    this.transitionRules = new Map(rules);
  }

  getPreviousState(): PetBehavior {
    return this._previousState;
  }

  reset(): void {
    this._previousState = this._currentState;
    this._currentState = PetBehavior.IDLE;
  }
}
