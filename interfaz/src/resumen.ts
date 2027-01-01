/** Cuentas del año. Separadas de la pantalla para poder probarlas solas. */
import type { Partida } from './nucleo.ts';

export interface Lugar {
  tipo: string;
  nombre: string;
  segundos: number;
}

export interface Resumen {
  anio: number;
  segundos: number;
  dias: number;
  racha: number;
  meses: number[];
  horas: number[];
  /** El mes con más horas, de 0 a 11. */
  mes: number;
  larga: { segundos: number; dia: string };
  lugares: Lugar[];
  versiones: { nombre: string; segundos: number }[];
  hazanas: Record<string, number>;
}

const DIA = 86_400_000;
const suma = (m: Map<string, number>, k: string, n: number): void => void m.set(k, (m.get(k) ?? 0) + n);
const ordenar = (m: Map<string, number>): [string, number][] => [...m].sort((a, b) => b[1] - a[1]);

export const anios = (l: Partida[]): number[] => [...new Set(l.map((p) => Number(p.dia.slice(0, 4))))].sort((a, b) => b - a);

/** El que se abre solo: en enero todavía interesa el que terminó. */
export function anioDe(l: Partida[], hoy = new Date()): number {
  const hay = anios(l);
  const este = hoy.getFullYear();
  const mejor = hoy.getMonth() === 0 ? [este - 1, este] : [este];
  return mejor.find((a) => hay.includes(a)) ?? hay[0] ?? este;
}

export function resumir(l: Partida[], anio: number, loaders: Record<string, string>): Resumen | null {
  const [meses, horas] = [Array<number>(12).fill(0), Array<number>(24).fill(0)];
  const [dias, lugares, versiones] = [new Set<number>(), new Map<string, number>(), new Map<string, number>()];
  const hazanas: Record<string, number> = {};
  const larga = { segundos: 0, dia: '' };
  let segundos = 0;
  for (const p of l) {
    const [a = 0, m = 1, d = 1] = p.dia.split('-').map(Number);
    // Se cuenta en UTC a propósito: la hora ya es la local y así un cambio de horario no corre los días.
    const base = Date.UTC(a, m - 1, d);
    let suyo = 0;
    for (let s = p.hora; s < p.hora + p.segundos; ) {
      const hasta = Math.min(p.hora + p.segundos, (Math.floor(s / 3600) + 1) * 3600);
      const cuando = new Date(base + s * 1000);
      if (cuando.getUTCFullYear() === anio) {
        meses[cuando.getUTCMonth()]! += hasta - s;
        horas[cuando.getUTCHours()]! += hasta - s;
        dias.add(Math.floor(cuando.getTime() / DIA));
        suyo += hasta - s;
      }
      s = hasta;
    }
    if (!suyo) continue;
    segundos += suyo;
    if (p.segundos > larga.segundos) Object.assign(larga, { segundos: p.segundos, dia: p.dia });
    for (const x of p.tramos) suma(lugares, `${x.tipo}/${x.nombre}`, x.segundos);
    suma(versiones, `${loaders[p.loader] ?? 'Minecraft'} ${p.mc}`.trim(), suyo);
    for (const [k, n] of Object.entries(p.hazanas)) hazanas[k] = (hazanas[k] ?? 0) + n;
  }
  if (segundos < 60) return null;
  let [racha, va, antes] = [0, 0, -2];
  for (const d of [...dias].sort((a, b) => a - b)) {
    va = d === antes + 1 ? va + 1 : 1;
    racha = Math.max(racha, va);
    antes = d;
  }
  return {
    anio, segundos, dias: dias.size, racha, meses, horas, larga, hazanas,
    mes: meses.indexOf(Math.max(...meses)),
    lugares: ordenar(lugares).map(([k, n]) => ({ tipo: k.slice(0, k.indexOf('/')), nombre: k.slice(k.indexOf('/') + 1), segundos: n })),
    versiones: ordenar(versiones).map(([nombre, n]) => ({ nombre, segundos: n })),
  };
}
