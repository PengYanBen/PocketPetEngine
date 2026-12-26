import { describe, it, expect } from 'vitest';
import { PathNormalizer } from '../PathNormalizer';

describe('PathNormalizer', () => {
  describe('normalize()', () => {
    it('adds leading slash to relative path', () => {
      expect(PathNormalizer.normalize('spriteSheet/sheets/A01.png')).toBe('/spriteSheet/sheets/A01.png');
    });

    it('keeps path unchanged if already normalized', () => {
      expect(PathNormalizer.normalize('/spriteSheet/sheets/A01.png')).toBe('/spriteSheet/sheets/A01.png');
    });

    it('fixes double slash to single slash', () => {
      expect(PathNormalizer.normalize('//spriteSheet/sheets/A01.png')).toBe('/spriteSheet/sheets/A01.png');
    });

    it('fixes double slash in middle of path', () => {
      expect(PathNormalizer.normalize('/spriteSheet//sheets/A01.png')).toBe('/spriteSheet/sheets/A01.png');
    });

    it('strips .. from path (security prevention, not path resolution)', () => {
      const result = PathNormalizer.normalize('spriteSheet/../sheets/A01.png');
      // PathNormalizer strips .. as a security measure, but does NOT resolve
      // path navigation (i.e., doesn't remove the preceding directory)
      expect(result).toBe('/spriteSheet/sheets/A01.png');
    });

    it('handles empty string', () => {
      expect(PathNormalizer.normalize('')).toBe('/');
    });

    it('handles path with only slash', () => {
      expect(PathNormalizer.normalize('/')).toBe('/');
    });
  });

  describe('isNormalized()', () => {
    it('returns true for already normalized path', () => {
      expect(PathNormalizer.isNormalized('/spriteSheet/sheets/A01.png')).toBe(true);
    });

    it('returns false for path without leading slash', () => {
      expect(PathNormalizer.isNormalized('spriteSheet/sheets/A01.png')).toBe(false);
    });

    it('returns false for path with double slash', () => {
      expect(PathNormalizer.isNormalized('//spriteSheet/sheets/A01.png')).toBe(false);
    });

    it('returns false for path with ..', () => {
      expect(PathNormalizer.isNormalized('/spriteSheet/../sheets/A01.png')).toBe(false);
    });
  });

  describe('withBasePath()', () => {
    it('prepends basePath to normalized path', () => {
      expect(PathNormalizer.withBasePath('spriteSheet/sheets/A01.png', '/myapp')).toBe('/myapp/spriteSheet/sheets/A01.png');
    });

    it('returns normalized path when basePath is empty', () => {
      expect(PathNormalizer.withBasePath('spriteSheet/sheets/A01.png', '')).toBe('/spriteSheet/sheets/A01.png');
    });

    it('returns normalized path when basePath is undefined', () => {
      expect(PathNormalizer.withBasePath('spriteSheet/sheets/A01.png')).toBe('/spriteSheet/sheets/A01.png');
    });

    it('handles basePath with trailing slash', () => {
      expect(PathNormalizer.withBasePath('sheets/A01.png', '/myapp/')).toBe('/myapp/sheets/A01.png');
    });
  });
});
