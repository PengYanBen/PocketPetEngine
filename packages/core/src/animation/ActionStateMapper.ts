import {
  ActionState,
  ActionStateMapping,
  AnimationAsset,
  AnimationCategory,
} from '@pocket-pet/shared';
import { AnimationAssetRegistry } from './AnimationAssetRegistry';
import type { ActionDispatcher } from './ActionDispatcher';

/**
 * ActionStateMapper — maps ActionState to AnimationAsset with structured resolution.
 *
 * Resolution order for resolvePrimaryAsset():
 *   1. If dispatcher is set and returns a valid asset → use it
 *   2. primaryAssetId → the main animation for this state
 *   3. variantAssetIds[0] → first variant if primary missing
 *   4. fallbackCategory → same-category assets
 *   5. fallbackState → resolvePrimaryAsset(fallbackState)
 *
 * For IDLE, randomIdleAssetIds are dispatched via ActionDispatcher with
 * probability, cooldown, and avoid-repeat constraints.
 */
export class ActionStateMapper {
  private mapping = new Map<ActionState, ActionStateMapping>();
  private registry: AnimationAssetRegistry;
  private dispatcher: ActionDispatcher | null = null;

  constructor(registry: AnimationAssetRegistry) {
    this.registry = registry;
    this.configureDefaultMapping();
  }

  /**
   * Inject an ActionDispatcher for multi-variant random selection.
   * When set, resolvePrimaryAsset() delegates to it for multi-variant selection.
   */
  setDispatcher(dispatcher: ActionDispatcher): void {
    this.dispatcher = dispatcher;
  }

  /**
   * Configure the default mapping based on verified manifest data.
   *
   * Key design decisions:
   * - IDLE primary is A01 (idle_breathing, loop); random idle micro-actions A02-A11
   * - WALK primary is A13 (normal_walk, loop); A12 (slow_walk) is a variant
   * - RUN primary is A14 (fast_trot, loop); A15 (full_sprint) is a variant
   * - SLEEP primary is A78 (sleep_breathing, loop); NOT A75 (sleepy_yawn, once)
   * - EAT primary is A44 (happy_eating, loop); NOT A41 (find_food, once)
   * - INTERACT primary is A54 (petted_head); NOT A51 (notice_user)
   * - Jump chain: each phase has its own primary
   */
  private configureDefaultMapping(): void {
    const config: Record<ActionState, ActionStateMapping> = {
      // === IDLE: A01 is the breathing loop; A02-A11 are random micro-actions ===
      [ActionState.IDLE]: {
        primaryAssetId: 'A01',
        randomIdleAssetIds: ['A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10', 'A11'],
        randomProbability: 0.15,
        randomCooldownMs: 5000,
        fallbackCategory: 'idle',
        fallbackState: ActionState.IDLE,
      },
      // === WALK: A13 normal_walk is primary; A12 slow_walk is variant ===
      [ActionState.WALK]: {
        primaryAssetId: 'A13',
        variantAssetIds: ['A12', 'A13'],
        fallbackCategory: 'movement',
        fallbackState: ActionState.IDLE,
      },
      // === RUN: A14 fast_trot is primary; A15 full_sprint is variant ===
      [ActionState.RUN]: {
        primaryAssetId: 'A14',
        variantAssetIds: ['A14', 'A15'],
        fallbackCategory: 'movement',
        fallbackState: ActionState.IDLE,
      },
      // === Jump chain ===
      [ActionState.JUMP_PREPARE]: {
        primaryAssetId: 'A21',
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.JUMP]: {
        primaryAssetId: 'A22',
        variantAssetIds: ['A22', 'A23'],
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.AIRBORNE]: {
        primaryAssetId: 'A25',
        variantAssetIds: ['A24', 'A25'],
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.FALL]: {
        primaryAssetId: 'A26',
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.LAND]: {
        primaryAssetId: 'A27',
        variantAssetIds: ['A27', 'A28'],
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.RECOVER]: {
        primaryAssetId: 'A30',
        variantAssetIds: ['A29', 'A30'],
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      // === Sleep chain ===
      [ActionState.SLEEP_YAWN]: {
        primaryAssetId: 'A75',
        fallbackCategory: 'sleep',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.SLEEP_LIE_DOWN]: {
        primaryAssetId: 'A76',
        fallbackCategory: 'sleep',
        fallbackState: ActionState.IDLE,
      },
      // SLEEP primary is A78 (sleep_breathing, loop) — NOT A75 (sleepy_yawn, once)
      [ActionState.SLEEP]: {
        primaryAssetId: 'A78',
        variantAssetIds: ['A77', 'A78', 'A79'],
        fallbackCategory: 'sleep',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.SLEEP_WAKE_UP]: {
        primaryAssetId: 'A80',
        fallbackCategory: 'sleep',
        fallbackState: ActionState.IDLE,
      },
      // === Eat chain ===
      [ActionState.EAT_NOTICE]: {
        primaryAssetId: 'A41',
        fallbackCategory: 'eating',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.EAT_APPROACH]: {
        primaryAssetId: 'A42',
        fallbackCategory: 'eating',
        fallbackState: ActionState.IDLE,
      },
      // EAT primary is A44 (happy_eating, loop) — NOT A41 (find_food, once)
      [ActionState.EAT]: {
        primaryAssetId: 'A44',
        variantAssetIds: ['A43', 'A44'],
        fallbackCategory: 'eating',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.EAT_CHEW]: {
        primaryAssetId: 'A45',
        fallbackCategory: 'eating',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.EAT_SATISFIED]: {
        primaryAssetId: 'A46',
        fallbackCategory: 'eating',
        fallbackState: ActionState.IDLE,
      },
      // === Emotion states ===
      [ActionState.HAPPY]: {
        primaryAssetId: 'A31',
        variantAssetIds: ['A31', 'A32'],
        fallbackCategory: 'emotion',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.SCARED]: {
        primaryAssetId: 'A36',
        fallbackCategory: 'emotion',
        fallbackState: ActionState.IDLE,
      },
      // === Interact chain ===
      [ActionState.INTERACT_NOTICE]: {
        primaryAssetId: 'A51',
        fallbackCategory: 'interaction',
        fallbackState: ActionState.IDLE,
      },
      // INTERACT_PET_HEAD maps to A54 (petted_head) — the most common interaction
      [ActionState.INTERACT_PET_HEAD]: {
        primaryAssetId: 'A54',
        fallbackCategory: 'interaction',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.INTERACT_PET_HAPPY]: {
        primaryAssetId: 'A55',
        fallbackCategory: 'interaction',
        fallbackState: ActionState.IDLE,
      },
      // INTERACT (generic) maps to A54 (petted_head) — NOT A51 (notice_user)
      [ActionState.INTERACT]: {
        primaryAssetId: 'A54',
        variantAssetIds: ['A54', 'A55', 'A56', 'A57'],
        fallbackCategory: 'interaction',
        fallbackState: ActionState.IDLE,
      },
    };

    for (const [state, mapping] of Object.entries(config)) {
      this.mapping.set(state as ActionState, mapping);
    }
  }

  configure(mapping: Record<ActionState, ActionStateMapping>): void {
    for (const [state, m] of Object.entries(mapping)) {
      this.mapping.set(state as ActionState, m);
    }
  }

  /**
   * Resolve all candidate assets for a state (primary + variants + fallback chain).
   * Used by ActionDispatcher to get the full candidate list.
   */
  resolveAssets(state: ActionState): AnimationAsset[] {
    const m = this.mapping.get(state);
    if (!m) return [];

    const result: AnimationAsset[] = [];
    const seen = new Set<string>();

    const addUnseen = (id: string) => {
      if (seen.has(id)) return;
      const asset = this.registry.getById(id);
      if (asset) {
        seen.add(id);
        result.push(asset);
      }
    };

    // Primary
    addUnseen(m.primaryAssetId);

    // Variants
    if (m.variantAssetIds) {
      for (const id of m.variantAssetIds) addUnseen(id);
    }

    // Random idle variants (for IDLE dispatcher)
    if (m.randomIdleAssetIds) {
      for (const id of m.randomIdleAssetIds) addUnseen(id);
    }

    if (result.length > 0) return result;

    // Try same-category fallback
    if (m.fallbackCategory) {
      const catAssets = this.registry.getByCategory(m.fallbackCategory);
      if (catAssets.length > 0) return catAssets;
    }

    // Try fallback state (usually IDLE)
    if (m.fallbackState && m.fallbackState !== state) {
      return this.resolveAssets(m.fallbackState);
    }

    return [];
  }

  /**
   * Resolve the primary asset for a state.
   * When a dispatcher is injected, delegates to it for multi-variant selection.
   * Otherwise, returns the primaryAssetId's asset (NOT assets[0]).
   */
  resolvePrimaryAsset(state: ActionState): AnimationAsset | null {
    if (this.dispatcher) {
      const selectedId = this.dispatcher.dispatch(state);
      if (selectedId) {
        const asset = this.registry.getById(selectedId);
        if (asset) return asset;
      }
      // Dispatcher returned null or asset not found → fall through to default
    }

    const m = this.mapping.get(state);
    if (!m) return null;

    // Try primaryAssetId
    const primary = this.registry.getById(m.primaryAssetId);
    if (primary) return primary;

    // Try first available variant
    if (m.variantAssetIds) {
      for (const id of m.variantAssetIds) {
        const asset = this.registry.getById(id);
        if (asset) return asset;
      }
    }

    // Try same-category fallback
    if (m.fallbackCategory) {
      const catAssets = this.registry.getByCategory(m.fallbackCategory);
      if (catAssets.length > 0) return catAssets[0];
    }

    // Try fallback state
    if (m.fallbackState && m.fallbackState !== state) {
      return this.resolvePrimaryAsset(m.fallbackState);
    }

    return null;
  }

  /**
   * Resolve a fallback asset (skip primary, go straight to fallback chain).
   */
  resolveFallback(state: ActionState): AnimationAsset | null {
    const m = this.mapping.get(state);
    if (!m) return null;

    if (m.fallbackCategory) {
      const catAssets = this.registry.getByCategory(m.fallbackCategory);
      if (catAssets.length > 0) return catAssets[0];
    }

    if (m.fallbackState && m.fallbackState !== state) {
      return this.resolvePrimaryAsset(m.fallbackState);
    }

    return null;
  }

  /**
   * Get the full fallback chain: primary → variants → same-category → IDLE.
   */
  getFallbackChain(state: ActionState): AnimationAsset[] {
    const chain: AnimationAsset[] = [];
    const seen = new Set<string>();

    const addUnseen = (assets: AnimationAsset[]) => {
      for (const a of assets) {
        if (!seen.has(a.id)) {
          seen.add(a.id);
          chain.push(a);
        }
      }
    };

    const m = this.mapping.get(state);
    if (!m) return chain;

    // Primary
    const primary = this.registry.getById(m.primaryAssetId);
    if (primary) addUnseen([primary]);

    // Variants
    if (m.variantAssetIds) {
      addUnseen(
        m.variantAssetIds
          .map((id) => this.registry.getById(id))
          .filter((a): a is AnimationAsset => a !== null),
      );
    }

    // Same category
    if (m.fallbackCategory) {
      addUnseen(this.registry.getByCategory(m.fallbackCategory));
    }

    // Fallback state
    if (m.fallbackState && m.fallbackState !== state) {
      addUnseen(this.resolveAssets(m.fallbackState));
    }

    return chain;
  }

  /**
   * Get the mapping for a state (for ActionDispatcher to read variant configs).
   */
  getMapping(state: ActionState): ActionStateMapping | null {
    return this.mapping.get(state) ?? null;
  }
}
