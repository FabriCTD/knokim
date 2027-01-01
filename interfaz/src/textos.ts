import en from '../textos/en.json';
import es from '../textos/es.json';

export type Clave = keyof typeof es;
export type Idioma = 'es' | 'en';

// Si falta una frase en inglés, no compila.
const TODOS: Record<Idioma, Record<Clave, string>> = { es, en };
export let idioma: Idioma = 'es';
export let enLinux = false;

export function usarIdioma(i: Idioma): void {
  idioma = i;
  document.documentElement.lang = i;
}

export function usarLinux(si: boolean): void {
  enLinux = si;
}

export const limpiar = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** La frase con ese final, si existe. */
const variante = (clave: Clave, fin: string, va: boolean): Clave => (va && existe(`${clave}${fin}`) ? (`${clave}${fin}` as Clave) : clave);

/** Frase lista para mostrar, en singular si `n` es 1 y existe, y sin nombrar a Windows en Linux. Los datos no se limpian: quien arma HTML los limpia antes. */
export const t = (clave: Clave, datos: Record<string, string | number> = {}): string =>
  TODOS[idioma][variante(variante(clave, '_linux', enLinux), '_uno', datos.n === 1)].replace(/\{(\w+)\}/g, (todo, k: string) => String(datos[k] ?? todo));

export const existe = (clave: string): clave is Clave => clave in es;

export function fecha(segundos: number): string {
  const d = new Date(segundos * 1000);
  const dias = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  if (dias === 0) return t('hoy');
  if (dias === 1) return t('ayer');
  const este = d.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat(idioma, { day: 'numeric', month: 'short', ...(este ? {} : { year: 'numeric' }) }).format(d);
}

export const hora = (segundos: number): string => new Intl.DateTimeFormat(idioma, { hour: '2-digit', minute: '2-digit' }).format(segundos * 1000);
export const momento = (segundos: number): string => `${fecha(segundos)} ${hora(segundos)}`;

export function peso(bytes: number): string {
  const [n, unidad] = bytes >= 1e9 ? [bytes / 1073741824, 'GB'] : bytes >= 1e6 ? [bytes / 1048576, 'MB'] : [bytes / 1024, 'KB'];
  return `${new Intl.NumberFormat(idioma, { maximumFractionDigits: unidad === 'GB' ? 1 : 0 }).format(n)} ${unidad}`;
}

export const cifra = (n: number): string => new Intl.NumberFormat(idioma, { notation: n >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(n);
