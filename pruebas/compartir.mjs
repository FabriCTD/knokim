/** Compartir un perfil con mods, texturas, shader y un mod que no está en Modrinth, y abrirlo de las tres formas: pegado, al arrancar y con Knokim ya abierto. */
import { spawn } from 'node:child_process';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { abrir } from './app.mjs';

const D = 'datos/prueba-compartir';
rmSync(D, { recursive: true, force: true });
for (const f of ['config.json', 'perfiles/p-prueba-fabric']) cpSync(`datos/${f}`, `${D}/${f}`, { recursive: true });
const c = JSON.parse(readFileSync(`${D}/config.json`, 'utf8'));
writeFileSync(`${D}/config.json`, JSON.stringify({ ...c, apagados: [], idioma: process.argv[2] ?? 'es' }));
const DE = `${D}/perfiles/p-prueba-fabric`;
writeFileSync(`${DE}/juego/mods/mod-de-un-amigo.jar`, 'no es un mod de Modrinth');
let app = await abrir({ varias: false, datos: D, puerto: 9339 });
const errores = [];
const seguir = (a) => {
  app = a;
  a.pagina.setDefaultTimeout(20000);
  return a.pagina;
};
let p = seguir(app);
const foto = (n) => p.screenshot({ path: `${D}/${n}.png` });
const bien = (que, x) => console.log(x ? 'bien ' : 'FALLA', que);
const perfiles = () => readdirSync(`${D}/perfiles`).filter((x) => x !== 'p-prueba-fabric');
const llamar = (orden, datos) => p.evaluate(([o, d]) => window.__TAURI_INTERNALS__.invoke(o, d), [orden, datos]);
const versiones = (b) => ['mods.json', 'contenido.json'].map((f) => (existsSync(`${b}/${f}`) ? Object.entries(JSON.parse(readFileSync(`${b}/${f}`, 'utf8'))).map(([k, v]) => `${k} ${v.version}`).sort() : []));
try {
  for (const [clase, proyecto] of [['recurso', 'faithful-32x'], ['recurso', 'fast-better-grass'], ['shader', 'complementary-reimagined']]) await llamar('instalar_contenido', { perfil: 'p-prueba-fabric', clase, mundo: '', proyecto, version: null });
  await p.reload();
  await p.waitForSelector('.launcher');
  await p.waitForTimeout(600);
  await p.locator('[data-nav=perfil]').dispatchEvent('click');
  await p.click('[data-compartir]');
  await p.waitForSelector('input.enlace');
  await p.waitForTimeout(400);
  await foto('compartir');
  const enlace = await p.inputValue('input.enlace');
  writeFileSync(`${D}/enlace.txt`, enlace);
  console.log(enlace.length, 'letras', enlace);
  bien('avisa lo que no viaja', (await p.textContent('dialog')).includes('mod-de-un-amigo'));
  await p.keyboard.press('Escape');

  const faltan = await llamar('exportar_perfil', { perfil: 'p-prueba-fabric', archivo: `${process.cwd()}/${D}/perfil.mrpack` });
  bien(`archivo guardado, sin ${faltan}`, existsSync(`${D}/perfil.mrpack`) && faltan.length === 1);

  await p.locator('aside [data-nav=crear]').dispatchEvent('click');
  await p.click('[data-origen=paquete]');
  await p.click('[data-abrir-enlace]');
  await foto('pegar');
  await p.fill('textarea.enlace', enlace.slice(0, -5));
  await p.click('dialog [value=si]');
  await p.waitForFunction(() => !document.querySelector('dialog'));
  await p.waitForTimeout(300);
  await foto('cortado');
  bien('un enlace cortado no crea nada', perfiles().length === 0);
  await p.click('[data-abrir-enlace]');
  await p.fill('textarea.enlace', `mirá esto ${enlace} dale`);
  await p.click('dialog [value=si]');
  await p.waitForSelector('dialog li img');
  await p.waitForTimeout(900);
  await foto('mirar');
  await p.click('dialog [value=si]');
  await p.waitForFunction(() => document.querySelector('.pagina')?.hidden, null, { timeout: 60000 });
  await p.waitForTimeout(900);
  await foto('listo');
  const nuevo = perfiles()[0];
  const [a, b] = [versiones(DE), versiones(`${D}/perfiles/${nuevo}`)];
  bien(`mismos mods (${b[0].length})`, JSON.stringify(a[0]) === JSON.stringify(b[0]));
  bien(`mismas texturas y shader (${b[1].length})`, JSON.stringify(a[1]) === JSON.stringify(b[1]));
  const orden = async (id) => JSON.stringify((await llamar('listar_contenido', { perfil: id, clase: 'recurso', mundo: '' })).piezas.map((x) => x.archivo));
  bien('mismo orden de texturas', (await orden('p-prueba-fabric')) === (await orden(nuevo)));
  errores.push(...app.errores);

  const suelto = `knokim://perfil${enlace.slice(enlace.indexOf('#'))}`;
  await app.cerrar();
  await new Promise((r) => setTimeout(r, 1200));
  p = seguir(await abrir({ varias: false, datos: D, puerto: 9339, argumentos: [suelto] }));
  await p.waitForSelector('dialog [value=si]');
  bien('abre el enlace al arrancar', true);
  await foto('al-arrancar');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  spawn('target/debug/knokim.exe', [suelto], { env: { ...process.env, KNOKIM_DATOS: D } });
  await p.waitForSelector('dialog [value=si]');
  bien('abre el enlace con Knokim ya abierto', true);
  bien('sin confirmar no crea nada', perfiles().length === 1);
  errores.push(...app.errores);
} catch (e) {
  await foto('error').catch(() => {});
  console.log('FALLA', e.message.split('\n').slice(0, 3).join(' '));
}
console.log('errores', errores);
await app.cerrar();
process.exit(0);
