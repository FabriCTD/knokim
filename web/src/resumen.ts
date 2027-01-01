import { lanzamiento } from './lanzamiento.ts';
import { CODIGO, medidas, numero, preguntas } from './sitio.ts';
import { poner, textos, type Idioma } from './textos/index.ts';
import { ORDEN, legales } from './textos/legales.ts';

/** La portada en texto simple, para asistentes que no abren la página. Sale de los mismos textos, así no se contradicen. */
export async function resumen(idioma: Idioma, sitio: URL): Promise<Response> {
  const t = textos[idioma];
  const v = await lanzamiento();
  const abs = (x: string): string => new URL(x, sitio).href;
  const es = idioma === 'es';
  const filas = medidas(t).map(([n, s, mb]) => `| ${n} | ${poner(t.segundos, { n: numero(idioma, s, 2) })} | ${poner(t.megas, { n: numero(idioma, mb) })} |`);
  const partes = [
    `# Knokim`,
    `> ${t.preguntas[0]![1]}`,
    v ? poner(t.version, { v: v.version, mb: (v.bytes / 1048576).toFixed(0) }) : t.sin_salir,
    `## ${t.mundos_titulo}`, t.mundos_texto, t.mundos_original,
    `## ${t.mods_titulo}`, t.mods_texto,
    `## ${t.crasheo_titulo}`, t.crasheo_texto, t.mitades_texto,
    `## ${t.resto_titulo}`, t.resto.map(([que, como]) => `- **${que}** ${como}`).join('\n'),
    `## ${`${t.ocupa} ${t.ocupa_titulo}`}`, t.ocupa_texto,
    `## ${t.tabla_titulo}`,
    [`| ${t.tabla_launcher} | ${t.tabla_ventana} | ${t.tabla_memoria} |`, '| --- | --- | --- |', ...filas].join('\n'),
    t.tabla_nota,
    `## ${t.preguntas_titulo}`,
    ...preguntas(t, !!v).map(([p, r]) => `### ${p}\n\n${r}`),
    `## ${t.enlaces}`,
    [
      `- [${t.titulo_pagina}](${abs(es ? '/' : '/en/')})`,
      ...ORDEN.map((c) => `- [${legales[idioma][c].titulo}](${abs(legales[idioma][c].ruta)})`),
      `- [${t.cont_titulo}](${abs(es ? '/contacto/' : '/en/contact/')})`,
      `- [${t.ver_codigo}](${CODIGO})`,
      `- [${t.otro_idioma}](${abs(es ? '/llms.txt' : '/llms-es.txt')})`,
    ].join('\n'),
    t.legal,
  ];
  return new Response(`${partes.join('\n\n')}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
