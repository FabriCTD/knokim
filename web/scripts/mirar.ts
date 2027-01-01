/** Abre la web ya armada en varios tamaños, prueba lo que se toca y guarda capturas en .capturas. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const s = 'http://127.0.0.1:4321/knokim';
const nav = await chromium.launch({ channel: 'msedge' });
mkdirSync('.capturas', { recursive: true });
const medidas = (process.argv[2] ?? '1440x900,1024x768,768x1024,390x844').split(',');
const idioma = process.argv[3] ?? 'es';
await Promise.all(
  medidas.map(async (m) => {
    const [width, height] = m.split('x').map(Number) as [number, number];
    const p = await nav.newPage({ viewport: { width, height } });
    p.on('pageerror', (e) => console.log(m, 'error', String(e)));
    p.on('console', (e) => e.type() === 'error' && console.log(m, e.text().slice(0, 160), e.location().url.slice(0, 90)));
    await p.goto(`${s}/${idioma === 'en' ? 'en/' : ''}`);
    await p.waitForTimeout(2500);
    console.log(m, 'bajó sola', await p.evaluate(() => scrollY), 'foco', await p.evaluate(() => document.activeElement?.tagName));
    await p.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 60)); }
      scrollTo({ top: 0, behavior: 'instant' });
    });
    await p.waitForTimeout(600);
    await p.screenshot({ path: `.capturas/web-${idioma}-${width}.png`, fullPage: true });
    const d = await p.evaluate(() => ({ sobra: document.documentElement.scrollWidth - innerWidth, h1: document.querySelector('h1')!.getBoundingClientRect().height, vivo: document.querySelector('.vivo')!.getBoundingClientRect().bottom, listo: !!document.querySelector('iframe.listo'), chicos: [...document.querySelectorAll('a,button')].filter((e) => (e as HTMLElement).offsetParent && e.getBoundingClientRect().height < 44 && !e.classList.contains('saltar')).map((e) => e.textContent) }));
    console.log(m, JSON.stringify(d));
    if (width === 1440) {
      await p.click('[data-color="#35d07f"]');
      await p.click('[data-jugar]');
      await p.waitForTimeout(1000);
      console.log('color', await p.evaluate(() => document.documentElement.style.getPropertyValue('--acento')), 'launcher', await p.frames()[1]?.evaluate(() => document.querySelector<HTMLElement>('#app')!.style.getPropertyValue('--acento')), await p.textContent('.peso'));
      await p.locator('.memoria').screenshot({ path: '.capturas/verde.png' });
      await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await p.screenshot({ path: '.capturas/verde-arriba.png' });
      await p.frames()[1]?.click('[data-jugar]');
      await p.waitForTimeout(1500);
      await p.screenshot({ path: '.capturas/jugando.png' });
    }
    await p.close();
  }),
);
await nav.close();
