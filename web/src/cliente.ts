import { armarTapa } from '../../interfaz/src/tapa.ts';
import { escenas } from './escenas.ts';
import { colorDelPersonaje, vida } from './vivo.ts';

const uno = <T extends HTMLElement>(s: string, en: ParentNode = document): T => en.querySelector<T>(s)!;
const raiz = document.documentElement.style;

const aviso = document.querySelector<HTMLDialogElement>('.bajando');
// El enlace sigue su curso y baja el archivo; esto solo muestra qué va a decir Windows al abrirlo.
for (const a of document.querySelectorAll('[data-bajar]')) a.addEventListener('click', () => aviso?.showModal());
aviso?.addEventListener('click', (e) => e.target === aviso && aviso.close());

/* La portada: el mismo fondo que el launcher, y también cambia al tocarlo */

interface Foto { foto: string; shader: string; autor: string; pagina: string }
const portada = uno('.portada');
const vivo = uno('.vivo');
const lienzo = uno<HTMLCanvasElement>('.tapa', portada);
const fotos = JSON.parse(portada.dataset['fotos']!) as Foto[];
const ruta = (f: Foto): string => `${portada.dataset['escenas']}${f.foto}.webp`;
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
let va = 0;

function armarPortada(): void {
  const tapa = armarTapa(lienzo, quieto.matches);
  quieto.addEventListener('change', () => (tapa.quieto = quieto.matches));
  new ResizeObserver(() => tapa.medir()).observe(lienzo);
  tapa.medir();
  const credito = uno<HTMLAnchorElement>('.credito a', portada);
  const seguir = (): void => tapa.preparar(ruta(fotos[(va + 1) % fotos.length]!));
  const otra = async (x: number, y: number): Promise<void> => {
    va = (va + 1) % fotos.length;
    const f = fotos[va]!;
    portada.dataset['espera'] = '';
    const llego = await tapa.mostrar(ruta(f), x, y, true).then(() => true, () => false);
    if (fotos[va] !== f) return;
    delete portada.dataset['espera'];
    if (!llego) return;
    lienzo.classList.add('listo');
    seguir();
    credito.href = f.pagina;
    credito.textContent = credito.dataset['plantilla']!.replace('{s}', f.shader).replace('{a}', f.autor);
  };
  void tapa.mostrar(ruta(fotos[0]!), 0.5, 0.4).then(() => {
    lienzo.classList.add('listo');
    seguir();
  }, () => undefined);
  const lugar = (e: MouseEvent): [number, number] => {
    const r = lienzo.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  portada.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a, button, .probar') || getSelection()?.toString() || e.clientY > innerHeight) return;
    // El borde del launcher que asoma abajo invita a tocarlo: lleva hasta él.
    if (vivo.getBoundingClientRect().top < e.clientY) return uno('#probar').scrollIntoView();
    void otra(...lugar(e));
  });
  portada.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const [x, y] = lugar(e);
    tapa.tocar(x, y);
    tapa.mirar(x - 0.5, y - 0.5);
  });
  portada.addEventListener('pointerleave', () => tapa.tocar());
  const boton = uno<HTMLButtonElement>('[data-otra-foto]', portada);
  boton.hidden = false;
  boton.addEventListener('click', () => void otra(0.5, 0.5));
}

/* El launcher adentro de la página */

let demo: HTMLIFrameElement | undefined;

// En pantallas chicas queda la captura: el launcher es de escritorio y ahí no se podría usar.
const grande = matchMedia('(min-width: 900px)');
let cerca = false;
function abrirDemo(): void {
  if (demo || !cerca || !grande.matches) return;
  demo = document.createElement('iframe');
  demo.src = vivo.dataset['demo']!;
  demo.title = vivo.dataset['nombre']!;
  vivo.append(demo);
}
grande.addEventListener('change', abrirDemo);
new IntersectionObserver(([e], mira) => {
  if (!e?.isIntersecting) return;
  mira.disconnect();
  cerca = true;
  abrirDemo();
}, { rootMargin: '600px' }).observe(vivo);

addEventListener('message', (e: MessageEvent<{ listo?: true; color?: string; sobre?: string }>) => {
  if (e.source !== demo?.contentWindow || e.origin !== location.origin) return;
  if (e.data.listo) {
    demo!.classList.add('listo');
    uno<HTMLImageElement>('img', vivo).alt = '';
  }
  // Si cambian el color del launcher, la página lo sigue.
  if (!e.data.color) return;
  pintar(e.data.color, e.data.sobre!);
});

/* El color, compartido con el launcher de la página */

const colores = [...document.querySelectorAll<HTMLButtonElement>('[data-color]')];
function pintar(color: string, sobre: string): void {
  raiz.setProperty('--acento', color);
  raiz.setProperty('--sobre', sobre);
  colorDelPersonaje(color);
  for (const b of colores) b.ariaPressed = String(b.dataset['color'] === color.toLowerCase());
}
for (const b of colores) b.addEventListener('click', () => {
  const color = b.dataset['color']!;
  pintar(color, '#141414');
  demo?.contentWindow?.postMessage({ color }, location.origin);
});

escenas();
vida();

// Apenas está la primera foto: esperar a toda la página dejaba el clic muerto en las PC lentas.
const primera = uno<HTMLImageElement>('.foto img', portada);
if (primera.complete) armarPortada();
else for (const e of ['load', 'error']) primera.addEventListener(e, armarPortada, { once: true });
