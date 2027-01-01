/** Mide los cuadros por segundo bajando toda la página: node scripts/fluidez.ts */
import { chromium } from 'playwright-core';
import { servir } from './servir.ts';

const s = await servir('dist', 4399);
const nav = await chromium.launch({ channel: 'msedge', headless: false, args: ['--window-position=-2400,0'] });
const p = await nav.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://127.0.0.1:4399/');
await p.waitForSelector('.tapa.listo');
await p.waitForTimeout(1500);
console.log(await p.evaluate(async () => {
  const t: number[] = [];
  const alto = document.documentElement.scrollHeight - innerHeight;
  let antes = performance.now();
  const de = antes;
  while (antes - de < 14000) {
    const a = await new Promise<number>(requestAnimationFrame);
    t.push(a - antes);
    antes = a;
    scrollTo({ top: (alto * (a - de)) / 14000, behavior: 'instant' });
  }
  t.sort((a, b) => a - b);
  return { cuadros: t.length, medio: t[t.length >> 1]!.toFixed(1), p99: t[Math.floor(t.length * 0.99)]!.toFixed(1), peor: t.at(-1)!.toFixed(1), lentos: t.filter((x) => x > 33).length };
}));
await nav.close();
s.close();
