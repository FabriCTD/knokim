// Lo que pregunta antes de entrar, con servidores falsos que se presentan como cada loader y mods reales de Modrinth.
// No abre Minecraft: el pedido de jugar se anota y se corta ahí. Argumento: es o en.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const idioma = process.argv[2] ?? 'es';
const datos = resolve(`datos/prueba-servidor-${idioma}`);
const base = idioma === 'es' ? 25700 : 25720;

const varint = (n) => { const b = []; do { b.push((n & 127) | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return Buffer.from(b); };
const texto = (s) => Buffer.concat([varint(Buffer.byteLength(s)), Buffer.from(s)]);
function empacar(b) {
  let [s, pila, n] = [String.fromCharCode(b.length & 0x7fff, b.length >> 15), 0, 0];
  for (const x of b) {
    if (n >= 15) { s += String.fromCharCode(pila & 0x7fff); pila >>>= 15; n -= 15; }
    pila |= x << n;
    n += 8;
  }
  return n ? s + String.fromCharCode(pila & 0x7fff) : s;
}
const forge = (mods) => {
  const l = Object.entries(mods);
  const b = Buffer.concat([Buffer.from([0, l.length >> 8, l.length & 255]), ...l.flatMap(([id, v]) => [Buffer.from([v ? 0 : 1]), texto(id), ...(v ? [texto(v)] : [])])]);
  return { version: { name: '1.20.1', protocol: 763 }, forgeData: { fmlNetworkVersion: 3, mods: [], channels: [], truncated: false, d: empacar(b) } };
};
const servir = (puerto, como) => new Promise((listo) => {
  const s = createServer((c) => {
    c.on('error', () => {});
    c.once('data', () => {
      const j = texto(JSON.stringify({ players: { max: 20, online: 3 }, description: 'Prueba', ...como() }));
      c.write(Buffer.concat([varint(j.length + 1), Buffer.from([0]), j]));
      c.on('data', (d) => c.end(d));
    });
  }).listen(puerto, '127.0.0.1', () => listo(s));
});

let lista = {};
const servidores = await Promise.all([
  servir(base, () => forge(lista)),
  servir(base + 1, () => ({ version: { name: 'Paper 1.21.4', protocol: 769 } })),
  servir(base + 2, () => ({ version: { name: '1.20.1', protocol: 763 } })),
]);

rmSync(datos, { recursive: true, force: true });
const perfil = (id, nombre, mas) => {
  mkdirSync(`${datos}/perfiles/${id}/juego/mods`, { recursive: true });
  writeFileSync(`${datos}/perfiles/${id}/perfil.json`, JSON.stringify({ id, nombre, mc: '1.20.1', loader: 'forge', loader_version: '47.4.0', creado: 1, ...mas }));
};
perfil('p-uno', 'Uno', { jugado: 1798700000 });
writeFileSync(`${datos}/config.json`, JSON.stringify({ idioma, sonido: 'nada', jugarEn: 'ultimo' }));
const mods = () => readdirSync(`${datos}/perfiles/p-uno/juego/mods`).sort();

let puerto = idioma === 'es' ? 9343 : 9353;
let k = await abrir({ datos, puerto });
let p = k.pagina;
const foto = (n) => p.screenshot({ path: `datos/servidor-${idioma}-${n}.png` });
const invocar = (que, x) => p.evaluate(([que, x]) => window.__TAURI_INTERNALS__.invoke(que, x), [que, x]);
// Lo interno de Tauri no se puede pisar, pero sus pedidos salen por `fetch`.
const cortar = () => p.evaluate(() => {
  window.jugadas = [];
  const de = window.fetch.bind(window);
  window.fetch = (url, o) => {
    if (!String(url).endsWith('ipc.localhost/jugar')) return de(url, o);
    const a = JSON.parse(typeof o.body === 'string' ? o.body : new TextDecoder().decode(o.body));
    window.jugadas.push([a.perfil, a.tipo, a.valor]);
    return Promise.resolve(new Response(JSON.stringify({ codigo: 'interno', datos: {}, causa: '' }), { headers: { 'Tauri-Response': 'error', 'content-type': 'application/json' } }));
  };
});
const jugadas = () => p.evaluate(() => JSON.stringify(window.jugadas.splice(0)));
const entrar = async (n) => { const f = p.locator('[data-servidor]').filter({ hasText: n }).first(); if (await f.getAttribute('aria-pressed') !== 'true') await f.dispatchEvent('click'); await p.waitForTimeout(150); if (await p.getAttribute('#app', 'data-fase') !== 'cargando') await p.click('[data-jugar]'); };
const dialogo = async () => { await p.waitForSelector('dialog[open]', { timeout: 25000 }); await p.waitForTimeout(500); return (await p.innerText('dialog[open]')).split('\n').map((x) => x.trim()).filter(Boolean).join(' | '); };
const boton = (v) => p.click(`dialog button[value="${v}"]`);
const fin = async () => { await p.waitForFunction(() => window.jugadas.length, null, { timeout: 15000 }); };

try {
  p.setDefaultTimeout(12000);
  const falta = (id) => ({ id, version: '', nombre: id, icono: null, apagado: null, tiene: null });
  console.log('preparo:', await invocar('preparar_servidor', { perfil: 'p-uno', poner: ['farmersdelight', 'embeddium'].map(falta), apagar: [] }), mods().join(' '));
  for (const [n, d] of [['Forge', base], ['Paper', base + 1], ['Callado', base + 2], ['Apagado', base + 9]]) await invocar('agregar_servidor', { perfil: 'p-uno', nombre: n, direccion: `127.0.0.1:${d}` });
  await k.cerrar();
  k = await abrir({ datos, puerto: ++puerto });
  p = k.pagina;
  p.setDefaultTimeout(12000);
  await cortar();
  await p.waitForTimeout(900);

  console.log('\n1. faltan y sobran');
  lista = { minecraft: '1.20.1', forge: '47.4.0', jei: '15.20.0.106', twilightforest: '4.3.2508', mod_inventado_xyz: '1.0', solo_servidor: '' };
  await entrar('Forge');
  await p.waitForTimeout(60);
  console.log('mientras:', await p.textContent('.accion p'));
  console.log(await dialogo());
  await foto(1);
  await p.check('dialog input[type=checkbox]');
  await boton('si');
  await p.waitForSelector('dialog[open]', { state: 'detached' });
  await p.waitForSelector('dialog[open]', { timeout: 60000 });
  console.log('no está:', await dialogo());
  await foto(2);
  await boton('si');
  await fin();
  console.log('juega', await jugadas(), '|', mods().join(' '));

  console.log('\n2. otra vez: ya lo aceptó, no pregunta');
  await p.waitForTimeout(600);
  await entrar('Forge');
  await fin();
  console.log('juega', await jugadas(), 'diálogo:', await p.locator('dialog[open]').count());

  console.log('\n3. cambió la versión de un mod');
  lista = { ...lista, jei: '15.8.0.16' };
  await p.waitForTimeout(600);
  await entrar('Forge');
  console.log(await dialogo());
  await foto(3);
  await boton('si');
  await fin();
  console.log('juega', await jugadas(), '|', mods().join(' '));

  console.log('\n4. todo igual en un servidor que no dice nada');
  await p.waitForTimeout(600);
  await entrar('Callado');
  await fin();
  console.log('juega', await jugadas(), 'diálogo:', await p.locator('dialog[open]').count());

  console.log('\n5. apagado');
  await p.waitForTimeout(600);
  await entrar('Apagado');
  console.log(await dialogo());
  await boton('');
  await p.waitForTimeout(400);
  console.log('canceló, juega', await jugadas(), 'fase', await p.getAttribute('#app', 'data-fase'));

  console.log('\n6. otra versión de Minecraft');
  await entrar('Paper');
  console.log(await dialogo());
  await foto(4);
  await boton('crear');
  await fin();
  console.log('juega', await jugadas(), '| perfiles', readdirSync(`${datos}/perfiles`).join(' '), '| título', await p.getAttribute('h1', 'aria-label') ?? await p.innerText('h1'));
  console.log('errores', k.errores);
  const config = JSON.parse(readFileSync(`${datos}/config.json`, 'utf8'));
  console.log('recuerda', JSON.stringify(config.dejados));
  await k.cerrar();

  console.log('\n7. lo que no dejó entrar se aprende del registro');
  const juego = `${datos}/perfiles/p-uno/juego`;
  mkdirSync(`${juego}/logs`, { recursive: true });
  const desde = Date.now() - 600000;
  writeFileSync(`${datos}/partida.json`, JSON.stringify({ perfil: 'p-uno', tipo: 'servidor', valor: `127.0.0.1:${base + 2}`, desde: { secs_since_epoch: Math.floor(desde / 1000), nanos_since_epoch: 0 } }));
  writeFileSync(`${juego}/logs/latest.log`, `[20:00:00] [main/INFO]: Setting user: Alguien\n[20:01:00] [Server Connector #1/INFO]: Connecting to 127.0.0.1, ${base + 2}\n[20:01:05] [Netty/ERROR]: Registry entry (appleskin:algo) is missing from local registry (minecraft:item)\n[20:05:00] [Render thread/INFO]: Stopping!\n`);
  await new Promise((r) => setTimeout(r, 800));
  k = await abrir({ datos, puerto: ++puerto });
  p = k.pagina;
  p.setDefaultTimeout(12000);
  await cortar();
  console.log(await dialogo());
  await foto(5);
  await boton('si');
  await fin();
  console.log('juega', await jugadas(), '|', mods().join(' '));
  console.log('tiempo sumado', JSON.parse(readFileSync(`${datos}/perfiles/p-uno/perfil.json`, 'utf8')).segundos);
  console.log('errores', k.errores);
} catch (e) {
  console.log('FALLA', e.message.slice(0, 700), '| estado', await p.textContent('.accion p').catch(() => ''));
  await foto('error').catch(() => {});
} finally {
  await k.cerrar();
  servidores.forEach((s) => s.close());
}
