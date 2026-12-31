import { defineConfig } from 'vite';

export default defineConfig({
  root: 'interfaz',
  clearScreen: false,
  server: { port: 5199, strictPort: true },
  build: { outDir: '../dist', emptyOutDir: true, target: 'chrome120', modulePreload: false },
});
