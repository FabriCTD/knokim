// La página que ve el navegador al volver de Microsoft: node pruebas/vuelta.mjs [idioma]. Compilar con KNOKIM_MICROSOFT.
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { abrir } from './app.mjs';

const idioma = process.argv[2] ?? 'es';
const datos = resolve(`datos/prueba-vuelta-${idioma}`);
const pase = resolve(datos, 'direccion.txt');
rmSync(datos, { recursive: true, force: true });
mkdirSync(datos, { recursive: true });
mkdirSync('fotos', { recursive: true });
process.env.KNOKIM_NAVEGADOR = pase;
const k = await abrir({ datos });
const nav = await chromium.launch({ channel: 'msedge' });
const p = await nav.newPage({ viewport: { width: 1280, height: 800 } });
const malos = [];
p.on('console', (m) => m.type() === 'error' && !m.location().url.includes('favicon') && malos.push(m.text()));
p.on('pageerror', (e) => malos.push(String(e)));
const bien = (que, si) => { console.log(si ? 'bien' : 'MAL ', que); if (!si) process.exitCode = 1; };
try {
  await k.pagina.evaluate((i) => window.__TAURI_INTERNALS__.invoke('guardar_config', { config: { idioma: i } }), idioma);
  await k.pagina.reload();
  await k.pagina.waitForTimeout(900);
  for (const caso of ['cancelado', 'entro']) {
    rmSync(pase, { force: true });
    if (!(await k.pagina.locator('[data-entrar-cuenta]:visible').count())) await k.pagina.click('.guiado [data-seguir]');
    await k.pagina.click('[data-entrar-cuenta]:visible');
    for (let i = 0; i < 50 && !existsSync(pase); i++) await p.waitForTimeout(100);
    await p.waitForTimeout(100);
    const u = new URL(readFileSync(pase, 'utf8')).searchParams;
    await p.goto(`${u.get('redirect_uri')}/?${caso === 'entro' ? 'code=inventado' : 'error=access_denied'}&state=${u.get('state')}`);
    await p.waitForTimeout(caso === 'entro' ? 350 : 0);
    if (caso === 'entro') await p.screenshot({ path: `fotos/v-vuelta-${idioma}-entrando.png` });
    await p.waitForTimeout(1900);
    await p.screenshot({ path: `fotos/v-vuelta-${idioma}-${caso}.png` });
    const d = await p.evaluate(() => ({ url: location.href, titulo: document.querySelector('h1').textContent, a: document.querySelector('a').getAttribute('href'), foto: getComputedStyle(document.querySelector('.foto')).backgroundImage.length, sobra: document.documentElement.scrollWidth - innerWidth }));
    bien(`${caso}, ${d.titulo}`, d.a === 'knokim://abrir' && d.foto > 20000 && d.sobra <= 0 && !/[{}]/.test(d.titulo));
    bien('el código no queda en la barra', !/code|state|error/.test(d.url));
    await p.setViewportSize({ width: 390, height: 844 });
    await p.screenshot({ path: `fotos/v-vuelta-${idioma}-${caso}-chica.png` });
    await p.setViewportSize({ width: 1280, height: 800 });
    await k.pagina.waitForTimeout(1500);
    console.log('en Knokim', await k.pagina.locator('.guiado .nota[role=status]').textContent());
  }
  bien(`sin errores ${malos}`, !malos.length);
} finally {
  await nav.close();
  await k.cerrar();
}
