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
      PetBehavior.HAPPY, PetBehavior.PETTED, PetBehavior.JUMP, PetBehavior.CHASE_FOOD,
      PetBehavior.SLIDE_LEFT, PetBehavior.SLIDE_RIGHT,
      PetBehavior.ROLL_LEFT, PetBehavior.ROLL_RIGHT,
    ]));

    // LOOK_AROUND can transition to IDLE, WALK, SCARED (+ jump) + reactions
    this.transitionRules.set(PetBehavior.LOOK_AROUND, new Set([
      PetBehavior.IDLE, PetBehavior.WALK, PetBehavior.SCARED, PetBehavior.JUMP, PetBehavior.CHASE_FOOD,
      PetBehavior.SLIDE_LEFT, PetBehavior.SLIDE_RIGHT, PetBehavior.DIZZY, PetBehavior.HAPPY,
      PetBehavior.ROLL_LEFT, PetBehavior.ROLL_RIGHT,
    ]));

    // WALK can transition to IDLE, RUN, SCARED, EAT, SLEEP (+ jump) + reactions
    this.transitionRules.set(PetBehavior.WALK, new Set([
      PetBehavior.IDLE, PetBehavior.RUN, PetBehavior.SCARED, PetBehavior.EAT,
      PetBehavior.SLEEP, PetBehavior.PETTED, PetBehavior.JUMP, PetBehavior.CHASE_FOOD,
      PetBehavior.SLIDE_LEFT, PetBehavior.SLIDE_RIGHT, PetBehavior.DIZZY, PetBehavior.HAPPY,
      PetBehavior.ROLL_LEFT, PetBehavior.ROLL_RIGHT,
    ]));

    // RUN can transition to IDLE, WALK, SCARED (+ jump) + reactions
    this.transitionRules.set(PetBehavior.RUN, new Set([
      PetBehavior.IDLE, PetBehavior.WALK, PetBehavior.SCARED, PetBehavior.JUMP, PetBehavior.CHASE_FOOD,
      PetBehavior.SLIDE_LEFT, PetBehavior.SLIDE_RIGHT, PetBehavior.DIZZY, PetBehavior.HAPPY,
      PetBehavior.ROLL_LEFT, PetBehavior.ROLL_RIGHT,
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

    // DIZZY can transition to IDLE or ANGRY (if mood is low after shake recovery)
    this.transitionRules.set(PetBehavior.DIZZY, new Set([
      PetBehavior.IDLE, PetBehavior.ANGRY,
    ]));

    // HAPPY can transition to IDLE
    this.transitionRules.set(PetBehavior.HAPPY, new Set([
      PetBehavior.IDLE,
    ]));

    // ANGRY can transition to IDLE
    this.transitionRules.set(PetBehavior.ANGRY, new Set([
      PetBehavior.IDLE,
    ]));

    // PETTED can transition to HAPPY, IDLE (+ jump)
    this.transitionRules.set(PetBehavior.PETTED, new Set([
      PetBehavior.HAPPY, PetBehavior.IDLE, PetBehavior.JUMP, PetBehavior.CHASE_FOOD,
    ]));

    // JUMP is a transient state: returns to IDLE on landing, and (being interruptible when
    // mid-air) may be interrupted by higher-priority reactions. Allow it to reach ground states.
    this.transitionRules.set(PetBehavior.JUMP, new Set([
      PetBehavior.IDLE, PetBehavior.WALK, PetBehavior.RUN, PetBehavior.LOOK_AROUND,
      PetBehavior.SCARED, PetBehavior.EAT, PetBehavior.DIZZY, PetBehavior.HAPPY, PetBehavior.PETTED,
      PetBehavior.SLIDE_LEFT, PetBehavior.SLIDE_RIGHT,
      PetBehavior.ROLL_LEFT, PetBehavior.ROLL_RIGHT,
    ]));

    // CHASE_FOOD — pet pursuing a food target; leaves on contact / when target gone.
    this.transitionRules.set(PetBehavior.CHASE_FOOD, new Set([
      PetBehavior.IDLE, PetBehavior.WALK, PetBehavior.RUN, PetBehavior.LOOK_AROUND,
      PetBehavior.EAT, PetBehavior.SCARED, PetBehavior.DIZZY, PetBehavior.HAPPY, PetBehavior.PETTED, PetBehavior.JUMP,
      PetBehavior.SLIDE_LEFT, PetBehavior.SLIDE_RIGHT,
      PetBehavior.ROLL_LEFT, PetBehavior.ROLL_RIGHT,
    ]));

    // SLIDE_LEFT — pet sliding left due to tilt; returns to IDLE/WALK/RUN when tilt stops
    this.transitionRules.set(PetBehavior.SLIDE_LEFT, new Set([
      PetBehavior.IDLE, PetBehavior.WALK, PetBehavior.RUN, PetBehavior.LOOK_AROUND,
      PetBehavior.SCARED, PetBehavior.JUMP, PetBehavior.CHASE_FOOD, PetBehavior.DIZZY,
      PetBehavior.SLIDE_RIGHT,
      PetBehavior.ROLL_LEFT, PetBehavior.ROLL_RIGHT,
    ]));

    // SLIDE_RIGHT — pet sliding right due to tilt; returns to IDLE/WALK/RUN when tilt stops
    this.transitionRules.set(PetBehavior.SLIDE_RIGHT, new Set([
      PetBehavior.IDLE, PetBehavior.WALK, PetBehavior.RUN, PetBehavior.LOOK_AROUND,
      PetBehavior.SCARED, PetBehavior.JUMP, PetBehavior.CHASE_FOOD, PetBehavior.DIZZY,
      PetBehavior.SLIDE_LEFT,
      PetBehavior.ROLL_LEFT, PetBehavior.ROLL_RIGHT,
    ]));

    // ROLL_LEFT — pet tumbling left on a steep slope; exits to SLIDE/IDLE when tilt decreases
    this.transitionRules.set(PetBehavior.ROLL_LEFT, new Set([
      PetBehavior.IDLE, PetBehavior.WALK, PetBehavior.RUN, PetBehavior.LOOK_AROUND,
      PetBehavior.SCARED, PetBehavior.JUMP, PetBehavior.CHASE_FOOD, PetBehavior.DIZZY,
      PetBehavior.SLIDE_LEFT, PetBehavior.SLIDE_RIGHT, PetBehavior.ROLL_RIGHT,
    ]));

    // ROLL_RIGHT — pet tumbling right on a steep slope; exits to SLIDE/IDLE when tilt decreases
    this.transitionRules.set(PetBehavior.ROLL_RIGHT, new Set([
      PetBehavior.IDLE, PetBehavior.WALK, PetBehavior.RUN, PetBehavior.LOOK_AROUND,
      PetBehavior.SCARED, PetBehavior.JUMP, PetBehavior.CHASE_FOOD, PetBehavior.DIZZY,
      PetBehavior.SLIDE_LEFT, PetBehavior.SLIDE_RIGHT, PetBehavior.ROLL_LEFT,
    ]));

    // Newer behaviors (CLING / HURT / FALL_DOWN): allow entry from any active state,
    // then define their own outgoing transitions.
    for (const rules of this.transitionRules.values()) {
      rules.add(PetBehavior.CLING);
      rules.add(PetBehavior.HURT);
      rules.add(PetBehavior.FALL_DOWN);
    }
    this.transitionRules.set(PetBehavior.CLING, new Set([
      PetBehavior.IDLE, PetBehavior.WALK, PetBehavior.RUN, PetBehavior.LOOK_AROUND,
      PetBehavior.SCARED, PetBehavior.JUMP, PetBehavior.CHASE_FOOD, PetBehavior.DIZZY,
      PetBehavior.SLIDE_LEFT, PetBehavior.SLIDE_RIGHT,
      PetBehavior.ROLL_LEFT, PetBehavior.ROLL_RIGHT,
      PetBehavior.HURT, PetBehavior.FALL_DOWN,
    ]));
    this.transitionRules.set(PetBehavior.HURT, new Set([
      PetBehavior.IDLE, PetBehavior.DIZZY, PetBehavior.ANGRY,
    ]));
    this.transitionRules.set(PetBehavior.FALL_DOWN, new Set([
      PetBehavior.IDLE, PetBehavior.DIZZY, PetBehavior.ANGRY,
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
