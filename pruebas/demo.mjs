/** La demo de la web: cada pestaña de contenido, un modpack y un servidor. */
import { createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';

const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', png: 'image/png' };
const servidor = createServer((q, r) => {
  const pedido = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const f = `web/public${pedido.endsWith('/') ? `${pedido}index.html` : pedido}`;
  if (!existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TIPOS[f.split('.').pop()] ?? 'application/octet-stream' });
  createReadStream(f).pipe(r);
}).listen(4324);
const navegador = await chromium.launch({ channel: 'msedge' });
const p = await navegador.newPage({ viewport: { width: 1280, height: 780 } });
const errores = [];
p.on('pageerror', (e) => errores.push(String(e)));
p.setDefaultTimeout(8000);
const lado = async (x) => {
  await p.click(`aside [data-nav=${x}]`, { position: { x: 20, y: 20 } });
  await p.mouse.move(900, 740);
};
try {
  await p.goto(`http://127.0.0.1:4324/demo/?i=${process.argv[2] ?? 'es'}`);
  await lado('mods');
  await p.click('.hoja .a-ficha');
  await p.waitForSelector('.prosa');
  await p.keyboard.press('Escape');
  for (const clase of ['recurso', 'shader', 'datos']) {
    await p.click(`[data-clase=${clase}]`);
    await p.waitForSelector('[data-usar]');
    await p.click('[data-parte=modrinth]');
    const b = p.locator('[data-bajar]:not(:disabled)').first();
    const id = await b.getAttribute('data-bajar');
    await b.click();
    await p.waitForSelector(`[data-bajar="${id}"]:disabled:text-matches("nstal(ado|led)$")`);
    await p.click('[data-parte=instalados]');
    await p.waitForTimeout(300);
    await p.screenshot({ path: `datos/demo-${clase}.png` });
    console.log(clase, await p.locator('.hoja').count(), 'puestas');
  }
  for (const origen of ['paquete', 'servidor']) {
    await lado('crear');
    await p.click(`[data-origen=${origen}]`);
    await p.locator('[data-bajar]').first().click();
    await p.waitForFunction(() => document.querySelector('.pagina')?.hidden);
    await p.waitForTimeout(900);
    await p.screenshot({ path: `datos/demo-${origen}.png` });
    console.log(origen, 'listo');
  }
} catch (e) {
  await p.screenshot({ path: 'datos/demo-error.png' });
  console.log('FALLA', e.message.split('\n').slice(0, 3).join(' '));
}
console.log('errores', errores);
await navegador.close();
servidor.close();
