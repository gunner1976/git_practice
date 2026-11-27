import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The question bank is bundled with the app (~180 KB gzipped), so the main chunk is large by design.
export default defineConfig({ plugins: [react()], build: { chunkSizeWarningLimit: 1500 } });
