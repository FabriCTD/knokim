/** Saca las capturas de la página del launcher de verdad, en los dos idiomas. */
import { mkdirSync, writeFileSync } from 'node:fs';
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
  await p.click('[data-nav=mods]', { position: { x: 20, y: 20 } });
  await p.mouse.move(1270, 690);
  await p.waitForTimeout(900);
  await p.click('[data-lado=modrinth]');
  await p.waitForSelector('[data-lado=modrinth][aria-selected=true]');
  await p.mouse.move(1270, 690);
  await p.waitForTimeout(2200);
  await p.screenshot({ path: `${DE}/mods-${i}.png` });
  await abrir();
  await p.click('[data-nav=configurar]', { position: { x: 20, y: 20 } });
  await p.locator('.config nav button', { hasText: i === 'es' ? 'Traer' : 'Bring' }).click();
  await p.click('.config [data-nav=traer]');
  await p.mouse.move(1270, 690);
  await p.waitForTimeout(1600);
  await p.screenshot({ path: `${DE}/traer-${i}.png` });
  await p.screenshot({ path: `${DE}/lista-${i}.png`, clip: { x: 430, y: 120, width: 836, height: 560 } });
  if (i === 'es') {
    const url = await p.evaluate(() => (window as unknown as { paisaje: (s: string, a: number) => string }).paisaje('taller-1', 160));
    writeFileSync('public/paisaje.png', Buffer.from(url.split(',')[1]!, 'base64'));
  }
  await p.close();
}
await nav.close();
s.close();
