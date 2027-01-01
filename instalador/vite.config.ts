import { defineConfig } from 'vite';

export default defineConfig({
  root: 'instalador/interfaz',
  base: './',
  clearScreen: false,
  build: { outDir: '../dist', emptyOutDir: true, target: 'chrome120', modulePreload: false, assetsInlineLimit: 0 },
});
