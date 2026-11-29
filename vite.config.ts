import { defineConfig } from 'vite';

// Local-only: the dev server binds to loopback (spec: no hosting or public exposure).
export default defineConfig({
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  optimizeDeps: { exclude: ['@dimforge/rapier3d-compat'] },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: { index: 'index.html', match: 'match.html', moves: 'moves.html', manager: 'manager.html' },
    },
  },
});
