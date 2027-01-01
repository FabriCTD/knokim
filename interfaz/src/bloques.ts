import { imagen } from './nucleo.ts';

/** Los bloques del juego que ya se armaron en esta PC. */
export let bloques: string[] = [];
export const hayBloques = (v: string[]): void => void (bloques = v);

/** Vacío si todavía no está. */
export const bloque = (cual: string): string => (bloques.includes(cual) ? imagen('bloque', [cual]) : '');
