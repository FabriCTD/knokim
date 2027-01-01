import { ULTIMA } from './sitio.ts';

const todos = <T extends HTMLElement>(s: string): T[] => [...document.querySelectorAll<T>(s)];
const raiz = document.documentElement.style;

/** Pide a GitHub la última versión y apunta los botones directo al .exe. Si no contesta, queda lo que ya dice la página. */
async function versionActual(): Promise<void> {
  const r = await fetch(ULTIMA, { headers: { accept: 'application/vnd.github+json' } });
  if (!r.ok) return;
  const v = (await r.json()) as { tag_name: string; assets: { name: string; browser_download_url: string; size: number }[] };
  const exe = v.assets.find((a) => a.name.endsWith('.exe'));
  if (!exe) return;
  for (const caja of todos('[data-descarga]')) {
    const boton = caja.querySelector<HTMLAnchorElement>('[data-bajar]')!;
    boton.href = exe.browser_download_url;
    boton.hidden = false;
    caja.querySelector<HTMLElement>('[data-codigo]')!.hidden = false;
    caja.querySelectorAll<HTMLElement>('[data-probar]').forEach((a) => (a.hidden = true));
    caja.nextElementSibling!.textContent = caja.dataset['version']!.replace('{v}', v.tag_name.replace(/^v/, '')).replace('{mb}', (exe.size / 1048576).toFixed(0));
  }
}
versionActual().catch(() => undefined);

const vivo = document.querySelector<HTMLElement>('.vivo')!;
let demo: HTMLIFrameElement | undefined;

// En pantallas chicas queda la captura: el launcher es de escritorio y ahí no se podría usar.
const grande = matchMedia('(min-width: 900px)');
function abrirDemo(): void {
  if (demo || !grande.matches) return;
  demo = document.createElement('iframe');
  demo.src = vivo.dataset['demo']!;
  demo.title = vivo.dataset['nombre']!;
  vivo.append(demo);
}
grande.addEventListener('change', abrirDemo);
if (document.readyState === 'complete') abrirDemo();
else addEventListener('load', abrirDemo, { once: true });

function marcar(color: string): void {
  for (const b of todos('[data-color]')) b.ariaPressed = String(b.dataset['color'] === color);
}

addEventListener('message', (e: MessageEvent<{ listo?: true; color?: string; sobre?: string; claro?: string }>) => {
  if (e.source !== demo?.contentWindow || e.origin !== location.origin) return;
  if (e.data.listo) {
    demo!.classList.add('listo');
    vivo.querySelector('img')!.alt = '';
  }
  if (!e.data.color) return;
  for (const n of ['acento', 'sobre', 'claro'] as const) raiz.setProperty(`--${n}`, e.data[n === 'acento' ? 'color' : n]!);
  marcar(e.data.color);
});

for (const b of todos('[data-color]')) {
  b.addEventListener('click', () => {
    const color = b.dataset['color']!;
    raiz.setProperty('--acento', color);
    raiz.setProperty('--claro', color);
    marcar(color);
    demo?.contentWindow?.postMessage({ color }, location.origin);
  });
}

const peso = document.querySelector<HTMLElement>('.peso')!;
const jugar = document.querySelector<HTMLButtonElement>('[data-jugar]')!;
function pesar(jugando: boolean): void {
  peso.toggleAttribute('data-jugando', jugando);
  peso.querySelector('b')!.textContent = jugando ? '26 MB' : '390 MB';
  peso.querySelector('span')!.textContent = peso.dataset[jugando ? 'cerrado' : 'abierto']!;
  jugar.textContent = jugar.dataset[jugando ? 'salirTexto' : 'jugarTexto']!;
}
jugar.hidden = false;
pesar(false);
jugar.addEventListener('click', () => pesar(!peso.hasAttribute('data-jugando')));
