// El resumen del año con los registros de Minecraft de esta compu, que solo se leen. Argumento: es o en.
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const idioma = process.argv[2] ?? 'es';
const datos = resolve(`datos/prueba-anio-${idioma}`);
rmSync(datos, { recursive: true, force: true });
mkdirSync(`${datos}/perfiles/p-uno/juego`, { recursive: true });
writeFileSync(`${datos}/config.json`, JSON.stringify({ idioma, sonido: 'nada' }));
writeFileSync(`${datos}/perfiles/p-uno/perfil.json`, JSON.stringify({ id: 'p-uno', nombre: 'Uno', mc: '1.21.1', loader: 'fabric', creado: 1 }));
const k = await abrir({ datos, puerto: idioma === 'es' ? 9341 : 9342 });
const p = k.pagina;
p.setDefaultTimeout(9000);
const foto = (n) => p.screenshot({ path: `datos/anio-${idioma}-${n}.png` });
try {
  await p.waitForTimeout(4500);
  console.log('la portada no lo muestra:', 0 === await p.locator('header [data-anio]').count());
  await foto('portada');
  await p.click('[data-nav=cuenta]', { position: { x: 20, y: 20 } });
  await p.locator('.config nav button', { hasText: idioma === 'es' ? 'Resumen' : 'review' }).click();
  await p.waitForTimeout(500);
  await foto('config');
  await p.click('.config [data-anio]');
  await p.waitForSelector('.anio-pasos button, .anio[data-hoja=nada]');
  console.log('abre desde Configuración: true');
  await p.keyboard.press('Escape');
  await p.click('.config [data-cerrar-config]');
  await p.waitForTimeout(500);
  const t0 = Date.now();
  await p.keyboard.press('Control+k');
  await p.fill('.paleta input', idioma === 'es' ? 'resumen' : 'review');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.anio-pasos button, .anio[data-hoja=nada]');
  console.log('abrió en', Date.now() - t0, 'ms');
  const n = await p.locator('[data-hoja][role=tab]').count();
  for (let i = 0; i < n; i++) {
    await p.waitForTimeout(1500);
    const texto = (await p.innerText('.anio section')).split('\n').filter(Boolean);
    console.log(i + 1, await p.getAttribute('.anio', 'data-hoja'), '|', texto.slice(0, 6).join(' | '));
    await foto(i + 1);
    const sale = await p.evaluate(() => [...document.querySelectorAll('.anio section *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < 40); }).map((e) => e.className || e.tagName).slice(0, 4));
    if (sale.length) console.log('  SE SALE', sale);
    if (i < n - 1) await p.keyboard.press('ArrowRight');
  }
  const png = await p.evaluate(() => document.querySelector('.anio-foto').toDataURL('image/png').split(',')[1]);
  const archivo = `${datos}/foto.png`;
  await p.evaluate(([archivo, png]) => window.__TAURI_INTERNALS__.invoke('guardar_imagen', { archivo, png }), [archivo, png]);
  console.log('imagen guardada:', statSync(archivo).size);
  const malo = await p.evaluate(([archivo]) => window.__TAURI_INTERNALS__.invoke('guardar_imagen', { archivo, png: btoa('MZ') }).then(() => 'LO GUARDÓ', (e) => e.codigo), [`${datos}/x.exe`]);
  console.log('otra cosa que no es imagen:', malo);
  await p.keyboard.press('Escape');
  console.log('cierra con Escape:', 0 === await p.locator('.anio').count());
  console.log('partidas guardadas:', JSON.parse(readFileSync(`${datos}/historial.json`)).partidas.length);
  console.log('errores', k.errores);
} catch (e) {
  console.log('FALLA', e.message.slice(0, 600));
  await foto('error').catch(() => {});
} finally {
  await k.cerrar();
}
