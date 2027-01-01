// El modo que cierra Knokim al jugar, el botón "¿Qué pasó?", Copiar y volver a un punto guardado.
// Necesita el perfil que deja `node pruebas/crasheo.mjs cartel`.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const datos = resolve('datos');
const original = readFileSync(`${datos}/config.json`, 'utf8');
const poner = (x) => writeFileSync(`${datos}/config.json`, JSON.stringify({ ...JSON.parse(original), idioma: 'es', ...x }));
const elegir = (p, nombre) => p.locator(`[data-perfil][aria-label^="${nombre},"]`).first().dispatchEvent('click');
const mods = () => readdirSync(`${datos}/perfiles/p-falla-cartel/juego/mods`).join(' ');
let k;
try {
  poner({ alJugar: 'cierra' });
  k = await abrir({ datos });
  k.pagina.setDefaultTimeout(6000);
  const pid = k.proceso.pid;
  await k.pagina.waitForTimeout(700);
  await elegir(k.pagina, 'Prueba Fabric');
  await k.pagina.waitForTimeout(600);
  const salio = new Promise((r) => k.proceso.once('exit', r));
  await k.pagina.click('[data-jugar]');
  const codigo = await Promise.race([salio, new Promise((r) => setTimeout(() => r('no cerró'), 60000))]);
  console.log('Knokim se cerró al jugar:', codigo, '| anotó la partida:', existsSync(`${datos}/partida.json`));
  execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${pid}' | Where-Object Name -like 'java*' | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`]);
  await new Promise((r) => setTimeout(r, 1500));

  // La misma nota, pero de una partida que sí dejó un error escrito.
  const nota = JSON.parse(readFileSync(`${datos}/partida.json`, 'utf8'));
  writeFileSync(`${datos}/partida.json`, JSON.stringify({ ...nota, perfil: 'p-falla-cartel' }));
  poner({ alJugar: 'queda' });
  k = await abrir({ datos });
  k.pagina.setDefaultTimeout(6000);
  const p = k.pagina;
  const rotos = [];
  p.on('response', (r) => r.status() === 404 && rotos.push(decodeURIComponent(r.url())));
  await p.waitForSelector('dialog[open]', { timeout: 8000 });
  console.log('al volver a abrir explica:', (await p.innerText('dialog[open]')).split('\n').filter(Boolean).slice(0, 3).join(' | '));
  await p.click('dialog summary');
  await p.click('[data-copiar]');
  await p.waitForTimeout(400);
  await p.screenshot({ path: 'datos/volver-1.png' });
  await p.click('dialog button[value=""]');
  await p.waitForTimeout(500);
  await p.screenshot({ path: 'datos/volver-2.png' });
  await p.click('[data-que-paso]');
  await p.waitForSelector('dialog[open]');
  console.log('¿Qué pasó? la vuelve a mostrar');
  const antes = mods();
  await p.click('[data-arreglo]');
  await p.waitForTimeout(1200);
  console.log('apagar:', antes, '->', mods());
  await p.click('dialog button[value=""]');
  await p.waitForTimeout(500);
  console.log('ya arreglado, el botón no queda:', 0 === await p.locator('[data-que-paso]').count());
  await p.getByRole('button', { name: 'Ajustes del perfil' }).click();
  await p.waitForSelector('[data-punto]', { timeout: 5000 });
  await p.locator('[data-puntos]').scrollIntoViewIfNeeded();
  await p.waitForTimeout(500);
  await p.screenshot({ path: 'datos/volver-3.png' });
  await p.locator('[data-punto]').first().click();
  await p.click('dialog button[value=si]');
  await p.waitForTimeout(1200);
  console.log('volver atrás:', mods(), '| igual que antes:', mods() === antes);
  console.log('404:', [...new Set(rotos)].join(' '));
  console.log('errores', k.errores.filter((e) => !e.includes('404')));
} catch (e) {
  console.log('FALLA', e.message.slice(0, 900));
  await k?.pagina.screenshot({ path: 'datos/volver-error.png' }).catch(() => {});
} finally {
  await k?.cerrar();
  writeFileSync(`${datos}/config.json`, original);
}
