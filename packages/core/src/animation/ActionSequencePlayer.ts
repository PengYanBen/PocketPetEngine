import type {
  ActionSequenceConfig,
  ActionState,
  ActionPriority,
} from '@pocket-pet/shared';
import type { AnimationPlayer } from './AnimationPlayer';
import type { AnimationAssetRegistry } from './AnimationAssetRegistry';
import { ErrorLogManager } from '../logging/ErrorLogManager';

/**
 * ActionSequencePlayer — config-driven action sequence orchestrator.
 * Plays multi-stage sequences like sleep (A75→A76→A77→A78→A79→A80→IDLE)
 * and eat (A41→...→A48→IDLE), with loop-stage timing, optional stages,
 * interruption, and degradation.
 */
export class ActionSequencePlayer {
  private player: AnimationPlayer;
  private registry: AnimationAssetRegistry;
  private errorLog: ErrorLogManager | null = null;

  private sequenceConfigs = new Map<string, ActionSequenceConfig>();
  private currentSequenceId: string | null = null;
  private currentStageIndex = 0;
  private stageTimer = 0;
  private isPlaying = false;
  private sequenceCompleteCallbacks: ((sequenceId: string) => void)[] = [];
  private stageChangeCallbacks: ((sequenceId: string, stageIndex: number) => void)[] = [];

  constructor(
    player: AnimationPlayer,
    registry: AnimationAssetRegistry,
  ) {
    this.player = player;
    this.registry = registry;
  }

  setErrorLog(errorLog: ErrorLogManager): void {
    this.errorLog = errorLog;
  }

  // === Configuration ===

  setSequenceConfig(sequenceId: string, config: ActionSequenceConfig): void {
    this.sequenceConfigs.set(sequenceId, config);
  }

  getSequenceConfig(sequenceId: string): ActionSequenceConfig | null {
    return this.sequenceConfigs.get(sequenceId) ?? null;
  }

  // === Playback ===

  playSequence(sequenceId: string): boolean {
    const config = this.sequenceConfigs.get(sequenceId);
    if (!config) {
      this.errorLog?.warning(
        'ActionSequencePlayer',
        `Sequence not found: ${sequenceId}`,
      );
      return false;
    }

    this.currentSequenceId = sequenceId;
    this.currentStageIndex = 0;
    this.stageTimer = 0;
    this.isPlaying = true;

    this.playStage(config, 0);
    return true;
  }

  stopSequence(): void {
    this.isPlaying = false;
    this.currentSequenceId = null;
    this.currentStageIndex = 0;
    this.stageTimer = 0;
    this.player.stop();
  }

  isPlayingSequence(): boolean {
    return this.isPlaying;
  }

  getCurrentSequenceId(): string | null {
    return this.currentSequenceId;
  }

  getCurrentStageIndex(): number {
    return this.currentStageIndex;
  }

  // === Update — called every frame by PetRuntime ===

  update(deltaTimeMs: number): void {
    if (!this.isPlaying || !this.currentSequenceId) return;

    const config = this.sequenceConfigs.get(this.currentSequenceId);
    if (!config) return;

    const stage = config.stages[this.currentStageIndex];
    if (!stage) return;

    // Only advance timer for loop stages
    if (stage.playType === 'loop') {
      this.stageTimer += deltaTimeMs;
      if (this.stageTimer >= (stage.durationMs ?? 3000)) {
        this.advanceStage(config);
      }
    }
    // once stages are advanced via the onComplete callback from AnimationPlayer
  }

  // === Interruption ===

  canInterruptSequence(requestedPriority: ActionPriority): boolean {
    if (!this.isPlaying || !this.currentSequenceId) return false;

    const config = this.sequenceConfigs.get(this.currentSequenceId);
    if (!config) return true;

    const interruptibleBy = config.interruptibleBy ?? [ActionPriority.CRITICAL];
    return interruptibleBy.some((p) => requestedPriority >= p);
  }

  interruptSequence(): void {
    this.isPlaying = false;
    this.currentSequenceId = null;
    this.currentStageIndex = 0;
    this.stageTimer = 0;
  }

  // === Callbacks ===

  onSequenceComplete(callback: (sequenceId: string) => void): void {
    this.sequenceCompleteCallbacks.push(callback);
  }

  onStageChange(callback: (sequenceId: string, stageIndex: number) => void): void {
    this.stageChangeCallbacks.push(callback);
  }

  // === Reset ===

  reset(): void {
    this.isPlaying = false;
    this.currentSequenceId = null;
    this.currentStageIndex = 0;
    this.stageTimer = 0;
    this.sequenceCompleteCallbacks = [];
    this.stageChangeCallbacks = [];
  }

  // === Private ===

  private playStage(config: ActionSequenceConfig, stageIndex: number): void {
    const stage = config.stages[stageIndex];
    if (!stage) return;

    this.currentStageIndex = stageIndex;
    this.stageTimer = 0;

    // Fire stage change callbacks
    for (const cb of this.stageChangeCallbacks) {
      cb(config.sequenceId, stageIndex);
    }

    if (stage.playType === 'state_transition') {
      // Sequence complete — transition to target state
      this.isPlaying = false;
      this.currentSequenceId = null;
      for (const cb of this.sequenceCompleteCallbacks) {
        cb(config.sequenceId);
      }
      return;
    }

    // Check if asset exists; degrade if missing
    let actionId = stage.actionId;
    if (actionId) {
      const asset = this.registry.getById(actionId);
      if (!asset || this.registry.getLoadStatus(actionId) === 'failed') {
        // Try degrade action
        if (stage.degradeActionId) {
          const degradeAsset = this.registry.getById(stage.degradeActionId);
          if (degradeAsset && this.registry.getLoadStatus(stage.degradeActionId) !== 'failed') {
            actionId = stage.degradeActionId;
            this.errorLog?.warning(
              'ActionSequencePlayer',
              `Stage ${stageIndex}: ${stage.actionId} missing, degrading to ${stage.degradeActionId}`,
            );
          } else {
            // Degrade also missing — skip stage
            this.errorLog?.warning(
              'ActionSequencePlayer',
              `Stage ${stageIndex}: both ${stage.actionId} and ${stage.degradeActionId} missing, skipping`,
            );
            this.advanceStage(config);
            return;
          }
        } else {
          // No degrade configured — skip stage
          this.errorLog?.warning(
            'ActionSequencePlayer',
            `Stage ${stageIndex}: ${stage.actionId} missing, no degrade configured, skipping`,
          );
          this.advanceStage(config);
          return;
        }
      }
    }

    if (!actionId) {
      this.advanceStage(config);
      return;
    }

    // Play the animation
    const playResult = this.player.play(actionId, () => {
      // onComplete callback for once-type stages
      if (stage.playType === 'once') {
        this.advanceStage(config);
      }
    });

    // If player rejected the animation (e.g. Sprite Sheet not yet loaded),
    // advance to the next stage to avoid sequence getting stuck
    if (!playResult) {
      this.errorLog?.warning(
        'ActionSequencePlayer',
        `Stage ${stageIndex}: player.play(${actionId}) returned false, advancing`,
      );
      this.advanceStage(config);
    }
  }

  private advanceStage(config: ActionSequenceConfig): void {
    const nextIndex = this.currentStageIndex + 1;

    // Check for optional stage insertion (e.g., A79 sleep_ear_twitch)
    const currentStage = config.stages[this.currentStageIndex];
    if (currentStage && currentStage.playType === 'loop') {
      // After a loop stage, check if next stage is optional
      const nextStage = config.stages[nextIndex];
      if (nextStage && nextStage.optional && Math.random() < (nextStage.optionalProbability ?? 0.3)) {
        // Play optional stage, then come back to continue
        this.playOptionalStage(config, nextIndex);
        return;
      }
    }

    if (nextIndex >= config.stages.length) {
      // Sequence complete
      this.isPlaying = false;
      this.currentSequenceId = null;
      for (const cb of this.sequenceCompleteCallbacks) {
        cb(config.sequenceId);
      }
      return;
    }

    this.playStage(config, nextIndex);
  }

  private playOptionalStage(config: ActionSequenceConfig, stageIndex: number): void {
    const stage = config.stages[stageIndex];
    if (!stage || !stage.actionId) return;

    const asset = this.registry.getById(stage.actionId);
    if (!asset || this.registry.getLoadStatus(stage.actionId) === 'failed') {
      // Optional stage missing — skip it, continue to next
      this.advanceStage(config);
      return;
    }

    // Play optional once-stage, then advance to the next non-optional stage
    this.player.play(stage.actionId, () => {
      // After optional stage, advance to next stage
      const nextIndex = stageIndex + 1;
      if (nextIndex >= config.stages.length) {
        this.isPlaying = false;
        this.currentSequenceId = null;
        for (const cb of this.sequenceCompleteCallbacks) {
          cb(config.sequenceId);
        }
        return;
      }
      this.playStage(config, nextIndex);
    });
  }
}
