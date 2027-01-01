import { lanzamiento } from './lanzamiento.ts';
import { CODIGO, medidas, numero, preguntas } from './sitio.ts';
import { poner, textos, type Idioma } from './textos/index.ts';
import { FECHA_GUIAS, GUIAS, INDICE, NOTAS, notas, type Bloque, type Nota } from './textos/guias.ts';
import { AYUDAS } from './textos/ayuda.ts';
import { ORDEN, legales } from './textos/legales.ts';

const fila = (c: readonly string[]): string => `| ${c.join(' | ')} |`;
function simple(b: Bloque): string {
  if (typeof b === 'string') return b;
  if ('pasos' in b) return b.pasos.map((p, i) => `${i + 1}. ${p}`).join('\n');
  if ('cabeza' in b) return [fila(b.cabeza), fila(b.cabeza.map(() => '---')), ...b.filas.map(fila)].join('\n');
  return b.map(([que, como]) => `- **${que}** ${como}`).join('\n');
}

/** El texto de una nota, con los enlaces enteros porque se lee fuera de la web. */
function partesDe(idioma: Idioma, c: Nota, sitio: URL, nivel: number): string[] {
  const g = notas[idioma][c];
  const entero = (x: string): string => x.replace(/\]\(\//g, `](${sitio.origin}/`);
  return [g.corta, ...g.partes.flatMap(([que, bloques]) => [`${'#'.repeat(nivel)} ${que}`, ...bloques.map(simple)])].map(entero);
}

/** La misma nota en Markdown, en su dirección sin la barra final y con .md. */
export async function notaSimple(idioma: Idioma, c: Nota, sitio: URL): Promise<Response> {
  const t = textos[idioma];
  const g = notas[idioma][c];
  const partes = [`# ${g.titulo}`, `> ${g.descripcion}`, ...((AYUDAS as readonly Nota[]).includes(c) && !(await lanzamiento()) ? [t.sin_salir] : []), ...partesDe(idioma, c, sitio, 2), `${new URL(g.ruta, sitio).href}\n${poner(t.legal_fecha, { f: FECHA_GUIAS })}`, t.legal];
  return new Response(`${partes.join('\n\n')}\n`, { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
}

export const enSimple = (ruta: string): string => `${ruta.replace(/\/$/, '')}.md`;

/** La portada en texto simple, para asistentes que no abren la página. Sale de los mismos textos, así no se contradicen. Con `entero` suma la ayuda y las guías. */
export async function resumen(idioma: Idioma, sitio: URL, entero = false): Promise<Response> {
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
    ...(entero ? NOTAS.flatMap((c) => [`## ${notas[idioma][c].titulo}`, ...partesDe(idioma, c, sitio, 3)]) : []),
    ...([[t.ayuda_usar, AYUDAS], [t.guias, GUIAS]] as const).flatMap(([que, lista]) => [
      `## ${que}`,
      lista.map((c) => notas[idioma][c]).map((g) => `- [${g.titulo}](${abs(enSimple(g.ruta))}): ${g.descripcion}`).join('\n'),
    ]),
    `## ${t.enlaces}`,
    [
      `- [${t.titulo_pagina}](${abs(es ? '/' : '/en/')})`,
      `- [${t.ayuda}](${abs(INDICE[idioma])})`,
      ...ORDEN.map((c) => `- [${legales[idioma][c].titulo}](${abs(legales[idioma][c].ruta)})`),
      `- [${t.cont_titulo}](${abs(es ? '/contacto/' : '/en/contact/')})`,
      ...(entero ? [] : [`- [llms-full.txt](${abs(es ? '/llms-full-es.txt' : '/llms-full.txt')})`]),
      `- [${t.ver_codigo}](${CODIGO})`,
      `- [${t.otro_idioma}](${abs(es ? '/llms.txt' : '/llms-es.txt')})`,
    ].join('\n'),
    t.legal,
  ];
  return new Response(`${partes.join('\n\n')}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
