import { type Config, type Llave, INICIAL } from './config.ts';
import { esEscena } from './escenas.ts';
import { DISENOS } from './icono.ts';

/** Lo que vuelve al original con «restablecer el aspecto». */
export const DE_ASPECTO = ['color', 'colorDeFoto', 'icono', 'colorIcono', 'tema', 'tono', 'fondo', 'fotos', 'vistas', 'oscuro', 'borroso', 'rota', 'ritmo', 'tamano', 'orden', 'ocultos', 'menu', 'lista', 'movimiento', 'teclado', 'volumen', 'sonido', 'esquinas', 'letra', 'tamLetra', 'botonForma', 'botonTam', 'botonTexto', 'pose', 'lado', 'estilos'] as const satisfies (keyof Config)[];

const LLAVES: Llave[] = ['titulo', 'datos', 'buscador', 'boton_perfil', 'boton_fondo', 'relieve', 'temblor', 'golpes', 'entradas', 'clic_fondo', 'personaje', 'hora'];
export const esDeAspecto = (k: Llave): boolean => LLAVES.includes(k);

export const LARGO_BOTON = 24;
const MARCA = 'KNOKIM-';

type Prueba = (v: unknown) => boolean;
const una = (...v: unknown[]): Prueba => (x) => v.includes(x);
const color: Prueba = (v) => typeof v === 'string' && /^#[\da-f]{6}$/.test(v);
const logico: Prueba = (v) => typeof v === 'boolean';
const entre = (a: number, b: number): Prueba => (v) => typeof v === 'number' && v >= a && v <= b;
const lista = (prueba: Prueba, tope: number): Prueba => (v) => Array.isArray(v) && v.length <= tope && new Set(v).size === v.length && v.every(prueba);
const bloque = una(...INICIAL.orden);

/** Lo que viaja en un código. Las fotos propias no pueden ir, y el sonido es de cada uno. */
const VIAJA = {
  color,
  colorDeFoto: logico,
  icono: una(...DISENOS),
  colorIcono: (v) => v === null || color(v),
  tema: una('oscuro', 'claro', 'oled', 'sistema'),
  tono: una('negro', 'tinte', 'grafito'),
  fondo: una('perfil', 'fija', 'rotan'),
  fotos: lista((v) => typeof v === 'string' && v.startsWith('escena/') && esEscena(v.slice(7)), 40),
  oscuro: entre(0, 100),
  borroso: entre(0, 20),
  rota: una('12', '60', '300', 'abrir'),
  ritmo: una('lento', 'normal', 'rapido'),
  tamano: una('franja', 'completa'),
  orden: (v) => lista(bloque, 3)(v) && (v as unknown[]).length === INICIAL.orden.length,
  ocultos: lista(bloque, 3),
  menu: una('expande', 'abierto', 'chico'),
  lista: una('comoda', 'compacta'),
  movimiento: una('epico', 'suave', 'quieto'),
  esquinas: una('rectas', 'suaves', 'redondas'),
  letra: una('knokim', 'moderna', 'maquina', 'libro'),
  tamLetra: una('chica', 'normal', 'grande', 'enorme'),
  botonForma: una('tecla', 'plana', 'pastilla'),
  botonTam: una('chico', 'normal', 'grande'),
  botonTexto: (v) => typeof v === 'string' && v.length <= LARGO_BOTON,
  pose: una('parado', 'saluda', 'camina', 'sentado'),
  lado: una('derecha', 'izquierda'),
  apagados: lista(una(...LLAVES), LLAVES.length),
} satisfies Partial<Record<keyof Config, Prueba>>;
type Viajera = keyof typeof VIAJA;
const CLAVES = Object.keys(VIAJA) as Viajera[];

/** Solo lo que cambia del original: así el código queda corto. */
export function aCodigo(c: Config): string {
  const fotos = c.fotos.filter((f) => f.startsWith('escena/'));
  const suya: Config = { ...c, fotos, fondo: fotos.length ? c.fondo : 'perfil', apagados: c.apagados.filter(esDeAspecto) };
  const va = Object.fromEntries(CLAVES.filter((k) => JSON.stringify(suya[k]) !== JSON.stringify(INICIAL[k])).map((k) => [k, suya[k]]));
  const bytes = new TextEncoder().encode(JSON.stringify(va));
  return MARCA + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** El código lo pudo escribir cualquiera: entra solo lo que tiene un valor conocido. Nada si no es un código. */
export function deCodigo(texto: string, c: Config): Partial<Config> | undefined {
  const crudo = /KNOKIM-([\w-]*)/.exec(texto.replace(/\s+/g, ''))?.[1];
  if (crudo === undefined || crudo.length > 4000) return;
  let va: Record<string, unknown>;
  try {
    va = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(crudo.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0))));
    if (typeof va !== 'object' || !va || Array.isArray(va)) return;
  } catch {
    return;
  }
  const sale = Object.fromEntries(CLAVES.map((k) => [k, Object.hasOwn(va, k) && (VIAJA[k] as Prueba)(va[k]) ? va[k] : structuredClone(INICIAL[k])])) as Pick<Config, Viajera>;
  return { ...sale, apagados: [...c.apagados.filter((k) => !esDeAspecto(k)), ...sale.apagados] };
}
