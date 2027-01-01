import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { open } from '@tauri-apps/plugin-dialog';
import { uno } from './dom.ts';
import { Sonido } from '../../../interfaz/src/sonido.ts';
import { armarTapa } from '../../../interfaz/src/tapa.ts';
import antes from '../../../interfaz/public/escenas/valle.webp?url';
import despues from '../../../interfaz/public/escenas/aurora.webp?url';
import en from '../textos/en.json';
import es from '../textos/es.json';

type Clave = keyof typeof es;
type Idioma = 'es' | 'en';
interface Inicio {
  idioma: Idioma;
  producto: string;
  version: string | null;
  instalada: string | null;
  carpeta: string;
}
type Fase = 'mirando' | 'quieto' | 'instalando' | 'listo' | 'fallo';

declare global {
  interface Window {
    __INICIO__: Inicio;
  }
}

const TEXTOS: Record<Idioma, Record<Clave, string>> = { es, en };
const inicio = window.__INICIO__;
const ventana = getCurrentWindow();
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

let idioma = inicio.idioma;
let fase: Fase = 'mirando';
let version = inicio.version;
let instalada = inicio.instalada;
let carpeta = inicio.carpeta;
let falla: Clave | undefined;
let etapa: { clave: Clave; avance: number | null } = { clave: 'instala', avance: null };
let aviso: Clave | undefined;

const t = (c: Clave, x: Record<string, string> = {}): string => TEXTOS[idioma][c].replace(/\{(\w+)\}/g, (_, k: string) => x[k] ?? '');

const principal = uno<HTMLButtonElement>('[data-principal]');
const segundo = uno<HTMLButtonElement>('[data-segundo]');
const tecla = uno('.tecla-k');
const sonido = new Sonido();
sonido.tecla = 'grave';
const fondo = armarTapa(uno<HTMLCanvasElement>('#fondo'), quieto);

/** Negativo si `a` es más vieja que `b`. */
function comparar(a: string, b: string): number {
  const [x, y] = [a, b].map((v) => v.split(/[.-]/).map(Number)) as [number[], number[]];
  for (let i = 0; i < 3; i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** Letra por letra, como el nombre de cada perfil en Knokim. */
function titulo(s: string): void {
  const h = uno('h1');
  if (h.getAttribute('aria-label') === s) return;
  h.setAttribute('aria-label', s);
  let n = 0;
  h.innerHTML = s.split(' ').map((p) => `<span aria-hidden="true">${[...p].map((c) => `<i style="--n:${n++}">${c}</i>`).join('')}</span>`).join(' ');
}

function pintar(): void {
  document.documentElement.lang = idioma;
  document.body.dataset['fase'] = fase;
  for (const b of document.querySelectorAll<HTMLElement>('[data-idioma]')) b.setAttribute('aria-pressed', String(b.dataset['idioma'] === idioma));
  uno('.idiomas').setAttribute('aria-label', t('idioma'));
  uno('[data-cerrar]').setAttribute('aria-label', t('cerrar'));
  uno('[data-minimizar]').setAttribute('aria-label', t('minimizar'));
  uno('[data-sonido]').setAttribute('aria-label', t('sonido'));
  uno('[data-sonido]').setAttribute('aria-pressed', String(sonido.donde !== 'nada'));
  uno<HTMLButtonElement>('[data-cerrar]').disabled = fase === 'instalando';
  uno('[data-contacto]').textContent = t('contacto');
  uno('[data-carpeta]').textContent = t('cambiar');
  uno('[data-donde]').textContent = t('donde', { x: carpeta });
  uno('[data-donde]').title = carpeta;
  uno('.opciones label span').textContent = t('escritorio');

  const cual = instalada && version ? comparar(instalada, version) : undefined;
  const yaEsta = cual !== undefined && cual >= 0;
  const bajada = uno('.bajada');
  const estado = uno('.estado');
  segundo.hidden = true;
  principal.disabled = fase === 'instalando' || fase === 'mirando';
  // Ya instalado, la carpeta no se elige: cambiarla dejaría dos.
  // Ocupa su lugar aunque no se vea: si no, el título salta.
  uno('.opciones').toggleAttribute('data-oculta', !(fase === 'quieto' || fase === 'mirando' || (fase === 'fallo' && falla === 'falla_carpeta_mala')) || !!instalada);

  if (fase === 'listo') {
    titulo(t('listo'));
    bajada.textContent = t('listo_p', { v: version ?? '' });
    estado.textContent = aviso ? t(aviso) : '';
    principal.textContent = t('abrir');
  } else if (fase === 'instalando') {
    bajada.textContent = t('bajada');
    estado.textContent = etapa.clave === 'baja' ? `${t('baja', { v: version ?? '' })} ${Math.round((etapa.avance ?? 0) * 100)} %` : t(etapa.clave);
    principal.textContent = t('instala');
  } else if (fase === 'fallo') {
    titulo(t('no_pude'));
    bajada.textContent = falla ? t(falla) : '';
    estado.textContent = '';
    principal.textContent = t('reintentar');
    segundo.hidden = falla !== 'falla_no_instala' || !inicio.version;
    segundo.textContent = t('comun');
  } else {
    titulo(yaEsta ? t('ya_esta') : 'Knokim');
    bajada.textContent = yaEsta ? t(cual > 0 ? 'ya_esta_mas_nueva' : 'ya_esta_p', { v: instalada! }) : instalada && version ? t('actualiza', { de: instalada, a: version }) : t('bajada');
    estado.textContent = fase === 'mirando' ? t('mirando') : yaEsta || instalada || !version ? '' : t('version', { v: version });
    principal.textContent = t(yaEsta ? 'abrir' : instalada ? 'actualizar' : 'instalar');
    segundo.hidden = !yaEsta || fase === 'mirando';
    segundo.textContent = t('reinstalar');
  }
}

const pasar = (f: Fase): void => {
  fase = f;
  pintar();
};

/* La tecla y el fondo muestran el mismo avance. */
let va = 0;
let hasta = 0;
let cuadro = 0;
function avanzar(): void {
  // Instalar no dice cuánto falta: se acerca al final sin llegar, y llega recién cuando terminó.
  va += (hasta - va) * (hasta === 1 ? 0.14 : 0.035);
  if (Math.abs(hasta - va) < 0.002) va = hasta;
  tecla.style.setProperty('--va', va.toFixed(4));
  fondo.cargarA(va);
  cuadro = va === hasta ? 0 : requestAnimationFrame(avanzar);
}
function avanceA(v: number): void {
  hasta = v;
  if (quieto) va = v;
  if (!cuadro) cuadro = requestAnimationFrame(avanzar);
}
const llegar = async (): Promise<void> => {
  avanceA(1);
  for (let i = 0; i < 120 && va < 1; i++) await new Promise((r) => setTimeout(r, 16));
};

const centro = (): [number, number] => {
  const r = tecla.getBoundingClientRect();
  return [(r.x + r.width / 2) / innerWidth, (r.y + r.height / 2) / innerHeight];
};

async function instalar(): Promise<void> {
  if (fase === 'instalando') return;
  aviso = falla = undefined;
  etapa = { clave: 'armando', avance: null };
  pasar('instalando');
  sonido.bajar(true);
  fondo.golpear(...centro());
  va = hasta = 0;
  void fondo.mostrar(despues, ...centro());
  avanceA(0.06);
  try {
    version = await invoke<string>('instalar', { carpeta, escritorio: uno<HTMLInputElement>('[data-escritorio]').checked });
    await llegar();
    instalada = version;
    pasar('listo');
    fondo.cargarA(undefined);
    fondo.golpear(...centro());
    sonido.subir(true);
  } catch (e) {
    cancelAnimationFrame(cuadro);
    cuadro = 0;
    va = hasta = 0;
    tecla.style.setProperty('--va', '0');
    fondo.cargarA(undefined);
    const clave = `falla_${(e as { codigo?: string }).codigo ?? 'no_instala'}`;
    falla = clave in es ? (clave as Clave) : 'falla_no_instala';
    console.error(clave, (e as { causa?: string }).causa ?? e);
    pasar('fallo');
    void fondo.mostrar(antes, ...centro());
  }
}

async function abrir(): Promise<void> {
  sonido.bajar(true);
  document.body.dataset['sale'] = '';
  fondo.salir();
  await new Promise((r) => setTimeout(r, quieto ? 0 : 620));
  try {
    await invoke('abrir');
  } catch {
    delete document.body.dataset['sale'];
    fondo.volver();
    falla = 'falla_no_abre';
    pasar('fallo');
  }
}

void listen<[string, number | null]>('avance', ({ payload: [cual, avance] }) => {
  if (cual === 'incluida') {
    aviso = 'incluida';
    version = inicio.version;
    return;
  }
  etapa = { clave: cual as Clave, avance };
  // Bajar es casi todo el tiempo; copiar los archivos son un par de segundos.
  avanceA(cual === 'baja' ? 0.06 + (avance ?? 0) * 0.64 : 0.94);
  pintar();
});

principal.addEventListener('click', () => void (fase === 'listo' || (fase === 'quieto' && principal.textContent === t('abrir')) ? abrir() : instalar()));
segundo.addEventListener('click', () => void (fase === 'fallo' ? invoke('usar_el_comun').catch(() => pasar('fallo')) : instalar()));
tecla.addEventListener('click', () => !principal.disabled && principal.click());
uno('[data-cerrar]').addEventListener('click', () => void ventana.close());
uno('[data-contacto]').addEventListener('click', () => void invoke('contacto', { ingles: idioma === 'en' }));
uno('[data-minimizar]').addEventListener('click', () => void ventana.minimize());
uno('[data-sonido]').addEventListener('click', () => {
  sonido.donde = sonido.donde === 'nada' ? 'todo' : 'nada';
  pintar();
});
uno('[data-carpeta]').addEventListener('click', () => void (async () => {
  const c = await open({ directory: true, defaultPath: carpeta, title: t('elegir') });
  if (!c) return;
  try {
    carpeta = await invoke<string>('revisar_carpeta', { carpeta: c });
    if (fase === 'fallo') pasar('quieto');
    else pintar();
  } catch {
    falla = 'falla_carpeta_mala';
    pasar('fallo');
  }
})());
for (const b of document.querySelectorAll<HTMLElement>('[data-idioma]')) b.addEventListener('click', () => {
  idioma = b.dataset['idioma'] as Idioma;
  pintar();
});
document.addEventListener('pointermove', (e) => {
  fondo.mirar(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
  fondo.tocar(e.clientX / innerWidth, e.clientY / innerHeight);
  if (!quieto) {
    tecla.style.setProperty('--gx', String(e.clientX / innerWidth - 0.5));
    tecla.style.setProperty('--gy', String(e.clientY / innerHeight - 0.5));
  }
});
document.addEventListener('pointerleave', () => fondo.tocar());
// Enter alcanza, como en cualquier instalador.
document.addEventListener('keydown', (e) => e.key === 'Enter' && document.activeElement === document.body && !principal.disabled && principal.click());
document.addEventListener('contextmenu', (e) => e.preventDefault());

fondo.medir();
void fondo.mostrar(antes, ...centro());
pintar();
void invoke<string | null>('mirar').catch(() => null).then((v) => {
  version = v ?? version;
  pasar('quieto');
});
