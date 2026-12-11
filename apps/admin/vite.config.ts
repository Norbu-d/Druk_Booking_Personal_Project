/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // @druk/shared is built as CommonJS; pre-bundle it so the dev server can serve it as ESM.
  optimizeDeps: { include: ['@druk/shared', '@druk/shared/api'] },
  server: {
    port: 5173,
    strictPort: true,
    // Same-origin API in dev, like the Vercel rewrite in production: session cookies stay first-party.
    proxy: { '/api': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000', changeOrigin: true } },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
});
