// Volver a un día anterior, con una partida real del modo demo. Trabaja sobre una copia del perfil de prueba y la borra al terminar.
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const datos = resolve('datos');
const P = `${datos}/perfiles/p-dias`;
const idioma = process.argv[2] ?? 'es';
const original = readFileSync(`${datos}/config.json`, 'utf8');
rmSync(P, { recursive: true, force: true });
cpSync(`${datos}/perfiles/p-prueba-fabric`, P, { recursive: true });
rmSync(`${P}/puntos`, { recursive: true, force: true });
writeFileSync(`${P}/perfil.json`, JSON.stringify({ ...JSON.parse(readFileSync(`${P}/perfil.json`, 'utf8')), id: 'p-dias', nombre: 'Días', segundos: 0 }));
writeFileSync(`${datos}/config.json`, JSON.stringify({ ...JSON.parse(original), idioma, alJugar: 'queda', sonido: 'nada' }));
const mods = () => readdirSync(`${P}/juego/mods`).sort().join(' ');
const puntos = () => readdirSync(`${P}/puntos`).map((d) => JSON.parse(readFileSync(`${P}/puntos/${d}/punto.json`, 'utf8'))).map((x) => `${x.motivo} ${x.dia}`);
const k = await abrir({ datos, puerto: 9361 });
const p = k.pagina;
p.setDefaultTimeout(7000);
const invocar = (que, x) => p.evaluate(([que, x]) => window.__TAURI_INTERNALS__.invoke(que, x), [que, x]);
const ajustes = async () => { await p.locator('.esquina [data-nav]').click(); await p.waitForSelector('[data-punto]'); await p.locator('[data-puntos]').scrollIntoViewIfNeeded(); await p.waitForTimeout(500); };
try {
  await p.waitForTimeout(600);
  await p.locator('[data-perfil][aria-label^="Días,"]').first().dispatchEvent('click');
  await p.waitForTimeout(500);
  const antes = mods();
  await p.click('[data-jugar]');
  await p.waitForSelector('#app[data-fase="jugando"]', { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(6000);
  console.log('al abrir el juego guardó:', puntos());
  execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${k.proceso.pid}' | Where-Object Name -like 'java*' | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`]);
  await p.waitForTimeout(2500);
  if (await p.locator('dialog[open]').count()) await p.click('dialog button[value=""]');
  // El punto pasa a ser de ayer, como si hubiera quedado de un día para el otro.
  for (const d of readdirSync(`${P}/puntos`)) {
    const a = `${P}/puntos/${d}/punto.json`;
    const x = JSON.parse(readFileSync(a, 'utf8'));
    writeFileSync(a, JSON.stringify({ ...x, fecha: x.fecha - 86400 }));
  }
  await invocar('alternar_mod', { perfil: 'p-dias', archivo: 'waystones-fabric-1.21.1-21.1.48.jar', activo: false });
  rmSync(`${P}/juego/mods/sodium-fabric-0.8.15+mc1.21.1.jar`);
  console.log('hoy:', mods());
  await ajustes();
  await p.screenshot({ path: `datos/dias-${idioma}-1.png` });
  console.log((await p.innerText('[data-puntos] ul')).split('\n').filter(Boolean).join(' | '));
  await p.locator('[data-punto]').last().click();
  await p.waitForSelector('dialog[open]');
  await p.waitForTimeout(400);
  console.log((await p.innerText('dialog[open]')).split('\n').filter(Boolean).join(' | '));
  await p.screenshot({ path: `datos/dias-${idioma}-2.png` });
  await p.click('dialog button[value=si]');
  await p.waitForTimeout(1200);
  console.log('quedó igual que ayer:', mods() === antes);
  await p.locator('[data-punto]').last().click();
  await p.waitForTimeout(600);
  console.log('volver dos veces:', await p.textContent('#aviso'), '| diálogo', await p.locator('dialog[open]').count());
  console.log('errores', k.errores);
} catch (e) {
  console.log('FALLA', e.message.slice(0, 600));
  await p.screenshot({ path: 'datos/dias-error.png' }).catch(() => {});
} finally {
  await k.cerrar();
  writeFileSync(`${datos}/config.json`, original);
  rmSync(P, { recursive: true, force: true });
}
