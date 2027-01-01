/** Abre los legales ya armados en PC y celular, prueba sus enlaces y guarda capturas en .capturas. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { ORDEN, legales } from '../src/textos/legales.ts';
import { servir } from './servir.ts';

const s = await servir('dist', 4393);
const nav = await chromium.launch({ channel: 'msedge' });
const afuera = new Set<string>();
mkdirSync('.capturas', { recursive: true });
for (const idioma of ['es', 'en'] as const) {
  for (const cual of ORDEN) {
    for (const width of [1440, 390, 320]) {
      const p = await nav.newPage({ viewport: { width, height: 900 } });
      const r = await p.goto(`http://127.0.0.1:4393${legales[idioma][cual].ruta}`);
      const d = await p.evaluate(() => ({
        sobra: document.documentElement.scrollWidth - innerWidth,
        h1: document.querySelectorAll('h1').length,
        chicos: [...document.querySelectorAll('header a, nav a, footer a')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 44).length,
        enlaces: [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].map((a) => a.href),
      }));
      const rotos: string[] = [];
      for (const u of new Set(d.enlaces)) {
        if (u.startsWith('http://127.0.0.1')) { if (!(await p.request.get(u)).ok()) rotos.push(u); }
        else if (u.startsWith('http')) afuera.add(u);
      }
      const bien = r?.ok() && d.sobra <= 0 && d.h1 === 1 && !d.chicos && !rotos.length;
      console.log(bien ? 'bien' : 'MAL ', idioma, cual, width, bien ? '' : JSON.stringify({ ...d, enlaces: 0, rotos }));
      if (width !== 320) await p.screenshot({ path: `.capturas/legal-${cual}-${idioma}-${width}.png`, fullPage: true });
      await p.close();
    }
  }
}
await nav.close();
s.close();
await Promise.all([...afuera].map(async (u) => {
  const r = await fetch(u, { signal: AbortSignal.timeout(12000) }).then((x) => x.status, (e: Error) => e.name);
  console.log(r === 200 ? 'bien' : 'ver ', r, u);
}));
