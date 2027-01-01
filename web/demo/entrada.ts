/** La interfaz del launcher, tal cual, con un núcleo de mentira: acá no se descarga ni se abre nada. */
import { ESCENAS } from '@knokim/escenas.ts';
import contenido from './contenido.json';
import mods from './mods.json';
import { datos } from './datos.ts';

type Pedido = Record<string, unknown>;
type Llamada = (x: { event: string; id: number; payload: unknown }) => void;

const idioma = new URLSearchParams(location.search).get('i') === 'en' ? 'en' : 'es';
/** Para sacar capturas en cada tema. */
const tema = new URLSearchParams(location.search).get('tema');
const completo = new URLSearchParams(location.search).has('completo');
/** Una foto chica para cada mundo, siempre la misma. */
const chica = (semilla: string): string => `escenas/${ESCENAS[[...semilla].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % ESCENAS.length]}-chica.webp`;
const enBase64 = async (url: string): Promise<string> => btoa([...new Uint8Array(await (await fetch(url)).arrayBuffer())].map((b) => String.fromCharCode(b)).join(''));
const { perfiles, instalados, propuestas, cuenta } = datos(idioma);
for (const s of perfiles.flatMap((p) => p.servidores)) s.icono = await enBase64(chica(s.direccion)).catch(() => '');
type Cual = 'recurso' | 'shader' | 'datos';
const catalogo = { mod: mods, ...contenido };
const todo = Object.values(catalogo).flat();
const lista = (d: Pedido): typeof mods => catalogo[String(d['clase'] ?? 'mod') as keyof typeof catalogo];
const pieza = (m: (typeof mods)[number], activo: boolean): Record<string, unknown> => ({ archivo: `${m.slug}.zip`, nombre: m.title, detalle: m.description, activo, tam: 2.4e6, origen: { proyecto: m.project_id, version: m.project_id, numero: '', nombre: m.title, icono: m.icon_url }, calidades: [], calidad: null });
const puestas: Record<Cual, Record<string, unknown>[]> = { recurso: [pieza(contenido.recurso[0]!, true), pieza(contenido.recurso[1]!, false)], shader: [pieza(contenido.shader[0]!, true)], datos: [pieza(contenido.datos[0]!, true)] };
const llamadas = new Map<number, Llamada>();
const oyentes = new Map<string, number[]>();
const novedades = completo ? [] : instalados.slice(1, 4).map((m) => ({ archivo: m.archivo, proyecto: m.origen.proyecto, version: m.origen.version, de: '1.0', a: '1.1' }));
let guardados: unknown[] = [];
let cuantas = 0;
let partida = 0;

const emitir = (event: string, payload: unknown): void => oyentes.get(event)?.forEach((id) => llamadas.get(id)?.({ event, id, payload }));
const esperar = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const de = (d: Pedido): (typeof perfiles)[number] => perfiles.find((p) => p.id === (d['perfil'] ?? d['id']))!;
const suyos = (d: Pedido): typeof instalados => (de(d)?.mods ? instalados : []);

async function jugar(perfil: string): Promise<void> {
  const mia = ++partida;
  const total = 96 * 1048576;
  for (let i = 0; i <= 40; i++) {
    if (mia !== partida) return;
    emitir('avance', { etapa: i < 12 ? 'librerias' : i < 34 ? 'recursos' : 'abriendo', detalle: '', hechos: (total * i) / 40, total, esperando: false });
    await esperar(70);
  }
  if (mia === partida) emitir('juego', { estado: 'abierto', perfil });
}

let armado = 0;
async function armar(m: (typeof mods)[number], servidor: boolean): Promise<unknown> {
  const mio = ++armado;
  for (let i = 0; i <= 20; i++) {
    emitir('avance_traer', { etapa: 'mods', detalle: '', hechos: i * 4e6, total: 8e7, esperando: false });
    await esperar(70);
    if (mio !== armado) throw { codigo: 'cancelado', datos: {}, causa: '' };
  }
  const p = { ...perfiles[0]!, id: `nuevo-${perfiles.length}`, nombre: m.title, jugado: null, segundos: 0, mundos: [], servidores: servidor ? [{ nombre: m.title, direccion: `${m.slug}.example`, icono: '' }] : [], mods: 0 };
  perfiles.unshift(p);
  return { perfil: p, a_mano: [] };
}

const ordenes: Record<string, (d: Pedido) => unknown> = {
  'plugin:event|listen': (d) => {
    oyentes.set(String(d['event']), [...(oyentes.get(String(d['event'])) ?? []), Number(d['handler'])]);
    return Number(d['handler']);
  },
  ver: () => ({ perfiles, fondos: [], bloques: [], jugando: null }),
  preparar_bloques: () => [],
  cuentas: () => [cuenta],
  mirar_cuenta: () => [cuenta],
  ver_skins: () => ({ mias: [], clasicas: [] }),
  elegir_cuenta: () => [cuenta],
  entrar_cuenta: () => [cuenta],
  quitar_cuenta: () => [cuenta],
  medir_espacio: () => ({ perfiles: 3.1e9, juego: 1.4e9, java: 3.6e8, temporal: 0, libre: 2.1e11 }),
  mirar_otros: async () => (await esperar(250), propuestas),
  traer: () => [],
  catalogo: () => ({
    latest: { release: '26.4.1', snapshot: '26.4.1' },
    versions: ['26.4.1', '26.2', '1.21.11', '1.21.1', '1.20.1', '1.19.2', '1.18.2', '1.16.5', '1.12.2', '1.8.9'].map((id) => ({ id, type: 'release', releaseTime: '2026-01-01T00:00:00Z' })),
  }),
  opciones_loader: () => [{ version: '', estable: true }],
  crear_perfil: (d) => {
    const p = { ...perfiles[0]!, id: `nuevo-${perfiles.length}`, nombre: String(d['nombre']), mc: String(d['mc']), loader: String(d['loader']), jugado: null, segundos: 0, mundos: [], servidores: [], mods: 0 };
    perfiles.unshift(p);
    return p;
  },
  editar_perfil: (d) => void Object.assign(de(d), { nombre: d['nombre'], memoria_mb: d['memoriaMb'] }),
  duplicar_perfil: (d) => {
    const p = { ...structuredClone(de(d)), id: `copia-${perfiles.length}`, nombre: String(d['nombre']) };
    perfiles.push(p);
    return p;
  },
  borrar_perfil: (d) => void perfiles.splice(perfiles.indexOf(de(d)), 1),
  listar_mods: suyos,
  alternar_mod: (d) => {
    const m = instalados.find((x) => x.archivo === d['archivo'])!;
    m.activo = Boolean(d['activo']);
    return m.archivo;
  },
  quitar_mod: (d) => void instalados.splice(instalados.findIndex((x) => x.archivo === d['archivo']), 1),
  buscar_mods: (d) => {
    const busca = String(d['texto']).toLowerCase();
    const hits = lista(d).filter((m) => `${m.title} ${m.description}`.toLowerCase().includes(busca));
    return { hits: d['desde'] ? [] : hits, total_hits: hits.length };
  },
  planear_mods: async (d) => {
    await esperar(300);
    const pasos = (d['pedidos'] as { proyecto: string }[]).map(({ proyecto }) => {
      const m = mods.find((x) => x.project_id === proyecto)!;
      return { proyecto, version: proyecto, nombre: m.title, icono: m.icon_url, numero: '1.0', antes: null, tam: 1.2e6, motivo: 'pedido', por: null, dormido: false };
    });
    return { pasos, opcionales: [], choques: [], loader: null };
  },
  ver_mod: async (d) => {
    await esperar(250);
    const m = todo.find((x) => x.project_id === d['proyecto'])!;
    return {
      proyecto: { id: m.project_id, slug: m.slug, title: m.title, description: m.description, body: m.description, icon_url: m.icon_url, downloads: m.downloads, updated: '', license: null, source_url: null, issues_url: null, wiki_url: null, discord_url: null, gallery: [] },
      autores: [m.author],
      versiones: [{ id: m.project_id, version_number: '1.0', version_type: 'release', game_versions: ['1.21.1'], loaders: [], changelog: null, date_published: '2026-12-01T00:00:00Z', files: [{ primary: true, size: 1.2e6 }] }],
      dependencias: [],
    };
  },
  abrir_enlace: (d) => void open(String(d['url']), '_blank', 'noopener'),
  aplicar_plan: async (d) => {
    await esperar(700);
    if (novedades.length) return novedades.splice(0).map((n) => n.proyecto);
    const m = mods.find((x) => x.project_id === (d['versiones'] as string[])[0])!;
    instalados.unshift({ ...instalados[0]!, archivo: `${m.slug}.jar`, ficha: { ...instalados[0]!.ficha, id: m.slug, nombre: m.title, pide: [] }, origen: { proyecto: m.project_id, version: m.project_id, numero: '', fijo: false } });
    return [m.title];
  },
  novedades: async (d) => (await esperar(400), d['perfil'] === 'valle-1' ? novedades : []),
  listar_puntos: () => [],
  poner_icono: () => null,
  album: () => perfiles.flatMap((p, i) => ESCENAS.filter((_, n) => n % perfiles.length === i || !i).map((e, n) => ({ perfil: p.id, archivo: e, fecha: 1798700000 - (n * 5 + i) * 400000 }))),
  quitar_foto: () => null,
  lugares_copia: () => [{ que: 'onedrive', carpeta: 'C:\\Users\\Alex\\OneDrive' }, { que: 'disco', carpeta: 'E:\\' }],
  ver_copias: () => guardados,
  copiar_mundos: async () => {
    const mundos = perfiles.flatMap((p) => p.mundos.map((m) => ({ p, m })));
    for (const [van, { m }] of mundos.entries()) {
      emitir('avance_copia', { van, total: mundos.length, nombre: m.nombre });
      await esperar(260);
    }
    const ahora = Math.floor(Date.now() / 1000);
    const copiados = guardados.length ? 0 : mundos.length;
    if (copiados) guardados = mundos.map(({ p, m }, i) => ({ id: p.id, perfil: p.nombre, carpeta: m.carpeta, nombre: m.nombre, copias: [{ archivo: `${i}.zip`, fecha: ahora, tam: 4e7 + i * 9e6 }] }));
    return { copiados, iguales: mundos.length - copiados, fallas: [] };
  },
  traer_copia: (d) => `${String(d['mundo'])} (2)`,
  'plugin:dialog|open': () => 'E:\\Copias',
  'plugin:webview|set_webview_zoom': (d) => void (document.documentElement.style.zoom = String(d['value'])),
  memoria_de: () => ({ mb: 4096, ideal_mb: 4096, total_mb: 16384, carga: { mods: 42, mods_mb: 96, texturas_mb: 0, distancia: 12, sumada_mb: 0 } }),
  soltar: () => ({ puestos: 0, paquete: null, sin_mundo: false }),
  listar_contenido: (d) => ({ piezas: puestas[d['clase'] as Cual], falta: null }),
  instalar_contenido: async (d) => {
    await esperar(600);
    const m = lista(d).find((x) => x.project_id === d['proyecto'])!;
    const suyas = puestas[d['clase'] as Cual];
    if (d['clase'] === 'shader') for (const x of suyas) x['activo'] = false;
    suyas.unshift(pieza(m, true));
  },
  ordenar_contenido: (d) => {
    const van = d['puestas'] as string[];
    const lugar = (x: Record<string, unknown>): number => (van.indexOf(String(x['archivo'])) + 1 || Infinity);
    for (const x of puestas[d['clase'] as Cual]) x['activo'] = van.includes(String(x['archivo']));
    puestas[d['clase'] as Cual].sort((a, b) => lugar(a) - lugar(b));
  },
  quitar_contenido: (d) => void (puestas[d['clase'] as Cual] = puestas[d['clase'] as Cual].filter((x) => x['archivo'] !== d['archivo'])),
  calidad_shader: () => null,
  traer_paquete: (d) => armar(contenido.paquete.find((x) => x.project_id === d['proyecto']) ?? contenido.paquete[0]!, false),
  traer_servidor: (d) => armar(contenido.servidor.find((x) => x.project_id === d['proyecto'])!, true),
  cancelar_traer: () => void armado++,
  consultar_servidor: async (d) => {
    await esperar(500);
    const e = ({ 'mc.example.com': [7, 20, 24], 'sky.example.com': [132, 500, 88], 'play.example.com': [41, 100, 61] } as Record<string, [number, number, number]>)[String(d['direccion'])];
    if (!e) throw { codigo: 'apagado', datos: {}, causa: '' };
    return { gente: e[0], tope: e[1], version: '1.21.1', ping_ms: e[2], icono: '' };
  },
  agregar_servidor: (d) => void de(d).servidores.push({ nombre: String(d['nombre'] || d['direccion']), direccion: String(d['direccion']), icono: '' }),
  quitar_servidor: (d) => void (de(d).servidores = de(d).servidores.filter((s) => s.direccion !== d['direccion'])),
  jugar: (d) => void jugar(String(d['perfil'])),
  cancelar: () => {
    partida++;
    emitir('juego', { estado: 'fallo', perfil: perfiles[0]!.id, falla: { codigo: 'cancelado', datos: {}, causa: '' } });
  },
};

const icono = (slug: string): string => mods.find((m) => m.slug === slug)?.icon_url ?? '';
function imagen(tipo: string, [de = '', cual = '']: string[], ancho = 0): string {
  if (tipo === 'recurso') return todo.find((m) => `${m.slug}.zip` === cual)?.icon_url ?? '';
  if (tipo === 'mod') return icono(cual.replace('.jar', ''));
  if (tipo === 'foto') return `escenas/${cual}${ancho > 0 && ancho <= 320 ? '-chica' : ''}.webp`;
  if (tipo === 'mundo') return chica(cual);
  const pieza = propuestas[Number(de)]?.piezas[Number(cual)];
  return pieza?.tipo === 'mod' ? icono(mods.find((m) => m.title === pieza.nombre)?.slug ?? '') : chica(pieza?.nombre ?? '');
}

Object.assign(window, {
  __IMAGEN__: imagen,
  __TAURI_INTERNALS__: {
    metadata: { currentWindow: { label: 'principal' }, currentWebview: { label: 'principal', windowLabel: 'principal' } },
    transformCallback: (f: Llamada) => (llamadas.set(++cuantas, f), cuantas),
    unregisterCallback: (id: number) => llamadas.delete(id),
    invoke: async (orden: string, d: Pedido = {}) => ordenes[orden]?.(d) ?? null,
  },
  __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => undefined },
  __KNOKIM__: { config: { idioma, sonido: 'nada', alJugar: 'duerme', ...(tema && { tema }) }, panorama: { perfiles, fondos: [], bloques: [], jugando: null }, idioma, ram: 16, cuentas: [cuenta], demo: false, soloPortada: !completo },
});

// Hasta que alguien toca el launcher, no puede robarle el foco a la página ni hacerla bajar.
const enfocar = HTMLElement.prototype.focus;
let tocado = false;
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => (tocado = true), { capture: true, once: true });
HTMLElement.prototype.focus = function (o) {
  if (tocado) enfocar.call(this, { ...o, preventScroll: true });
};

await import('@knokim/principal.ts');
const { encima, legible, legibleEnClaro } = await import('@knokim/config.ts');
const app = document.querySelector<HTMLElement>('#app')!;

// La página y el launcher comparten el color: cambiarlo en uno cambia el otro.
addEventListener('message', (e) => {
  if (e.origin !== location.origin || typeof e.data?.color !== 'string' || !/^#[\da-f]{6}$/i.test(e.data.color)) return;
  for (const [n, v] of Object.entries({ '--acento': e.data.color, '--sobre': encima(e.data.color), '--claro': (app.dataset['tema'] === 'claro' ? legibleEnClaro : legible)(e.data.color) })) app.style.setProperty(n, v);
});
let ultimo = '';
new MutationObserver(() => {
  const color = app.style.getPropertyValue('--acento');
  if (color && color !== ultimo) parent.postMessage({ color: (ultimo = color), sobre: encima(color), claro: legible(color) }, location.origin);
}).observe(app, { attributes: true, attributeFilter: ['style'] });
parent.postMessage({ listo: true }, location.origin);
