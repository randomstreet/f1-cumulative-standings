import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api/jolpica': {
        target: 'https://api.jolpi.ca',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/jolpica/, '/ergast/f1'),
        headers: {
          'User-Agent': 'F1CumulativeTracker/1.0 (https://localhost:5173)',
        },
      },
    },
  },
});
