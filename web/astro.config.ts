import { defineConfig, fontProviders } from 'astro/config';

// Si algún día knok.im vence, `site` vuelve a https://fabrictd.github.io y `base` a '/knokim'.
export default defineConfig({
  site: 'https://knok.im',
  base: '/',
  trailingSlash: 'always',
  i18n: { defaultLocale: 'es', locales: ['es', 'en'] },
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'always' },
  vite: { build: { target: ['chrome87', 'edge88', 'firefox78', 'safari14'] } },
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
