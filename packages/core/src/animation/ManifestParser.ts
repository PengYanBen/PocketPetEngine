import type {
  AnimationAsset,
  ActionsManifest,
  SpriteSheetSpec,
  AnimationCategory,
  AnimationPlayType,
} from '@pocket-pet/shared';
import { SPRITE_SHEET_SPEC } from '@pocket-pet/shared';
import { PathNormalizer } from './PathNormalizer';

/**
 * ManifestParser — parses actions.json manifest into AnimationAsset[].
 * Maintains compatibility with existing AnimationManifest format.
 */
export class ManifestParser {
  /**
   * Parse an ActionsManifest JSON object into AnimationAsset[].
   */
  parse(manifest: ActionsManifest): AnimationAsset[] {
    const spec = manifest.spriteSheetSpec ?? SPRITE_SHEET_SPEC;
    const columns = spec.grid.columns;
    const rows = spec.grid.rows;
    const frameWidth = spec.frameSize.width;
    const frameHeight = spec.frameSize.height;
    const frameCount = spec.framesPerSheet;

    return manifest.actions
      .filter((a) => a.status === 'generated')
      .map((action) => {
        const category = action.category as AnimationCategory;
        const type: AnimationPlayType = this.inferPlayType(category, action.name);
        const imagePath = PathNormalizer.normalize(
          action.sheet ?? `spriteSheet/sheets/${action.id}_${action.name}.png`,
        );

        return {
          id: action.id,
          name: action.name,
          category,
          type,
          frameCount,
          columns,
          rows,
          frameWidth,
          frameHeight,
          fps: 12,
          loop: type === 'loop',
          imagePath,
          anchorX: 32,
          anchorY: 32,
        };
      });
  }

  /**
   * Parse from a file path (fetch JSON, then parse).
   */
  async parseFromFile(filePath: string): Promise<AnimationAsset[]> {
    const response = await fetch(filePath);
    const json: ActionsManifest = await response.json();
    return this.parse(json);
  }

  /**
   * Infer play type (loop/once) from category and name.
   * Loop categories: idle, movement, sleep
   * Loop names: sustained states that should play until a physics event triggers a transition
   * Once categories: jump, emotion, eating, interaction, play, grooming, reaction, electric, special
   */
  private inferPlayType(category: AnimationCategory, name: string): AnimationPlayType {
    // Sustained states — loop until physics event triggers a state transition
    const loopNames = ['jump_rising', 'airborne_hover', 'jump_falling'];
    if (loopNames.includes(name)) return 'loop';

    // Sleep: only sleep_breathing is loop; others are once
    if (category === 'sleep') {
      return name === 'sleep_breathing' ? 'loop' : 'once';
    }

    // Eating: happy_eating, chewing, drinking are loop; others are once
    if (category === 'eating') {
      const loopEatingNames = ['happy_eating', 'chewing', 'drinking'];
      return loopEatingNames.includes(name) ? 'loop' : 'once';
    }

    const loopCategories: AnimationCategory[] = ['idle', 'movement'];
    return loopCategories.includes(category) ? 'loop' : 'once';
  }
}
