import { Figura, cargar, retrato } from '../../interfaz/src/figura.ts';
import { entre, mientrasSeVe, quieto, todos, uno } from './escenas.ts';

/* El personaje: lleva puesto el color elegido y sigue al mouse con la cabeza */

/** Los amarillos que usa herramientas/skin.py, con lo que se le mezcla al color elegido para llegar a cada uno. */
const AMARILLOS: [rgb: [number, number, number], con: number, cuanto: number][] = [[[255, 214, 10], 0, 0], [[255, 228, 92], 255, 0.3], [[166, 138, 16], 14, 0.38], [[125, 104, 13], 14, 0.55]];

function tenir(img: HTMLImageElement, color: string): string {
  const c = document.createElement('canvas');
  [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  const datos = g.getImageData(0, 0, c.width, c.height);
  const nuevo = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  for (let i = 0; i < datos.data.length; i += 4) {
    const tono = AMARILLOS.find(([rgb]) => rgb.every((v, k) => v === datos.data[i + k]));
    if (tono) nuevo.forEach((v, k) => (datos.data[i + k] = v + (tono[1] - v) * tono[2]));
  }
  g.putImageData(datos, 0, 0);
  return c.toDataURL();
}

let vestir: (color: string) => void = () => undefined;
export const colorDelPersonaje = (color: string): void => vestir(color);

function personaje(): void {
  const seccion = uno<HTMLElement>('.color');
  const ropa = todos<HTMLButtonElement>('[data-ropa]', seccion);
  const lugares = todos<HTMLElement>('[data-figura]');
  const figuras = new Map<HTMLElement, Figura>();
  let color = '#ffd60a';
  let puesta = 0;
  let pedido = 0;

  const poner = async (gira = true): Promise<void> => {
    const mio = ++pedido;
    const imagenes = await Promise.all(ropa.map((b) => cargar(`${seccion.dataset['skins']}${b.dataset['ropa']}.png`)));
    if (mio !== pedido) return;
    const pintadas = imagenes.map((i) => tenir(i, color));
    ropa.forEach((b, i) => {
      b.ariaPressed = String(i === puesta);
      void cargar(pintadas[i]!).then((img) => mio === pedido && retrato(img, false, uno<HTMLCanvasElement>('canvas', b)));
    });
    await Promise.all([...figuras.values()].map((f) => f.poner(pintadas[puesta]!, false, gira)));
  };
  vestir = (c) => {
    color = c;
    if (figuras.size) void poner(false);
  };
  ropa.forEach((b, i) => b.addEventListener('click', () => {
    puesta = i;
    void poner();
  }));

  const nacer = (lugar: HTMLElement): void => {
    if (figuras.has(lugar)) return;
    let f: Figura;
    try {
      f = new Figura(() => quieto.matches);
    } catch {
      // Sin WebGL queda la luna sola.
      return;
    }
    const c = f.lienzo;
    const nombre = lugar.dataset['figura']!;
    if (nombre) {
      c.tabIndex = 0;
      c.setAttribute('role', 'img');
      c.ariaLabel = nombre;
    } else c.ariaHidden = 'true';
    let desde = 0;
    c.addEventListener('pointerdown', (e) => (desde = e.clientX));
    c.addEventListener('click', (e) => Math.abs(e.clientX - desde) < 5 && f.saludar());
    lugar.append(c);
    figuras.set(lugar, f);
    void poner(false);
  };
  for (const lugar of lugares) {
    let saludo = false;
    mientrasSeVe(lugar, (si) => si && nacer(lugar), '500px');
    mientrasSeVe(lugar, (si) => {
      const f = figuras.get(lugar);
      if (!f) return;
      f.visible = si;
      if (si && !saludo) setTimeout(() => f.saludar(), 500);
      saludo ||= si;
    });
  }
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    for (const f of figuras.values()) {
      const r = f.lienzo.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      f.mirar(entre((e.clientX - r.left - r.width / 2) / (innerWidth * 0.45), -1, 1), entre((e.clientY - r.top - r.height * 0.25) / (innerHeight * 0.6), -1, 1));
    }
  }, { passive: true });
  void poner(false);
}

/* Lo que hace, haciéndolo */

/** Lo corre una vez al aparecer, para que se note que está vivo. */
function alVerse(e: Element, hacer: () => void): void {
  let visto = quieto.matches;
  mientrasSeVe(e, (si) => {
    if (!si || visto) return;
    visto = true;
    hacer();
  }, '0px 0px -25% 0px');
}

function hace(): void {
  const caja = uno<HTMLElement>('.hace');
  const dice = JSON.parse(caja.dataset['textos']!) as Record<string, string>;
  const decir = (cual: string, con: Record<string, string> = {}): string => dice[cual]!.replace(/\{(\w)\}/g, (_, k: string) => con[k] ?? '');
  const num = (n: number): string => n.toLocaleString(document.documentElement.lang, { maximumFractionDigits: 2 });
  const elegir = (lista: HTMLButtonElement[], b: HTMLButtonElement): void => lista.forEach((x) => (x.ariaPressed = String(x === b)));

  const volver = uno<HTMLElement>('.volver', caja);
  const dias = todos<HTMLButtonElement>('[data-dia]', volver);
  const iconos = todos<HTMLElement>('.iconos img', volver);
  const ir = (n: number): void => {
    const cuantos = iconos.length - (dias.length - 1 - n);
    elegir(dias, dias[n]!);
    volver.toggleAttribute('data-roto', n === dias.length - 1);
    iconos.forEach((e, i) => e.toggleAttribute('data-fuera', i >= cuantos));
    uno('[role=status]', volver).textContent = n === dias.length - 1 ? dice['roto']! : decir('vuelta', { d: document.documentElement.lang === 'es' ? dias[n]!.textContent!.toLowerCase() : dias[n]!.textContent!, n: String(cuantos) });
  };
  dias.forEach((b, n) => b.addEventListener('click', () => ir(n)));
  ir(dias.length - 1);
  alVerse(volver, () => setTimeout(() => volver.hasAttribute('data-roto') && ir(3), 1600));

  const server = uno<HTMLElement>('.server', caja);
  const entrar = uno<HTMLButtonElement>('[data-entrar]', server);
  const estado = uno('[role=status]', server);
  let turno = 0;
  const revisar = (): void => {
    const mio = ++turno;
    const paso = (ms: number, cual: string, es: string): void => void setTimeout(() => {
      if (mio !== turno) return;
      server.dataset['paso'] = es;
      estado.textContent = dice[cual]!;
    }, ms);
    paso(0, 'mira', 'mira');
    paso(1100, 'falta', 'falta');
    paso(3000, 'listo', 'listo');
  };
  entrar.addEventListener('click', revisar);
  alVerse(server, revisar);

  const ram = uno<HTMLElement>('.ram', caja);
  const cuantos = uno<HTMLInputElement>('input', ram);
  const calcular = (): void => {
    const n = Number(cuantos.value);
    // La misma cuenta que `ideal` en nucleo/src/rendimiento.rs, con mods de 1,5 MB y 16 GB en la PC.
    const mb = Math.min(8192, Math.ceil((2048 + n * 16 + n * 1.5 * 4) / 256) * 256);
    uno('output', ram).textContent = decir('mods', { n: String(n) });
    uno('b', ram).textContent = decir('da', { n: num(mb / 1024) });
    ram.style.setProperty('--va', String(mb / 8192));
  };
  cuantos.addEventListener('input', calcular);
  calcular();

  const loaders = uno<HTMLElement>('.loaders', caja);
  const marcas = todos<HTMLButtonElement>('[data-loader]', loaders);
  let bajando = 0;
  const instalar = (b: HTMLButtonElement): void => {
    clearTimeout(bajando);
    for (const x of marcas) delete x.dataset['va'];
    void b.offsetWidth;
    b.dataset['va'] = '';
    const l = b.ariaLabel!;
    uno('[role=status]', loaders).textContent = decir('baja', { l });
    bajando = window.setTimeout(() => (uno('[role=status]', loaders).textContent = decir('loader', { l })), quieto.matches ? 0 : 1100);
  };
  for (const b of marcas) b.addEventListener('click', () => instalar(b));
  alVerse(loaders, () => instalar(marcas[2]!));

  const anio = uno<HTMLElement>('.anio', caja);
  alVerse(anio, () => {
    const b = uno<HTMLElement>('[data-horas]', anio);
    const total = Number(b.dataset['horas']);
    anio.dataset['crece'] = '';
    const de = performance.now();
    const contar = (t: number): void => {
      const p = entre((t - de) / 1400);
      b.textContent = decir('horas', { n: num(Math.round(total * (1 - (1 - p) ** 3))) });
      if (p < 1) requestAnimationFrame(contar);
    };
    requestAnimationFrame(contar);
  });

  const cuentas = uno<HTMLElement>('.cuentas', caja);
  const gente = todos<HTMLButtonElement>('[data-cuenta]', cuentas);
  for (const b of gente) b.addEventListener('click', () => {
    elegir(gente, b);
    uno('[role=status]', cuentas).textContent = decir('cuenta', { c: b.dataset['cuenta']! });
  });

  const gusto = uno<HTMLElement>('.gusto', caja);
  for (const e of todos<HTMLInputElement>('[data-pone]', gusto)) e.addEventListener('input', () => gusto.style.setProperty(e.dataset['pone']!, e.value));
}

export function vida(): void {
  personaje();
  hace();
}
