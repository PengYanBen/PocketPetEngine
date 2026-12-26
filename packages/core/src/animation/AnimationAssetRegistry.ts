import type {
  AnimationAsset,
  AnimationCategory,
  AssetLoadStatus,
} from '@pocket-pet/shared';

/**
 * AnimationAssetRegistry — registers and queries 100 animation assets.
 * Supports lookup by id, category, and name. Tracks load status per asset.
 */
export class AnimationAssetRegistry {
  private assets = new Map<string, AnimationAsset>();
  private byCategory = new Map<AnimationCategory, AnimationAsset[]>();
  private loadStatuses = new Map<string, AssetLoadStatus>();

  /**
   * Register a single animation asset. Duplicate ids are ignored.
   */
  register(asset: AnimationAsset): void {
    if (this.assets.has(asset.id)) return;
    this.assets.set(asset.id, asset);
    this.loadStatuses.set(asset.id, 'pending');

    const catList = this.byCategory.get(asset.category) ?? [];
    catList.push(asset);
    this.byCategory.set(asset.category, catList);
  }

  /**
   * Register multiple assets at once.
   */
  registerMany(assets: AnimationAsset[]): void {
    for (const asset of assets) {
      this.register(asset);
    }
  }

  getById(id: string): AnimationAsset | null {
    return this.assets.get(id) ?? null;
  }

  getByCategory(category: AnimationCategory): AnimationAsset[] {
    return this.byCategory.get(category) ?? [];
  }

  searchByName(keyword: string): AnimationAsset[] {
    const lower = keyword.toLowerCase();
    return Array.from(this.assets.values()).filter((a) =>
      a.name.toLowerCase().includes(lower),
    );
  }

  getAll(): AnimationAsset[] {
    return Array.from(this.assets.values());
  }

  getLoadStatus(id: string): AssetLoadStatus {
    return this.loadStatuses.get(id) ?? 'pending';
  }

  setLoadStatus(id: string, status: AssetLoadStatus): void {
    this.loadStatuses.set(id, status);
  }

  isReady(id: string): boolean {
    return this.loadStatuses.get(id) === 'ready';
  }

  dispose(): void {
    this.assets.clear();
    this.byCategory.clear();
    this.loadStatuses.clear();
  }
}
