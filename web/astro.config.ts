import { defineConfig, fontProviders } from 'astro/config';

// Dirección gratis de GitHub Pages. Con dominio propio: `site` pasa a ser el dominio y `base`, '/'.
export default defineConfig({
  site: 'https://fabrictd.github.io',
  base: '/knokim',
  trailingSlash: 'always',
  i18n: { defaultLocale: 'es', locales: ['es', 'en'] },
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'always' },
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Archivo',
      cssVariable: '--fuente',
      fallbacks: ['sans-serif'],
      options: {
        variants: [
          { weight: 500, style: 'normal', src: ['./src/estilos/archivo-500.woff2'] },
          { weight: 600, style: 'normal', src: ['./src/estilos/archivo-600.woff2'] },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: 'Barlow Condensed',
      cssVariable: '--respaldo',
      fallbacks: ['sans-serif'],
      options: { variants: [{ weight: 700, style: 'normal', src: ['./src/estilos/barlow-condensed-700.woff2'] }] },
    },
  ],
});
