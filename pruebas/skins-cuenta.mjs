// Cambiar skin y capa con una cuenta de mentira, sobre la demo de la web: la interfaz es la misma que la de la app.
// Usa las skins que dejó `pruebas/skins.mjs` en datos/skins. Antes, `npm run demo` en web/.
import { readFileSync } from 'node:fs';
import { chromium } from '../web/node_modules/playwright-core/index.mjs';
import { servir } from '../web/scripts/servir.ts';

const url = (n) => `data:image/png;base64,${readFileSync(new URL(`../datos/skins/${n}`, import.meta.url)).toString('base64')}`;
process.chdir('web');
await servir('public', 4392);
const nav = await chromium.launch({ channel: 'msedge' });
for (const i of ['es', 'en']) {
  const p = await nav.newPage({ viewport: { width: 1280, height: 720 } });
  p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => console.log(i, String(e)));
  await p.goto(`http://127.0.0.1:4392/demo/index.html?i=${i}&completo`);
  await p.waitForSelector('.launcher');
  await p.evaluate((img) => {
    const c = document.createElement('canvas');
    [c.width, c.height] = [64, 32];
    const g = c.getContext('2d');
    for (const [color, ...r] of [['#7a1f2b', 0, 0, 22, 17], ['#f0c33c', 4, 4, 4, 4], ['#2b6a7a', 12, 0, 10, 17]]) { g.fillStyle = color; g.fillRect(...r); }
    img['capa.png'] = c.toDataURL();
    const vieja = window.__IMAGEN__;
    window.__IMAGEN__ = (t, partes) => (t === 'skin' ? img[partes[0]] : vieja(t, partes));
    window.pedidos = [];
    let puesta = 'juego-wide-steve.png';
    let fina = false;
    let capa = '';
    let fallar = false;
    window.fallar = () => (fallar = true);
    const cuenta = () => [{ uuid: '0', nombre: 'Fabri', activa: true, skins: [{ url: puesta, state: 'ACTIVE', variant: fina ? 'SLIM' : 'CLASSIC' }], capas: [{ id: 'c1', url: 'capa.png', state: capa ? 'ACTIVE' : 'INACTIVE', alias: 'Migrator' }] }];
    const vieja2 = window.__TAURI_INTERNALS__.invoke;
    window.__TAURI_INTERNALS__.invoke = async (o, d) => {
      if (/skin|capa|cuenta$/.test(o)) window.pedidos.push(`${o} ${JSON.stringify(d)}`);
      if (o === 'ver_skins') return { mias: [{ archivo: 'juego-slim-alex.png', nombre: 'La de siempre', fina: true, agregada: 1 }], clasicas: ['steve', 'noor'] };
      if (o === 'textura') return d.url;
      if (o === 'mirar_cuenta') return cuenta();
      if (fallar && o === 'poner_skin') throw { codigo: 'sin_internet', datos: {}, causa: '' };
      if (o === 'poner_skin') return ([puesta, fina] = [d.archivo, d.fina]), cuenta();
      if (o === 'poner_capa') return (capa = d.id), cuenta();
      return vieja2(o, d);
    };
  }, Object.fromEntries(['juego-wide-steve.png', 'juego-slim-alex.png', 'juego-wide-noor.png', 'juego-slim-noor.png'].map((n) => [n, url(n)])));
  const foto = (n) => p.screenshot({ path: `../datos/cuenta-${i}-${n}.png` });
  const boton = async () => [await p.locator('.probador .tecla').textContent(), await p.locator('.probador .tecla').isDisabled()].join(' ');
  try {
    await p.locator('[data-nav=skins]').first().dispatchEvent('click');
    await p.waitForSelector('[data-capa=c1]');
    await p.mouse.move(700, 15);
    await p.waitForTimeout(700);
    console.log(i, 'al entrar', await boton());
    await p.locator('[data-skin$="noor.png"]').click();
    await p.locator('[data-modelo=fina]').click();
    await p.waitForTimeout(600);
    console.log(i, 'elegida', await boton());
    await p.locator('[data-poner-skin]').click();
    await p.waitForTimeout(500);
    await foto(1);
    console.log(i, 'puesta', await boton(), await p.locator('#aviso').textContent());
    await p.locator('[data-capa=c1]').click();
    await p.waitForTimeout(600);
    await foto(2);
    console.log(i, 'capa', await p.locator('[data-capa=c1]').getAttribute('aria-pressed'));
    await p.locator('[data-capa=""]').click();
    await p.evaluate(() => window.fallar());
    await p.locator('[data-skin="juego-slim-alex.png"]').click();
    await p.locator('[data-poner-skin]').click();
    await p.waitForTimeout(300);
    console.log(i, 'sin internet', await boton(), await p.locator('#aviso').textContent());
  } catch (e) {
    console.log('FALLA', e.message.slice(0, 400));
    await foto('error');
  }
  if (i === 'es') console.log((await p.evaluate(() => window.pedidos.filter((x) => /^poner/.test(x)))).join('\n'));
  await p.close();
}
await nav.close();
process.exit(0);
