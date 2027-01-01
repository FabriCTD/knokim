/**
 * El instalador propio, de punta a punta con KnokimPrueba: lleva adentro la 0.1.0 y un servidor local ofrece la 0.2.0.
 * Hace falta armarlo antes:  KNOKIM_PAQUETE y KNOKIM_CONF apuntando a datos/prueba-v (ver README).
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const P = resolve('datos/prueba-v');
const DATOS = join(P, 'datos-instalador');
const COMUN = join(process.env.LOCALAPPDATA, 'KnokimPrueba');
const OTRA = join(P, 'con espacios');
const EXE = resolve(process.env.KNOKIM_EXE ?? 'target/debug/knokim-instalador.exe');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (c) => execFileSync('powershell.exe', ['-NoProfile', '-Command', c], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const version = (d = COMUN) => (existsSync(join(d, 'knokim.exe')) ? ps(`(Get-Item '${join(d, 'knokim.exe')}').VersionInfo.ProductVersion`) : 'nada');
const acceso = () => ps(`Test-Path (Join-Path ([Environment]::GetFolderPath('Desktop')) 'KnokimPrueba.lnk')`);
const sacar = async (d = COMUN) => { if (existsSync(join(d, 'uninstall.exe'))) { execFileSync(join(d, 'uninstall.exe'), ['/S']); for (let i = 0; i < 40 && existsSync(join(d, 'knokim.exe')); i++) await esperar(200); await esperar(500); } };

const nuevo = readFileSync(join(P, 'KnokimPrueba_0.2.0_x64-setup.exe'));
const firma = readFileSync(join(P, 'KnokimPrueba_0.2.0_x64-setup.exe.sig'), 'utf8').trim();
let modo = 'bien';
const servidor = createServer((q, r) => {
  if (modo === 'caido') return r.destroy();
  if (q.url === '/v.json') return r.end(JSON.stringify({ version: modo === 'miente' ? '0.9.0' : '0.2.0', platforms: { 'windows-x86_64': { url: 'http://127.0.0.1:4323/k.exe', signature: firma } } }));
  const cuerpo = modo === 'cambiado' ? Buffer.concat([nuevo.subarray(0, -1), Buffer.from([nuevo.at(-1) ^ 1])]) : nuevo;
  r.writeHead(200, { 'content-length': cuerpo.length });
  // De a partes, para ver el avance.
  let i = 0;
  const seguir = () => { if (i >= cuerpo.length) return r.end(); r.write(cuerpo.subarray(i, (i += 1 << 19))); setTimeout(seguir, 90); };
  seguir();
}).listen(4323, '127.0.0.1');

let puerto = 9371;
async function abrir(nombre, quieto = false) {
  const t0 = performance.now();
  const proceso = spawn(EXE, [], { env: { ...process.env, KNOKIM_DATOS: DATOS, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${++puerto} --disable-backgrounding-occluded-windows --disable-features=CalculateNativeWinOcclusion${quieto ? ' --force-prefers-reduced-motion' : ''}` }, stdio: 'inherit' });
  let nav;
  for (let i = 0; !nav && i < 80; i++) nav = await chromium.connectOverCDP(`http://127.0.0.1:${puerto}`).catch(() => esperar(100));
  const p = nav.contexts()[0].pages()[0];
  p.setDefaultTimeout(20000);
  const errores = [];
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  p.on('pageerror', (e) => errores.push(String(e)));
  await p.waitForFunction(() => document.body.dataset.fase && document.body.dataset.fase !== 'mirando');
  console.log(`\n${nombre} (${Math.round(performance.now() - t0)} ms)`);
  const leer = () => p.evaluate(() => [document.querySelector('h1').getAttribute('aria-label'), ...['.bajada', '.estado', '[data-principal]', '[data-segundo]:not([hidden])'].map((s) => document.querySelector(s)?.textContent)].filter(Boolean).join(' | '));
  return { p, proceso, errores, leer, foto: (n) => p.screenshot({ path: join(P, `i-${n}.png`) }), fin: (f) => p.waitForFunction((f) => document.body.dataset.fase === f, f, { timeout: 60000 }), cerrar: async () => { await nav.close().catch(() => {}); proceso.kill(); await esperar(300); } };
}

try {
  rmSync(DATOS, { recursive: true, force: true });
  mkdirSync(DATOS, { recursive: true });
  await sacar();
  await sacar(OTRA);

  let k = await abrir('1. nueva publicada: baja y pone la 0.2.0');
  await k.p.waitForTimeout(1300);
  console.log(await k.leer());
  await k.foto(1);
  await k.p.click('[data-idioma=en]');
  console.log(await k.leer());
  await k.p.waitForTimeout(900);
  await k.foto(2);
  await k.p.click('[data-idioma=es]');
  await k.p.click('.tecla-k');
  await k.p.waitForTimeout(900);
  console.log(await k.leer());
  await k.foto(3);
  await k.p.evaluate(() => document.querySelector('[data-cerrar]').click());
  await k.p.waitForFunction(() => document.querySelector('.estado').textContent.startsWith('Instalando'));
  await k.foto(4);
  await k.fin('listo');
  await k.p.waitForTimeout(1300);
  await k.foto(5);
  console.log(await k.leer(), '| instalada', version(), '| acceso', acceso(), '| errores', k.errores);
  await k.p.click('[data-principal]');
  const cerro = await Promise.race([new Promise((r) => k.proceso.once('exit', () => r(true))), esperar(8000).then(() => false)]);
  await esperar(1500);
  const abierto = ps(`(Get-Process knokim -ErrorAction SilentlyContinue | Where-Object Path -eq '${join(COMUN, 'knokim.exe')}').Id`);
  console.log('abrió Knokim:', !!abierto, '| el instalador se cerró:', cerro);
  for (const id of abierto.split(/\s+/).filter(Boolean)) process.kill(Number(id));
  await k.cerrar();

  k = await abrir('2. ya la tiene');
  await k.p.waitForTimeout(900);
  console.log(await k.leer());
  await k.foto(6);
  await k.cerrar();
  await sacar();

  modo = 'cambiado';
  k = await abrir('3. archivo cambiado: no lo usa, pone la de adentro');
  await k.p.click('[data-principal]');
  await k.fin('listo');
  console.log(await k.leer(), '| instalada', version());
  await k.cerrar();

  modo = 'bien';
  k = await abrir('4. actualizar desde el instalador');
  console.log(await k.leer());
  await k.p.click('[data-principal]');
  await k.fin('listo');
  console.log(await k.leer(), '| instalada', version());
  await k.cerrar();
  await sacar();

  modo = 'miente';
  k = await abrir('5. anuncia 0.9.0 con la 0.2.0 firmada');
  await k.p.click('[data-principal]');
  await k.fin('listo');
  console.log(await k.leer(), '| instalada', version());
  await k.cerrar();
  await sacar();

  modo = 'caido';
  k = await abrir('6. sin internet, otra carpeta, sin acceso directo y sin movimiento', true);
  const invocar = (q, x) => k.p.evaluate(([q, x]) => window.__TAURI_INTERNALS__.invoke(q, x).catch((e) => e.codigo), [q, x]);
  console.log('carpetas:', await invocar('revisar_carpeta', { carpeta: 'C:\\Windows\\System32' }), '|', await invocar('revisar_carpeta', { carpeta: P }), '|', await invocar('revisar_carpeta', { carpeta: 'algo' }));
  console.log('instala:', await invocar('instalar', { carpeta: OTRA, escritorio: false }), '| quedó en', readdirSync(OTRA).join(' '), version(join(OTRA, 'KnokimPrueba')), '| acceso', acceso());
  await k.cerrar();
  k = await abrir('7. recuerda esa carpeta');
  console.log(await k.leer(), '|', await k.p.evaluate(() => window.__INICIO__.carpeta));
  await k.cerrar();
} catch (e) {
  console.log('FALLA', e.message.slice(0, 600));
} finally {
  await sacar();
  await sacar(join(OTRA, 'KnokimPrueba'));
  rmSync(OTRA, { recursive: true, force: true });
  console.log('\ndesinstalado', version(), version(join(OTRA, 'KnokimPrueba')), '| acceso', acceso());
  servidor.close();
  process.exit(0);
}
