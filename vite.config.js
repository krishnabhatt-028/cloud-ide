import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        maximumFileSizeToCacheInBytes: 15 * 1024 * 1024, // Monaco's TypeScript worker is big
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,ttf}'],
        runtimeCaching: [
          {
            // the Python runtime is cached the first time you run Python
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/pyodide\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'pyodide-runtime',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 80 },
            },
          },
        ],
      },
      manifest: {
        name: 'CodeSphere Cloud IDE',
        short_name: 'CodeSphere',
        description: 'Browser-based IDE with sandboxed code execution',
        theme_color: '#1e1e1e',
        background_color: '#1e1e1e',
        display: 'standalone',
        start_url: '/',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
  // keep this line only if you added it in Part 5
  // define: { global: 'globalThis' },
});