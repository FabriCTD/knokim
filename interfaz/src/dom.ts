import { type Clave, t } from './textos.ts';

export function uno<T extends Element = HTMLElement>(selector: string, desde: ParentNode = document): T {
  const e = desde.querySelector<T>(selector);
  if (!e) throw new Error(`Falta ${selector}`);
  return e;
}

export const todos = (selector: string, desde: ParentNode = document): HTMLElement[] => [...desde.querySelectorAll<HTMLElement>(selector)];

/** Pone en el idioma actual todo lo que está fijo en la página. */
export function traducir(desde: ParentNode = document): void {
  for (const e of todos('[data-t]', desde)) e.textContent = t(e.dataset['t'] as Clave);
  for (const e of todos('[data-ta]', desde)) e.setAttribute('aria-label', t(e.dataset['ta'] as Clave));
  for (const e of todos('[data-tp]', desde)) e.setAttribute('placeholder', t(e.dataset['tp'] as Clave));
}

/** Un botón gris parece prohibido: mientras trabaja conserva su color, lo dice y se mueve. */
export function esperar(b: HTMLButtonElement, texto: string): void {
  b.setAttribute('aria-busy', 'true');
  b.disabled = true;
  b.textContent = texto;
}

const aviso = uno('#aviso');
let reloj = 0;

export function avisar(texto: string): void {
  aviso.textContent = texto;
  aviso.dataset['ver'] = '';
  clearTimeout(reloj);
  reloj = window.setTimeout(() => delete aviso.dataset['ver'], 1800 + texto.length * 45);
}

export const llano = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
