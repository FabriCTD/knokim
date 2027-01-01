/** Simula un lanzamiento en GitHub y comprueba que el botón baje el .exe. */
import { chromium } from 'playwright-core';

const exe = 'https://github.com/FabriCTD/knokim/releases/download/v1.0.0/Knokim-instalador.exe';
const nav = await chromium.launch({ channel: 'msedge' });
for (const [ruta, width] of [['', 1440], ['en/', 390]] as const) {
  const p = await nav.newPage({ viewport: { width, height: 900 } });
  await p.route('https://api.github.com/**', (r) => r.fulfill({ json: { tag_name: 'v1.0.0', assets: [{ name: 'Knokim-instalador.exe', browser_download_url: exe, size: 6291456 }] }, headers: { 'access-control-allow-origin': '*' } }));
  await p.goto(`http://127.0.0.1:4321/knokim/${ruta}`);
  await p.waitForTimeout(1500);
  const visibles = await p.evaluate(() => [...document.querySelectorAll<HTMLAnchorElement>('.portada .accion a')].filter((a) => a.offsetParent).map((a) => `${a.textContent} -> ${a.href}`));
  console.log(visibles, await p.textContent('[data-aviso]'));
  await p.screenshot({ path: `.capturas/descarga-${width}.png` });
  await p.close();
}
await nav.close();
