import { PetBehavior } from '@pocket-pet/shared';

export class FSM {
  private _currentState: PetBehavior = PetBehavior.IDLE;
  private _previousState: PetBehavior = PetBehavior.IDLE;

  get currentState(): PetBehavior {
    return this._currentState;
  }

  get previousState(): PetBehavior {
    return this._previousState;
  }

  transitionTo(state: PetBehavior): void {
    this._previousState = this._currentState;
    this._currentState = state;
  }

  canTransitionTo(_state: PetBehavior): boolean {
    // P1.1: all transitions allowed (skeleton FSM)
    return true;
  }

  getPreviousState(): PetBehavior {
    return this._previousState;
  }

  reset(): void {
    this._previousState = this._currentState;
    this._currentState = PetBehavior.IDLE;
  }
}
