import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  resolve: { alias: [
    { find: /^react-dom(?=\/|$)/, replacement: fileURLToPath(new URL('../node_modules/react-dom', import.meta.url)) },
    { find: /^react(?=\/|$)/, replacement: fileURLToPath(new URL('../node_modules/react', import.meta.url)) },
    { find: '@', replacement: fileURLToPath(new URL('../src', import.meta.url)) },
  ] },
  esbuild: { jsx: 'automatic' },
  test: { environment: 'jsdom', include: ['src/components/*.test.tsx'], maxWorkers: 1 },
});
