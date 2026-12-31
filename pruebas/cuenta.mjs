// Sin cuenta no se pasa: primer uso, ventana reabierta y al quitar la última. Va con la compilación publicada, sin `demo`.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const datos = resolve('datos/prueba-cuenta');
rmSync(datos, { recursive: true, force: true });
mkdirSync(datos, { recursive: true });
mkdirSync('fotos', { recursive: true });
const ver = (p) =>
  p.evaluate(() => ({
    modo: document.querySelector('#app').dataset.modo ?? 'uso',
    titulo: document.querySelector('.guiado h2')?.textContent,
    seguir: !document.querySelector('.guiado [data-seguir]').disabled,
    atras: !document.querySelector('.guiado [data-atras]').hidden,
    pestanas: [...document.querySelectorAll('.pestanas button')].map((b) => +!b.disabled).join(''),
    nota: document.querySelector('.guiado .nota')?.textContent,
  }));
const inventar = () => {
  const c = { uuid: '0'.repeat(32), nombre: 'Prueba', renovar: 'x', token: 'x', vence: 4102444800, xuid: '0', skins: [], capas: [] };
  const json = JSON.stringify({ activa: c.uuid, lista: [c] }).replaceAll("'", "''");
  execFileSync('pwsh', ['-NoProfile', '-Command', `[IO.File]::WriteAllBytes('${datos}\\cuentas.bin', [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes('${json}'), $null, 'CurrentUser'))`]);
};

for (const paso of ['primera', 'reabierta', 'con cuenta']) {
  if (paso === 'con cuenta') inventar();
  const k = await abrir({ datos });
  const p = k.pagina;
  p.setDefaultTimeout(5000);
  try {
    await p.waitForTimeout(1300);
    if (paso === 'primera') {
      await p.click('.guiado [data-seguir]');
      await p.waitForTimeout(700);
      await p.screenshot({ path: 'fotos/u1-cuenta.png' });
      console.log(paso, await ver(p));
      await p.keyboard.press('Escape');
      await p.keyboard.press('Control+k');
      console.log('con Esc y Ctrl K', (await ver(p)).modo, 'paleta oculta', await p.locator('.paleta').isHidden());
      console.log('jugar por fuera:', await p.evaluate(() => window.__TAURI_INTERNALS__.invoke('crear_perfil', { nombre: 'X', mc: '1.21.1', loader: 'vanilla', loaderVersion: '' }).then((x) => window.__TAURI_INTERNALS__.invoke('jugar', { perfil: x.id, tipo: 'menu', valor: '' })).then(() => new Promise((r) => setTimeout(r, 900))).then(() => window.__TAURI_INTERNALS__.invoke('como_termino'))));
      await p.click('.guiado [data-entrar-cuenta]');
      await p.waitForTimeout(500);
      await p.screenshot({ path: 'fotos/u2-falla.png' });
      console.log('al entrar', (await ver(p)).nota);
      await p.evaluate(() => window.__TAURI_INTERNALS__.invoke('guardar_config', { config: { idioma: 'es' } }));
    } else if (paso === 'reabierta') {
      await p.screenshot({ path: 'fotos/u3-reabierta.png' });
      console.log(paso, await ver(p));
    } else {
      console.log(paso, (await ver(p)).modo);
      await p.click('[data-nav=cuenta]', { position: { x: 20, y: 20 } });
      await p.waitForTimeout(700);
      await p.screenshot({ path: 'fotos/u4-config.png' });
      await p.click('.config [data-quitar-cuenta]');
      await p.waitForTimeout(900);
      console.log('al quitar la última', await ver(p));
    }
  } finally {
    console.log('errores', k.errores);
    await k.cerrar();
    await new Promise((r) => setTimeout(r, 600));
  }
}
