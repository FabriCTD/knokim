/** Dibuja solo las filas que se ven: con 500 mods hay unas 20 en pantalla. */
export class Lista<T> {
  private datos: T[] = [];
  private desde = -1;
  private hasta = -1;
  private pendiente = 0;
  private readonly lienzo = document.createElement('div');

  constructor(
    private readonly caja: HTMLElement,
    private readonly alto: number,
    private readonly fila: (dato: T, i: number) => string,
    private readonly alFinal?: () => void,
  ) {
    this.lienzo.className = 'virtual';
    caja.replaceChildren(this.lienzo);
    caja.addEventListener('scroll', () => {
      this.pendiente ||= requestAnimationFrame(() => {
        this.pendiente = 0;
        this.pintar();
      });
    });
    new ResizeObserver(() => this.pintar()).observe(caja);
  }

  poner(datos: T[], arriba = true): void {
    this.datos = datos;
    this.lienzo.style.height = `${datos.length * this.alto}px`;
    if (arriba) this.caja.scrollTop = 0;
    this.desde = -1;
    this.pintar();
  }

  private pintar(): void {
    const desde = Math.max(0, Math.floor(this.caja.scrollTop / this.alto) - 4);
    const hasta = Math.min(this.datos.length, Math.ceil((this.caja.scrollTop + this.caja.clientHeight) / this.alto) + 4);
    if (hasta === this.datos.length && this.datos.length) this.alFinal?.();
    if (desde === this.desde && hasta === this.hasta) return;
    [this.desde, this.hasta] = [desde, hasta];
    const foco = document.activeElement?.closest<HTMLElement>('[data-fila]')?.dataset['fila'];
    this.lienzo.innerHTML = this.datos
      .slice(desde, hasta)
      .map((d, i) => `<div data-fila="${desde + i}" style="transform:translateY(${(desde + i) * this.alto}px);height:${this.alto}px">${this.fila(d, desde + i)}</div>`)
      .join('');
    if (foco) this.lienzo.querySelector<HTMLElement>(`[data-fila="${foco}"] button`)?.focus({ preventScroll: true });
  }
}
