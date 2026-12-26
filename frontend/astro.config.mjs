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
  // 'file' genera privacidad.html: Cloudflare Pages la sirve en /privacidad con 200. Con 'directory'
  // respondía 308 hacia /privacidad/, en contra de la canónica y del sitemap (sin barra final).
  // inlineStylesheets 'always': el CSS va en <style> dentro del HTML; sin hoja externa que bloquee el primer pintado.
  build: { format: 'file', inlineStylesheets: 'always' },
  integrations: [
    react(),
    // La app privada, las páginas de cuenta y los reportes compartidos no se indexan.
    sitemap({ filter: (page) => !/\/(app|login|register|forgot-password|reset-password|verify-email|reporte)(\/|$)/.test(page) }),
  ],
  vite: {
    plugins: [tailwindcss()],
    server: { proxy: { '/api': { target: apiTarget, changeOrigin: false } } },
    preview: { proxy: { '/api': { target: apiTarget, changeOrigin: false } } },
  },
});
