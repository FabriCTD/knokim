/** El nombre de lo que hay bajo el cursor, al instante. El `title` de Windows tarda un segundo y no sale con el teclado. */
const caja = document.createElement('div');
caja.className = 'cartelito';
// En la capa de arriba, para que también se vea sobre un diálogo.
caja.popover = 'manual';
caja.setAttribute('aria-hidden', 'true');
document.body.append(caja);

let de: HTMLElement | null = null;

function mostrar(e: HTMLElement | null): void {
  if (e === de) return;
  de = e;
  caja.hidePopover();
  if (!e) return;
  caja.textContent = e.dataset['nombre']!;
  caja.showPopover();
  const r = e.getBoundingClientRect();
  // Lo que se agranda al apuntarlo no tiene que taparlo.
  const aire = 8 + e.offsetHeight * 0.15;
  const arriba = r.top - aire - caja.offsetHeight;
  const x = r.left + r.width / 2 - caja.offsetWidth / 2;
  caja.style.left = `${Math.round(Math.max(8, Math.min(x, innerWidth - caja.offsetWidth - 8)))}px`;
  caja.style.top = `${Math.round(arriba < 8 ? r.bottom + aire : arriba)}px`;
}

const con = (e: EventTarget | null): HTMLElement | null => (e as Element | null)?.closest?.<HTMLElement>('[data-nombre]') ?? null;

document.addEventListener('pointerover', (e) => mostrar(con(e.target)));
document.documentElement.addEventListener('pointerleave', () => mostrar(null));
document.addEventListener('focusin', (e) => mostrar((e.target as Element).matches(':focus-visible') ? con(e.target) : null));
document.addEventListener('focusout', () => mostrar(null));
document.addEventListener('pointerdown', () => mostrar(null));
document.addEventListener('scroll', () => mostrar(null), { capture: true, passive: true });
document.addEventListener('keydown', (e) => e.key === 'Escape' && mostrar(null));
