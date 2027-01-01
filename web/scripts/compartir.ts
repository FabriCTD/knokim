/** La imagen que aparece al compartir el enlace: la portada de la web ya armada. */
import { chromium } from 'playwright-core';
import { servir } from './servir.ts';

const s = await servir('dist', 4393);
const nav = await chromium.launch({ channel: 'msedge' });
for (const i of ['es', 'en']) {
  const p = await nav.newPage({ viewport: { width: 1200, height: 630 } });
  await p.goto(`http://127.0.0.1:4393/${i === 'en' ? 'en/' : ''}`);
  await p.waitForSelector('.portada canvas.listo');
  await p.addStyleTag({ content: '.portada .accion, .aviso, .barra nav, .idioma, .credito { display: none !important } .portada h1 { font-size: 112px !important } .portada .ancho > p { font-size: 26px !important }' });
  await p.waitForTimeout(1800);
  await p.screenshot({ path: `public/compartir-${i}.jpg`, quality: 86 });
  await p.close();
}
await nav.close();
s.close();
