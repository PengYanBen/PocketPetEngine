import type { LoadedSpriteSheet, FrameCoord } from '@pocket-pet/shared';
import { ErrorLogManager } from '../logging/ErrorLogManager';

/**
 * SpriteSheetLoader — loads Sprite Sheet PNG images and computes frame coordinates.
 * Caches loaded images by path to avoid duplicate network requests.
 */
export class SpriteSheetLoader {
  private cache = new Map<string, LoadedSpriteSheet>();
  private errorLog: ErrorLogManager | null = null;

  setErrorLog(errorLog: ErrorLogManager): void {
    this.errorLog = errorLog;
  }

  /**
   * Load a Sprite Sheet PNG and compute frame coordinates.
   * Returns a LoadedSpriteSheet with getFrameCoords() for frame slicing.
   * If the image is already cached, returns the cached entry.
   */
  async load(
    imagePath: string,
    columns: number,
    rows: number,
  ): Promise<LoadedSpriteSheet | null> {
    // Check cache first
    const cached = this.cache.get(imagePath);
    if (cached) return cached;

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
          this.errorLog?.error(
            'SpriteSheetLoader',
            `Image loaded but naturalWidth/Height is 0: ${imagePath}`,
          );
          resolve(null);
          return;
        }

        const frameWidth = Math.floor(img.naturalWidth / columns);
        const frameHeight = Math.floor(img.naturalHeight / rows);
        const frameCount = columns * rows;

        const sheet: LoadedSpriteSheet = {
          image: img,
          columns,
          rows,
          frameWidth,
          frameHeight,
          frameCount,
          getFrameCoords(frameIndex: number): FrameCoord {
            const safeIndex = ((frameIndex % frameCount) + frameCount) % frameCount;
            return {
              sx: (safeIndex % columns) * frameWidth,
              sy: Math.floor(safeIndex / columns) * frameHeight,
              sw: frameWidth,
              sh: frameHeight,
            };
          },
        };

        this.cache.set(imagePath, sheet);
        resolve(sheet);
      };

      img.onerror = () => {
        this.errorLog?.error(
          'SpriteSheetLoader',
          `Failed to load Sprite Sheet: ${imagePath}`,
        );
        resolve(null);
      };

      img.src = imagePath;
    });
  }

  /**
   * Get a cached LoadedSpriteSheet without triggering a load.
   */
  getCached(imagePath: string): LoadedSpriteSheet | null {
    return this.cache.get(imagePath) ?? null;
  }

  /**
   * Release all cached Image objects to free memory.
   */
  dispose(): void {
    for (const sheet of this.cache.values()) {
      sheet.image.src = '';
    }
    this.cache.clear();
  }
}
