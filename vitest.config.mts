import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/tests/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov', 'text-summary'],
      include: ['src/lib/**', 'src/components/**'],
      exclude: [
        'src/app/api/**',
        'src/app/**',
        'src/**/*.stories.tsx',
        'src/**/*.test.{ts,tsx}',
        'src/**/index.ts',
        'src/tests/**',
        'src/mocks/**',
        'src/lib/hcm/seed.ts',
        'src/lib/hcm/simulate.ts',
        'src/lib/hcm/types.ts',
      ],
    },
  },
});
