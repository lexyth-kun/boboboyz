import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  server: { port: 4183, strictPort: true },
  preview: { port: 4183, strictPort: true },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    // Hasil build ber-hash dipisah ke /assets/build/ supaya aturan cache "immutable"
    // di public/_headers tidak bertabrakan dengan aset statis /assets/img|video|models.
    assetsDir: 'assets/build',
    chunkSizeWarningLimit: 1400,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        notFound: resolve(import.meta.dirname, '404.html'),
      },
    },
  },
});
