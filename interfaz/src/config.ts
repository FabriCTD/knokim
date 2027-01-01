import { DISENOS, type Diseno } from './icono.ts';
import type { Tecla } from './sonido.ts';
import type { Idioma } from './textos.ts';

export type Bloque = 'mundos' | 'servidores' | 'mods';

export type Llave = 'titulo' | 'datos' | 'buscador' | 'boton_perfil' | 'boton_fondo' | 'avisos_mods' | 'avisos_version' | 'opcionales' | 'ping' | 'relieve' | 'temblor' | 'golpes' | 'entradas';

export interface Config {
  color: string;
  colorDeFoto: boolean;
  icono: Diseno;
  /** null es el mismo que usa Knokim. */
  colorIcono: string | null;
  /** El que ya tiene Windows, para no rehacerlo en cada arranque. */
  iconoPuesto: string;
  tono: 'negro' | 'tinte' | 'grafito';
  fondo: 'perfil' | 'fija' | 'rotan';
  /** `perfil/captura` o `fondo/imagen`. */
  fotos: string[];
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
  /** Lo que la persona apagó, de a una cosa. */
  apagados: Llave[];
  /** Dónde se jugó por última vez en cada perfil. */
  ultimos: Record<string, string>;
}

export const INICIAL: Config = {
  color: '#ffd60a',
  colorDeFoto: false,
  icono: 'tecla',
  colorIcono: null,
  iconoPuesto: 'tecla#ffd60a',
  tono: 'tinte',
  fondo: 'perfil',
  fotos: [],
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
  apagados: [],
  ultimos: {},
};

/** Lo guardado puede ser de una versión vieja: lo que falta sale del diseño original. */
export function completar(guardada: Partial<Config> | null): Config {
  const c = { ...structuredClone(INICIAL), ...guardada };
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

/** El tono que más pesa en la foto, llevado a un color vivo. */
export async function colorDe(src: string): Promise<string> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, 32, 32);
  const d = g.getImageData(0, 0, 32, 32).data;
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
  g.fillStyle = `hsl(${tono} 92% 66%)`;
  return g.fillStyle;
}
