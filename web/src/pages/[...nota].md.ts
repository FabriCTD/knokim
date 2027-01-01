import type { APIRoute, InferGetStaticPropsType } from 'astro';
import { notaSimple } from '../resumen.ts';
import { NOTAS, notas } from '../textos/guias.ts';

export const getStaticPaths = () => (['es', 'en'] as const).flatMap((idioma) => NOTAS.map((cual) => ({ params: { nota: notas[idioma][cual].ruta.slice(1, -1) }, props: { idioma, cual } })));

export const GET: APIRoute<InferGetStaticPropsType<typeof getStaticPaths>> = ({ props: { idioma, cual }, site }) => notaSimple(idioma, cual, site!);
