import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  build: {
    outDir: fileURLToPath(new URL('../../dist/', import.meta.url)),
    emptyOutDir: true
  },
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } }
});
