import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import knokim from '../../package.json' with { type: 'json' };

const aca = (r: string) => fileURLToPath(new URL(r, import.meta.url));

export default defineConfig({
  root: aca('.'),
  base: './',
  publicDir: aca('../../interfaz/public'),
  define: { __VERSION__: JSON.stringify(knokim.version) },
  resolve: { alias: { '@knokim': aca('../../interfaz/src'), '@tauri-apps': aca('../../node_modules/@tauri-apps') } },
  plugins: [
    {
      name: 'imagenes-inventadas',
      transform: (codigo, id) => (id.endsWith('/interfaz/src/nucleo.ts') ? codigo.replace('export const imagen =', 'export const imagen = (tipo, partes, ancho) => globalThis.__IMAGEN__(tipo, partes, ancho);\nexport const imagenDelNucleo =') : undefined),
    },
  ],
  build: { outDir: aca('../public/demo'), emptyOutDir: true, target: ['chrome87', 'edge88', 'firefox89', 'safari15'], modulePreload: false },
});
