// Las skins en la app: las de Minecraft, una de un jugador, un archivo, el nombre, los brazos y borrar.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const datos = resolve('datos');
const idioma = process.argv[2] ?? 'es';
const original = readFileSync(`${datos}/config.json`, 'utf8');
writeFileSync(`${datos}/config.json`, JSON.stringify({ ...JSON.parse(original), idioma }));
const k = await abrir({ datos });
const p = k.pagina;
p.setDefaultTimeout(8000);
const lista = () => JSON.parse(readFileSync(`${datos}/skins/lista.json`, 'utf8')).map((s) => `${s.nombre} ${s.fina ? 'fina' : 'ancha'}`).join(', ');
const foto = (n) => p.screenshot({ path: `datos/skins-${idioma}-${n}.png` });
const aviso = () => p.locator('#aviso').textContent();
try {
  await p.waitForTimeout(500);
  await p.locator('[data-nav=skins]').first().dispatchEvent('click');
  await p.waitForSelector('[data-skin]');
  await p.mouse.move(700, 20);
  await p.waitForTimeout(1200);
  console.log('de minecraft', await p.locator('[data-skin^=juego]').count());
  await foto(1);
  await p.locator('[data-jugador]').fill('jeb_');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.querySelector('[data-nombre-skin]')?.value === 'jeb_');
  await p.waitForTimeout(700);
  await foto(2);
  console.log('guardadas', lista());
  await p.locator('[data-jugador]').fill('zzqqxx_nadie9');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1500);
  console.log('no existe', await aviso());
  await p.locator('[data-nombre-skin]').fill('El jefe');
  await p.keyboard.press('Enter');
  await p.locator('[data-modelo=fina]').click();
  await p.waitForTimeout(500);
  console.log('renombrada', lista());
  const suma = (a) => p.evaluate((archivos) => window.__TAURI_INTERNALS__.invoke('sumar_skins', { archivos }).then((v) => v.map((s) => `${s.nombre} ${s.fina}`).join(), (e) => e.codigo), a);
  console.log('archivo bueno', await suma([resolve('datos/skins/juego-slim-alex.png')]), 'archivo malo', await suma([resolve('datos/icono-es-1.png')]));
  await p.locator('.figura canvas').focus();
  for (let i = 0; i < 11; i++) await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(300);
  await foto(3);
  const cuadros = await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => (++n, performance.now() - t < 2000 ? requestAnimationFrame(f) : r(n / 2)); requestAnimationFrame(f); }));
  console.log('cuadros por segundo', cuadros);
  for (const a of JSON.parse(readFileSync(`${datos}/skins/lista.json`, 'utf8')).map((s) => s.archivo)) {
    await p.locator('[data-nav=inicio]').first().dispatchEvent('click');
    await p.locator('[data-nav=skins]').first().dispatchEvent('click');
    await p.locator(`[data-skin="${a}"]`).click();
    await p.locator('[data-quitar-skin]').click();
    await p.waitForSelector(`[data-skin="${a}"]`, { state: 'detached' });
    console.log('quitada', await aviso(), existsSync(`${datos}/skins/${a}`));
  }
} catch (e) {
  console.log('FALLA', e.message.slice(0, 500));
  await foto('error').catch(() => {});
} finally {
  console.log('errores', k.errores);
  await k.cerrar();
  writeFileSync(`${datos}/config.json`, original);
}
