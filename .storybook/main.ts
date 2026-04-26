import type { StorybookConfig } from '@storybook/react-vite';
import path from 'node:path';

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: [
    '@storybook/addon-essentials',
    '@storybook/addon-interactions',
    'msw-storybook-addon',
  ],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  staticDirs: ['../public'],
  docs: {},
  typescript: {
    reactDocgen: 'react-docgen-typescript',
  },
  async viteFinal(viteConfig) {
    viteConfig.resolve = viteConfig.resolve ?? {};
    viteConfig.resolve.alias = {
      ...(viteConfig.resolve.alias ?? {}),
      '@': path.resolve(__dirname, '../src'),
    };
    viteConfig.esbuild = {
      ...(viteConfig.esbuild ?? {}),
      jsx: 'automatic',
      jsxImportSource: 'react',
    };
    viteConfig.optimizeDeps = {
      ...(viteConfig.optimizeDeps ?? {}),
      esbuildOptions: {
        ...(viteConfig.optimizeDeps?.esbuildOptions ?? {}),
        jsx: 'automatic',
        jsxImportSource: 'react',
      },
    };
    return viteConfig;
  },
};

export default config;
