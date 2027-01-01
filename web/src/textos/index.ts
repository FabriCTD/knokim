import { en } from './en.ts';
import { es } from './es.ts';

type Ancho<T> = T extends string ? string : T extends readonly unknown[] ? { readonly [K in keyof T]: Ancho<T[K]> } : { readonly [K in keyof T]: Ancho<T[K]> };
export type Textos = Ancho<typeof es>;
export type Idioma = 'es' | 'en';

export const textos: Record<Idioma, Textos> = { es, en };
export const poner = (texto: string, datos: Record<string, string>): string => texto.replace(/\{(\w+)\}/g, (_, k: string) => datos[k] ?? '');
