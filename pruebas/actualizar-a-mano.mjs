/** Para ver la actualización con los propios ojos: instala KnokimPrueba 0.1.0 con datos aparte y le ofrece la 0.2.0. Con Enter desinstala todo. */
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';

const RAIZ = resolve(import.meta.dirname, '..');
const P = join(RAIZ, 'datos/prueba-v');
const DATOS = join(P, 'datos-a-mano');
const DONDE = join(process.env.LOCALAPPDATA, 'KnokimPrueba');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (c) => execFileSync('powershell.exe', ['-NoProfile', '-Command', c], { encoding: 'utf8' }).trim();
const version = () => ps(`(Get-Item '${join(DONDE, 'knokim.exe')}').VersionInfo.ProductVersion`);

rmSync(DATOS, { recursive: true, force: true });
mkdirSync(DATOS, { recursive: true });
for (const f of ['config.json', 'perfiles']) if (existsSync(join(RAIZ, 'datos', f))) cpSync(join(RAIZ, 'datos', f), join(DATOS, f), { recursive: true });
const nuevo = readFileSync(join(P, 'KnokimPrueba_0.2.0_x64-setup.exe'));
const firma = readFileSync(join(P, 'KnokimPrueba_0.2.0_x64-setup.exe.sig'), 'utf8');
const servidor = createServer((q, r) => {
  if (q.url === '/v.json') return r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ version: '0.2.0', notes: 'Esta es una actualización de prueba.', platforms: { 'windows-x86_64': { url: 'http://127.0.0.1:4323/k.exe', signature: firma } } }));
  r.writeHead(200, { 'content-length': nuevo.length }).end(nuevo);
});
await new Promise((bien, mal) => servidor.once('error', mal).listen(4323, '127.0.0.1', bien));

execFileSync(join(P, 'KnokimPrueba_0.1.0_x64-setup.exe'), ['/S']);
console.log(`Instalé KnokimPrueba ${version()} en ${DONDE}`);
spawn(join(DONDE, 'knokim.exe'), [], { env: { ...process.env, KNOKIM_DATOS: DATOS }, detached: true, stdio: 'ignore' }).unref();
console.log('En la ventana que se abrió, tocá el aviso de versión nueva y después Actualizar.');
const consola = createInterface({ input: process.stdin, output: process.stdout });
await consola.question('Cuando termines de mirar, volvé acá y apretá Enter para borrar la prueba. ');
consola.close();
console.log('Quedó en la versión', version());
servidor.close();
servidor.closeAllConnections();
ps(`Get-Process knokim -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq '${join(DONDE, 'knokim.exe')}' } | Stop-Process -Force`);
await esperar(1000);
execFileSync(join(DONDE, 'uninstall.exe'), ['/S']);
for (let i = 0; i < 40 && existsSync(join(DONDE, 'knokim.exe')); i++) await esperar(250);
console.log(existsSync(join(DONDE, 'knokim.exe')) ? 'No se pudo desinstalar' : 'Listo, no quedó nada instalado');
