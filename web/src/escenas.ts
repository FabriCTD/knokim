/* Las escenas de la página. Todas arrancan en su estado final: sin JavaScript o con movimiento reducido, se ven terminadas. */
export const todos = <T extends Element>(s: string, en: ParentNode = document): T[] => [...en.querySelectorAll<T>(s)];
export const uno = <T extends Element>(s: string, en: ParentNode = document): T => en.querySelector<T>(s)!;
export const quieto = matchMedia('(prefers-reduced-motion: reduce)');
export const entre = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
const esperar = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const SVG = 'http://www.w3.org/2000/svg';

/** Avisa cuando algo entra y sale de la pantalla. */
export function mientrasSeVe(e: Element, hacer: (si: boolean) => void, margen = '0px'): void {
  new IntersectionObserver(([x]) => hacer(!!x?.isIntersecting), { rootMargin: margen }).observe(e);
}

/* Lo que sigue al scroll */

/** Tapa una parte del lienzo con bloques del color del fondo. Con 0 no hay ninguno y con 1 lo cubren entero, de abajo hacia arriba. */
function bloques(c: HTMLCanvasElement): (p: number) => void {
  const x = c.getContext('2d')!;
  const [fondo, claro] = ['--noche', '--alto'].map((n) => getComputedStyle(c).getPropertyValue(n)) as [string, string];
  let antes = '';
  return (p) => {
    const e = Math.min(devicePixelRatio, 1.5);
    const [w, h] = [Math.round(c.clientWidth * e), Math.round(c.clientHeight * e)];
    const clave = `${w} ${h} ${p.toFixed(3)}`;
    if (!w || clave === antes) return;
    antes = clave;
    if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
    else x.clearRect(0, 0, w, h);
    if (p <= 0) return;
    const lado = Math.max(28 * e, Math.round(h / 20));
    const [cols, filas] = [Math.ceil(w / lado), Math.ceil(h / lado)];
    for (let j = 0; j < filas; j++) {
      for (let i = 0; i < cols; i++) {
        const azar = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1;
        const falta = p * 1.08 - (azar * 0.5 + (1 - (j + 1) / filas) * 0.5);
        if (falta <= 0) continue;
        x.fillStyle = falta < 0.05 ? claro : fondo;
        x.fillRect(i * lado, j * lado, lado, lado);
      }
    }
  };
}

function alBajar(): void {
  const portada = uno<HTMLElement>('.portada');
  const escenario = uno<HTMLElement>('.escenario', portada);
  const fija = matchMedia('(min-width: 900px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)');
  const tapar = bloques(uno('.bloques', portada));
  const entran = todos<HTMLCanvasElement>('.bloques[data-entra]').map((c) => ({ c, pintar: bloques(c) }));
  const filas = todos<HTMLElement>('.muro ul');
  const barra = uno<HTMLElement>('.barra');
  const soles = todos<HTMLElement>('.sol');
  let va = -1;
  let pendiente = 0;

  const cuadro = (): void => {
    pendiente = 0;
    const alto = innerHeight;
    const hasta = fija.matches ? entre(scrollY / Math.max(1, portada.offsetHeight - alto)) : 0;
    // Se acerca de a poco a donde está el scroll, así la rueda del mouse no da saltos.
    va = va < 0 || Math.abs(hasta - va) < 0.001 || !fija.matches ? hasta : va + (hasta - va) * 0.18;
    escenario.style.setProperty('--p', va.toFixed(4));
    escenario.dataset['abierto'] = String(!fija.matches || va > 0.62);
    tapar(fija.matches ? entre((va - 0.12) / 0.6) : 0);
    barra.toggleAttribute('data-solida', fija.matches ? va > 0.5 : scrollY > alto * 0.7);
    for (const { c, pintar } of entran) {
      const r = c.getBoundingClientRect();
      if (r.bottom > 0 && r.top < alto) pintar(quieto.matches ? 0 : 1 - entre((alto - r.top) / (alto * 0.85)));
    }
    if (!quieto.matches) for (const f of filas) {
      const r = f.parentElement!.getBoundingClientRect();
      if (r.bottom > -200 && r.top < alto + 200) f.style.setProperty('--va', ((alto - r.top) / (alto + r.height) - 0.5).toFixed(4));
    }
    if (!quieto.matches) for (const s of soles) {
      const r = s.parentElement!.getBoundingClientRect();
      if (r.bottom > 0 && r.top < alto) s.style.setProperty('--d', entre((alto * 0.35 - r.top) / (alto * 0.9)).toFixed(4));
    }
    if (va !== hasta) pedir();
  };
  const pedir = (): void => void (pendiente ||= requestAnimationFrame(cuadro));
  addEventListener('scroll', pedir, { passive: true });
  addEventListener('resize', pedir);
  for (const m of [fija, quieto]) m.addEventListener('change', pedir);
  cuadro();
}

/* Los cables por donde viajan los mundos y los mods */

type Punto = [x: number, y: number];

function cables(): void {
  const red = uno<HTMLElement>('.red');
  const svg = uno<SVGSVGElement>('svg', red);
  const [origenes, llegan] = ['.origenes li', '.llegan li'].map((s) => todos<HTMLElement>(s, red)) as [HTMLElement[], HTMLElement[]];
  const llave = uno<HTMLElement>('.llave', red);
  const pausa = uno<HTMLButtonElement>('[data-pausa]', red);
  const cosas = JSON.parse(red.dataset['cosas']!) as string[][];
  let entradas: SVGPathElement[] = [];
  let salidas: SVGPathElement[] = [];
  let [viva, pausada, turno, ultimo] = [false, false, 0, 0];
  const viajes = new Set<{ img: HTMLElement; camino: number; tipo: number; t: number; adentro: boolean }>();
  const cuentas = llegan.map(() => 0);

  const camino = (puntos: Punto[]): SVGPathElement => {
    const d = `M${puntos.map((p) => p.map(Math.round).join(' ')).join('L')}`;
    const [base, luz] = ['cable', 'luz'].map((c) => {
      const e = document.createElementNS(SVG, 'path');
      e.setAttribute('class', c);
      e.setAttribute('d', d);
      svg.append(e);
      return e;
    }) as [SVGPathElement, SVGPathElement];
    luz.style.strokeDasharray = `56 ${base.getTotalLength() + 60}`;
    luz.style.strokeDashoffset = '60';
    return luz;
  };

  /** Une cada lugar con la tecla en ángulo recto. Los de afuera doblan más cerca de ella: así no se cruzan. */
  const trazar = (): void => {
    const r = red.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    svg.replaceChildren();
    const parado = r.height > r.width;
    const punta = (e: HTMLElement): Element => e.querySelector('img') ?? e.firstElementChild!;
    const medio = (e: Element): Punto => {
      const b = e.getBoundingClientRect();
      return [b.left - r.left + b.width / 2, b.top - r.top + b.height / 2];
    };
    const k = medio(llave);
    const tam = llave.offsetWidth;
    const orilla = (e: Element, signo: number): number => {
      const b = e.getBoundingClientRect();
      const [de, a] = parado ? [b.top - r.top, b.bottom - r.top] : [b.left - r.left, b.right - r.left];
      return signo > 0 ? a + 2 : de - 12;
    };
    const unir = (e: HTMLElement, i: number, n: number, signo: number): Punto[] => {
      const o = medio(punta(e));
      const lejos = i - (n - 1) / 2;
      const [a, b] = (parado ? [1, 0] : [0, 1]) as [0 | 1, 0 | 1];
      const borde = k[a] - signo * tam * 0.44;
      const llega = k[b] + (lejos * tam * 0.72) / n;
      const desde = orilla(punta(e), signo);
      const dobla = borde - signo * (Math.abs(borde - desde) * (0.62 - (Math.abs(lejos) / n) * 0.9));
      const p = (x: number, y: number): Punto => (parado ? [y, x] : [x, y]);
      return [p(desde, o[b]), p(dobla, o[b]), p(dobla, llega), p(borde, llega)];
    };
    entradas = origenes.map((e, i) => camino(unir(e, i, origenes.length, 1)));
    salidas = llegan.map((e, i) => camino(unir(e, i, llegan.length, -1).reverse()));
  };

  const mandar = (): void => {
    const tipo = [1, 0, 1, 1, 2, 1, 3][turno % 7]!;
    const img = document.createElement('img');
    img.alt = '';
    img.className = 'viaja';
    img.src = cosas[tipo]![turno % cosas[tipo]!.length]!;
    red.append(img);
    viajes.add({ img, camino: (turno * 3) % origenes.length, tipo, t: 0, adentro: false });
    turno++;
  };

  const cuadro = (ahora: number): void => {
    if (!viva || pausada) return;
    const dt = Math.min(0.05, (ahora - ultimo) / 1000);
    if (Math.floor(ahora / 520) !== Math.floor(ultimo / 520) && viajes.size < 9) mandar();
    ultimo = ahora;
    for (const v of viajes) {
      v.t += dt / (v.adentro ? 0.9 : 1.7);
      const c = (v.adentro ? salidas[v.tipo] : entradas[v.camino])!;
      const largo = c.getTotalLength();
      const t = entre(v.adentro ? 1 - (1 - v.t) ** 2 : v.t < 0.5 ? 2 * v.t * v.t : 1 - (2 - 2 * v.t) ** 2 / 2);
      const p = c.getPointAtLength(t * largo);
      v.img.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${entre(v.adentro ? v.t * 6 : Math.min(v.t * 8, (1 - v.t) * 9), 0, 1)})`;
      c.style.strokeDashoffset = String(60 - t * (largo + 60));
      if (v.t < 1) continue;
      if (!v.adentro) {
        Object.assign(v, { adentro: true, t: 0 });
        llave.animate([{ transform: 'none' }, { transform: 'translateY(5px) scale(.97)' }, { transform: 'none' }], { duration: 200 });
      } else {
        v.img.remove();
        viajes.delete(v);
        uno('b', llegan[v.tipo]!).textContent = String(++cuentas[v.tipo]!);
        uno('b', llegan[v.tipo]!).animate([{ transform: 'translateY(-7px) scale(1.14)' }, {}], { duration: 320, easing: 'ease-out' });
      }
    }
    requestAnimationFrame(cuadro);
  };
  const arrancar = (): void => {
    if (!viva || pausada) return;
    ultimo = performance.now();
    requestAnimationFrame(cuadro);
  };

  new ResizeObserver(() => {
    for (const v of viajes) v.img.remove();
    viajes.clear();
    trazar();
  }).observe(red);
  if (quieto.matches) return;
  const textos = [pausa.textContent!, pausa.dataset['seguir']!];
  pausa.hidden = false;
  pausa.addEventListener('click', () => {
    pausada = !pausada;
    pausa.textContent = textos[Number(pausada)]!;
    arrancar();
  });
  mientrasSeVe(red, (si) => {
    const estaba = viva;
    viva = si;
    if (!estaba) arrancar();
  });
}

/* El mod que falla, buscado de a mitades como lo hace el launcher */

function mitades(): void {
  const caja = uno<HTMLElement>('.mitades');
  const teclas = todos<HTMLElement>('.teclas i', caja);
  const estado = uno('[role=status]', caja);
  const boton = uno<HTMLButtonElement>('[data-mitades]', caja);
  const dice = JSON.parse(caja.dataset['textos']!) as Record<'abre' | 'falla' | 'uno' | 'listo', string>;
  const decir = (cual: keyof typeof dice, n = 0, q = 0): void => void (estado.textContent = dice[cual].replace('{n}', String(n)).replace('{q}', String(q)));
  let va = 0;

  const buscar = async (): Promise<void> => {
    const mia = ++va;
    const pausa = async (ms: number): Promise<boolean> => (await esperar(quieto.matches ? ms / 3 : ms), mia === va);
    const malo = Math.floor(Math.random() * teclas.length);
    let sospechosos = teclas.map((_, i) => i);
    const buenos = new Set<number>();
    const pintar = (prendidos: (i: number) => boolean): void => teclas.forEach((e, i) => {
      e.dataset['es'] = buenos.has(i) ? 'bueno' : prendidos(i) ? 'prueba' : 'apagado';
      e.style.transitionDelay = `${(i % 8) * 18}ms`;
    });
    pintar(() => true);
    decir('listo');
    if (!(await pausa(1500))) return;
    for (let n = 1; n <= 5; n++) {
      const prueba = sospechosos.slice(0, sospechosos.length / 2);
      pintar((i) => prueba.includes(i));
      if (!(await pausa(900))) return;
      const abre = !prueba.includes(malo);
      if (abre) for (const i of prueba) buenos.add(i);
      sospechosos = sospechosos.filter((i) => prueba.includes(i) !== abre);
      if (sospechosos.length === 1) break;
      pintar((i) => sospechosos.includes(i));
      decir(abre ? 'abre' : 'falla', n, sospechosos.length);
      if (!(await pausa(1700))) return;
    }
    teclas.forEach((e, i) => (e.dataset['es'] = i === malo ? 'malo' : 'bueno'));
    decir('uno', 5);
  };
  boton.hidden = false;
  boton.addEventListener('click', () => void buscar());
  let visto = false;
  mientrasSeVe(uno('.teclas', caja), (si) => {
    if (!si || visto) return;
    visto = true;
    void buscar();
  }, '0px 0px -20% 0px');
}

/* La carrera, a la velocidad medida */

function carrera(): void {
  const tabla = uno<HTMLElement>('.numeros table');
  const boton = uno<HTMLButtonElement>('[data-correr]');
  const correr = (): void => {
    delete tabla.dataset['corre'];
    void tabla.offsetWidth;
    tabla.dataset['corre'] = '';
  };
  if (quieto.matches) return;
  boton.hidden = false;
  boton.addEventListener('click', correr);
  let visto = false;
  mientrasSeVe(tabla, (si) => {
    if (!si || visto) return;
    visto = true;
    correr();
  }, '0px 0px -30% 0px');
}

export function escenas(): void {
  alBajar();
  cables();
  mitades();
  carrera();
}
