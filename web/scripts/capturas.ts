/** Saca las capturas de la página del launcher de verdad, en los dos idiomas. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { servir } from './servir.ts';

const s = await servir('public', 4390);
const nav = await chromium.launch({ channel: 'msedge' });
const DE = 'src/imagenes';
mkdirSync(DE, { recursive: true });
for (const i of ['es', 'en']) {
  const p = await nav.newPage({ viewport: { width: 1280, height: 700 }, deviceScaleFactor: 2 });
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => console.log(i, String(e)));
  const abrir = async (): Promise<void> => {
    await p.goto(`http://127.0.0.1:4390/demo/index.html?i=${i}&completo`);
    await p.waitForSelector('.launcher');
    await p.waitForTimeout(1500);
  };
  await abrir();
  await p.screenshot({ path: `${DE}/inicio-${i}.png` });
  await p.close();
}
await nav.close();
s.close();
