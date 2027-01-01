// Las pantallas en cada tema, con la demo de la web: node pruebas/temas.mjs [tema] (antes, npm run demo en web/)
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const s = createServer(async (q, r) => {
  const ruta = new URL(q.url, 'http://x').pathname;
  await readFile(`web/public${ruta}`).then((b) => r.writeHead(200, { 'content-type': TIPOS[extname(ruta)] ?? 'application/octet-stream' }).end(b), () => r.writeHead(404).end());
}).listen(0, '127.0.0.1');
await new Promise((r) => s.once('listening', r));
const nav = await chromium.launch({ channel: 'msedge' });
const LUZ = `(() => { const c = (x) => { const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); g.fillStyle = x; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data]; };
  const l = (v) => v.slice(0, 3).map((n) => ((n /= 255) <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)).reduce((a, n, i) => a + n * [0.2126, 0.7152, 0.0722][i], 0);
  const mal = new Map();
  for (const e of document.querySelectorAll('.pagina *, .abajo *, .config-caja *, aside *')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest(':disabled, .mini')) continue;
    let p = e, f = ''; while (p && !f) { const b = getComputedStyle(p); if (b.backgroundImage !== 'none') break; if (c2(b.backgroundColor)) f = b.backgroundColor; p = p.parentElement; }
    if (!f) continue; const [a, b] = [l(c(getComputedStyle(e).color)), l(c(f))]; const k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (k < 4.5) mal.set(e.className + '|' + e.tagName + '|' + e.textContent.trim().slice(0, 24), k.toFixed(1)); }
  function c2(x) { const d = document.createElement('canvas').getContext('2d'); d.clearRect(0, 0, 1, 1); d.fillStyle = x; d.fillRect(0, 0, 1, 1); return d.getImageData(0, 0, 1, 1).data[3] > 250; }
  return [...mal].map((x) => x.join(' ')); })()`;
await Promise.all((process.argv[2] ? [process.argv[2]] : ['oscuro', 'claro', 'oled']).map(async (tema) => {
  const p = await nav.newPage({ viewport: { width: 1280, height: 780 } });
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => console.log('MAL', tema, String(e)));
  const foto = async (n) => { await p.waitForTimeout(900); await p.screenshot({ path: `datos/tema-${tema}-${n}.png` }); const m = await p.evaluate(LUZ); console.log(tema, n, m.length ? m.slice(0, 8) : 'se lee todo'); };
  await p.goto(`http://127.0.0.1:${s.address().port}/demo/index.html?i=es&completo&tema=${tema}`);
  await p.waitForSelector('.personaje[data-listo]');
  await p.mouse.move(560, 300);
  await foto('inicio');
  for (const d of ['mods', 'skins', 'perfil', 'crear']) { await p.locator(`[data-nav=${d}]`).first().dispatchEvent('click'); await foto(d); }
  await p.locator('[data-nav=configurar]').first().dispatchEvent('click');
  await p.locator('.config nav button', { hasText: 'Color' }).first().click().catch((e) => console.log(String(e).slice(0, 120)));
  await foto('config');
  await p.close();
}));
await nav.close();
s.close();
