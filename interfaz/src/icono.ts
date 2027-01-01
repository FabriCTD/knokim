/** Los dibujos del ícono de Knokim. El mismo dibujo va en la ventana, la barra de tareas y el acceso directo. */
import { encima, legible } from './config.ts';

export type Diseno = 'tecla' | 'oscura' | 'plana' | 'redonda' | 'contorno' | 'sola' | 'pixel';
export const DISENOS: Diseno[] = ['tecla', 'oscura', 'plana', 'redonda', 'contorno', 'sola', 'pixel'];

// La K va corrida 1 a la derecha del centro: el palo pesa más y centrada por los bordes se ve torcida.
const K = 'M8.2 5v18h5v-3.65l2.85-3.35 3.55 7H26l-5.9-11.76L25.4 5H19l-5.8 6.8V5z';
const CARA = 'M7.5 0h17a7.5 7.5 0 0 1 7.5 7.5v13a7.5 7.5 0 0 1-7.5 7.5h-17a7.5 7.5 0 0 1-7.5-7.5v-13a7.5 7.5 0 0 1 7.5-7.5z';
const COSTADO = 'M0 20.5v4a7.5 7.5 0 0 0 7.5 7.5h17a7.5 7.5 0 0 0 7.5-7.5v-4a7.5 7.5 0 0 1-7.5 7.5h-17a7.5 7.5 0 0 1-7.5-7.5z';
const NEGRO = '#161818';

const k = (color: string, escala: number, y = 16): string => `<path fill="${color}" transform="translate(16 ${y}) scale(${escala}) translate(-16 -14)" d="${K}"/>`;
const tecla = (cara: string, letra: string, costado: string): string => `<g class="pata"><path fill="${cara}" d="${CARA}"/><path fill="${letra}" d="${K}"/></g>${costado}`;
// Sin fondo, el borde oscuro desaparece en una barra oscura y la recorta en una clara.
const suelta = (c: string): string => `<g class="pata"><path fill="${c}" stroke="${NEGRO}" stroke-width="2" stroke-linejoin="round" paint-order="stroke" transform="translate(15 16) scale(1.5) translate(-16 -14)" d="${K}"/></g>`;
const celdas = (filas: string[], color: string): string => `<path fill="${color}" d="${filas.flatMap((f, y) => [...f].map((c, x) => (c === 'x' ? `M${x * 4} ${y * 4}h4v4h-4z` : ''))).join('')}"/>`;

const DIBUJOS: Record<Diseno, (color: string, letra: string) => string> = {
  tecla: (c, l) => tecla(c, l, `<path fill="${c}" d="${COSTADO}"/><path fill="#000" opacity=".42" d="${COSTADO}"/>`),
  oscura: (c) => tecla(NEGRO, legible(c), `<path fill="${c}" d="${COSTADO}"/>`),
  plana: (c, l) => `<g class="pata"><rect width="32" height="32" rx="7.5" fill="${c}"/>${k(l, 1.08)}</g>`,
  redonda: (c, l) => `<g class="pata"><circle cx="16" cy="16" r="16" fill="${c}"/>${k(l, 0.94)}</g>`,
  contorno: (c) => `<g class="pata"><rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="${NEGRO}" stroke="${legible(c)}" stroke-width="3"/>${k(legible(c), 0.88)}</g>`,
  sola: (c) => suelta(legible(c)),
  pixel: (c, l) => `<g class="pata" shape-rendering="crispEdges">${celdas(['.xxxxxx.', 'xxxxxxxx', 'xxxxxxxx', 'xxxxxxxx', 'xxxxxxxx', 'xxxxxxxx', 'xxxxxxxx', '.xxxxxx.'], c)}${celdas(['', '..x..x', '..x.x.', '..xx..', '..xx..', '..x.x.', '..x..x'], l)}</g>`,
};

export const dibujarIcono = (d: Diseno, color: string, clase = ''): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"${clase ? ` class="${clase}"` : ''} aria-hidden="true">${(DIBUJOS[d] ?? DIBUJOS.tecla)(color, encima(color) === '#ffffff' ? '#fff' : NEGRO)}</svg>`;

const MEDIDAS = [16, 20, 24, 32, 40, 48, 64, 256];

/** Cada medida se dibuja desde el trazo, así la de 16 no sale borrosa. En base64, de menor a mayor. */
export async function enPng(d: Diseno, color: string): Promise<string[]> {
  const svg = dibujarIcono(d, color);
  return Promise.all(
    MEDIDAS.map(async (m) => {
      const img = new Image(m, m);
      img.src = `data:image/svg+xml,${encodeURIComponent(svg.replace('<svg ', `<svg width="${m}" height="${m}" `))}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = c.height = m;
      c.getContext('2d')!.drawImage(img, 0, 0, m, m);
      return c.toDataURL('image/png').split(',')[1]!;
    }),
  );
}
