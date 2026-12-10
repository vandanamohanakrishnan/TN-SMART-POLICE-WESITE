import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the build works under any hosting path (Cloudflare, GitHub Pages).
// In `npm run dev`, API and WebSocket calls go to a local `wrangler dev` on port 8787.
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8787',
      '/health': 'http://127.0.0.1:8787',
      '/ws': { target: 'ws://127.0.0.1:8787', ws: true },
    },
  },
});
