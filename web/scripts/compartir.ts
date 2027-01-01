/** La imagen que aparece al compartir el enlace: la portada de la web ya armada. */
import { chromium } from 'playwright-core';

const nav = await chromium.launch({ channel: 'msedge' });
for (const i of ['es', 'en']) {
  const p = await nav.newPage({ viewport: { width: 1200, height: 630 } });
  await p.goto(`http://127.0.0.1:4321/knokim/${i === 'en' ? 'en/' : ''}`);
  await p.waitForSelector('iframe.listo');
  await p.addStyleTag({ content: '.accion, .aviso, .barra nav, .idioma { display: none !important }' });
  await p.waitForTimeout(1800);
  await p.screenshot({ path: `public/compartir-${i}.jpg`, quality: 86 });
  await p.close();
}
await nav.close();
