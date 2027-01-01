// Arma perfiles de mentira de otros launchers y los trae desde la pantalla: node pruebas/otros-launchers.mjs [es|en]
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { abrir } from './app.mjs';

const idioma = process.argv[2] ?? 'es';
const base = resolve(`datos/prueba-otros-${idioma}`);
rmSync(base, { recursive: true, force: true });
const poner = (a, c) => (mkdirSync(dirname(`${base}/${a}`), { recursive: true }), writeFileSync(`${base}/${a}`, c));
const mods = (donde, n) => { for (let i = 0; i < n; i++) poner(`${donde}/mods/mod-${i}.jar`, 'x'); };

mods('appdata/ModrinthApp/profiles/Cobblemon', 9);
const bd = new DatabaseSync(`${base}/appdata/ModrinthApp/app.db`);
bd.exec(`CREATE TABLE settings (custom_dir TEXT); INSERT INTO settings VALUES (NULL);
  CREATE TABLE instances (id TEXT, path TEXT, applied_content_set_id TEXT, name TEXT, last_played INTEGER);
  CREATE TABLE instance_content_sets (id TEXT, game_version TEXT, loader TEXT, loader_version TEXT);
  INSERT INTO instances VALUES ('1','Cobblemon','s1','Cobblemon con amigos',5);
  INSERT INTO instance_content_sets VALUES ('s1','1.21.1','fabric','0.19.3');`);
bd.close();
poner('appdata/ATLauncher/instances/At/instance.json', JSON.stringify({ id: '1.20.1', launcher: { name: 'Skyblock', loaderVersion: { type: 'Forge', version: '47.4.0' } } }));
mods('appdata/ATLauncher/instances/At', 4);
poner('appdata/gdlauncher_carbon/data/instances/Gd/instance.json', JSON.stringify({ name: 'Create', game_configuration: { version: { release: '1.21.1', modloaders: [{ type: 'Neoforge', version: '21.1.200' }] } } }));
mods('appdata/gdlauncher_carbon/data/instances/Gd/instance', 6);
poner('usb/curseforge/minecraft/Instances/Cf/minecraftinstance.json', JSON.stringify({ name: 'All the Mods', gameVersion: '1.21.1', baseModLoader: { name: 'neoforge-21.1.200' } }));
mods('usb/curseforge/minecraft/Instances/Cf', 12);
poner('usb/MultiMC/multimc.cfg', '');
poner('usb/MultiMC/instances/Mmc/mmc-pack.json', JSON.stringify({ components: [{ uid: 'net.minecraft', version: '1.12.2' }, { uid: 'net.minecraftforge', version: '14.23.5.2860' }] }));
poner('usb/MultiMC/instances/Mmc/instance.cfg', 'name=RLCraft\n');
mods('usb/MultiMC/instances/Mmc/.minecraft', 3);
poner('datos/config.json', JSON.stringify({ idioma, sonido: 'nada' }));
poner('datos/perfiles/p-uno/perfil.json', JSON.stringify({ id: 'p-uno', nombre: 'Mío', mc: '1.21.1', loader: 'fabric', creado: 1 }));
mkdirSync(`${base}/datos/perfiles/p-uno/juego`, { recursive: true });

process.env['APPDATA'] = resolve(`${base}/appdata`);
const k = await abrir({ datos: `${base}/datos`, puerto: idioma === 'es' ? 9361 : 9362 });
const p = k.pagina;
p.setDefaultTimeout(9000);
const nombres = () => p.$$eval('.origen', (l) => l.map((e) => `${e.querySelector('b').textContent} | ${e.querySelector('small').textContent.trim()} | ${e.querySelector('[role=switch]').ariaChecked} | logo ${[...e.querySelectorAll('img')].every((i) => i.naturalWidth > 0)}`));
try {
  await p.waitForTimeout(1500);
  await p.click('[data-nav=cuenta]', { position: { x: 20, y: 20 } });
  await p.locator('.config nav button', { hasText: idioma === 'es' ? 'Traer de otro' : 'Import from' }).click();
  await p.click('.config [data-nav=traer]');
  await p.waitForSelector('.origen');
  await p.waitForTimeout(900);
  console.log(await nombres());
  await p.screenshot({ path: `datos/otros-${idioma}.png` });
  // La ventana de elegir carpeta es de Windows: se contesta por ella.
  for (const c of ['MultiMC', 'curseforge']) {
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*plugin%3Adialog%7Copen*' }] });
    const cuerpo = Buffer.from(JSON.stringify(resolve(`${base}/usb/${c}`))).toString('base64');
    cdp.on('Fetch.requestPaused', ({ requestId, request }) => void cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'tauri-response', value: 'ok' }, { name: 'access-control-allow-origin', value: request.headers['Origin'] ?? '*' }, { name: 'access-control-allow-headers', value: request.headers['Access-Control-Request-Headers'] ?? '*' }, { name: 'access-control-expose-headers', value: 'Tauri-Response' }], body: cuerpo }));
    await p.click('[data-otra-carpeta]');
    await p.waitForTimeout(900);
    console.log('con la carpeta', (await nombres()).at(-1));
    await cdp.detach();
  }
  await p.screenshot({ path: `datos/otros-${idioma}-carpeta.png` });
  await p.click('[data-traer]');
  await p.waitForSelector('.launcher[data-fase]', { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(2500);
  for (const x of readdirSync(`${base}/datos/perfiles`)) {
    const m = `${base}/datos/perfiles/${x}/juego/mods`;
    console.log('quedó', x, existsSync(m) ? readdirSync(m).length : 0, 'mods');
  }
  await p.screenshot({ path: `datos/otros-${idioma}-listo.png` });
  // Los mods de mentira no tienen ícono, así que ese 404 es esperable.
  console.log('errores', k.errores.filter((e) => !e.includes('404')));
} catch (e) {
  console.log('FALLA', e.message.slice(0, 400));
} finally {
  await k.cerrar();
}
