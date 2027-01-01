/** Con la web armada con KNOKIM_LANZAMIENTO, toca el botón de bajar y muestra el aviso de Windows. */
import { chromium } from 'playwright-core';

const nav = await chromium.launch({ channel: 'msedge' });
await Promise.all(
  ([['', 1440, 900], ['en/', 390, 844], ['', 1280, 640]] as const).map(async ([ruta, width, height]) => {
    const p = await nav.newPage({ viewport: { width, height } });
    await p.goto(`http://127.0.0.1:4322/knokim/${ruta}`);
    await p.evaluate(() => document.querySelectorAll('[data-bajar]').forEach((a) => a.setAttribute('download', '')));
    const baja = p.waitForEvent('download', { timeout: 5000 });
    await p.click('.portada [data-bajar]');
    console.log(width, 'baja', (await baja).url());
    await p.waitForTimeout(900);
    await p.screenshot({ path: `.capturas/aviso-${width}.png` });
    console.log(await p.evaluate(() => ({ abierto: document.querySelector('dialog')!.open, foco: document.activeElement?.textContent, lateral: document.querySelector('dialog')!.scrollWidth - document.querySelector('dialog')!.clientWidth, vt: document.querySelector<HTMLAnchorElement>('dialog p a')!.href })));
    await p.keyboard.press('Escape');
    console.log('cerrado', !(await p.evaluate(() => document.querySelector('dialog')!.open)));
    await p.close();
  }),
);
await nav.close();
