import { uno } from './dom.ts';
import { limpiar, t } from './textos.ts';

type Hsv = [h: number, s: number, v: number];

const aHex = ([h, s, v]: Hsv): string => {
  const f = (n: number): string => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${f(5)}${f(3)}${f(1)}`;
};

const deHex = (hex: string): Hsv => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const [M, m] = [Math.max(r, g, b), Math.min(r, g, b)];
  const c = M - m;
  const h = !c ? 0 : M === r ? ((g - b) / c + 6) % 6 : M === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return [h * 60, M ? c / M : 0, M];
};

export const htmlSelector = (color: string): string => `<div class="selector" data-color-actual="${limpiar(color)}">
  <div class="cuadro-color" role="slider" tabindex="0" aria-label="${t('intensidad')}" aria-valuemin="0" aria-valuemax="100"><i></i></div>
  <input type="range" class="tonos" min="0" max="359" aria-label="${t('tono_color')}">
  <input type="text" class="hex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="${t('codigo_color')}"></div>`;

/** Mientras se arrastra solo se pinta; `soltar` llega una vez, al terminar, y ahí se guarda. */
export function prepararSelector(caja: HTMLElement, pintar: (hex: string) => void, soltar: (hex: string) => void): void {
  const [cuadro, tonos, hex] = [uno('.cuadro-color', caja), uno<HTMLInputElement>('.tonos', caja), uno<HTMLInputElement>('.hex', caja)];
  let c = deHex(caja.dataset['colorActual']!);
  let pendiente = 0;
  const dibujar = (): void => {
    cuadro.style.setProperty('--h', String(c[0]));
    cuadro.style.setProperty('--x', `${c[1] * 100}%`);
    cuadro.style.setProperty('--y', `${(1 - c[2]) * 100}%`);
    cuadro.setAttribute('aria-valuenow', String(Math.round(c[1] * 100)));
    cuadro.setAttribute('aria-valuetext', aHex(c));
    tonos.value = String(Math.round(c[0]));
    if (document.activeElement !== hex) hex.value = aHex(c);
  };
  const cambio = (): void => {
    pendiente ||= requestAnimationFrame(() => {
      pendiente = 0;
      dibujar();
      pintar(aHex(c));
    });
  };
  const apuntar = (e: PointerEvent): void => {
    const r = cuadro.getBoundingClientRect();
    const entre = (n: number): number => Math.max(0, Math.min(1, n));
    c = [c[0], entre((e.clientX - r.left) / r.width), 1 - entre((e.clientY - r.top) / r.height)];
    cambio();
  };
  cuadro.addEventListener('pointerdown', (e) => {
    cuadro.setPointerCapture(e.pointerId);
    apuntar(e);
  });
  cuadro.addEventListener('pointermove', (e) => cuadro.hasPointerCapture(e.pointerId) && apuntar(e));
  cuadro.addEventListener('lostpointercapture', () => soltar(aHex(c)));
  cuadro.addEventListener('keydown', (e) => {
    const [x, y] = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key] ?? [0, 0];
    if (!x && !y) return;
    e.preventDefault();
    c = [c[0], Math.max(0, Math.min(1, c[1] + x * 0.04)), Math.max(0, Math.min(1, c[2] + y * 0.04))];
    cambio();
    soltar(aHex(c));
  });
  tonos.addEventListener('input', () => {
    // Un gris o un negro no tienen tono: se sube la intensidad para que mover la barra haga algo.
    c = [Number(tonos.value), c[1] || 0.8, c[2] || 0.9];
    cambio();
  });
  tonos.addEventListener('change', () => soltar(aHex(c)));
  hex.addEventListener('input', () => {
    const h = hex.value.startsWith('#') ? hex.value : `#${hex.value}`;
    if (!/^#[\da-f]{6}$/i.test(h)) return;
    c = deHex(h);
    cambio();
    soltar(h.toLowerCase());
  });
  dibujar();
}
