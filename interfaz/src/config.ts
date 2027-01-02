import { DISENOS, type Diseno } from './icono.ts';
import type { Tecla } from './sonido.ts';
import type { Idioma } from './textos.ts';

export type Bloque = 'mundos' | 'servidores' | 'mods';

export type Llave = 'titulo' | 'datos' | 'buscador' | 'boton_perfil' | 'boton_fondo' | 'avisos_mods' | 'avisos_version' | 'opcionales' | 'ping' | 'relieve' | 'temblor' | 'golpes' | 'entradas' | 'clic_fondo' | 'revisar_servidor' | 'personaje' | 'hora';

/** Lo que un perfil puede tener distinto al resto. */
export type Estilo = Pick<Config, 'color' | 'tema' | 'tono'>;

export interface Config {
  color: string;
  colorDeFoto: boolean;
  icono: Diseno;
  /** null es el mismo que usa Knokim. */
  colorIcono: string | null;
  /** El que ya tiene Windows, para no rehacerlo en cada arranque. */
  iconoPuesto: string;
  tema: 'oscuro' | 'claro' | 'oled' | 'sistema';
  /** Solo cambia el tema oscuro. */
  tono: 'negro' | 'tinte' | 'grafito';
  fondo: 'perfil' | 'fija' | 'rotan';
  /** `perfil/captura` o `fondo/imagen`. */
  fotos: string[];
  /** El último fondo que se eligió en cada perfil tocando la portada. */
  vistas: Record<string, string>;
  /** De 0 a 100. */
  oscuro: number;
  /** En píxeles. */
  borroso: number;
  /** Cada cuántos segundos, o una por vez que se abre. */
  rota: '12' | '60' | '300' | 'abrir';
  /** Qué tan rápido pasa de una foto a la otra. */
  ritmo: 'lento' | 'normal' | 'rapido';
  tamano: 'franja' | 'completa';
  orden: Bloque[];
  ocultos: Bloque[];
  jugar: 'menu' | 'mundo' | 'servidor';
  alJugar: 'duerme' | 'cierra' | 'queda';
  menu: 'expande' | 'abierto' | 'chico';
  lista: 'comoda' | 'compacta';
  movimiento: 'epico' | 'suave' | 'quieto';
  teclado: Tecla;
  volumen: number;
  sonido: 'todo' | 'jugar' | 'nada';
  idioma: Idioma | 'sistema';
  /** Para los perfiles que no eligieron la suya. En GB; null es automática. */
  memoria: number | null;
  javaExtra: string;
  ventana: 'normal' | 'medida' | 'completa';
  ancho: number;
  alto: number;
  dependencias: 'preguntar' | 'solas';
  esquinas: 'rectas' | 'suaves' | 'redondas';
  letra: 'knokim' | 'moderna' | 'maquina' | 'libro';
  tamLetra: 'chica' | 'normal' | 'grande' | 'enorme';
  botonForma: 'tecla' | 'plana' | 'pastilla';
  botonTam: 'chico' | 'normal' | 'grande';
  /** Vacío dice «Jugar». */
  botonTexto: string;
  pose: 'parado' | 'saluda' | 'camina' | 'sentado';
  lado: 'derecha' | 'izquierda';
  /** Por perfil. El que no está usa el de todos. */
  estilos: Record<string, Estilo>;
  /** Aspectos guardados, cada uno con su código. */
  guardados: { nombre: string; codigo: string }[];
  copias: { carpeta: string; sola: boolean; cuantas: number };
  /** Lo que la persona apagó, de a una cosa. */
  apagados: Llave[];
  /** Dónde se jugó por última vez en cada perfil. */
  ultimos: Record<string, string>;
  /** Mods que la persona dejó igual en un servidor, por `perfil dirección`. */
  dejados: Record<string, string[]>;
}

export const INICIAL: Config = {
  color: '#ffd60a',
  colorDeFoto: false,
  icono: 'tecla',
  colorIcono: null,
  iconoPuesto: 'tecla2#ffd60a',
  tema: 'oscuro',
  tono: 'tinte',
  fondo: 'perfil',
  fotos: [],
  vistas: {},
  oscuro: 40,
  borroso: 0,
  rota: '12',
  ritmo: 'normal',
  tamano: 'franja',
  orden: ['mundos', 'servidores', 'mods'],
  ocultos: [],
  jugar: 'menu',
  alJugar: 'duerme',
  menu: 'expande',
  lista: 'comoda',
  movimiento: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'quieto' : 'epico',
  teclado: 'suave',
  volumen: 0.5,
  sonido: 'todo',
  idioma: 'sistema',
  memoria: null,
  javaExtra: '',
  ventana: 'normal',
  ancho: 1280,
  alto: 720,
  dependencias: 'preguntar',
  esquinas: 'suaves',
  letra: 'knokim',
  tamLetra: 'normal',
  botonForma: 'tecla',
  botonTam: 'normal',
  botonTexto: '',
  pose: 'parado',
  lado: 'derecha',
  estilos: {},
  guardados: [],
  copias: { carpeta: '', sola: true, cuantas: 5 },
  apagados: [],
  ultimos: {},
  dejados: {},
};

/** Lo guardado puede ser de una versión vieja: lo que falta sale del diseño original. */
export function completar(guardada: Partial<Config> | null): Config {
  const c = { ...structuredClone(INICIAL), ...guardada };
  c.copias = { ...INICIAL.copias, ...c.copias };
  // Un bloque nuevo no puede faltar porque la configuración sea anterior.
  c.orden = [...new Set([...c.orden, ...INICIAL.orden])].filter((b) => INICIAL.orden.includes(b));
  // Un diseño que ya no está vuelve al de siempre.
  if (!DISENOS.includes(c.icono)) c.icono = INICIAL.icono;
  return c;
}

const canales = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

export function luz(hex: string): number {
  const [r, g, b] = canales(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Texto que se lee arriba del color elegido, sea cual sea. */
export function encima(hex: string): string {
  return luz(hex) > 0.18 ? '#050505' : '#ffffff';
}

/** Aclara un color hasta que se lea sobre el fondo oscuro. */
export function legible(hex: string): string {
  let c = canales(hex);
  let sale = hex;
  while (luz(sale) < 0.24) {
    c = c.map((v) => Math.min(255, v + (255 - v) * 0.12 + 1)) as [number, number, number];
    sale = `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  }
  return sale;
}

/** Oscurece un color hasta que se lea sobre el tema claro. */
export function legibleEnClaro(hex: string): string {
  let sale = hex;
  while (luz(sale) > 0.14) sale = `#${canales(sale).map((v) => Math.floor(v * 0.92).toString(16).padStart(2, '0')).join('')}`;
  return sale;
}

const deIconos = new Map<string, Promise<string>>();

/** El color propio de un ícono: el promedio de lo que más lo pinta, o su gris si no tiene color. */
export function colorDeIcono(src: string): Promise<string> {
  let c = deIconos.get(src);
  if (!c) deIconos.set(src, (c = pixeles(src).then(promedio)));
  return c;
}

function promedio(d: Uint8ClampedArray): string {
  // El último grupo junta los grises.
  const grupos = Array.from({ length: 13 }, () => [0, 0, 0, 0] as [number, number, number, number]);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 128) continue;
    const [r, v, a] = [d[i]!, d[i + 1]!, d[i + 2]!];
    const mayor = Math.max(r, v, a);
    const x = mayor - Math.min(r, v, a);
    const h = x < 24 ? 12 : (Math.floor((mayor === r ? ((v - a) / x + 6) % 6 : mayor === v ? (a - r) / x + 2 : (r - v) / x + 4) * 2 + 0.5) % 12);
    const g = grupos[h]!;
    const peso = x < 24 ? 0.15 : x / 255;
    g[0] += r * peso;
    g[1] += v * peso;
    g[2] += a * peso;
    g[3] += peso;
  }
  const g = grupos.reduce((m, x) => (x[3] > m[3] ? x : m));
  return legible(`#${g.slice(0, 3).map((v) => Math.round(v / (g[3] || 1)).toString(16).padStart(2, '0')).join('')}`);
}

async function pixeles(src: string): Promise<Uint8ClampedArray> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, 32, 32);
  return g.getImageData(0, 0, 32, 32).data;
}

/** El tono que más pesa en la foto, llevado a un color vivo. */
export async function colorDe(src: string): Promise<string> {
  const d = await pixeles(src);
  const pesos = new Float32Array(24);
  for (let i = 0; i < d.length; i += 4) {
    const [r, v, a] = [d[i]! / 255, d[i + 1]! / 255, d[i + 2]! / 255];
    const [mayor, menor] = [Math.max(r, v, a), Math.min(r, v, a)];
    const x = mayor - menor;
    if (x < 0.06) continue;
    const h = mayor === r ? ((v - a) / x + 6) % 6 : mayor === v ? (a - r) / x + 2 : (r - v) / x + 4;
    pesos[Math.floor(h * 4) % 24]! += x * x;
  }
  const tono = pesos.indexOf(Math.max(...pesos)) * 15 + 7;
  const g = document.createElement('canvas').getContext('2d')!;
  g.fillStyle = `hsl(${tono} 92% 66%)`;
  return g.fillStyle;
}
