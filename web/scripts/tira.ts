/** Fotos de la página entera, tramo por tramo: node scripts/tira.ts 1440x900 [es|en] */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { servir } from './servir.ts';

const [medida = '1440x900', idioma = 'es'] = process.argv.slice(2);
const [width, height] = medida.split('x').map(Number) as [number, number];
const s = await servir('dist', 4400 + (width % 90));
const nav = await chromium.launch({ channel: 'msedge' });
const p = await nav.newPage({ viewport: { width, height } });
p.on('pageerror', (e) => console.log('MAL ', String(e)));
await p.goto(`http://127.0.0.1:${4400 + (width % 90)}/${idioma === 'en' ? 'en/' : ''}`);
await p.waitForSelector('.tapa.listo');
await p.waitForTimeout(1000);
mkdirSync('.capturas/tira', { recursive: true });
const alto = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const paso = height * (width < 900 ? 0.9 : 0.55);
let n = 0;
for (let y = 0; y < alto + paso; y += paso) {
  await p.evaluate((a) => scrollTo({ top: a, behavior: 'instant' }), y);
  await p.waitForTimeout(y > height * 1.8 ? 1700 : 900);
  await p.screenshot({ path: `.capturas/tira/${width}-${String(n++).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 80 });
}
console.log(width, n, 'fotos, sobra', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
await nav.close();
s.close();
