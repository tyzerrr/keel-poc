import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const apiTarget = process.env['KEEL_API_URL'] ?? 'http://127.0.0.1:3001';

const apiProxy = {
  '/api': {
    target: apiTarget,
    changeOrigin: true,
  },
  '/__qa': {
    target: apiTarget,
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
    }),
    react(),
  ],
  server: {
    port: 5173,
    host: '127.0.0.1',
    strictPort: true,
    proxy: apiProxy,
  },
  preview: {
    port: 4174,
    host: '127.0.0.1',
    strictPort: true,
    proxy: apiProxy,
  },
});
