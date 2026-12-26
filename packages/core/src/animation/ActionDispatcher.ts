import type {
  ActionState,
  ActionVariantConfig,
  DispatchLogEntry,
} from '@pocket-pet/shared';
import type { AnimationAssetRegistry } from './AnimationAssetRegistry';
import type { ActionStateMapper } from './ActionStateMapper';
import { ErrorLogManager } from '../logging/ErrorLogManager';

/**
 * ActionDispatcher — multi-variant random selection with cooldown, avoid-repeat,
 * weight-based probability, and switch-timing constraints.
 *
 * Replaces the old resolvePrimaryAsset() that always returned assets[0].
 */
export class ActionDispatcher {
  private registry: AnimationAssetRegistry;
  private mapper: ActionStateMapper;
  private errorLog: ErrorLogManager | null = null;

  // Variant configs per state
  private variantConfigs = new Map<ActionState, ActionVariantConfig>();

  // Cooldown tracking: actionId → expiry timestamp (ms)
  private cooldowns = new Map<string, number>();

  // Last selected action per state
  private lastSelected = new Map<ActionState, string>();

  // Excluded variants (e.g. load-failed)
  private exclusions = new Set<string>();

  // Switch-timing state: state → can switch?
  private switchAllowed = new Map<ActionState, boolean>();

  // Dispatch log for debugging
  private dispatchLog: DispatchLogEntry[] = [];

  constructor(
    registry: AnimationAssetRegistry,
    mapper: ActionStateMapper,
  ) {
    this.registry = registry;
    this.mapper = mapper;
  }

  setErrorLog(errorLog: ErrorLogManager): void {
    this.errorLog = errorLog;
  }

  // === Configuration ===

  setVariantConfig(state: ActionState, config: ActionVariantConfig): void {
    this.variantConfigs.set(state, config);
  }

  getVariantConfig(state: ActionState): ActionVariantConfig | null {
    return this.variantConfigs.get(state) ?? null;
  }

  // === Core dispatch ===

  /**
   * Dispatch a variant for the given state.
   * Returns the selected actionId, or null if no asset is available.
   */
  dispatch(state: ActionState): string | null {
    const config = this.variantConfigs.get(state);

    // No variant config → delegate to mapper's resolvePrimaryAsset (backward compat)
    if (!config) {
      const asset = this.mapper.resolveAssets(state)[0];
      return asset?.id ?? null;
    }

    // Switch-timing check: if not allowed to switch, return last selected
    if (!this.canSwitchVariant(state)) {
      const last = this.lastSelected.get(state);
      if (last) return last;
    }

    // Get candidate list
    let candidates = config.assetIds.slice();

    // Exclude load-failed variants
    candidates = candidates.filter((id) => !this.exclusions.has(id));

    // Exclude variants whose asset is not ready
    candidates = candidates.filter((id) => {
      const status = this.registry.getLoadStatus(id);
      return status !== 'failed';
    });

    if (candidates.length === 0) {
      // All variants failed → degrade via mapper fallback chain
      this.errorLog?.warning(
        'ActionDispatcher',
        `All variants failed for ${state}, degrading to fallback`,
      );
      const fallbackAssets = this.mapper.resolveAssets(state);
      return fallbackAssets[0]?.id ?? null;
    }

    // Only one candidate → skip random selection
    if (candidates.length === 1) {
      this.recordSelection(state, candidates[0], candidates, [], null);
      return candidates[0];
    }

    // Exclude cooldown-ing variants
    const now = Date.now();
    const excludedByCooldown: string[] = [];
    let available = candidates.filter((id) => {
      const expiry = this.cooldowns.get(id);
      if (expiry && expiry > now) {
        excludedByCooldown.push(id);
        return false;
      }
      return true;
    });

    // All in cooldown → pick the one with shortest remaining cooldown
    if (available.length === 0) {
      let minRemaining = Infinity;
      let pick = candidates[0];
      for (const id of excludedByCooldown) {
        const remaining = (this.cooldowns.get(id) ?? 0) - now;
        if (remaining < minRemaining) {
          minRemaining = remaining;
          pick = id;
        }
      }
      this.recordSelection(state, pick, candidates, excludedByCooldown, null);
      return pick;
    }

    // Avoid repeat: exclude last selected if avoidRepeat=true and >1 available
    let excludedByRepeat: string | null = null;
    if (config.avoidRepeat !== false && available.length > 1) {
      const last = this.lastSelected.get(state);
      if (last && available.includes(last)) {
        excludedByRepeat = last;
        available = available.filter((id) => id !== last);
      }
    }

    // Weight-based random selection
    const selected = this.weightedRandomSelect(available, config.weights);

    // Record selection
    this.recordSelection(state, selected, candidates, excludedByCooldown, excludedByRepeat);

    // Set cooldown
    const cooldownMs = config.cooldownMs ?? 3000;
    this.cooldowns.set(selected, now + cooldownMs);

    // Update switch-timing state
    const timing = config.switchTiming ?? 'cycle_complete';
    if (timing === 'cycle_complete') {
      // Can't switch again until cycle completes
      this.switchAllowed.set(state, false);
    }

    return selected;
  }

  // === Cooldown management ===

  isCoolingDown(actionId: string): boolean {
    const expiry = this.cooldowns.get(actionId);
    if (!expiry) return false;
    return expiry > Date.now();
  }

  getRemainingCooldown(actionId: string): number {
    const expiry = this.cooldowns.get(actionId);
    if (!expiry) return 0;
    return Math.max(0, expiry - Date.now());
  }

  resetCooldown(): void {
    this.cooldowns.clear();
  }

  // === Switch-timing control ===

  canSwitchVariant(state: ActionState): boolean {
    return this.switchAllowed.get(state) ?? true;
  }

  /**
   * Called when a loop action's playback cycle completes.
   * Allows the next dispatch to pick a new variant.
   */
  notifyCycleComplete(state: ActionState): void {
    this.switchAllowed.set(state, true);
  }

  /**
   * Called when a once-action completes.
   * Allows the next dispatch for this state.
   */
  notifyActionComplete(actionId: string): void {
    // Find which state this actionId belongs to and allow switching
    for (const [state, config] of this.variantConfigs) {
      if (config.assetIds.includes(actionId)) {
        this.switchAllowed.set(state, true);
        break;
      }
    }
  }

  // === Exclusions ===

  excludeVariant(actionId: string): void {
    this.exclusions.add(actionId);
  }

  clearExclusions(): void {
    this.exclusions.clear();
  }

  // === Query ===

  getLastSelected(state: ActionState): string | null {
    return this.lastSelected.get(state) ?? null;
  }

  getDispatchLog(): DispatchLogEntry[] {
    return this.dispatchLog.slice();
  }

  // === Reset ===

  reset(): void {
    this.cooldowns.clear();
    this.lastSelected.clear();
    this.exclusions.clear();
    this.switchAllowed.clear();
    this.dispatchLog = [];
  }

  // === Private helpers ===

  private weightedRandomSelect(
    candidates: string[],
    weights?: Record<string, number>,
  ): string {
    if (!weights) {
      // Equal probability
      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    // Weighted selection
    const totalWeight = candidates.reduce(
      (sum, id) => sum + (weights[id] ?? 1),
      0,
    );
    let r = Math.random() * totalWeight;
    for (const id of candidates) {
      r -= weights[id] ?? 1;
      if (r <= 0) return id;
    }
    return candidates[candidates.length - 1];
  }

  private recordSelection(
    state: ActionState,
    selectedId: string,
    candidates: string[],
    excludedByCooldown: string[],
    excludedByRepeat: string | null,
  ): void {
    this.lastSelected.set(state, selectedId);

    this.dispatchLog.push({
      timestamp: Date.now(),
      state,
      selectedId,
      reason: 'normal',
      candidates,
      excludedByCooldown,
      excludedByRepeat,
    });

    // Cap log size
    if (this.dispatchLog.length > 200) {
      this.dispatchLog.shift();
    }
  }
}
