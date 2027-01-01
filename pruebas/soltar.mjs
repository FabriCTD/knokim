/** Soltar archivos en la ventana: cada uno va a su lugar, y un modpack de CurseForge muestra qué bajar a mano. */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const D = 'datos/prueba-soltar';
rmSync(D, { recursive: true, force: true });
for (const f of ['config.json', 'perfiles/p-prueba-fabric']) cpSync(`datos/${f}`, `${D}/${f}`, { recursive: true });
const c = JSON.parse(readFileSync(`${D}/config.json`, 'utf8'));
writeFileSync(`${D}/config.json`, JSON.stringify({ ...c, apagados: [], idioma: process.argv[2] ?? 'es' }));
const J = `${D}/perfiles/p-prueba-fabric/juego`;

const comprimir = (nombre, archivos) => {
  const base = `${D}/armar-${nombre}`;
  for (const [n, texto] of Object.entries(archivos)) {
    mkdirSync(resolve(base, n, '..'), { recursive: true });
    writeFileSync(resolve(base, n), texto);
  }
  const zip = resolve(D, `${nombre}.zip`);
  // El tar de Windows arma .zip; el de Git no.
  execFileSync(`${process.env.SystemRoot}/System32/tar.exe`, ['-a', '-cf', zip, '-C', base, ...readdirSync(base)]);
  return zip;
};
const ficha = (description) => JSON.stringify({ pack: { pack_format: 34, description } });
const textura = comprimir('textura', { 'pack.mcmeta': ficha('Textura'), 'assets/minecraft/a.txt': 'x' });
const datos = comprimir('datos', { 'pack.mcmeta': ficha('Datos'), 'data/minecraft/a.json': '{}' });
const shader = comprimir('sombras', { 'shaders/shaders.properties': 'profile.LOW = A\nprofile.HIGH = B\n' });
const nada = comprimir('nada', { 'hola.txt': 'hola' });
const curse = comprimir('curse', {
  'manifest.json': JSON.stringify({ minecraft: { version: '1.21.1', modLoaders: [{ id: 'neoforge-21.1.269', primary: true }] }, manifestType: 'minecraftModpack', manifestVersion: 1, name: 'Pack de prueba', version: '1', overrides: 'overrides', files: [{ projectID: 238222, fileID: 1, required: true }, { projectID: 306612, fileID: 2, required: true }] }),
  'modlist.html': '<ul><li><a href="https://www.curseforge.com/minecraft/mc-mods/jei">Just Enough Items (JEI) (by mezz)</a></li><li><a href="https://www.curseforge.com/minecraft/mc-mods/fabric-api">Fabric API (by modmuss50)</a></li></ul>',
  'overrides/config/prueba.txt': 'sí',
});

const app = await abrir({ datos: D, puerto: 9339 });
const p = app.pagina;
p.setDefaultTimeout(12000);
const soltar = async (...paths) => {
  await p.evaluate((paths) => window.__TAURI_INTERNALS__.invoke('plugin:event|emit_to', { target: { kind: 'AnyLabel', label: 'principal' }, event: 'tauri://drag-drop', payload: { paths, position: { x: 500, y: 400 } } }), paths);
  await p.waitForTimeout(900);
};
const aviso = () => p.locator('#aviso').last().textContent().catch(() => 'sin aviso');
try {
  await soltar(textura, shader);
  console.log('textura y shader:', await aviso(), readdirSync(`${J}/resourcepacks`), readdirSync(`${J}/shaderpacks`));
  await soltar(datos);
  console.log('datapack sin mundo:', await aviso());
  await soltar(nada);
  console.log('otra cosa:', await aviso());
  await soltar(curse);
  await p.waitForSelector('dialog[open]', { timeout: 40000 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${D}/a-mano.png` });
  console.log('a mano:', (await p.locator('dialog[open]').innerText()).replace(/\n+/g, ' | '));
  const nuevo = readdirSync(`${D}/perfiles`).find((x) => x !== 'p-prueba-fabric');
  const q = JSON.parse(readFileSync(`${D}/perfiles/${nuevo}/perfil.json`, 'utf8'));
  console.log('perfil:', q.nombre, q.mc, q.loader, q.loader_version, 'config', existsSync(`${D}/perfiles/${nuevo}/juego/config/prueba.txt`));
} catch (e) {
  await p.screenshot({ path: `${D}/error.png` });
  console.log('FALLA', e.message.split('\n').slice(0, 3).join(' '), await aviso());
}
console.log('errores', app.errores);
await app.cerrar();
process.exit(0);
