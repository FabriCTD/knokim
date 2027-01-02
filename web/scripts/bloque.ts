/** Dibuja el bloque de pasto de la web. Es nuestro: no usa la textura de Mojang. */
import { writeFileSync } from 'node:fs';

const N = 8;
const ARISTA = 15;
const ANCHO = ARISTA * Math.cos(Math.PI / 6);
type Punto = [number, number];
const punto = (x: number, y: number, z: number): Punto => [16 + ((x - y) * ANCHO) / N, 16 + ((x + y) * ARISTA) / (2 * N) - (z * ARISTA) / N];

let semilla = 7;
const azar = (): number => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
const uno = (tonos: string[]): string => tonos[Math.floor(azar() * tonos.length)]!;

const caminos = new Map<string, string>();
function cara(color: string, puntos: Punto[]): void {
  const d = `M${puntos.map((p) => p.map((v) => +v.toFixed(2)).join(' ')).join('L')}z`;
  caminos.set(color, (caminos.get(color) ?? '') + d);
}

const PASTO = ['#74c24a', '#74c24a', '#82cf56', '#67b440'];
const LADOS = [
  { pasto: ['#58a038', '#62ac40'], tierra: ['#94633d', '#94633d', '#a5734a', '#835534'] },
  { pasto: ['#437f2a', '#4b8b30'], tierra: ['#6d4629', '#6d4629', '#7b5233', '#5f3c22'] },
];
const CAE = [[2, 3, 2, 2, 3, 2, 3, 2], [3, 2, 2, 3, 2, 3, 2, 2]];

cara(PASTO[0]!, [punto(0, 0, N), punto(N, 0, N), punto(N, N, N), punto(0, N, N)]);
cara(LADOS[0]!.tierra[0]!, [punto(0, N, N), punto(N, N, N), punto(N, N, 0), punto(0, N, 0)]);
cara(LADOS[1]!.tierra[0]!, [punto(N, N, N), punto(N, 0, N), punto(N, 0, 0), punto(N, N, 0)]);

for (let i = 0; i < N; i++) {
  for (let j = 0; j < N; j++) {
    const arriba = uno(PASTO);
    if (arriba !== PASTO[0]) cara(arriba, [punto(i, j, N), punto(i + 1, j, N), punto(i + 1, j + 1, N), punto(i, j + 1, N)]);
    LADOS.forEach((l, k) => {
      const esPasto = N - 1 - j < CAE[k]![i]!;
      const color = uno(esPasto ? l.pasto : l.tierra);
      if (color === l.tierra[0]) return;
      const en = (a: number, z: number): Punto => (k ? punto(N, N - a, z) : punto(a, N, z));
      cara(color, [en(i, j + 1), en(i + 1, j + 1), en(i + 1, j), en(i, j)]);
    });
  }
}

const dibujo = [...caminos].map(([color, d]) => `<path fill="${color}" d="${d}"/>`).join('');
writeFileSync(new URL('../public/bloque.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="1 1 30 30">${dibujo}</svg>\n`);
