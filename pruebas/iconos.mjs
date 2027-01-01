// El ícono de cada perfil, los logos de los loaders y el botón que avisa mientras busca.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const idioma = process.argv[2] ?? 'es';
const D = resolve(`datos/prueba-iconos-${idioma}`);
rmSync(D, { recursive: true, force: true });
for (const [id, loader, icono] of [['p-uno', 'fabric', ''], ['p-dos', 'neoforge', 'bloque/cofre'], ['p-tres', 'vanilla', ''], ['p-cuatro', 'forge', 'loader'], ['p-cinco', 'quilt', 'foto']]) {
  mkdirSync(`${D}/perfiles/${id}/juego/mods`, { recursive: true });
  writeFileSync(`${D}/perfiles/${id}/perfil.json`, JSON.stringify({ id, nombre: id.slice(2), mc: '1.21.1', loader, loader_version: '', creado: 1, ...(icono ? { icono } : {}) }));
}
writeFileSync(`${D}/config.json`, JSON.stringify({ idioma, empezado: true, guiado: true, panel: 'abierto' }));
const perfil = (id) => JSON.parse(readFileSync(`${D}/perfiles/${id}/perfil.json`, 'utf8'));
const bien = (que, si) => console.log(si ? 'bien' : 'MAL ', que);
const k = await abrir({ datos: D, puerto: idioma === 'es' ? 9371 : 9372 });
const p = k.pagina;
try {
  p.setDefaultTimeout(9000);
  const tocar = (s) => p.locator(s).first().dispatchEvent('click');
  await p.waitForFunction(() => document.querySelector('.perfiles [data-perfil="3"] > img.bloque')?.src.includes('/bloque/'));
  await p.waitForTimeout(600);
  const fotos = Object.fromEntries(await p.locator('.perfiles [data-perfil]').evaluateAll((l) => l.map((b) => [b.querySelector('b, span')?.textContent.trim() || b.getAttribute('aria-label'), b.querySelector('img').src.replace(/^.*?\/(?=bloque|loaders|escena|mini)/, '')])));
  console.log(fotos);
  const v = Object.values(fotos);
  bien('sin elegir, pasto en el original y el logo en Fabric', v.includes('loaders/fabric.svg') && v.some((x) => /bloque\/.*cesped/.test(x)));
  await p.screenshot({ path: `datos/iconos-${idioma}-0.png` });
  await p.keyboard.press('Control+k');
  await p.waitForTimeout(400);
  await p.screenshot({ path: `datos/iconos-${idioma}-1.png` });
  await p.keyboard.press('Escape');
  await tocar('[data-nav="crear"]');
  await p.waitForSelector('.crear .tecla:not([disabled])');
  await p.evaluate(() => {
    const de = window.fetch;
    window.fetch = async (u, o) => {
      if (String(u?.url ?? u).endsWith('opciones_loader')) await new Promise((r) => setTimeout(r, 1500));
      return de(u, o);
    };
  });
  await tocar('[data-loader][data-valor="fabric"]');
  await p.waitForTimeout(350);
  const b = await p.locator('.crear .tecla').evaluate((e) => [e.textContent, e.disabled, e.ariaBusy, getComputedStyle(e).backgroundColor]);
  bien(`mientras busca dice ${b.join(', ')}`, b[1] === false && b[2] === 'true');
  await p.screenshot({ path: `datos/iconos-${idioma}-2.png` });
  await p.waitForSelector('.crear .tecla:not([aria-busy])');
  bien('el perfil nuevo muestra el logo de Fabric', (await p.locator('.poner-icono img').getAttribute('src')) === 'loaders/fabric.svg');
  await tocar('.crear [data-icono]');
  await p.waitForTimeout(500);
  await p.screenshot({ path: `datos/iconos-${idioma}-3.png` });
  bien('ofrece los bloques', (await p.locator('dialog .bloques [value^="bloque/"]').count()) === 32);
  await p.locator('dialog [value="bloque/tnt"]').click();
  await p.waitForTimeout(400);
  await tocar('[data-loader][data-valor="quilt"]');
  await p.waitForTimeout(150);
  await p.locator('.crear .tecla').click();
  await p.waitForFunction(() => !document.querySelector('.crear')?.checkVisibility(), null, { timeout: 12000 });
  await p.waitForTimeout(500);
  const nuevo = 'p-quilt-26-4-1';
  bien('apretado mientras buscaba, crea al terminar', existsSync(`${D}/perfiles/${nuevo}/perfil.json`) && perfil(nuevo).icono === 'bloque/tnt' && perfil(nuevo).loader === 'quilt');
  const propio = await p.evaluate(([id, archivo]) => window.__TAURI_INTERNALS__.invoke('icono_de_perfil', { id, icono: '', archivo }), ['p-uno', resolve('interfaz/public/escenas/end-chica.webp')]);
  bien(`imagen propia ${propio}`, propio.startsWith('propio/') && existsSync(`${D}/perfiles/p-uno/icono.png`));
  const vista = await p.evaluate((archivo) => window.__TAURI_INTERNALS__.invoke('mirar_imagen', { archivo }), resolve('interfaz/public/escenas/end-chica.webp'));
  bien('la imagen propia se ve antes de crear', await p.evaluate((s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i.naturalWidth > 0); i.onerror = () => r(false); i.src = s; }), vista));
  const mala = await p.evaluate(([id, archivo]) => window.__TAURI_INTERNALS__.invoke('icono_de_perfil', { id, icono: '', archivo }).catch((e) => e.codigo), ['p-uno', resolve('package.json')]);
  bien(`lo que no es imagen se rechaza (${mala})`, mala === 'imagen_rota' && perfil('p-uno').icono === propio);
  await p.evaluate(() => window.__TAURI_INTERNALS__.invoke('duplicar_perfil', { id: 'p-uno', nombre: 'copia' }));
  bien('la copia se lleva el ícono', existsSync(`${D}/perfiles/p-copia/icono.png`));
  await tocar('[data-nav="perfil"]');
  await p.waitForTimeout(700);
  await p.screenshot({ path: `datos/iconos-${idioma}-4.png` });
  console.log('errores', k.errores);
} catch (e) {
  console.log('FALLA', e.message.slice(0, 400));
  await p.screenshot({ path: `datos/iconos-${idioma}-error.png` });
} finally {
  await k.cerrar();
}
