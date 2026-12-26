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
 * - Same action repeated → don't reset frame index, but register onComplete callback
 * - Once action completes → auto-transition to followUp state
 * - Animation replaced → old onComplete callbacks are cleared (not fired)
 * - Animation completed → onComplete callbacks are fired (distinct from interrupted)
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

  // Per-request onComplete callback — keyed by the state that registered it.
  // When an animation is replaced (interrupted), this callback is NOT fired.
  // When an animation completes naturally, this callback IS fired.
  private pendingOnComplete: (() => void) | null = null;

  // The state that owns the currently playing animation's completion callback.
  private callbackOwnerState: ActionState | null = null;

  // Priority mapping per ActionState
  private static readonly PRIORITY_MAP: Record<ActionState, ActionPriority> = {
    // Core states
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
    // Sleep chain sub-states
    [ActionState.SLEEP_YAWN]: ActionPriority.ONCE_CHAIN,
    [ActionState.SLEEP_LIE_DOWN]: ActionPriority.ONCE_CHAIN,
    [ActionState.SLEEP_WAKE_UP]: ActionPriority.ONCE_CHAIN,
    // Eat chain sub-states
    [ActionState.EAT_NOTICE]: ActionPriority.ONCE_CHAIN,
    [ActionState.EAT_APPROACH]: ActionPriority.ONCE_CHAIN,
    [ActionState.EAT_CHEW]: ActionPriority.ONCE_CHAIN,
    [ActionState.EAT_SATISFIED]: ActionPriority.ONCE_CHAIN,
    // Interact chain sub-states
    [ActionState.INTERACT_NOTICE]: ActionPriority.INTERACTIVE,
    [ActionState.INTERACT_PET_HEAD]: ActionPriority.INTERACTIVE,
    [ActionState.INTERACT_PET_HAPPY]: ActionPriority.INTERACTIVE,
  };

  constructor(player: AnimationPlayer, mapper: ActionStateMapper) {
    this.player = player;
    this.mapper = mapper;
    this.configureDefaultFollowUps();
  }

  setErrorLog(errorLog: ErrorLogManager): void {
    this.errorLog = errorLog;
  }

  /**
   * Configure follow-up transitions for action chains.
   *
   * Jump chain: JUMP_PREPARE → JUMP → AIRBORNE → FALL → LAND → RECOVER → IDLE
   * Eat chain: EAT_NOTICE → EAT_APPROACH → EAT → EAT_CHEW → EAT_SATISFIED → IDLE
   * Sleep chain: SLEEP_YAWN → SLEEP_LIE_DOWN → SLEEP → SLEEP_WAKE_UP → IDLE
   * Interact chain: INTERACT_NOTICE → INTERACT_PET_HEAD → INTERACT_PET_HAPPY → IDLE
   */
  private configureDefaultFollowUps(): void {
    // Jump chain
    this.followUpMap.set(ActionState.JUMP_PREPARE, ActionState.JUMP);
    this.followUpMap.set(ActionState.JUMP, ActionState.AIRBORNE);
    this.followUpMap.set(ActionState.AIRBORNE, ActionState.FALL);
    this.followUpMap.set(ActionState.FALL, ActionState.LAND);
    this.followUpMap.set(ActionState.LAND, ActionState.RECOVER);
    this.followUpMap.set(ActionState.RECOVER, ActionState.IDLE);

    // Eat chain
    this.followUpMap.set(ActionState.EAT_NOTICE, ActionState.EAT_APPROACH);
    this.followUpMap.set(ActionState.EAT_APPROACH, ActionState.EAT);
    this.followUpMap.set(ActionState.EAT, ActionState.EAT_CHEW);
    this.followUpMap.set(ActionState.EAT_CHEW, ActionState.EAT_SATISFIED);
    this.followUpMap.set(ActionState.EAT_SATISFIED, ActionState.IDLE);

    // Sleep chain
    this.followUpMap.set(ActionState.SLEEP_YAWN, ActionState.SLEEP_LIE_DOWN);
    this.followUpMap.set(ActionState.SLEEP_LIE_DOWN, ActionState.SLEEP);
    this.followUpMap.set(ActionState.SLEEP, ActionState.SLEEP_WAKE_UP);
    this.followUpMap.set(ActionState.SLEEP_WAKE_UP, ActionState.IDLE);

    // Interact chain
    this.followUpMap.set(ActionState.INTERACT_NOTICE, ActionState.INTERACT_PET_HEAD);
    this.followUpMap.set(ActionState.INTERACT_PET_HEAD, ActionState.INTERACT_PET_HAPPY);
    this.followUpMap.set(ActionState.INTERACT_PET_HAPPY, ActionState.IDLE);

    // Legacy follow-ups (backward compatible)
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
   *
   * Callback lifecycle:
   * - Same state: register onComplete callback (will fire when animation completes)
   * - Different state (accepted): clear old callback, register new one
   * - Different state (rejected): do nothing, return false
   */
  requestAction(state: ActionState, onComplete?: () => void): boolean {
    // Same state — don't reset, just register the callback
    if (state === this.currentState) {
      if (onComplete) {
        this.pendingOnComplete = onComplete;
        this.callbackOwnerState = state;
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

    // Perform the transition
    this.performTransition(state, asset, onComplete ?? null);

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

    this.performTransition(state, asset, null);
  }

  /**
   * Internal: perform a state transition with proper callback lifecycle.
   *
   * - Clears old pendingOnComplete (interrupted, NOT completed)
   * - Sets new state, chain flag, and callback
   * - Fires state change callbacks
   */
  private performTransition(
    state: ActionState,
    asset: AnimationAsset,
    onComplete: (() => void) | null,
  ): void {
    const previousState = this.currentState;

    // Clear old callback — this is an interruption, not a completion
    // The old animation's onComplete will NOT fire
    this.pendingOnComplete = null;
    this.callbackOwnerState = null;

    // Track chain state
    const requestedPriority = ActionStateMachine.PRIORITY_MAP[state] ?? ActionPriority.LOOP_LOW;
    this.inActionChain = requestedPriority >= ActionPriority.ONCE_CHAIN &&
      requestedPriority < ActionPriority.INTERACTIVE;

    if (requestedPriority < ActionPriority.ONCE_CHAIN) {
      this.inActionChain = false;
    }

    this.currentState = state;

    // Always set callbackOwnerState so follow-up transitions work even
    // when no user-provided onComplete callback is supplied
    this.callbackOwnerState = state;
    if (onComplete) {
      this.pendingOnComplete = onComplete;
    }

    // Play the animation with a completion handler
    const playResult = this.player.play(asset.id, () => {
      this.handleAnimationComplete(state);
    });

    if (!playResult) {
      this.errorLog?.warning(
        'ActionStateMachine',
        `Player rejected animation ${asset.id} for state ${state}`,
      );
      this.currentState = previousState;
      this.inActionChain = false;
      this.pendingOnComplete = null;
      this.callbackOwnerState = null;
      return;
    }

    // Fire state change callbacks
    for (const cb of this.stateChangeCallbacks) {
      cb(this.currentState, previousState);
    }
  }

  /**
   * Handle animation completion — distinct from animation interruption.
   *
   * When an animation completes naturally:
   * 1. Fire the per-request onComplete callback
   * 2. Fire global complete callbacks
   * 3. Transition to followUp state if configured
   */
  private handleAnimationComplete(completedState: ActionState): void {
    // Only handle completion if this state still owns the callback
    // (i.e., it wasn't interrupted by a newer transition)
    if (this.callbackOwnerState !== completedState) {
      // This completion is from a stale animation — ignore it
      return;
    }

    // Clear the callback ownership
    const userCallback = this.pendingOnComplete;
    this.pendingOnComplete = null;
    this.callbackOwnerState = null;

    // Fire per-request onComplete
    if (userCallback) {
      userCallback();
    }

    // Fire global complete callbacks
    for (const cb of this.completeCallbacks) {
      cb(completedState);
    }

    // Check for followUp transition
    const followUp = this.followUpMap.get(completedState);
    if (followUp) {
      // Follow-up transitions bypass priority checks — they are part of an action chain
      this.forceTransition(followUp);
    } else {
      // No followUp — return to IDLE if we were in a chain
      if (this.inActionChain) {
        this.inActionChain = false;
        this.requestAction(ActionState.IDLE);
      }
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

  /**
   * Reset all state — clears callbacks, chain flags, and resets to IDLE.
   */
  reset(): void {
    this.pendingOnComplete = null;
    this.callbackOwnerState = null;
    this.inActionChain = false;
    this.currentState = ActionState.IDLE;
    this.player.stop();
  }

  /**
   * Dispose — clean up all references and callbacks.
   */
  dispose(): void {
    this.pendingOnComplete = null;
    this.callbackOwnerState = null;
    this.inActionChain = false;
    this.currentState = ActionState.IDLE;
    this.stateChangeCallbacks = [];
    this.completeCallbacks = [];
    this.followUpMap.clear();
    this.player.stop();
  }
}
