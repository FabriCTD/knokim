/** Un modpack y dos servidores reales de Modrinth: cada uno tiene que dejar un perfil completo. */
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { abrir } from './app.mjs';

const D = 'datos/prueba-paquetes';
rmSync(D, { recursive: true, force: true });
for (const f of ['config.json', 'perfiles/p-prueba-fabric']) cpSync(`datos/${f}`, `${D}/${f}`, { recursive: true });
const c = JSON.parse(readFileSync(`${D}/config.json`, 'utf8'));
writeFileSync(`${D}/config.json`, JSON.stringify({ ...c, dependencias: 'preguntar', apagados: [], idioma: process.argv[2] ?? 'es' }));
const app = await abrir({ datos: D, puerto: 9338 });
const p = app.pagina;
p.setDefaultTimeout(15000);
const foto = (n) => p.screenshot({ path: `${D}/${n}.png` });
const vistos = new Set(['p-prueba-fabric']);
const traer = async (origen, texto, id, nombre) => {
  await p.click('aside [data-nav=crear]', { position: { x: 20, y: 20 } });
  await p.mouse.move(900, 740);
  await p.waitForTimeout(400);
  await foto('crear');
  await p.click(`[data-origen=${origen}]`);
  await p.waitForSelector('.contenido .hoja');
  await p.waitForTimeout(600);
  await foto(`${nombre}-lista`);
  await p.fill('.contenido .campo input', texto);
  await p.click(`[data-bajar="${id}"]`);
  await p.waitForSelector('.paquete-va');
  await p.waitForTimeout(700);
  await foto(`${nombre}-baja`);
  await p.waitForFunction(() => document.querySelector('.pagina')?.hidden, null, { timeout: 90000 });
  await p.waitForTimeout(900);
  await foto(`${nombre}-listo`);
  for (const x of readdirSync(`${D}/perfiles`).filter((x) => !vistos.has(x))) {
    vistos.add(x);
    const J = `${D}/perfiles/${x}/juego`;
    const q = JSON.parse(readFileSync(`${D}/perfiles/${x}/perfil.json`, 'utf8'));
    console.log(nombre, q.nombre, q.mc, q.loader, q.loader_version, readdirSync(J), existsSync(`${J}/mods`) ? readdirSync(`${J}/mods`).length : 0, 'mods');
    if (existsSync(`${J}/servers.dat`)) console.log('  servidores', readFileSync(`${J}/servers.dat`).toString('latin1').match(/[\w-]+(\.[\w-]+)+/g));
  }
};
try {
  if (process.argv[3] !== 'grande') {
    await traer('paquete', 'sodiumplus', 'ch7UHY2J', 'modpack');
    await traer('servidor', 'xrcraft', 'qqauyMLW', 'servidor');
  } else await traer('servidor', 'aero smp', 'OgcNPs6n', 'servidor-mods');
} catch (e) {
  await foto('error');
  console.log('FALLA', e.message.split('\n').slice(0, 3).join(' '));
}
console.log('errores', app.errores);
await app.cerrar();
process.exit(0);
