import { ErrorLogManager } from '../logging/ErrorLogManager';

/**
 * PathNormalizer — normalizes Sprite Sheet asset paths to absolute URL format.
 * Ensures paths start with '/', no double slashes, no '..' injection.
 */
export class PathNormalizer {
  private static errorLog: ErrorLogManager | null = null;

  static setErrorLog(errorLog: ErrorLogManager): void {
    PathNormalizer.errorLog = errorLog;
  }

  /**
   * Normalize a path to start with '/' and remove double slashes and '..'.
   */
  static normalize(path: string): string {
    let result = path;

    // Reject paths containing '..' (path injection prevention)
    if (result.includes('..')) {
      PathNormalizer.errorLog?.warning(
        'PathNormalizer',
        `Path contains '..' injection attempt: ${path}, stripping`,
      );
      result = result.replace(/\.\./g, '');
    }

    // Ensure leading '/'
    if (!result.startsWith('/')) {
      result = '/' + result;
    }

    // Collapse double slashes
    while (result.includes('//')) {
      result = result.replace(/\/\//g, '/');
    }

    return result;
  }

  /**
   * Check if a path is already normalized.
   */
  static isNormalized(path: string): boolean {
    return (
      path.startsWith('/') &&
      !path.includes('//') &&
      !path.includes('..')
    );
  }

  /**
   * Prepend a basePath (for Next.js deployment compatibility).
   * If basePath is empty or undefined, returns the normalized path as-is.
   */
  static withBasePath(path: string, basePath?: string): string {
    const normalized = PathNormalizer.normalize(path);
    if (!basePath) return normalized;
    // Ensure basePath starts with '/' and doesn't end with '/'
    let bp = basePath;
    if (!bp.startsWith('/')) bp = '/' + bp;
    if (bp.endsWith('/')) bp = bp.slice(0, -1);
    return bp + normalized;
  }
}
