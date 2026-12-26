import { AnimationAssetRegistry } from './AnimationAssetRegistry';
import { SpriteSheetLoader } from './SpriteSheetLoader';

/**
 * SharedAnimationResources — module-level singleton for sharing Registry and Loader
 * instances between PetRuntime and AnimationGallery.
 * Ensures Gallery and Runtime use the same AnimationAssetRegistry instance,
 * not separate copies of action data.
 */
let sharedRegistry: AnimationAssetRegistry | null = null;
let sharedLoader: SpriteSheetLoader | null = null;

export function getSharedRegistry(): AnimationAssetRegistry {
  if (!sharedRegistry) {
    sharedRegistry = new AnimationAssetRegistry();
  }
  return sharedRegistry;
}

export function getSharedLoader(): SpriteSheetLoader {
  if (!sharedLoader) {
    sharedLoader = new SpriteSheetLoader();
  }
  return sharedLoader;
}

export function disposeSharedResources(): void {
  if (sharedRegistry) {
    sharedRegistry.dispose();
    sharedRegistry = null;
  }
  if (sharedLoader) {
    sharedLoader.dispose();
    sharedLoader = null;
  }
}
