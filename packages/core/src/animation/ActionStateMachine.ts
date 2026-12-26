import {
  ActionState,
  ActionPriority,
  AnimationAsset,
} from '@pocket-pet/shared';
import { AnimationPlayer } from './AnimationPlayer';
import { ActionStateMapper } from './ActionStateMapper';
import { ErrorLogManager } from '../logging/ErrorLogManager';

/**
 * ActionStateMachine — manages action state transitions with priority rules.
 *
 * Rules:
 * - One-shot actions (ONCE_CHAIN) cannot be interrupted by loop actions (LOOP_LOW/MID/HIGH)
 * - CRITICAL priority (SCARED) can interrupt anything
 * - INTERACTIVE priority can interrupt loops but not once-chains
 * - Same action repeated → don't reset frame index
 * - Once action completes → auto-transition to followUp state
 * - Missing asset → degrade to same-category, then IDLE
 */
export class ActionStateMachine {
  private player: AnimationPlayer;
  private mapper: ActionStateMapper;
  private errorLog: ErrorLogManager | null = null;

  private currentState: ActionState = ActionState.IDLE;
  private followUpMap = new Map<ActionState, ActionState>();
  private stateChangeCallbacks: ((current: ActionState, previous: ActionState) => void)[] = [];
  private completeCallbacks: ((completedState: ActionState) => void)[] = [];
  private inActionChain = false;

  // Priority mapping per ActionState
  private static readonly PRIORITY_MAP: Record<ActionState, ActionPriority> = {
    [ActionState.IDLE]: ActionPriority.LOOP_LOW,
    [ActionState.WALK]: ActionPriority.LOOP_MID,
    [ActionState.RUN]: ActionPriority.LOOP_HIGH,
    [ActionState.JUMP_PREPARE]: ActionPriority.ONCE_CHAIN,
    [ActionState.JUMP]: ActionPriority.ONCE_CHAIN,
    [ActionState.AIRBORNE]: ActionPriority.ONCE_CHAIN,
    [ActionState.FALL]: ActionPriority.ONCE_CHAIN,
    [ActionState.LAND]: ActionPriority.ONCE_CHAIN,
    [ActionState.RECOVER]: ActionPriority.ONCE_CHAIN,
    [ActionState.SLEEP]: ActionPriority.LOOP_LOW,
    [ActionState.EAT]: ActionPriority.ONCE_CHAIN,
    [ActionState.HAPPY]: ActionPriority.INTERACTIVE,
    [ActionState.SCARED]: ActionPriority.CRITICAL,
    [ActionState.INTERACT]: ActionPriority.INTERACTIVE,
  };

  constructor(player: AnimationPlayer, mapper: ActionStateMapper) {
    this.player = player;
    this.mapper = mapper;
    this.configureDefaultFollowUps();
  }

  setErrorLog(errorLog: ErrorLogManager): void {
    this.errorLog = errorLog;
  }

  private configureDefaultFollowUps(): void {
    this.followUpMap.set(ActionState.JUMP_PREPARE, ActionState.JUMP);
    this.followUpMap.set(ActionState.JUMP, ActionState.AIRBORNE);
    this.followUpMap.set(ActionState.LAND, ActionState.RECOVER);
    this.followUpMap.set(ActionState.RECOVER, ActionState.IDLE);
    this.followUpMap.set(ActionState.EAT, ActionState.IDLE);
    this.followUpMap.set(ActionState.INTERACT, ActionState.HAPPY);
    this.followUpMap.set(ActionState.HAPPY, ActionState.IDLE);
    this.followUpMap.set(ActionState.SCARED, ActionState.IDLE);
  }

  setFollowUp(state: ActionState, followUp: ActionState): void {
    this.followUpMap.set(state, followUp);
  }

  getFollowUp(state: ActionState): ActionState | null {
    return this.followUpMap.get(state) ?? null;
  }

  getCurrentState(): ActionState {
    return this.currentState;
  }

  getCurrentPriority(): ActionPriority {
    return ActionStateMachine.PRIORITY_MAP[this.currentState] ?? ActionPriority.LOOP_LOW;
  }

  isInActionChain(): boolean {
    return this.inActionChain;
  }

  /**
   * Check if a requested state can interrupt the current state.
   */
  canInterrupt(requestedState: ActionState): boolean {
    const currentPriority = this.getCurrentPriority();
    const requestedPriority = ActionStateMachine.PRIORITY_MAP[requestedState] ?? ActionPriority.LOOP_LOW;

    // Same state — no interrupt needed
    if (requestedState === this.currentState) return false;

    // CRITICAL can interrupt anything
    if (requestedPriority >= ActionPriority.CRITICAL) return true;

    // Once-chain states can only be interrupted by CRITICAL
    if (currentPriority >= ActionPriority.ONCE_CHAIN && this.inActionChain) {
      return requestedPriority >= ActionPriority.CRITICAL;
    }

    // Higher priority can interrupt lower
    return requestedPriority > currentPriority;
  }

  /**
   * Request a state transition. Returns false if the request was rejected.
   */
  requestAction(state: ActionState, onComplete?: () => void): boolean {
    // Same state — don't reset, just continue
    if (state === this.currentState) {
      if (onComplete) {
        // Attach callback for once-actions that are still playing
      }
      return true;
    }

    // Check if we can interrupt
    if (!this.canInterrupt(state)) {
      return false;
    }

    // Resolve asset
    const asset = this.mapper.resolvePrimaryAsset(state);
    if (!asset) {
      this.errorLog?.warning(
        'ActionStateMachine',
        `No asset for state ${state}, degrading to IDLE`,
      );
      // Degrade to IDLE
      if (state !== ActionState.IDLE) {
        return this.requestAction(ActionState.IDLE, onComplete);
      }
      return false;
    }

    const previousState = this.currentState;
    const wasInChain = this.inActionChain;

    // Track if we're entering/leaving an action chain
    const requestedPriority = ActionStateMachine.PRIORITY_MAP[state] ?? ActionPriority.LOOP_LOW;
    this.inActionChain = requestedPriority >= ActionPriority.ONCE_CHAIN &&
      requestedPriority < ActionPriority.INTERACTIVE;

    // If leaving a chain (transitioning to a non-chain state), clear chain flag
    if (requestedPriority < ActionPriority.ONCE_CHAIN) {
      this.inActionChain = false;
    }

    this.currentState = state;

    // Play the animation
    const playResult = this.player.play(asset.id, () => {
      // On completion: check for followUp
      const followUp = this.followUpMap.get(state);
      if (followUp) {
        this.requestAction(followUp);
      } else {
        // No followUp — return to IDLE if we were in a chain
        if (this.inActionChain) {
          this.inActionChain = false;
          this.requestAction(ActionState.IDLE);
        }
      }
      // Fire complete callbacks
      for (const cb of this.completeCallbacks) {
        cb(state);
      }
      onComplete?.();
    });

    if (!playResult) {
      this.errorLog?.warning(
        'ActionStateMachine',
        `Player rejected animation ${asset.id} for state ${state}`,
      );
      this.currentState = previousState;
      this.inActionChain = wasInChain;
      return false;
    }

    // Fire state change callbacks
    for (const cb of this.stateChangeCallbacks) {
      cb(this.currentState, previousState);
    }

    return true;
  }

  /**
   * Force a state transition, bypassing priority checks.
   * Used by physics synchronization (e.g., grounded → LAND).
   */
  forceTransition(state: ActionState): void {
    const asset = this.mapper.resolvePrimaryAsset(state);
    if (!asset) {
      this.errorLog?.warning(
        'ActionStateMachine',
        `forceTransition: no asset for ${state}`,
      );
      return;
    }

    const previousState = this.currentState;
    const requestedPriority = ActionStateMachine.PRIORITY_MAP[state] ?? ActionPriority.LOOP_LOW;
    this.inActionChain = requestedPriority >= ActionPriority.ONCE_CHAIN &&
      requestedPriority < ActionPriority.INTERACTIVE;

    if (requestedPriority < ActionPriority.ONCE_CHAIN) {
      this.inActionChain = false;
    }

    this.currentState = state;

    this.player.play(asset.id, () => {
      const followUp = this.followUpMap.get(state);
      if (followUp) {
        this.requestAction(followUp);
      } else if (this.inActionChain) {
        this.inActionChain = false;
        this.requestAction(ActionState.IDLE);
      }
      for (const cb of this.completeCallbacks) {
        cb(state);
      }
    });

    for (const cb of this.stateChangeCallbacks) {
      cb(this.currentState, previousState);
    }
  }

  update(deltaTimeMs: number): void {
    this.player.update(deltaTimeMs);
  }

  onStateChange(callback: (current: ActionState, previous: ActionState) => void): void {
    this.stateChangeCallbacks.push(callback);
  }

  onCompleteEvent(callback: (completedState: ActionState) => void): void {
    this.completeCallbacks.push(callback);
  }
}
