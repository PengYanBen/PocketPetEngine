import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['packages/**/__tests__/**/*.test.ts', 'tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['packages/*/src/**/*.ts'],
      exclude: ['**/__tests__/**', '**/*.d.ts', '**/index.ts'],
    },
  },
  resolve: {
    alias: {
      '@pocket-pet/shared': resolve(__dirname, 'packages/shared/src/index.ts'),
      '@pocket-pet/schema': resolve(__dirname, 'packages/schema/src/index.ts'),
      '@pocket-pet/core': resolve(__dirname, 'packages/core/src/index.ts'),
      '@pocket-pet/renderer': resolve(__dirname, 'packages/renderer/src/index.ts'),
      '@pocket-pet/sensor': resolve(__dirname, 'packages/sensor/src/index.ts'),
      '@pocket-pet/provider': resolve(__dirname, 'packages/provider/src/index.ts'),
      '@pocket-pet/storage': resolve(__dirname, 'packages/storage/src/index.ts'),
    },
  },
});
