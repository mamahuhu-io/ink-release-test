import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import previewMarkdown from './src/lib/preview-markdown.mjs';
import react from '@astrojs/react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  integrations: [react()],
  vite: {
    resolve: {
      alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) },
      dedupe: ['react', 'react-dom'],
    },
  },
  markdown: { processor: unified({ remarkPlugins: [previewMarkdown] }) },
});
