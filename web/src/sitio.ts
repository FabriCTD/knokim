import type { Idioma, Textos } from './textos/index.ts';
import { FECHA_GUIAS, INDICE, NOTAS, notas } from './textos/guias.ts';
import { FECHA, ORDEN, legales } from './textos/legales.ts';

export const REPO = 'FabriCTD/knokim';
export const CODIGO = `https://github.com/${REPO}`;

export const CORREO = 'contacto@lu1hpf.com';

/** Cada página con su par en el otro idioma. Cambiar la fecha al cambiar lo que dice. */
export const PAGINAS: { es: string; en: string; fecha: string }[] = [
  { es: '/', en: '/en/', fecha: '2027-01-01' },
  { ...INDICE, fecha: FECHA_GUIAS },
  ...NOTAS.map((c) => ({ es: notas.es[c].ruta, en: notas.en[c].ruta, fecha: FECHA_GUIAS })),
  ...ORDEN.map((c) => ({ es: legales.es[c].ruta, en: legales.en[c].ruta, fecha: FECHA })),
  { es: '/contacto/', en: '/en/contact/', fecha: '2027-01-01' },
];

// Medido con comparacion/medicion/arranque.py. Ver comparacion/INFORME.md.
export const medidas = (t: Textos): [nombre: string, segundos: number, megas: number][] => [
  ['Knokim', 0.05, 154],
  ['Prism 12.0.0', 0.24, 24],
  ['Modrinth App 0.25.1', 0.67, 427],
  [`${t.oficial} 3.47.2`, 4.8, 377],
];

export const numero = (idioma: Idioma, n: number, d = 0): string => n.toLocaleString(idioma, { minimumFractionDigits: d, maximumFractionDigits: d });

export const preguntas = (t: Textos, publicada: boolean): readonly (readonly [string, string])[] => {
  const [primera, ...resto] = t.preguntas;
  return publicada ? t.preguntas : [primera!, [t.cuando_p, t.cuando_r], ...resto];
};
