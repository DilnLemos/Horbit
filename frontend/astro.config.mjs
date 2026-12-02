// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// URL pública del sitio (canónicas, Open Graph y sitemap). Configúrala en el despliegue.
const site = process.env.SITE_URL ?? 'http://localhost:4321';
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:8000';

export default defineConfig({
  site,
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'directory' },
  integrations: [
    react(),
    // La app privada y las páginas de cuenta no se indexan.
    sitemap({ filter: (page) => !/\/(app|login|register|forgot-password|reset-password)(\/|$)/.test(page) }),
  ],
  vite: {
    plugins: [tailwindcss()],
    server: { proxy: { '/api': { target: apiTarget, changeOrigin: false } } },
    preview: { proxy: { '/api': { target: apiTarget, changeOrigin: false } } },
  },
});
