import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';

/**
 * Politique de contenu de l'application construite : la source du serveur de développement (`ws://localhost:5173`,
 * rechargement à chaud) n'est gardée qu'en développement (revue de l'ADR-N8, ADRN8-15). Échec explicite si la politique
 * de `src/renderer/index.html` ne la contient plus sous cette forme (les deux restent alignées).
 */
const DEV_CONNECT_SOURCE = ' ws://localhost:5173';
const productionCsp: Plugin = {
  name: 'project-os-production-csp',
  apply: 'build',
  transformIndexHtml(html) {
    if (!html.includes(`connect-src 'self'${DEV_CONNECT_SOURCE};`)) throw new Error('Politique de contenu : source de développement introuvable dans index.html.');
    return html.replace(DEV_CONNECT_SOURCE, '');
  },
};

export default defineConfig({
  root: 'src/renderer',
  base: './',
  plugins: [react(), productionCsp],
  build: {
    outDir: '../../dist/renderer',
    emptyOutDir: true,
    sourcemap: true,
    target: 'chrome130',
    // Application desktop chargée depuis le disque : un paquet unique est acceptable.
    chunkSizeWarningLimit: 3000,
    // Seconde page d'entrée (SCR-E4) : l'écran public, distinct de l'interface (il n'importe pas `App`).
    rollupOptions: { input: { index: fileURLToPath(new URL('src/renderer/index.html', import.meta.url)), public: fileURLToPath(new URL('src/renderer/public.html', import.meta.url)) } },
  },
  server: { port: 5173, strictPort: true },
});
