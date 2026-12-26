import {
  ActionState,
  ActionStateMapping,
  AnimationAsset,
  AnimationCategory,
} from '@pocket-pet/shared';
import { AnimationAssetRegistry } from './AnimationAssetRegistry';

/**
 * ActionStateMapper — maps ActionState to AnimationAsset[] with fallback chain.
 * Resolution order: primary assets → same-category fallback → IDLE fallback.
 */
export class ActionStateMapper {
  private mapping = new Map<ActionState, ActionStateMapping>();
  private registry: AnimationAssetRegistry;

  constructor(registry: AnimationAssetRegistry) {
    this.registry = registry;
    this.configureDefaultMapping();
  }

  /**
   * Configure the default 14-state mapping based on the design document.
   */
  private configureDefaultMapping(): void {
    const config: Record<ActionState, ActionStateMapping> = {
      [ActionState.IDLE]: {
        primaryAssetIds: ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10', 'A11'],
        fallbackCategory: 'idle',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.WALK]: {
        primaryAssetIds: ['A12', 'A13'],
        fallbackCategory: 'movement',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.RUN]: {
        primaryAssetIds: ['A14', 'A15'],
        fallbackCategory: 'movement',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.JUMP_PREPARE]: {
        primaryAssetIds: ['A21'],
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.JUMP]: {
        primaryAssetIds: ['A22', 'A23'],
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.AIRBORNE]: {
        primaryAssetIds: ['A24', 'A25'],
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.FALL]: {
        primaryAssetIds: ['A26'],
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.LAND]: {
        primaryAssetIds: ['A27', 'A28'],
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.RECOVER]: {
        primaryAssetIds: ['A29', 'A30'],
        fallbackCategory: 'jump',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.SLEEP]: {
        primaryAssetIds: ['A75', 'A76', 'A77', 'A78', 'A79', 'A80'],
        fallbackCategory: 'sleep',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.EAT]: {
        primaryAssetIds: ['A41', 'A42', 'A43', 'A44', 'A45', 'A46', 'A47', 'A48'],
        fallbackCategory: 'eating',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.HAPPY]: {
        primaryAssetIds: ['A31', 'A32'],
        fallbackCategory: 'emotion',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.SCARED]: {
        primaryAssetIds: ['A36'],
        fallbackCategory: 'emotion',
        fallbackState: ActionState.IDLE,
      },
      [ActionState.INTERACT]: {
        primaryAssetIds: ['A51', 'A52', 'A53', 'A54', 'A55', 'A56', 'A57', 'A58', 'A59', 'A60'],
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
   * Resolve all candidate assets for a state (primary + fallback chain).
   */
  resolveAssets(state: ActionState): AnimationAsset[] {
    const m = this.mapping.get(state);
    if (!m) return [];

    // Try primary assets first
    const primary = m.primaryAssetIds
      .map((id) => this.registry.getById(id))
      .filter((a): a is AnimationAsset => a !== null);

    if (primary.length > 0) return primary;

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
   * Resolve the first available asset for a state.
   */
  resolvePrimaryAsset(state: ActionState): AnimationAsset | null {
    const assets = this.resolveAssets(state);
    return assets.length > 0 ? assets[0] : null;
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
   * Get the full fallback chain: primary → same-category → IDLE.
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
    addUnseen(
      m.primaryAssetIds
        .map((id) => this.registry.getById(id))
        .filter((a): a is AnimationAsset => a !== null),
    );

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
}
