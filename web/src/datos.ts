import { lanzamiento } from './lanzamiento.ts';
import { CODIGO, CORREO, preguntas } from './sitio.ts';
import { textos, type Idioma } from './textos/index.ts';

/** Lo mismo que dice la portada, en el formato que leen los buscadores. Sin puntajes: todavía no opinó nadie. */
export async function datosDePortada(idioma: Idioma, url: string, sitio: URL): Promise<object> {
  const t = textos[idioma];
  const v = await lanzamiento();
  const id = (x: string): string => new URL(`/#${x}`, sitio).href;
  const abs = (x: string): string => new URL(x, sitio).href;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': id('knokim'), name: 'Knokim', url: abs('/'), logo: abs('/icono-512.png'), contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: CORREO, url: abs(idioma === 'es' ? '/contacto/' : '/en/contact/'), availableLanguage: ['es', 'en'] }, sameAs: [CODIGO] },
      { '@type': 'WebSite', '@id': id('sitio'), name: 'Knokim', url: abs('/'), inLanguage: ['es', 'en'], publisher: { '@id': id('knokim') } },
      {
        '@type': 'SoftwareApplication',
        '@id': id('launcher'),
        name: 'Knokim',
        description: t.descripcion,
        url,
        image: abs(`/compartir-${idioma}.jpg`),
        applicationCategory: 'GameApplication',
        applicationSubCategory: 'Minecraft launcher',
        operatingSystem: 'Windows 10, Windows 11',
        inLanguage: ['es', 'en'],
        isAccessibleForFree: true,
        license: 'https://www.gnu.org/licenses/gpl-3.0.html',
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
        publisher: { '@id': id('knokim') },
        sameAs: [CODIGO],
        ...(v && { softwareVersion: v.version, datePublished: v.fecha, downloadUrl: v.url, fileSize: `${(v.bytes / 1048576).toFixed(0)} MB` }),
      },
      {
        '@type': 'FAQPage',
        '@id': `${url}#preguntas`,
        inLanguage: idioma,
        isPartOf: { '@id': id('sitio') },
        mainEntity: preguntas(t, !!v).map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })),
      },
    ],
  };
}
