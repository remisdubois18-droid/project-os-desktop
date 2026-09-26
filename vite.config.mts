import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/renderer',
  base: './',
  plugins: [react()],
  build: {
    outDir: '../../dist/renderer',
    emptyOutDir: true,
    sourcemap: true,
    target: 'chrome130',
    // Application desktop chargée depuis le disque : un paquet unique est acceptable.
    chunkSizeWarningLimit: 3000,
  },
  server: { port: 5173, strictPort: true },
});
