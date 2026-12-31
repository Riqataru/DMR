import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Dev server binds every interface (0.0.0.0) so the app is reachable on the
// machine's current network (e.g. http://192.168.186.254:5173), not only on
// localhost. The API target is env-driven: locally the Express dev server;
// on a real deployment point VITE_API_URL at that host (or serve the built
// web from Express itself — see server/src/index.ts).
const apiTarget = process.env.VITE_API_URL || 'http://localhost:4000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    // Forward API calls to the Express backend during development
    proxy: { '/api': apiTarget },
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    proxy: { '/api': apiTarget },
  },
});
