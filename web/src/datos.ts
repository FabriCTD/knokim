import { lanzamiento } from './lanzamiento.ts';
import { CODIGO, CORREO, preguntas } from './sitio.ts';
import { FECHA_GUIAS, INDICE, NOTAS, notas, type Nota } from './textos/guias.ts';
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
        screenshot: abs(`/compartir-${idioma}.jpg`),
        featureList: [t.mundos_titulo, t.mods_titulo, t.crasheo_titulo, ...t.resto.map(([que, como]) => `${que}. ${como}`)],
        applicationCategory: 'GameApplication',
        applicationSubCategory: 'Minecraft launcher',
        operatingSystem: 'Windows 10, Windows 11, Linux',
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

export function datosDeNota(idioma: Idioma, cual: Nota, sitio: URL): object {
  const g = notas[idioma][cual];
  const abs = (x: string): string => new URL(x, sitio).href;
  const quien = { '@type': 'Organization', '@id': abs('/#knokim'), name: 'Knokim', url: abs('/'), logo: abs('/icono-512.png') };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'TechArticle', headline: g.titulo, description: g.descripcion, abstract: g.corta, inLanguage: idioma, datePublished: '2027-01-01', dateModified: FECHA_GUIAS, mainEntityOfPage: abs(g.ruta), image: abs(`/compartir-${idioma}.jpg`), author: quien, publisher: quien, about: { '@type': 'VideoGame', name: 'Minecraft Java Edition' } },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Knokim', item: abs(idioma === 'es' ? '/' : '/en/') },
        { '@type': 'ListItem', position: 2, name: textos[idioma].ayuda, item: abs(INDICE[idioma]) },
        { '@type': 'ListItem', position: 3, name: g.titulo, item: abs(g.ruta) },
      ] },
    ],
  };
}

export function datosDeIndice(idioma: Idioma, sitio: URL): object {
  const t = textos[idioma];
  const abs = (x: string): string => new URL(x, sitio).href;
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: t.ayuda,
    description: t.ayuda_descripcion,
    url: abs(INDICE[idioma]),
    inLanguage: idioma,
    publisher: { '@type': 'Organization', '@id': abs('/#knokim'), name: 'Knokim' },
    mainEntity: { '@type': 'ItemList', itemListElement: NOTAS.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: notas[idioma][c].titulo, url: abs(notas[idioma][c].ruta) })) },
  };
}
