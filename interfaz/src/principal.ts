import { listen } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { open } from '@tauri-apps/plugin-dialog';
import { DE_ASPECTO, LARGO_BOTON, aCodigo, deCodigo, esDeAspecto } from './aspecto.ts';
import { type Bloque, type Config, type Estilo, type Llave, INICIAL, colorDe, colorDeIcono, completar, encima, legible, legibleEnClaro } from './config.ts';
import { Copias } from './copias.ts';
import { avisar, esperar, llano, todos, traducir, uno } from './dom.ts';
import { bloques, hayBloques } from './bloques.ts';
import './cartelito.ts';
import { ESCENAS, escenaDe } from './escenas.ts';
import { type Avance, type Falla, type Final, type Novedad, type Panorama, type Servidor, type CuentaVista, type Espacio, type Tarjeta, explicar, imagen, pedir } from './nucleo.ts';
import { type Gustos, elegir as elegirDialogo, instalarConPlan } from './dialogo.ts';
import { type Diseno, dibujarIcono, enPng } from './icono.ts';
import { type Sigue, mostrarBusqueda, mostrarCrasheo } from './crasheo.ts';
import { PantallaAlbum } from './pantalla-album.ts';
import { type Cual, PantallaContenido } from './pantalla-contenido.ts';
import { PantallaMods } from './pantalla-mods.ts';
import { PantallaPaquetes } from './pantalla-paquetes.ts';
import { PantallaCrear, PantallaPerfil } from './pantalla-perfil.ts';
import { PantallaSkins } from './pantalla-skins.ts';
import { PantallaTraer } from './pantalla-traer.ts';
import { prepararSelector } from './selector-color.ts';
import { type EstadoVersion, SECCIONES, cabezaConfig, htmlConfig, menuConfig } from './config-vista.ts';
import { abrirAnio, olvidar } from './pantalla-anio.ts';
import { comprobar } from './servidor.ts';
import { Figura, cargar, tenir } from './figura.ts';
import { Sonido } from './sonido.ts';
import { armarTapa } from './tapa.ts';
import { type Idioma, existe, fecha, limpiar, t, usarIdioma, usarLinux } from './textos.ts';
import { type Estado, HTML, ICONOS, type Ingreso, PASOS, selectorAbierto, dibujo, dibujoPerfil, elegirFotos, filaPerfil, filasMundos, filasServidores, formularioServidor, tapaDe, urlFoto, version } from './vista.ts';

declare global {
  interface Window {
    __KNOKIM__: { config: Partial<Config> | null; panorama: Panorama | null; idioma: Idioma; ram: number; cuentas: CuentaVista[]; demo: boolean; linux?: boolean; soloPortada?: boolean };
  }
}

interface Destino {
  tipo: 'mundo' | 'servidor';
  valor: string;
  nombre: string;
}
type Pagina = 'inicio' | 'mods' | 'skins' | 'album' | 'crear' | 'perfil' | 'traer';

const SUAVE = 'cubic-bezier(.16,1,.3,1)';
const llegada = window.__KNOKIM__;
usarLinux(llegada.linux === true);
let config = completar(llegada.config);
let { perfiles, fondos, jugando } = llegada.panorama ?? { perfiles: [], fondos: [], jugando: null };
hayBloques(llegada.panorama?.bloques ?? []);

const idiomaActual = (): Idioma => (config.idioma === 'sistema' ? llegada.idioma : config.idioma);
usarIdioma(idiomaActual());

const app = uno('#app');
app.innerHTML = HTML;
traducir();
const launcher = uno('.launcher');
const guiado = uno('.guiado');
const jugar = uno('[data-jugar]');
const estado = uno('[data-estado]');
const pregunta = uno('.pregunta');
const globo = uno('.globo');
const paleta = uno('.paleta');
const pagina = uno('.pagina');
const sonido = new Sonido();
const tapa = armarTapa(uno<HTMLCanvasElement>('canvas'), false);

let perfil = 0;
let destino: Destino | undefined;
let fase: 'quieto' | 'cargando' | 'saliendo' | 'abierto' = 'quieto';
let modo: 'uso' | 'inicio' | 'ajustes' = 'uso';
let donde: Pagina = 'inicio';
let paso = 0;
let vuelta = 0;
let espera = 0;
let fotoVista = '';
let servidores: Servidor[] = [];
const estados = new Map<string, Estado>();
const vistos = new Map<string, number>();
const nuevos = new Map<string, Novedad[]>();

const quieto = (): boolean => config.movimiento === 'quieto';
const usa = (k: Llave): boolean => !config.apagados.includes(k);
const actual = (): Tarjeta | undefined => perfiles[perfil];
/** Las elegidas van siempre: desde el álbum se puede elegir una vieja, que no entra entre las últimas. */
const fotos = (): string[] => [...new Set([...fondos.map((f) => `fondo/${f}`), ...ESCENAS.map((e) => `escena/${e}`), ...config.fotos.filter((f) => perfiles.some((p) => f.startsWith(`${p.id}/`))), ...perfiles.flatMap((p) => p.fotos.slice(0, 12).map((f) => `${p.id}/${f}`)).slice(0, 36)])];
/** El perfil manda en la portada. En la configuración se ve lo de todos, que es lo que se está cambiando. */
const estiloDe = (): Estilo | undefined => (modo === 'uso' ? config.estilos[actual()?.id ?? ''] : undefined);

function lugar(e: Element): [number, number] {
  const [r, m] = [e.getBoundingClientRect(), tapa.lienzo.getBoundingClientRect()];
  return [(r.left + r.width / 2 - m.left) / m.width, (r.top + r.height / 2 - m.top) / m.height];
}

const cambiarFase = (f: typeof fase): void => {
  fase = f;
  launcher.dataset['fase'] = f;
};

let guardado = 0;
function guardar(): void {
  clearTimeout(guardado);
  guardado = window.setTimeout(() => void pedir('guardar_config', { config }).catch((e: unknown) => avisar(explicar(e))), 250);
}

/* El personaje de la portada y la luz según la hora */

let personaje: Figura | undefined;
let vestido = '';
let aLaVista = true;

/** Entra después del primer cuadro: no puede demorar el arranque. */
async function ponerPersonaje(): Promise<void> {
  const caja = uno('.personaje');
  caja.hidden = !usa('personaje');
  if (caja.hidden || !listo) {
    if (personaje) personaje.visible = false;
    return;
  }
  const cuenta = ingreso.cuentas.find((c) => c.activa);
  const [s, capa] = [cuenta?.skins.find((x) => x.state === 'ACTIVE'), cuenta?.capas.find((x) => x.state === 'ACTIVE')];
  const clave = `${s?.url ?? colorVivo} ${capa?.url ?? ''}`;
  try {
    if (!personaje) {
      personaje = new Figura(quieto);
      personaje.lienzo.ariaHidden = 'true';
      personaje.lienzo.addEventListener('click', () => personaje?.saludar());
      caja.append(personaje.lienzo);
      // En la web el launcher puede estar fuera de la pantalla: ahí no gasta.
      new IntersectionObserver(([x]) => {
        aLaVista = !!x?.isIntersecting;
        if (personaje) personaje.visible = aLaVista && donde === 'inicio';
      }).observe(caja);
    }
    personaje.visible = aLaVista && donde === 'inicio';
    personaje.posarComo(config.pose);
    if (clave === vestido) return;
    const [suya, tela] = await Promise.all([s, capa].map((x) => (x ? pedir('textura', { url: x.url }).catch(() => '') : ''))) as [string, string];
    await personaje.poner(suya ? imagen('skin', [suya]) : tenir(await cargar('skins/knokim.png'), colorVivo), !!suya && s?.variant.toUpperCase() === 'SLIM', false);
    await personaje.ponerCapa(tela && imagen('skin', [tela]));
    vestido = clave;
    caja.dataset['listo'] = '';
  } catch (e) {
    console.info('sin personaje', e);
    caja.hidden = true;
  }
}
let listo = false;
window.setTimeout(() => {
  listo = true;
  void ponerPersonaje();
}, 450);
addEventListener('pointermove', (e) => {
  if (!personaje || donde !== 'inicio') return;
  const r = personaje.lienzo.getBoundingClientRect();
  const hasta = (v: number): number => Math.max(-1, Math.min(1, v));
  personaje.mirar(hasta((e.clientX - r.left - r.width / 2) / (innerWidth * 0.45)), hasta((e.clientY - r.top - r.height * 0.25) / (innerHeight * 0.6)));
}, { passive: true });

function ponerHora(): void {
  const h = new Date().getHours();
  app.dataset['hora'] = !usa('hora') ? '' : h < 6 || h >= 21 ? 'noche' : h < 8 ? 'amanecer' : h >= 18 ? 'atardecer' : '';
}
window.setInterval(ponerHora, 300_000);

/* Color y fondo */

let colorVivo = '';

function pintarColor(color: string): void {
  colorVivo = color;
  for (const [n, v] of Object.entries({ '--acento': color, '--sobre': encima(color), '--claro': app.dataset['tema'] === 'claro' ? legibleEnClaro(color) : legible(color) })) app.style.setProperty(n, v);
}

/** Entre qué fondos se pasa al tocar la portada: los que rotan, los del mismo origen que el fijo, o los del perfil y las escenas. */
function fondosAPasar(): { lista: string[]; va: number } {
  const todas = fotos();
  const elegidas = config.fotos.filter((f) => todas.includes(f));
  if (config.fondo === 'rotan' && elegidas.length) return { lista: elegidas, va: vuelta % elegidas.length };
  if (config.fondo === 'fija' && elegidas[0]) {
    const origen = elegidas[0].slice(0, elegidas[0].indexOf('/') + 1);
    const lista = todas.filter((f) => f.startsWith(origen));
    return { lista, va: lista.indexOf(elegidas[0]) };
  }
  const p = actual();
  const lista = [...(p?.fotos ?? []).slice(0, 12).map((f) => `${p!.id}/${f}`), ...ESCENAS.map((e) => `escena/${e}`)];
  const de = p?.fotos[0] ? `${p.id}/${p.fotos[0]}` : `escena/${p ? escenaDe(p.id) : 'valle'}`;
  const vista = config.vistas[p?.id ?? ''];
  return { lista, va: lista.indexOf(vista && lista.includes(vista) ? vista : de) };
}

let tocado = 0;
let vuelve = 0;
const TARDA: Record<Config['ritmo'], number> = { lento: 2, normal: 0.95, rapido: 0.4 };

/** Pasa a otra foto y vuelve, para ver la velocidad sin cambiar la elegida. */
function mostrarRitmo(): void {
  const { lista, va } = fondosAPasar();
  if (lista.length < 2) return;
  clearTimeout(vuelve);
  const volver = (): void => void tapa.mostrar(fondoActual(), 0.5, 0.5).catch(() => undefined);
  void tapa.mostrar(urlFoto(lista[(va + 1) % lista.length]!, 1920), 0.5, 0.5).then(() => (vuelve = window.setTimeout(volver, tapa.tarda * 1000 + 500)), () => undefined);
}

/** Devuelve si hubo cambio: en ese caso el golpe lo da la foto al entrar. */
function pasarFondo(desde: [number, number]): boolean {
  const { lista, va } = fondosAPasar();
  if (lista.length < 2) return false;
  const sigue = lista[(va + 1) % lista.length]!;
  tocado = performance.now();
  if (config.fondo === 'rotan' && config.fotos.includes(sigue)) vuelta = va + 1;
  else if (config.fondo === 'fija' && config.fotos.length) config = { ...config, fotos: [sigue] };
  else config = { ...config, vistas: { ...config.vistas, [actual()?.id ?? '']: sigue } };
  guardar();
  pintarFondo(desde, usa('golpes'));
  return true;
}

function fondoActual(): string {
  const { lista, va } = fondosAPasar();
  return urlFoto(lista[va] ?? lista[0]!, 1920);
}

function pintarFondo(desde: [number, number] = [0.5, 0.5], golpe = false): void {
  const src = fondoActual();
  if (config.colorDeFoto && !estiloDe()) void colorDe(src).then((c) => config.colorDeFoto && !estiloDe() && pintarColor(c), () => undefined);
  if (src === fotoVista) return;
  fotoVista = src;
  uno('.config').style.setProperty('--foto', `url(${JSON.stringify(new URL(src, location.href).href)})`);
  // Una captura borrada o dañada no puede dejar la portada negra.
  void tapa.mostrar(src, ...desde, golpe).catch(() => tapa.mostrar(tapaDe(undefined, 1920), ...desde, golpe)).then(() => {
    const { lista, va } = fondosAPasar();
    if (usa('clic_fondo') && lista.length > 1) tapa.preparar(urlFoto(lista[(va + 1) % lista.length]!, 1920));
  });
}

setInterval(() => {
  const cada = Number(config.rota) * 1000;
  if (!cada || config.fondo !== 'rotan' || config.fotos.length < 2 || fase !== 'quieto' || document.hidden || donde !== 'inicio' || performance.now() - tocado < cada) return;
  vuelta++;
  tocado = performance.now();
  pintarFondo([Math.random(), Math.random()]);
}, 2000);
if (config.fondo === 'rotan' && config.rota === 'abrir') vuelta = Math.floor(Math.random() * 1000);

/* Portada */

function pintarTitulo(): void {
  const nombre = actual()?.nombre ?? t('sin_perfiles');
  const h = uno('[data-titulo]');
  h.setAttribute('aria-label', nombre);
  let n = 0;
  h.innerHTML = nombre.split(' ').map((p) => `<span aria-hidden="true">${[...p].map((l) => `<i style="--n:${n++}">${limpiar(l)}</i>`).join('')}</span>`).join(' ');
}

function pintarDestino(): void {
  const antes = jugar.offsetWidth;
  const texto = config.botonTexto.trim();
  uno('[data-texto]').textContent = !actual() ? t('crear_perfil') : destino ? (texto ? t('propio_en', { texto, nombre: destino.nombre }) : t('jugar_en', { nombre: destino.nombre })) : texto || t('jugar');
  const ahora = jugar.offsetWidth;
  if (!quieto() && antes && antes !== ahora) jugar.animate([{ width: `${antes}px` }, { width: `${ahora}px` }], { duration: 320, easing: SUAVE });
  for (const b of todos('[data-mundo]', launcher)) b.setAttribute('aria-pressed', String(destino?.tipo === 'mundo' && actual()?.mundos[Number(b.dataset['mundo'])]?.carpeta === destino.valor));
  for (const b of todos('[data-servidor]', launcher)) b.setAttribute('aria-pressed', String(destino?.tipo === 'servidor' && servidores[Number(b.dataset['servidor'])]?.direccion === destino.valor));
  estado.textContent = '';
}

function destinoPropio(): void {
  destino = undefined;
  const p = actual();
  if (!p) return;
  const m = p.mundos[0];
  const s = servidores[0];
  if (config.jugar === 'mundo' && m) destino = { tipo: 'mundo', valor: m.carpeta, nombre: m.nombre };
  if (config.jugar === 'servidor' && s && p.servidores.includes(s)) destino = { tipo: 'servidor', valor: s.direccion, nombre: s.nombre };
}

/** Primero los de este perfil, con el último usado arriba; después los de los demás. */
function reunirServidores(): void {
  const p = actual();
  const ultimo = p && config.ultimos[p.id];
  const propios = [...(p?.servidores ?? [])].sort((a, b) => Number(b.direccion === ultimo) - Number(a.direccion === ultimo));
  const ya = new Set(propios.map((s) => s.direccion));
  servidores = [...propios, ...perfiles.flatMap((x) => (x === p ? [] : x.servidores)).filter((s) => !ya.has(s.direccion) && ya.add(s.direccion))];
}

let repinta = 0;
function consultar(): void {
  if (!usa('ping')) return;
  for (const { direccion } of servidores.slice(0, 24)) {
    if (Date.now() - (vistos.get(direccion) ?? 0) < 60_000) continue;
    vistos.set(direccion, Date.now());
    if (!estados.has(direccion)) estados.set(direccion, 'consultando');
    pedir('consultar_servidor', { direccion })
      .then((e) => estados.set(direccion, e), () => estados.set(direccion, 'apagado'))
      .finally(() => {
        // Las respuestas llegan en tandas: se pinta una vez por tanda.
        clearTimeout(repinta);
        repinta = window.setTimeout(pintarServidores, 60);
      });
  }
}

function pintarServidores(): void {
  const filas = uno('[data-bloque=servidores] .filas');
  const primera = filas.childElementCount === 0;
  const [alto, foco] = [filas.scrollTop, document.activeElement instanceof HTMLElement ? document.activeElement.dataset['servidor'] : undefined];
  filas.innerHTML = filasServidores(servidores, estados);
  filas.classList.toggle('sin-entrada', !primera);
  filas.scrollTop = alto;
  if (foco) filas.querySelector<HTMLElement>(`[data-servidor="${foco}"]`)?.focus({ preventScroll: true });
  uno('[data-bloque=servidores] small').textContent = servidores.length ? String(servidores.length) : '';
  for (const b of todos('[data-servidor]', filas)) b.setAttribute('aria-pressed', String(destino?.tipo === 'servidor' && servidores[Number(b.dataset['servidor'])]?.direccion === destino.valor));
}

const modsDe = new Map<string, { archivo: string; nombre: string }[]>();

function pintarMods(): void {
  const caja = uno('[data-bloque=mods]');
  const filas = uno('.filas', caja);
  const p = actual();
  uno('small', caja).textContent = p?.mods ? String(p.mods) : '';
  if (!p?.mods) {
    filas.innerHTML = `<p class="vacio">${t(p?.loader === 'vanilla' ? 'vanilla_sin_mods' : 'sin_mods')}</p>${p && p.loader !== 'vanilla' ? `<button class="plano gris" data-nav="buscar-mods">${t('buscar_mods')}</button>` : ''}`;
    return;
  }
  const mods = modsDe.get(p.id) ?? [];
  const lado = config.lista === 'compacta' ? 40 : 46;
  const entran = Math.max(2, Math.floor((filas.clientWidth + 6) / lado) * Math.max(1, Math.floor((filas.clientHeight - 52) / lado)));
  const hay = nuevos.get(p.id);
  const conNovedad = new Set(hay?.map((n) => n.archivo));
  const lista = [...mods].sort((a, b) => Number(conNovedad.has(b.archivo)) - Number(conNovedad.has(a.archivo))).slice(0, mods.length > entran ? entran - 1 : entran);
  const cartel = hay === undefined ? `<button class="plano" data-nav="mods">${t('ver_mods')}</button>` : `<p>${hay.length ? t('para_actualizar', { n: hay.length }) : t('al_dia')}</p>${hay.length ? `<button class="plano" data-actualizar>${t('actualizar')}</button>` : `<button class="plano" data-nav="mods">${t('ver_mods')}</button>`}`;
  filas.innerHTML = `<div class="novedad">${cartel}</div><div class="grilla">${lista
    .map((m, i) => `<button class="mod" tabindex="${i ? -1 : 0}" style="--n:${i}" data-nombre="${limpiar(m.nombre)}" aria-label="${limpiar(m.nombre)}" data-ver-mod data-archivo="${limpiar(m.archivo)}"${conNovedad.has(m.archivo) ? ' data-nuevo' : ''}>${dibujo(imagen('mod', [p.id, m.archivo]), m.nombre)}</button>`)
    .join('')}${mods.length > lista.length ? `<button data-nav="mods" aria-label="${t('ver_mods')}" style="--n:${lista.length}">+${mods.length - lista.length}</button>` : ''}</div>`;
}

// Con Tab se entra a los íconos una sola vez y adentro se camina con las flechas.
uno('[data-bloque=mods]').addEventListener('keydown', (e) => {
  const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  const b = (e.target as Element).closest<HTMLElement>('.mod');
  if (!paso || !b) return;
  e.preventDefault();
  const otro = (paso > 0 ? b.nextElementSibling : b.previousElementSibling) as HTMLElement | null;
  if (!otro?.matches('.mod')) return;
  b.tabIndex = -1;
  otro.tabIndex = 0;
  otro.focus();
});

async function mirarMods(): Promise<void> {
  const p = actual();
  if (!p?.mods) return;
  try {
    const lista = await pedir('listar_mods', { perfil: p.id });
    modsDe.set(p.id, lista.map((m) => ({ archivo: m.archivo, nombre: m.ficha.nombre })));
    if (actual() === p) pintarMods();
    if (nuevos.has(p.id) || !usa('avisos_mods')) return;
    nuevos.set(p.id, await pedir('novedades', { perfil: p.id }));
    if (actual() === p) pintarMods();
  } catch (e) {
    // Sin internet no hay aviso de novedades, y no es un error de nadie.
    console.info('sin novedades', e);
  }
}

function pintarPerfil(): void {
  const p = actual();
  aplicarEstilo();
  app.toggleAttribute('data-sin-perfiles', !p);
  const caja = uno('.perfiles');
  todos('[data-perfil]', caja).forEach((b, k) => b.setAttribute('aria-pressed', String(k === perfil)));
  const guia = caja.querySelector<HTMLElement>('.guia');
  const fila = caja.querySelector<HTMLElement>(`[data-perfil="${perfil}"]`);
  if (guia && fila) {
    guia.style.transform = `translateY(${fila.offsetTop}px)`;
    // A mano: scrollIntoView también mueve la página cuando el launcher va adentro de la web.
    caja.scrollTop = Math.min(fila.offsetTop, Math.max(caja.scrollTop, fila.offsetTop + fila.offsetHeight - caja.clientHeight));
    // El marco toma el color del ícono: en amarillo, el yunque naranja de Forge se perdía.
    const dibujo = fila.querySelector<HTMLImageElement>('img.bloque');
    guia.style.removeProperty('--ic');
    if (dibujo) void colorDeIcono(dibujo.src).then((c) => perfiles[perfil] === p && guia.style.setProperty('--ic', c), () => undefined);
  }
  pintarTitulo();
  uno('[data-datos]').textContent = p
    ? [version(p), p.mods ? (p.mods === 1 ? t('un_mod') : t('n_mods', { n: p.mods })) : '', p.jugado ? t('jugaste', { fecha: fecha(p.jugado) }) : t('sin_estrenar')].filter(Boolean).join(', ')
    : t('sin_perfiles_t');
  reunirServidores();
  destinoPropio();
  const mundos = uno('[data-bloque=mundos]');
  uno('small', mundos).textContent = p?.mundos.length ? String(p.mundos.length) : '';
  uno('.filas', mundos).innerHTML = filasMundos(p);
  uno('.filas', mundos).scrollTop = 0;
  uno('[data-bloque=servidores] .filas').replaceChildren();
  pintarServidores();
  pintarMods();
  pintarDestino();
  consultar();
  void mirarMods();
}

function pintarPerfiles(): void {
  uno('.perfiles').innerHTML = `${perfiles.length ? '<i class="guia"></i>' : ''}${perfiles.map(filaPerfil).join('')}`;
}

/** La primera vez arma los íconos con las texturas del juego. Sin internet ni Minecraft quedan los logos. */
async function prepararBloques(): Promise<void> {
  const habia = bloques.length;
  const v = await pedir('preparar_bloques', {}).catch(() => bloques);
  if (v.length === habia) return;
  hayBloques(v);
  pintarPerfiles();
}

/** Vuelve a leer el disco sin perder dónde estaba parada la persona. */
async function recargar(id = actual()?.id): Promise<void> {
  const p = await pedir('ver', {});
  ({ perfiles, fondos, jugando } = p);
  hayBloques(p.bloques);
  perfil = Math.max(0, perfiles.findIndex((x) => x.id === id));
  pintarPerfiles();
  pintarPerfil();
  pintarFondo();
}

function elegir(i: number): void {
  if (!perfiles.length) return;
  const n = (i + perfiles.length) % perfiles.length;
  if (fase !== 'quieto') return;
  if (n !== perfil) {
    perfil = n;
    cerrarPregunta();
    pintarPerfil();
    pintarFondo(lugar(uno(`[data-perfil="${n}"]`)));
  }
  if (donde === 'mods') verClase(clase);
  else if (donde !== 'inicio') ir('inicio');
}

function apuntar(d: Destino): void {
  if (fase !== 'quieto') return;
  cerrarPregunta();
  if (destino?.tipo === d.tipo && destino.valor === d.valor) {
    destino = undefined;
  } else {
    const p = actual();
    if (d.tipo === 'servidor' && !p?.servidores.some((s) => s.direccion === d.valor)) return preguntar(d);
    destino = d;
  }
  pintarDestino();
}

const servidorEn = (i: number): Destino | undefined => {
  const s = servidores[i];
  return s && { tipo: 'servidor', valor: s.direccion, nombre: s.nombre };
};

/** Un servidor de otro perfil no lo cambia solo: se pregunta. */
function preguntar(d: Destino): void {
  const sirven = perfiles.map((p, i) => ({ p, i })).filter(({ p }) => p.servidores.some((s) => s.direccion === d.valor));
  pregunta.innerHTML = `<p>${limpiar(t('pregunta_perfil', { nombre: d.nombre }))}</p><div>${sirven.map(({ p, i }) => `<button data-entrar="${i}">${dibujoPerfil(p)}<b>${limpiar(p.nombre)}</b></button>`).join('')}<button class="plano" data-nada>${t('dejalo')}</button></div>`;
  pregunta.dataset['valor'] = d.valor;
  pregunta.dataset['nombre'] = d.nombre;
  pregunta.hidden = false;
}

function abrirFormulario(): void {
  if (fase !== 'quieto' || !actual()) return;
  pregunta.innerHTML = formularioServidor();
  pregunta.hidden = false;
  uno<HTMLInputElement>('input', pregunta).focus();
}

pregunta.addEventListener('submit', (e) => {
  e.preventDefault();
  const p = actual();
  if (!p) return;
  const campos = new FormData(e.target as HTMLFormElement);
  pedir('agregar_servidor', { perfil: p.id, nombre: String(campos.get('nombre')), direccion: String(campos.get('direccion')) }).then(
    async () => {
      cerrarPregunta();
      await recargar();
    },
    (x: unknown) => {
      uno('.error', pregunta).textContent = explicar(x);
      uno<HTMLInputElement>('input', pregunta).focus();
    },
  );
});

function cerrarPregunta(): void {
  pregunta.hidden = true;
}

async function actualizarMods(): Promise<void> {
  const p = actual();
  const lista = p && nuevos.get(p.id);
  if (!p || !lista?.length) return;
  const b = uno<HTMLButtonElement>('[data-actualizar]', launcher);
  esperar(b, t('mirando'));
  try {
    // Todos juntos: uno nuevo puede necesitar que otro también suba.
    const n = await instalarConPlan(p.id, lista.map((x) => ({ proyecto: x.proyecto, version: x.version })), { ...gustos(), opcionales: false });
    if (n === null) return pintarMods();
    avisar(t('puestos', { n }));
    nuevos.delete(p.id);
    await recargar();
  } catch (e) {
    avisar(explicar(e));
    pintarMods();
  }
}

/* Pantallas */

const gustos = (): Gustos => ({ solas: config.dependencias === 'solas', opcionales: usa('opcionales'), loader: (id) => perfiles.find((p) => p.id === id)?.loader ?? 'vanilla' });
let clase: 'mod' | Cual = 'mod';
const pantallaMods = new PantallaMods(pagina, (p) => nuevos.get(p), async () => {
  const p = actual();
  if (p) nuevos.delete(p.id);
  await recargar();
}, gustos);
const pantallaContenido = new PantallaContenido(pagina, async () => {
  const p = actual();
  if (p) nuevos.delete(p.id);
  await recargar();
}, gustos);
const pantallaCrear = new PantallaCrear(pagina, async (id) => {
  await recargar(id);
  ir('inicio');
});
const pantallaPaquetes = new PantallaPaquetes(pagina, async (id) => {
  await recargar(id);
  ir('inicio');
}, () => actual()?.id ?? '');
const pantallaPerfil = new PantallaPerfil(pagina, (id) => recargar(id), () => ir('inicio'), () => config.memoria, {
  ver: (id) => config.estilos[id],
  todos: () => ({ color: config.color, tema: config.tema, tono: config.tono }),
  poner: (id, e) => {
    const { [id]: _, ...otros } = config.estilos;
    cambiar({ estilos: e ? { ...otros, [id]: e } : otros });
  },
});

const pantallaTraer = new PantallaTraer(
  pagina,
  async (id) => {
    await recargar(id);
    if (id) ir('inicio');
  },
  () => ir('crear'),
);

const pantallaSkins = new PantallaSkins(pagina, () => ingreso.cuentas.find((c) => c.activa), (cuentas) => (ingreso = { ...ingreso, cuentas }), quieto);

const pantallaAlbum = new PantallaAlbum(pagina, () => perfiles, (f) => cambiar({ fotos: [f], fondo: 'fija' }), (f) => {
  const quedan = config.fotos.filter((x) => x !== f);
  cambiar({ fotos: quedan, fondo: quedan.length ? config.fondo : 'perfil', vistas: Object.fromEntries(Object.entries(config.vistas).filter(([, x]) => x !== f)) });
  void recargar();
});

function verClase(c: typeof clase): void {
  const p = actual();
  clase = c;
  if (!p) ir('crear');
  else if (c === 'mod') void pantallaMods.abrir(p, 'instalados');
  else void pantallaContenido.abrir(p, c);
}

pagina.addEventListener('click', (e) => {
  const d = (e.target as Element).closest<HTMLElement>('[data-clase], [data-origen]')?.dataset;
  if (d?.['clase']) verClase(d['clase'] as typeof clase);
  else if (d?.['origen'] === 'paquete' || d?.['origen'] === 'servidor') pantallaPaquetes.abrir(d['origen']);
  else if (d?.['origen']) ir(d['origen'] === 'otro' ? 'traer' : 'crear');
});

function ir(a: Pagina | 'buscar-mods', archivo?: string): void {
  if (fase !== 'quieto') return;
  cerrarGlobo();
  cerrarPregunta();
  const p = actual();
  const va: Pagina = a === 'buscar-mods' ? 'mods' : a;
  if (llegada.soloPortada && va !== 'inicio') return avisar(t('solo_portada'));
  if (!p && (va === 'mods' || va === 'perfil')) return ir('crear');
  donde = va;
  clase = 'mod';
  pagina.hidden = va === 'inicio';
  app.toggleAttribute('data-pagina', va !== 'inicio');
  void ponerPersonaje();
  uno('.frente').toggleAttribute('inert', va !== 'inicio');
  uno('.abajo').toggleAttribute('inert', va !== 'inicio');
  for (const b of todos('aside [data-nav]')) {
    if (b.dataset['nav'] === va) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  if (va === 'inicio') pagina.replaceChildren();
  else if (va === 'mods') void pantallaMods.abrir(p!, a === 'buscar-mods' ? 'modrinth' : 'instalados', archivo);
  else if (va === 'skins') void pantallaSkins.abrir();
  else if (va === 'album') void pantallaAlbum.abrir();
  else if (va === 'crear') void pantallaCrear.abrir();
  else if (va === 'traer') void pantallaTraer.abrir(!perfiles.length);
  else pantallaPerfil.abrir(p!);
  // La entrada se repite aunque la pantalla ya estuviera abierta con otro contenido.
  pagina.style.animation = 'none';
  void pagina.offsetWidth;
  pagina.style.animation = '';
}

/* Jugar */

/** Cambia con cada comprobación: la respuesta de una que se canceló no abre nada. */
let comprobando = 0;
let comprobaciones = 0;

/** Antes de abrir, mira si el servidor va a dejar entrar. `soloSiFalta` es después de un rechazo: pregunta, pero no abre solo. */
async function pasarPorServidor(p: Tarjeta, d: Destino, soloSiFalta = false): Promise<void> {
  const mia = (comprobando = ++comprobaciones);
  const clave = `${p.id} ${d.valor}`;
  estado.textContent = t('comprobando');
  try {
    const r = await comprobar({
      p, perfiles, soloSiFalta,
      direccion: d.valor,
      nombre: d.nombre,
      dejados: config.dejados[clave] ?? [],
      sigue: () => comprobando === mia,
      preparando: () => (estado.textContent = t('preparando_servidor')),
    });
    if (comprobando !== mia) return;
    comprobando = 0;
    soltar();
    if (r.que === 'otro' || r.que === 'crear') {
      const id = r.que === 'otro' ? r.perfil : (await pedir('crear_perfil', { nombre: version({ mc: r.otra.mc, loader: r.otra.crear }), mc: r.otra.mc, loader: r.otra.crear, loaderVersion: '' })).id;
      if (!perfiles.find((x) => x.id === id)?.servidores.some((s) => s.direccion === d.valor)) await pedir('agregar_servidor', { perfil: id, nombre: d.nombre, direccion: d.valor });
      await recargar(id);
    } else {
      config.dejados = { ...config.dejados, [clave]: r.dejar };
      if (r.que === 'cambio') nuevos.delete(p.id);
      await recargar(p.id);
    }
    destino = d;
    pintarDestino();
    if (r.que === 'entrar' || r.que === 'cambio') lanzar(p.id, d);
    else if (r.que !== 'nada') arrancar();
  } catch (e) {
    if (comprobando !== mia && comprobando) return;
    comprobando = 0;
    soltar();
    estado.textContent = explicar(e);
  }
}

function ponerACargar(): void {
  // El ancho queda fijo para que el texto de la carga no mueva el botón.
  jugar.style.width = `${jugar.offsetWidth}px`;
  estado.textContent = '';
  cambiarFase('cargando');
  uno('[data-texto]').textContent = t('cancelar');
  tapa.cargarA(0);
}

function lanzar(id: string, d: Destino | undefined, prueba = false): void {
  ponerACargar();
  if (!prueba && d?.tipo === 'servidor') {
    config.ultimos = { ...config.ultimos, [id]: d.valor };
    guardar();
  }
  olvidar();
  pedir('jugar', { perfil: id, tipo: prueba ? 'prueba' : (d?.tipo ?? 'menu'), valor: prueba ? '' : (d?.valor ?? '') }).catch((e: unknown) => {
    soltar();
    estado.textContent = explicar(e);
  });
}

function arrancar(prueba = false): void {
  if (modo !== 'uso') return;
  if (fase === 'cargando') {
    estado.textContent = '';
    if (comprobando) {
      comprobando = 0;
      return soltar();
    }
    void pedir('cancelar', {});
    return;
  }
  const p = actual();
  if (fase !== 'quieto') return;
  if (!p) return ir('crear');
  if (donde !== 'inicio') ir('inicio');
  cerrarPregunta();
  cerrarGlobo();
  const [x, y] = lugar(jugar);
  tapa.golpear(x, y);
  setTimeout(() => tapa.golpear(x, y), 130);
  if (config.movimiento === 'epico' && usa('temblor')) {
    launcher.animate([{ transform: 'none' }, { transform: 'translate(-3px,2px)' }, { transform: 'translate(2px,-1px)' }, { transform: 'none' }, { transform: 'translate(3px,1px)' }, { transform: 'none' }], { duration: 260 });
  }
  if (prueba || destino?.tipo !== 'servidor' || !usa('revisar_servidor')) return lanzar(p.id, destino, prueba);
  ponerACargar();
  void pasarPorServidor(p, destino);
}

function mostrarAvance(a: Avance): void {
  if (fase !== 'cargando') return;
  const v = a.etapa === 'abriendo' ? 1 : a.total ? Math.min(1, a.hechos / a.total) : 0;
  jugar.style.setProperty('--avance', v.toFixed(4));
  tapa.cargarA(v);
  const clave = `etapa_${a.etapa}`;
  const base = existe(clave) ? t(clave, { detalle: a.detalle }) : '';
  const mb = (n: number): number => Math.round(n / 1048576);
  const texto = a.esperando ? t('esperando') : mb(a.total) > 1 ? `${base}, ${t('mb', { h: mb(a.hechos), t: mb(a.total) })}` : base;
  if (estado.textContent !== texto) estado.textContent = texto;
  const iconos = todos('.grilla > *', launcher);
  iconos.forEach((e, i) => e.classList.toggle('listo', i < v * iconos.length));
}

function soltar(): void {
  jugar.style.width = '';
  jugar.style.setProperty('--avance', '0');
  todos('.listo', launcher).forEach((e) => e.classList.remove('listo'));
  tapa.cargarA(undefined);
  cambiarFase('quieto');
  pintarDestino();
}

/** El fondo es una mezcla de colores en oklab: se pinta un punto y se lee. */
function enRgb(color: string): [number, number, number] {
  const g = new OffscreenCanvas(1, 1).getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 1, 1);
  const [r, v, a] = g.getImageData(0, 0, 1, 1).data as unknown as [number, number, number];
  return [r / 255, v / 255, a / 255];
}

function salir(alInstante = false): void {
  uno('[data-final]').textContent = t(({ duerme: 'abierto_duerme', cierra: 'abierto_cierra', queda: 'abierto_queda' } as const)[config.alJugar]);
  const antes = tapa.lienzo.getBoundingClientRect();
  cambiarFase('saliendo');
  tapa.salir(antes, enRgb(getComputedStyle(launcher).backgroundColor));
  espera = window.setTimeout(
    () => {
      cambiarFase('abierto');
      uno('.final').removeAttribute('inert');
      uno('[data-volver]').focus({ preventScroll: true });
    },
    quieto() || alInstante ? 0 : 870,
  );
}

function volver(): void {
  if (fase !== 'saliendo' && fase !== 'abierto') return;
  clearTimeout(espera);
  uno('.final').setAttribute('inert', '');
  soltar();
  tapa.volver();
  jugar.focus({ preventScroll: true });
}

async function termino(f: Final): Promise<void> {
  volver();
  if (fase === 'cargando') soltar();
  await recargar(f.perfil);
  void copias.alCerrar(f.perfil);
  if (f.estado === 'fallo' && f.falla && f.falla.codigo !== 'cancelado') estado.textContent = explicar(f.falla);
  if (f.estado === 'fallo' && f.tipo === 'prueba') await pedir('dejar_de_buscar', { perfil: f.perfil }).catch(() => undefined);
  const nombre = f.tipo === 'mundo' ? actual()?.mundos.find((m) => m.carpeta === f.valor)?.nombre : servidores.find((s) => s.direccion === f.valor)?.nombre;
  if (nombre && f.valor && (f.tipo === 'mundo' || f.tipo === 'servidor')) {
    destino = { tipo: f.tipo, valor: f.valor, nombre };
    pintarDestino();
  }
  ultimoCierre = f.diagnostico || f.busqueda ? f : undefined;
  await contarCierre();
  const p = actual();
  if (!f.rechazo || ultimoCierre || f.fallo || !p || p.id !== f.perfil || fase !== 'quieto' || !usa('revisar_servidor')) return;
  const s = servidores.find((x) => x.direccion === f.rechazo);
  ponerACargar();
  await pasarPorServidor(p, { tipo: 'servidor', valor: f.rechazo, nombre: s?.nombre ?? f.rechazo }, true);
}

let ultimoCierre: Final | undefined;

async function contarCierre(): Promise<void> {
  const [f, p] = [ultimoCierre, actual()];
  if (!f || !p || p.id !== f.perfil || document.querySelector('dialog[open]')) return;
  let sigue: Sigue = 'nada';
  try {
    if (f.busqueda) {
      // Cada tanda se responde una sola vez.
      ultimoCierre = undefined;
      sigue = await mostrarBusqueda(p, !!f.fallo);
    } else if (f.diagnostico) sigue = await mostrarCrasheo(p, f.diagnostico);
  } catch (e) {
    avisar(explicar(e));
  }
  nuevos.delete(p.id);
  await recargar(p.id);
  if (sigue === 'nada') {
    if (ultimoCierre?.diagnostico) estado.innerHTML = `${t('se_cerro_mal')}. <button class="plano" data-que-paso>${t('que_paso')}</button>`;
    return;
  }
  ultimoCierre = undefined;
  if (sigue !== 'arreglado') arrancar(sigue === 'prueba');
}

void listen<Avance>('avance', (e) => mostrarAvance(e.payload));
void listen<Avance>('avance_traer', (e) => comprobando && e.payload.total && mostrarAvance(e.payload));
void listen<Final>('juego', (e) => {
  if (e.payload.estado === 'abierto') return salir();
  void pedir('como_termino', {});
  void termino(e.payload);
});

/* Configuración */

const colorIcono = (): string => config.colorIcono ?? config.color;
let relojIcono = 0;

function pintarLogo(): void {
  const svg = dibujarIcono(config.icono, legible(colorIcono()));
  for (const l of todos('.logo')) if (l.dataset['es'] !== svg) l.innerHTML = l.dataset['es'] = svg;
}

/** El logo de la ventana cambia en el momento. El de Windows, cuando se deja de elegir. */
function pintarIcono(): void {
  pintarLogo();
  // El 2 cambia cuando se redibujan, así quien ya tenía uno recibe el nuevo.
  const clave = `${config.icono}2${colorIcono()}`;
  clearTimeout(relojIcono);
  if (clave === config.iconoPuesto) return;
  relojIcono = window.setTimeout(async () => {
    try {
      await pedir('poner_icono', { pngs: clave === INICIAL.iconoPuesto ? [] : await enPng(config.icono, colorIcono()) });
      config.iconoPuesto = clave;
      guardar();
    } catch (e) {
      avisar(explicar(e));
    }
  }, 600);
}

const claroEnWindows = matchMedia('(prefers-color-scheme: light)');
claroEnWindows.addEventListener('change', () => (estiloDe() ?? config).tema === 'sistema' && aplicar());

function aplicarEstilo(): void {
  const suyo = estiloDe();
  const e = suyo ?? config;
  const tema = e.tema === 'sistema' ? (claroEnWindows.matches ? 'claro' : 'oscuro') : e.tema;
  app.dataset['tema'] = tema;
  app.dataset['tono'] = e.tono;
  document.documentElement.style.colorScheme = tema === 'claro' ? 'light' : 'dark';
  // Con el color de la foto espera a la foto: poner antes el otro haría un destello.
  pintarColor(!suyo && config.colorDeFoto && colorVivo ? colorVivo : e.color);
  void ponerPersonaje();
}

function aplicarFoto(): void {
  const { oscuro, borroso } = config;
  app.style.setProperty('--sombra', String(0.7 + 0.3 * Math.min(1, oscuro / INICIAL.oscuro)));
  app.style.setProperty('--tapa', String((Math.max(0, oscuro - INICIAL.oscuro) / (100 - INICIAL.oscuro)) * 0.6));
  app.style.setProperty('--borroso', `${borroso}px`);
  app.toggleAttribute('data-borrosa', borroso > 0);
}

const ZOOM = { chica: 0.9, normal: 1, grande: 1.12, enorme: 1.25 } as const;
let zoom = 1;
function aplicarTamano(): void {
  const z = ZOOM[config.tamLetra];
  if (z === zoom) return;
  zoom = z;
  void getCurrentWebview().setZoom(z).catch((e: unknown) => console.error(e));
}

function aplicar(): void {
  aplicarEstilo();
  aplicarFoto();
  aplicarTamano();
  ponerHora();
  pintarIcono();
  Object.assign(app.dataset, { letra: config.letra, boton: config.botonForma, botonTam: config.botonTam, lado: config.lado, tamano: config.tamano, menu: config.menu, lista: config.lista, mov: config.movimiento });
  tapa.quieto = quieto();
  app.dataset['esquinas'] = config.esquinas;
  app.dataset['apagados'] = config.apagados.join(' ');
  tapa.tarda = TARDA[config.ritmo];
  tapa.relieve = config.movimiento === 'epico' && usa('relieve') ? 1 : 0;
  Object.assign(sonido, { tecla: config.teclado, volumen: config.volumen, donde: config.sonido });
  const abajo = uno('.abajo');
  const cajas = todos('.bloque', abajo);
  const antes = new Map(cajas.map((c) => [c, c.getBoundingClientRect().left]));
  for (const b of config.orden) {
    const c = uno(`[data-bloque=${b}]`);
    c.hidden = config.ocultos.includes(b);
    if (abajo.lastElementChild !== c) abajo.append(c);
  }
  app.toggleAttribute('data-vacia', config.ocultos.length === config.orden.length);
  const escala = launcher.getBoundingClientRect().width / launcher.offsetWidth;
  for (const c of cajas) {
    const mueve = (antes.get(c)! - c.getBoundingClientRect().left) / escala;
    if (mueve && !c.hidden && !quieto()) c.animate([{ transform: `translateX(${mueve}px)` }, { transform: 'none' }], { duration: 480, easing: SUAVE });
  }
  tapa.medir();
  pintarFondo();
}

function cambiar(c: Partial<Config>): void {
  config = { ...config, ...c };
  aplicar();
  guardar();
}

function pintarPaso(entra = true): void {
  if (modo === 'ajustes') return pintarConfig(entra);
  const lista = pasos();
  const p = lista[paso]!;
  const caja = uno('.guiado .paso');
  const alto = caja.scrollTop;
  caja.innerHTML = `<h2>${t(p.titulo)}</h2><p>${t(p.texto)}</p>${p.html(config, fotos(), ingreso)}`;
  caja.classList.toggle('entra', entra);
  caja.scrollTop = entra ? 0 : alto;
  const tope = faltaCuenta() ? lista.findIndex((x) => x.nombre === 'tu_cuenta') : lista.length;
  uno('.pestanas').hidden = lista.length === 1;
  uno('.pestanas').innerHTML = lista.map((x, i) => `<button role="tab" data-paso="${i}" aria-selected="${i === paso}"${i > tope ? ' disabled' : ''}>${t(x.nombre)}</button>`).join('');
  const ultimo = paso === lista.length - 1;
  uno('[data-atras]').textContent = t(paso ? 'atras' : 'saltear');
  uno('[data-atras]').hidden = !paso && faltaCuenta();
  uno<HTMLButtonElement>('.guiado [data-seguir]').disabled = paso >= tope;
  uno('.guiado [data-seguir]').hidden = soloCuenta;
  uno('.guiado [data-seguir]').textContent = t(ultimo ? 'entrar' : 'seguir');
  conectarSelector(caja);
}

/* Configuración: una pantalla propia, distinta del primer uso */

const configurador = uno('.config');
let ingreso: Ingreso = { cuentas: llegada.cuentas, entrando: false, falla: '', prueba: llegada.demo };
let intento = 0;
/** Quien ya configuró todo y se quedó sin cuenta ve solamente ese paso. */
let soloCuenta = false;

const faltaCuenta = (): boolean => !ingreso.cuentas.length && !llegada.demo;
const pasos = (): typeof PASOS => (soloCuenta ? PASOS.filter((p) => p.nombre === 'tu_cuenta') : PASOS);
let espacio: Espacio | undefined;
let estadoVersion: EstadoVersion = { nueva: null, paso: 'quieto', falla: '' };

function conectarSelector(caja: HTMLElement): void {
  const s = caja.querySelector<HTMLElement>('.selector');
  if (!s) return;
  const deIcono = !!caja.querySelector('.iconos');
  prepararSelector(
    s,
    (c) => {
      // Arrastrando no hay transición ni guardado: medio segundo por cada paso trababa toda la ventana.
      app.toggleAttribute('data-eligiendo', true);
      if (!deIcono) pintarColor(c);
      else caja.querySelectorAll<HTMLElement>('[data-icono]').forEach((b) => (b.querySelector('svg')!.outerHTML = dibujarIcono(b.dataset['icono'] as Diseno, c)));
      const b = caja.querySelector<HTMLElement>('[data-otro-color]');
      b?.style.setProperty('--h', c);
      b?.style.setProperty('color', encima(c));
    },
    (c) => {
      app.toggleAttribute('data-eligiendo', false);
      config = { ...config, ...(deIcono ? { colorIcono: c } : { color: c, colorDeFoto: false }) };
      pintarIcono();
      guardar();
      caja.querySelectorAll('[data-color], [data-color-icono]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      caja.querySelector('[data-otro-color]')?.setAttribute('aria-pressed', 'true');
    },
  );
}

/** Knokim en chico, adentro de la ventana, para ver cada cambio en el momento. */
function medirMira(): void {
  const hueco = configurador.querySelector<HTMLElement>('.config-mira');
  const entra = modo === 'ajustes' && !!hueco?.offsetParent;
  app.toggleAttribute('data-mira', entra);
  if (!entra) return;
  let [x, y] = [0, 0];
  // Con getBoundingClientRect mediría a mitad de la animación de entrada.
  for (let e: HTMLElement | null = hueco; e && e !== app; e = e.offsetParent as HTMLElement | null) [x, y] = [x + e.offsetLeft, y + e.offsetTop];
  app.style.setProperty('--mira', `translate(${x}px,${y}px) scale(${hueco!.offsetWidth / app.clientWidth})`);
}
addEventListener('resize', medirMira);

/** La de antes de restablecer, mientras siga abierta la ventana. */
let anterior: Config | undefined;

async function restablecer(que: 'aspecto' | 'todo'): Promise<void> {
  const si = await elegirDialogo(t(que === 'todo' ? 'rest_todo_seguro' : 'rest_aspecto_seguro'), `${t(que === 'todo' ? 'rest_todo_d' : 'rest_aspecto_d')} ${t('rest_no_toca')}`, [['si', t('restablecer')]]);
  if (si !== 'si' || modo !== 'ajustes') return;
  const de = structuredClone(INICIAL);
  const antes = config;
  vuelta = 0;
  selectorAbierto.si = false;
  // El idioma se queda: quien restablece tiene que poder seguir leyendo.
  if (que === 'todo') cambiar({ ...de, idioma: config.idioma, ultimos: config.ultimos, dejados: config.dejados, iconoPuesto: config.iconoPuesto });
  else cambiar({ ...Object.fromEntries(DE_ASPECTO.map((k) => [k, de[k]])), apagados: config.apagados.filter((k) => !esDeAspecto(k)) });
  anterior = antes;
  pintarPerfil();
  pintarConfig(false);
  configurador.querySelector<HTMLElement>('[data-deshacer-config]')?.focus();
}

function deshacerConfig(): void {
  if (!anterior) return;
  cambiar({ ...anterior, iconoPuesto: config.iconoPuesto });
  anterior = undefined;
  pintarPerfil();
  pintarConfig(false);
}

function pintarConfig(entra = true): void {
  const s = SECCIONES[paso]!;
  const caja = uno('.config-cuerpo');
  const alto = caja.scrollTop;
  const foco = document.activeElement instanceof HTMLElement && caja.contains(document.activeElement) ? document.activeElement.dataset : undefined;
  caja.innerHTML = htmlConfig(paso, { config, fotos: fotos(), ingreso, espacio, ram: llegada.ram, version: estadoVersion, copias: () => copias.html(), deshacer: !!anterior });
  // Cambiar una opción repinta la sección: quien usa teclado sigue parado en el mismo lugar.
  if (foco) [...caja.querySelectorAll<HTMLElement>('button, input')].find((b) => JSON.stringify({ ...b.dataset }) === JSON.stringify({ ...foco }))?.focus({ preventScroll: true });
  caja.classList.toggle('entra', entra);
  caja.scrollTop = entra ? 0 : alto;
  if (entra) uno('.config-cabeza').innerHTML = cabezaConfig(paso);
  medirMira();
  uno('nav', configurador).innerHTML = menuConfig(paso);
  conectarSelector(caja);
  if (!entra) return;
  uno('.config [aria-current]').scrollIntoView({ block: 'nearest' });
  if (s.id === 'cuentas') void traerCuentas(pedir('cuentas', {}));
  if (s.id === 'espacio') void medirEspacio();
  if (s.id === 'copias') void copias.entrar();
}

const copias = new Copias(
  () => config.copias,
  (c) => {
    config = { ...config, copias: { ...config.copias, ...c } };
    guardar();
  },
  () => perfiles,
  actual,
  () => recargar(),
  () => modo === 'ajustes' && SECCIONES[paso]?.id === 'copias' && pintarConfig(false),
);

/** Queda el de antes para deshacer. Devuelve si el código servía. */
function ponerAspecto(codigo: string): boolean {
  const a = deCodigo(codigo, config);
  if (!a) return false;
  const antes = config;
  vuelta = 0;
  cambiar(a);
  anterior = antes;
  pintarPerfil();
  pintarConfig(false);
  return true;
}

async function traerCuentas(p: Promise<CuentaVista[]>): Promise<void> {
  const mio = ++intento;
  try {
    ingreso = { ...ingreso, cuentas: await p, entrando: false, falla: '' };
  } catch (e) {
    // Si volvió a abrir el navegador, el intento anterior vence solo y ya no importa.
    if (mio !== intento) return;
    const f = e as Partial<Falla>;
    ingreso = { ...ingreso, entrando: false, falla: f.codigo === 'cancelado' ? '' : explicar(e) };
  }
  if (modo === 'uso') return;
  if (soloCuenta ? !faltaCuenta() : modo === 'ajustes' && faltaCuenta()) cerrarConfig();
  else pintarPaso(false);
}

function tocarCuentas(d: DOMStringMap): boolean {
  if ('entrarCuenta' in d) {
    ingreso = { ...ingreso, entrando: true, falla: '' };
    const vuelta = {
      idioma: idiomaActual(), foto: ESCENAS[Math.floor(Math.random() * ESCENAS.length)]!, acento: colorVivo, sobre: encima(colorVivo),
      titulo: t('vuelta_si'), texto: t('vuelta_si_d'), titulo_no: t('vuelta_no'), texto_no: t('vuelta_no_d'), boton: t('vuelta_abrir'),
    };
    void traerCuentas(pedir('entrar_cuenta', { vuelta }));
    pintarPaso(false);
  } else if (d['usarCuenta']) void traerCuentas(pedir('elegir_cuenta', { uuid: d['usarCuenta'] }));
  else if (d['quitarCuenta']) void traerCuentas(pedir('quitar_cuenta', { uuid: d['quitarCuenta'] }));
  else return false;
  return true;
}

guiado.addEventListener('click', (e) => {
  const d = (e.target as Element).closest<HTMLElement>('button')?.dataset;
  if (d) tocarCuentas(d);
});

const botonNueva = uno<HTMLButtonElement>('[data-nueva]');
const irAVersion = (): void => abrirConfig('ajustes', SECCIONES.findIndex((s) => s.id === 'acerca'));

function ponerVersion(x: Partial<EstadoVersion>): void {
  estadoVersion = { ...estadoVersion, ...x };
  botonNueva.hidden = !estadoVersion.nueva;
  if (estadoVersion.nueva) botonNueva.textContent = t('hay_version', { v: estadoVersion.nueva.version });
  if (modo === 'ajustes' && SECCIONES[paso]?.id === 'acerca') pintarConfig(false);
}

/** `callada`: la búsqueda al abrir no molesta si no hay internet. */
async function buscarVersion(callada: boolean): Promise<void> {
  ponerVersion({ paso: 'buscando', falla: '' });
  try {
    const nueva = await pedir('buscar_version', {});
    ponerVersion({ nueva, paso: callada ? 'quieto' : 'al_dia' });
  } catch (e) {
    ponerVersion({ paso: 'quieto', falla: callada ? '' : explicar(e) });
  }
}

async function actualizarKnokim(): Promise<void> {
  ponerVersion({ paso: 'bajando', falla: '' });
  try {
    await pedir('actualizar', {});
  } catch (e) {
    ponerVersion({ paso: 'quieto', falla: explicar(e) });
  }
}

botonNueva.addEventListener('click', irAVersion);
void listen<number>('actualizando', (e) => {
  if (estadoVersion.paso === 'bajando') configurador.querySelector<HTMLElement>('[data-actualizar]')?.style.setProperty('--avance', e.payload.toFixed(4));
});

async function medirEspacio(): Promise<void> {
  try {
    espacio = await pedir('medir_espacio', {});
    if (modo === 'ajustes') pintarConfig(false);
  } catch (e) {
    avisar(explicar(e));
  }
}

function carta(f: HTMLFormElement): { asunto: string; cuerpo: string } {
  const d = new FormData(f);
  return { asunto: `Knokim ${__VERSION__}, ${String(d.get('motivo')).toLowerCase()}`, cuerpo: String(d.get('mensaje')).trim() };
}

configurador.addEventListener('submit', (e) => {
  const f = e.target as HTMLFormElement;
  if ('ponerAspecto' in f.dataset) {
    e.preventDefault();
    if (!ponerAspecto(String(new FormData(f).get('codigo')))) avisar(t('codigo_mal'));
    return;
  }
  if ('guardarAspecto' in f.dataset) {
    e.preventDefault();
    const nombre = String(new FormData(f).get('nombre')).trim();
    if (nombre) cambiar({ guardados: [...config.guardados.filter((g) => g.nombre !== nombre), { nombre, codigo: aCodigo(config) }].slice(-30) });
    return pintarConfig(false);
  }
  if (!f.matches('.contacto')) return;
  e.preventDefault();
  const { asunto, cuerpo } = carta(f);
  void pedir('abrir_enlace', { url: `mailto:${f.dataset['correo']}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo.replace(/\r?\n/g, '\r\n'))}` }).catch((x: unknown) => avisar(explicar(x)));
});

configurador.addEventListener('click', (e) => {
  if (e.target === configurador) return cerrarConfig();
  const d = (e.target as Element).closest<HTMLElement>('button')?.dataset;
  if (!d || tocarCuentas(d)) return;
  if (SECCIONES[paso]?.id === 'copias' && copias.tocar(d)) return;
  if ('copiarAspecto' in d) return void navigator.clipboard.writeText(aCodigo(config)).then(() => avisar(t('codigo_copiado')), () => avisar(t('no_copio')));
  if (d['usarAspecto']) return void ponerAspecto(config.guardados[Number(d['usarAspecto'])]!.codigo);
  if (d['quitarAspecto']) {
    cambiar({ guardados: config.guardados.filter((_, i) => i !== Number(d['quitarAspecto'])) });
    return pintarConfig(false);
  }
  if ('memoriaGeneral' in d) {
    cambiar({ memoria: config.memoria === null ? 4 : null });
    pintarConfig(false);
  } else if ('cerrarConfig' in d) cerrarConfig();
  else if (d['restablecer']) void restablecer(d['restablecer'] as 'aspecto' | 'todo');
  else if ('deshacerConfig' in d) deshacerConfig();
  else if ('buscarVersion' in d) void buscarVersion(false);
  else if ('actualizar' in d) void actualizarKnokim();
  else if ('copiarCarta' in d) {
    const f = uno<HTMLFormElement>('.contacto', configurador);
    const { asunto, cuerpo } = carta(f);
    void navigator.clipboard.writeText(`${f.dataset['correo']}\n${asunto}\n\n${cuerpo}`).then(() => avisar(t('cont_copiado')));
  } else if (d['web']) void pedir('abrir_enlace', { url: d['web'] }).catch((x: unknown) => avisar(explicar(x)));
  else if ('abrirDatos' in d) void pedir('abrir_datos', {}).catch((x: unknown) => avisar(explicar(x)));
  else if ('limpiarTemporal' in d) void pedir('limpiar_temporal', {}).then(medirEspacio, (x: unknown) => avisar(explicar(x)));
});

configurador.addEventListener('input', (e) => {
  const c = e.target as HTMLInputElement;
  const clave = c.dataset['campo'];
  if (clave === 'javaExtra') config = { ...config, javaExtra: c.value };
  else if (clave === 'memoria') {
    config = { ...config, memoria: Number(c.value) };
    uno('output', c.parentElement!).textContent = t('mb_n', { n: Number(c.value) });
  } else if (clave === 'oscuro' || clave === 'borroso') {
    config = { ...config, [clave]: Number(c.value) };
    aplicarFoto();
  } else if (clave === 'botonTexto') {
    config = { ...config, botonTexto: c.value.slice(0, LARGO_BOTON) };
    pintarDestino();
  } else if (clave === 'ancho' || clave === 'alto') {
    const n = Number(c.value);
    if (!Number.isInteger(n) || n < 320 || n > 8192) return;
    config = { ...config, [clave]: n };
  } else return;
  guardar();
});

let volverA: HTMLElement | null = null;

function abrirConfig(m: 'inicio' | 'ajustes', p = 0): void {
  if (fase !== 'quieto') return;
  if (llegada.soloPortada) return avisar(t('solo_portada'));
  if (m === 'inicio') void pantallaTraer.buscar().catch(() => undefined);
  ir('inicio');
  modo = m;
  paso = p;
  app.dataset['modo'] = m;
  (m === 'inicio' ? guiado : configurador).removeAttribute('inert');
  launcher.setAttribute('inert', '');
  volverA = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  aplicar();
  pintarPaso();
  if (m === 'ajustes') uno('.config [aria-current]').focus({ preventScroll: true });
}

function cerrarConfig(): void {
  const eraInicio = modo === 'inicio';
  if (eraInicio && faltaCuenta()) return;
  modo = 'uso';
  delete app.dataset['modo'];
  app.removeAttribute('data-mira');
  selectorAbierto.si = false;
  guiado.setAttribute('inert', '');
  configurador.setAttribute('inert', '');
  launcher.removeAttribute('inert');
  aplicar();
  anterior = undefined;
  if (!eraInicio) volverA?.focus({ preventScroll: true });
  guardar();
  soloCuenta = false;
  if (faltaCuenta()) return pedirCuenta();
  tapa.golpear(0.5, 0.5);
  if (!eraInicio || perfiles.length) return void abrirEnlace();
  // Si no hay nada para traer, se arma el primer perfil desde cero.
  setTimeout(() => void pantallaTraer.buscar().then((v) => ir(v.length ? 'traer' : 'crear'), () => ir('crear')).then(abrirEnlace), quieto() ? 0 : 500);
}

function pedirCuenta(): void {
  soloCuenta = true;
  abrirConfig('inicio');
}

function poner(clave: keyof Config, crudo: string): void {
  const valor = crudo === 'true' ? true : crudo === 'false' ? false : crudo;
  if (clave === 'fondo') vuelta = 0;
  cambiar({ [clave]: valor });
  if (clave === 'jugar') {
    destinoPropio();
    pintarDestino();
  } else if (clave === 'lista') pintarMods();
  else if (clave === 'teclado' || clave === 'sonido') sonido.bajar(true);
  else if (clave === 'idioma') {
    usarIdioma(idiomaActual());
    traducir();
    pintarPerfil();
  } else if (clave === 'ritmo') mostrarRitmo();
  else if (clave === 'movimiento') {
    pintarTitulo();
    tapa.golpear(0.5, 0.4);
  } else if (clave === 'menu' && valor === 'expande') {
    // Muestra cómo se abre, porque en la vista previa no se puede pasar el mouse.
    app.dataset['asoma'] = '';
    setTimeout(() => delete app.dataset['asoma'], 1100);
  }
  if (modo !== 'uso') pintarPaso(false);
}

function elegirFoto(f: string): void {
  const rotan = config.fondo === 'rotan';
  const lista = !rotan ? [f] : config.fotos.includes(f) ? config.fotos.filter((x) => x !== f) : [...config.fotos, f];
  const elegidas = lista.length ? lista : [f];
  if (rotan) vuelta = Math.max(0, elegidas.indexOf(f));
  cambiar({ fotos: elegidas, fondo: rotan ? 'rotan' : 'fija' });
  refrescarFotos();
}

function refrescarFotos(): void {
  if (modo !== 'uso') pintarPaso(false);
  if (!globo.hidden) pintarGlobo();
}

function pintarGlobo(): void {
  globo.innerHTML = `${elegirFotos(config, fotos())}<div class="globo-pie"><button class="plano" data-clave="fondo" data-valor="perfil" aria-pressed="${config.fondo === 'perfil'}">${t('de_cada_perfil')}</button><button class="plano" data-clave="fondo" data-valor="rotan" aria-pressed="${config.fondo === 'rotan'}">${t('que_roten')}</button></div>`;
}

function cerrarGlobo(): void {
  globo.hidden = true;
  uno('[data-fondo]').setAttribute('aria-expanded', 'false');
}

function ordenar(b: Bloque, a: number): void {
  const orden = config.orden.filter((x) => x !== b);
  orden.splice(a, 0, b);
  cambiar({ orden });
}

async function sumarFotos(): Promise<void> {
  const elegidas = await open({ multiple: true, filters: [{ name: t('tus_fotos'), extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
  if (!elegidas?.length) return;
  try {
    const nuevas = await pedir('sumar_fondos', { archivos: elegidas });
    fondos = [...nuevas, ...fondos];
    if (nuevas[0]) elegirFoto(`fondo/${nuevas[0]}`);
  } catch (e) {
    avisar(explicar(e));
  }
}

/* Resumen del año */

const verAnio = (): void => void abrirAnio(perfiles, legible(colorVivo), quieto());

/* Buscador rápido */

interface Resultado {
  nombre: string;
  detalle: string;
  dibujo: string;
  hacer: () => void;
}
let hallados: Resultado[] = [];
let marcado = 0;

function reunir(): Resultado[] {
  return [
    ...perfiles.map((p, i) => ({ nombre: p.nombre, detalle: t('tipo_perfil', { v: version(p) }), dibujo: dibujoPerfil(p), hacer: () => elegir(i) })),
    ...servidores.map((s) => ({ nombre: s.nombre, detalle: t('tipo_servidor'), dibujo: dibujo('', s.nombre), hacer: () => { ir('inicio'); apuntar({ tipo: 'servidor', valor: s.direccion, nombre: s.nombre }); } })),
    ...perfiles.flatMap((p, k) =>
      p.mundos.map((m) => ({
        nombre: m.nombre,
        detalle: t('tipo_mundo', { p: p.nombre }),
        dibujo: dibujo(m.con_foto ? imagen('mundo', [p.id, m.carpeta]) : '', m.nombre),
        hacer: () => {
          elegir(k);
          ir('inicio');
          destino = { tipo: 'mundo', valor: m.carpeta, nombre: m.nombre };
          pintarDestino();
        },
      })),
    ),
    ...(llegada.soloPortada ? [] : accesos()),
  ];
}

function accesos(): Resultado[] {
  return [
    { nombre: t('skins'), detalle: t('tu_cuenta'), dibujo: ICONOS.skins, hacer: () => ir('skins') },
    { nombre: t('album'), detalle: t('capturas'), dibujo: ICONOS.foto, hacer: () => ir('album') },
    { nombre: t('resumen_anio'), detalle: t('tu_cuenta'), dibujo: ICONOS.inicio, hacer: verAnio },
    { nombre: t('traer_titulo'), detalle: t('configuracion'), dibujo: ICONOS.mas, hacer: () => ir('traer') },
    ...SECCIONES.map((p, i) => ({ nombre: t('configurar_x', { x: t(p.nombre).toLowerCase() }), detalle: t('configuracion'), dibujo: ICONOS.configurar, hacer: () => abrirConfig('ajustes', i) })),
  ];
}

function filtrar(): void {
  const busca = llano(uno<HTMLInputElement>('input', paleta).value).split(' ').filter(Boolean);
  hallados = reunir().filter((r) => busca.every((b) => llano(`${r.nombre} ${r.detalle}`).includes(b))).slice(0, 8);
  uno('.resultados').innerHTML = hallados.length
    ? `<i class="halo"></i>${hallados.map((r, i) => `<button class="fila" data-hallado="${i}">${r.dibujo}<b>${limpiar(r.nombre)}</b><small>${limpiar(r.detalle)}</small></button>`).join('')}`
    : `<p class="vacio">${t('nada_hallado')}</p>`;
  marcar(0);
}

function marcar(i: number): void {
  if (!hallados.length) return;
  marcado = (i + hallados.length) % hallados.length;
  const filas = todos('[data-hallado]', paleta);
  filas.forEach((f, k) => f.classList.toggle('marcada', k === marcado));
  llevarHalo(filas[marcado]!);
}

function abrirPaleta(): void {
  if (fase !== 'quieto' || modo !== 'uso') return;
  paleta.hidden = false;
  const campo = uno<HTMLInputElement>('input', paleta);
  campo.value = '';
  filtrar();
  campo.focus();
}

function cerrarPaleta(hacer?: () => void): void {
  paleta.hidden = true;
  hacer?.();
}

uno('input', paleta).addEventListener('input', filtrar);

/* Entrada */

/** La marca de la fila viaja de una a otra en vez de prenderse y apagarse. */
function llevarHalo(fila: HTMLElement): void {
  const halo = fila.parentElement?.querySelector<HTMLElement>(':scope > .halo');
  if (!halo) return;
  halo.style.transform = `translateY(${fila.offsetTop}px)`;
  halo.style.height = `${fila.offsetHeight}px`;
  halo.style.opacity = '1';
}

function navegar(a: string): void {
  if (a === 'configurar') abrirConfig('ajustes', SECCIONES.findIndex((s) => s.id === 'juego'));
  else if (a === 'cuenta') abrirConfig('ajustes', 0);
  else if (a === 'contacto') abrirConfig('ajustes', SECCIONES.findIndex((s) => s.id === 'contacto'));
  else if (a === 'inicio' || a === 'mods' || a === 'skins' || a === 'album' || a === 'crear' || a === 'perfil' || a === 'buscar-mods' || a === 'traer') {
    if (modo !== 'uso') cerrarConfig();
    ir(a);
  }
}

document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('button');
  if (!globo.hidden && !(e.target as Element).closest('.globo, [data-fondo]')) cerrarGlobo();
  if (e.target === paleta) cerrarPaleta();
  if (!b) return;
  // Con mouse no queda el foco en el botón: así Enter siempre es Jugar.
  if (e.detail > 0) b.blur();
  const d = b.dataset;
  if (b === jugar) arrancar();
  else if (d['ventana']) void getCurrentWindow()[d['ventana'] as 'minimize' | 'toggleMaximize' | 'close']();
  else if ('volver' in d) volver();
  else if ('anio' in d) verAnio();
  else if ('quePaso' in d) void contarCierre();
  else if (d['perfil']) elegir(Number(d['perfil']));
  else if (d['mundo']) {
    const m = actual()?.mundos[Number(d['mundo'])];
    if (m) apuntar({ tipo: 'mundo', valor: m.carpeta, nombre: m.nombre });
  } else if (d['servidor']) {
    const s = servidorEn(Number(d['servidor']));
    if (s) apuntar(s);
  } else if (d['entrar']) {
    const { valor = '', nombre = '' } = pregunta.dataset;
    elegir(Number(d['entrar']));
    destino = { tipo: 'servidor', valor, nombre };
    pintarDestino();
  } else if ('verMod' in d) ir('mods', d['archivo']);
  else if ('nada' in d) cerrarPregunta();
  else if ('agregar' in d) abrirFormulario();
  else if ('actualizar' in d) void actualizarMods();
  else if ('buscar' in d) abrirPaleta();
  else if (d['hallado']) cerrarPaleta(hallados[Number(d['hallado'])]!.hacer);
  else if ('fondo' in d) {
    const abre = globo.hidden;
    if (abre) pintarGlobo();
    globo.hidden = !abre;
    b.setAttribute('aria-expanded', String(abre));
  } else if (d['foto']) elegirFoto(d['foto']);
  else if ('sumar' in d) void sumarFotos();
  else if (d['clave']) {
    poner(d['clave'] as keyof Config, d['valor']!);
    refrescarFotos();
  } else if (d['llave']) {
    const k = d['llave'] as Llave;
    cambiar({ apagados: usa(k) ? [...config.apagados, k] : config.apagados.filter((x) => x !== k) });
    if (k === 'ping' || k === 'avisos_mods') pintarPerfil();
    pintarPaso(false);
  } else if ('otroColor' in d) {
    selectorAbierto.si = !selectorAbierto.si;
    pintarPaso(false);
  } else if (d['icono']) {
    cambiar({ icono: d['icono'] as Diseno });
    pintarPaso(false);
  } else if ('iconoIgual' in d) {
    selectorAbierto.si = false;
    cambiar({ colorIcono: config.colorIcono === null ? config.color : null });
    pintarPaso(false);
  } else if ('iconoOriginal' in d) {
    cambiar({ icono: INICIAL.icono, colorIcono: INICIAL.color });
    if (modo !== 'uso') pintarPaso(false);
  } else if (d['colorIcono']) {
    selectorAbierto.si = false;
    cambiar({ colorIcono: d['colorIcono'] });
    pintarPaso(false);
  } else if (d['color']) {
    selectorAbierto.si = false;
    cambiar({ color: d['color'], colorDeFoto: false });
    pintarPaso(false);
  } else if (d['subir']) {
    const s = d['subir'] as Bloque;
    ordenar(s, config.orden.indexOf(s) - 1);
    pintarPaso(false);
  } else if (d['ocultar']) {
    const o = d['ocultar'] as Bloque;
    cambiar({ ocultos: config.ocultos.includes(o) ? config.ocultos.filter((x) => x !== o) : [...config.ocultos, o] });
    pintarMods();
    pintarPaso(false);
  } else if (d['paso']) {
    selectorAbierto.si = false;
    paso = Number(d['paso']);
    pintarPaso();
  } else if ('seguir' in d) {
    if (paso === pasos().length - 1) return cerrarConfig();
    paso++;
    pintarPaso();
  } else if ('atras' in d) {
    if (paso) {
      paso--;
      pintarPaso();
    } else cerrarConfig();
  } else if (d['nav']) navegar(d['nav']);
});

document.addEventListener('dblclick', (e) => {
  const f = (e.target as Element).closest<HTMLElement>('.abajo .fila');
  if (f && pregunta.hidden) {
    // El segundo clic deselecciona: se vuelve a apuntar antes de arrancar.
    if (!destino) f.click();
    arrancar();
  }
});

// Un ícono que falta se cambia por la inicial.
document.addEventListener(
  'error',
  (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || img.dataset['inicial'] === undefined) return;
    const i = document.createElement('i');
    i.className = 'sin';
    i.ariaHidden = 'true';
    i.textContent = img.dataset['inicial'];
    img.replaceWith(i);
  },
  true,
);

document.addEventListener('contextmenu', (e) => {
  if (!(e.target as Element).closest('input')) e.preventDefault();
});

document.addEventListener('pointerdown', (e) => {
  const x = e.target as Element;
  const b = x.closest('button');
  if (b) sonido.bajar(b === jugar);
  else if (x.closest('.sombra, .frente') && modo === 'uso') {
    const m = tapa.lienzo.getBoundingClientRect();
    const [px, py] = [(e.clientX - m.left) / m.width, (e.clientY - m.top) / m.height];
    // Con algo abierto encima, el toque es para cerrarlo.
    const pasa = usa('clic_fondo') && e.button === 0 && fase === 'quieto' && donde === 'inicio' && globo.hidden && !x.closest('.pregunta') && pasarFondo([px, py]);
    if (!pasa && usa('golpes')) tapa.golpear(px, py);
  }
  const agarre = x.closest('.agarre');
  if (agarre) arrastrar(e, agarre.parentElement!);
});
document.addEventListener('pointerup', (e) => {
  const b = (e.target as Element).closest('button');
  if (b) sonido.subir(b === jugar);
});

function arrastrar(e: PointerEvent, fila: HTMLElement): void {
  e.preventDefault();
  const lista = fila.parentElement!;
  const y0 = e.clientY;
  const filas = todos('[data-orden]', lista);
  const de = filas.indexOf(fila);
  const alto = filas[1]!.offsetTop - filas[0]!.offsetTop;
  let a = de;
  fila.classList.add('en-mano');
  sonido.bajar();
  const mover = (m: PointerEvent): void => {
    const dy = Math.max(-de * alto - 8, Math.min((filas.length - 1 - de) * alto + 8, m.clientY - y0));
    fila.style.transform = `translateY(${dy}px)`;
    const nuevo = Math.max(0, Math.min(filas.length - 1, Math.round(de + dy / alto)));
    if (nuevo === a) return;
    a = nuevo;
    filas.forEach((f, i) => {
      if (f !== fila) f.style.transform = `translateY(${i > de && i <= a ? -alto : i < de && i >= a ? alto : 0}px)`;
    });
    ordenar(fila.dataset['orden'] as Bloque, a);
  };
  const soltarFila = (): void => {
    removeEventListener('pointermove', mover);
    removeEventListener('pointerup', soltarFila);
    removeEventListener('pointercancel', soltarFila);
    sonido.subir();
    pintarPaso(false);
  };
  addEventListener('pointermove', mover);
  addEventListener('pointerup', soltarFila);
  addEventListener('pointercancel', soltarFila);
}

document.addEventListener('pointerover', (e) => {
  const f = (e.target as Element).closest<HTMLElement>('.fila');
  if (!f) return;
  if (f.dataset['hallado']) marcar(Number(f.dataset['hallado']));
  else llevarHalo(f);
});
todos('.abajo .filas').forEach((f) =>
  f.addEventListener('pointerleave', () => {
    const h = f.querySelector<HTMLElement>(':scope > .halo');
    if (h) h.style.opacity = '0';
  }),
);
const principal = uno('main');
principal.addEventListener('pointermove', (e) => {
  if (donde !== 'inicio') return;
  const m = tapa.lienzo.getBoundingClientRect();
  const [x, y] = [(e.clientX - m.left) / m.width, (e.clientY - m.top) / m.height];
  tapa.mirar(x * 2 - 1, y * 2 - 1);
  const libre = (e.target as Element).closest('.sombra, .frente') && !(e.target as Element).closest('button, .globo, .pregunta');
  if (libre) tapa.tocar(x, y);
  else tapa.tocar();
});
principal.addEventListener('pointerleave', () => tapa.tocar());

document.addEventListener('input', (e) => {
  const c = e.target as HTMLInputElement;
  if (c.matches('[data-volumen]')) {
    cambiar({ volumen: Number(c.value) });
    sonido.bajar(true);
  }
});

addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (modo !== 'uso') return;
    if (paleta.hidden) abrirPaleta();
    else cerrarPaleta();
    return;
  }
  // F5 y Ctrl R recargarían la ventana como si fuera una web.
  if (e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 'r')) return e.preventDefault();
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!paleta.hidden) {
    if (e.key === 'Escape') cerrarPaleta();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      marcar(marcado + (e.key === 'ArrowDown' ? 1 : -1));
      sonido.bajar();
    } else if (e.key === 'Enter' && hallados[marcado]) {
      e.preventDefault();
      cerrarPaleta(hallados[marcado]!.hacer);
    }
    return;
  }
  // Un diálogo abierto se cierra solo.
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') {
    if (fase === 'cargando') arrancar();
    else if (!globo.hidden) cerrarGlobo();
    else if (!pregunta.hidden) cerrarPregunta();
    else if (modo === 'ajustes') cerrarConfig();
    else if (donde === 'mods' && (pantallaMods.volver() || pantallaContenido.volver())) return;
    else if (donde === 'crear' && pantallaPaquetes.volver()) return;
    else if (donde !== 'inicio') ir('inicio');
    return;
  }
  if (modo !== 'uso' || donde !== 'inicio' || (e.target as Element).closest('input')) return;
  const enBoton = (e.target as Element).closest('button');
  if (/^[1-9]$/.test(e.key) && perfiles[Number(e.key) - 1]) {
    sonido.bajar();
    elegir(Number(e.key) - 1);
  } else if (!enBoton && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    sonido.bajar();
    elegir(perfil + (e.key === 'ArrowDown' ? 1 : -1));
  } else if (e.key === 'Enter' && !enBoton) {
    sonido.bajar(true);
    arrancar();
  }
});

async function abrirEnlace(): Promise<void> {
  // La primera vez manda el inicio guiado, y con el juego abierto no se interrumpe. El enlace espera.
  if (modo !== 'uso' || fase !== 'quieto' || document.querySelector('dialog[open]')) return;
  const enlace = await pedir('enlace_pendiente', {}).catch(() => null);
  if (!enlace) return;
  ir('crear');
  pantallaPaquetes.abrir();
  await pantallaPaquetes.deEnlace(enlace);
}
window.addEventListener('focus', () => void abrirEnlace());

const telon = uno('.soltar');
void getCurrentWebview().onDragDropEvent(async ({ payload }) => {
  if (payload.type === 'over') return;
  const p = actual();
  if (donde === 'skins') {
    telon.hidden = payload.type !== 'enter';
    if (payload.type === 'drop') await pantallaSkins.sumar(payload.paths);
    return;
  }
  telon.hidden = payload.type !== 'enter' || !p || modo !== 'uso' || fase !== 'quieto';
  if (payload.type !== 'drop' || !p || modo !== 'uso' || fase !== 'quieto') return;
  try {
    const mundo = donde === 'mods' && clase === 'datos' ? pantallaContenido.mundo : '';
    const { puestos: n, paquete, sin_mundo } = await pedir('soltar', { perfil: p.id, archivos: payload.paths, mundo });
    if (n || !paquete) avisar(n ? t('se_agregaron', { n }) : t(sin_mundo ? 'datapack_sin_mundo' : 'nada_agregado'));
    if (paquete) {
      ir('crear');
      pantallaPaquetes.abrir();
      return await pantallaPaquetes.traer({ archivo: paquete });
    }
    nuevos.delete(p.id);
    await recargar(p.id);
    if (donde === 'mods') await (clase === 'mod' ? pantallaMods : pantallaContenido).recargar();
  } catch (e) {
    avisar(explicar(e));
  }
});

new ResizeObserver(() => {
  tapa.medir();
  pintarMods();
}).observe(tapa.lienzo);
app.classList.add('golpea');
pintarPerfiles();
aplicar();
pintarPerfil();
if (jugando?.abierta) {
  perfil = Math.max(0, perfiles.findIndex((p) => p.id === jugando?.perfil));
  salir(true);
} else if (jugando) {
  cambiarFase('cargando');
  uno('[data-texto]').textContent = t('cancelar');
}
if (!llegada.config) abrirConfig('inicio');
else if (faltaCuenta() && !jugando) pedirCuenta();
void listen('enlace', () => void abrirEnlace());
void abrirEnlace();
void pedir('como_termino', {}).then((f) => f && termino(f));
// Después del primer cuadro, para no demorar el arranque.
if (usa('avisos_version')) window.setTimeout(() => void buscarVersion(true), 2500);

if (!llegada.soloPortada) void prepararBloques();
