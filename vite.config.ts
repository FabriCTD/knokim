import { defineConfig } from 'vite';
import paquete from './package.json' with { type: 'json' };

export default defineConfig({
  root: 'interfaz',
  define: { __VERSION__: JSON.stringify(paquete.version) },
  clearScreen: false,
  server: { port: 5199, strictPort: true },
  build: { outDir: '../dist', emptyOutDir: true, target: 'chrome120', modulePreload: false },
});
