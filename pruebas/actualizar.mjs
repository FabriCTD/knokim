/** Actualización real entre dos instaladores de prueba: avisa, rechaza un archivo cambiado, se instala y no toca los datos. */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const P = resolve('datos/prueba-v');
const DATOS = join(P, 'datos');
const DONDE = join(process.env.LOCALAPPDATA, 'KnokimPrueba');
const PROGRAMA = join(DONDE, 'knokim.exe');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
// PowerShell 7 de la tienda no ve lo que otra app de la tienda instala en AppData; el de Windows sí.
const version = () => execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-Item '${PROGRAMA}').VersionInfo.ProductVersion`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const huellas = () => Object.fromEntries(readdirSync(DATOS, { recursive: true }).map((f) => join(DATOS, f)).filter((f) => statSync(f).isFile() && !f.includes('respaldos')).map((f) => [f.slice(DATOS.length), createHash('sha256').update(readFileSync(f)).digest('hex')]));

rmSync(DATOS, { recursive: true, force: true });
mkdirSync(DATOS, { recursive: true });
for (const f of ['config.json', 'perfiles']) if (existsSync(join('datos', f))) cpSync(join('datos', f), join(DATOS, f), { recursive: true });
const mundo = join(DATOS, 'perfiles', readdirSync(join(DATOS, 'perfiles'))[0], 'saves', 'Mi mundo');
mkdirSync(mundo, { recursive: true });
writeFileSync(join(mundo, 'level.dat'), 'mundo de prueba');

const nuevo = readFileSync(join(P, 'KnokimPrueba_0.2.0_x64-setup.exe'));
const firma = readFileSync(join(P, 'KnokimPrueba_0.2.0_x64-setup.exe.sig'), 'utf8');
let roto = true;
const servidor = createServer((q, r) => {
  if (q.url === '/v.json') return r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ version: '0.2.0', notes: 'Ahora se actualiza solo.\nTus mundos siguen donde estaban.', platforms: { 'windows-x86_64': { url: 'http://127.0.0.1:4323/k.exe', signature: firma } } }));
  const cuerpo = roto ? Buffer.concat([nuevo.subarray(0, -1), Buffer.from([nuevo.at(-1) ^ 1])]) : nuevo;
  r.writeHead(200, { 'content-length': cuerpo.length }).end(cuerpo);
}).listen(4323, '127.0.0.1');

execFileSync(join(P, 'KnokimPrueba_0.1.0_x64-setup.exe'), ['/S']);
console.log('instalado', version());
const antes = huellas();
spawn(PROGRAMA, [], { env: { ...process.env, KNOKIM_DATOS: DATOS, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' }, detached: true, stdio: 'ignore' }).unref();
let nav;
for (let i = 0; !nav && i < 40; i++) nav = await chromium.connectOverCDP('http://127.0.0.1:9333').catch(() => esperar(250));
const p = nav.contexts()[0].pages()[0];
p.setDefaultTimeout(8000);
await p.waitForSelector('[data-nueva]:not([hidden])');
await p.screenshot({ path: join(P, '1-aviso.png') });
await p.click('[data-nueva]');
await p.waitForSelector('[data-actualizar]');
await esperar(700);
await p.screenshot({ path: join(P, '2-detalle.png') });
await p.click('[data-actualizar]');
await p.waitForSelector('.config .error');
console.log('archivo cambiado:', await p.textContent('.config .error'), '| sigue en', version());
await p.screenshot({ path: join(P, '3-rechazo.png') });
roto = false;
await p.click('[data-actualizar]');
for (let i = 0; i < 60 && version() !== '0.2.0'; i++) await esperar(500);
await esperar(3000);
console.log('quedó en', version());
const despues = huellas();
const distintos = Object.keys({ ...antes, ...despues }).filter((f) => antes[f] !== despues[f]);
console.log('archivos', Object.keys(antes).length, 'distintos', distintos, 'respaldo', readdirSync(join(DATOS, 'respaldos'), { recursive: true }));
console.log('se reabrió', execFileSync('tasklist', ['/FI', 'IMAGENAME eq knokim.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8' }).trim());
servidor.close();
for (const l of execFileSync('tasklist', ['/FI', 'IMAGENAME eq knokim.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8' }).matchAll(/"knokim.exe","(\d+)"/gi)) {
  const ruta = execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-Process -Id ${l[1]}).Path`], { encoding: 'utf8' }).trim();
  if (ruta.toLowerCase() === PROGRAMA.toLowerCase()) process.kill(Number(l[1]));
}
await esperar(1000);
execFileSync(join(DONDE, 'uninstall.exe'), ['/S']);
await esperar(4000);
const queda = huellas();
console.log('desinstalado', !existsSync(PROGRAMA), '| datos perdidos al desinstalar', Object.keys(despues).filter((f) => despues[f] !== queda[f]));
process.exit(0);
