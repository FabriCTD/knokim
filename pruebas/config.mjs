// Recorre Configuración sección por sección y mide la fluidez al arrastrar un color.
import { rmSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const datos = resolve('datos/prueba-config');
rmSync(datos, { recursive: true, force: true });
mkdirSync('fotos', { recursive: true });
const k = await abrir({ datos });
const { pagina: p } = k;
const foto = (n) => p.screenshot({ path: `fotos/${n}.png` });
const arrastrar = async (donde) => {
  const c = await (await p.waitForSelector(`${donde} .cuadro-color`)).boundingBox();
  await p.evaluate(() => {
    window.cuadros = [];
    let a = performance.now();
    const f = (n) => { window.cuadros.push(n - a); a = n; window.sigue !== false && requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  await p.mouse.move(c.x + 5, c.y + 5);
  await p.mouse.down();
  for (let i = 0; i < 60; i++) await p.mouse.move(c.x + 5 + (c.width - 10) * (i / 60), c.y + 5 + 60 * Math.abs(Math.sin(i / 6)));
  await p.mouse.up();
  const v = await p.evaluate(() => { window.sigue = false; const x = window.cuadros.slice(2).sort((a, b) => a - b); window.sigue = undefined; return { n: x.length, medio: x[x.length >> 1], p95: x[Math.floor(x.length * 0.95)], peor: x.at(-1) }; });
  console.log('color', donde, JSON.stringify(v));
};
try {
  await p.waitForTimeout(500);
  await p.click('.guiado [data-paso="2"]');
  await p.click('.guiado [data-otro-color]');
  await arrastrar('.guiado');
  await p.waitForTimeout(500);
  await foto('c0-primera');
  await p.click('.guiado [data-paso="0"]');
  await p.click('.guiado [data-atras]');
  await p.waitForTimeout(1800);
  await p.keyboard.press('Escape');
  await p.click('aside [data-nav=configurar]', { position: { x: 20, y: 20 } });
  await p.waitForTimeout(900);
  const n = await p.$$eval('.config nav [data-paso]', (x) => x.length);
  for (let i = 0; i < n; i++) {
    await p.click(`.config nav [data-paso="${i}"]`);
    const es = await p.textContent('.config-cabeza h2');
    if (await p.locator('.config [data-clave=ventana]').count()) await p.click('[data-clave=ventana][data-valor=medida]');
    if (await p.locator('[data-memoria-general]').count()) await p.click('[data-memoria-general]');
    if (es === 'Color') { await p.click('.config [data-otro-color]'); await arrastrar('.config'); }
    await p.waitForTimeout(650);
    await foto(`c${i + 1}`);
  }
  console.log('modo primera vez visible en config:', await p.$eval('.guiado', (g) => getComputedStyle(g).display));
} finally {
  await foto('ultima').catch(() => {});
  console.log('errores', k.errores.filter((e) => !e.includes('404')));
  await k.cerrar();
}
