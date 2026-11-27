import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The question bank is bundled with the app (~180 KB gzipped), so the main chunk is large by design.
// `--mode artifact` builds the claude.ai-hosted version: relative paths and stable file names.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'artifact' ? './' : '/',
  build: {
    chunkSizeWarningLimit: 1500,
    ...(mode === 'artifact' && {
      outDir: 'dist-artifact',
      rolldownOptions: { output: { entryFileNames: 'app.js', chunkFileNames: '[name].js', assetFileNames: 'app[extname]' } },
    }),
  },
}));
