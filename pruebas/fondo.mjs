/** Tocar la portada pasa al fondo siguiente, salvo que haya uno solo propio o esté apagado. */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { abrir } from './app.mjs';

const D = 'datos/prueba-fondo';
rmSync(D, { recursive: true, force: true });
mkdirSync(`${D}/perfiles`, { recursive: true });
cpSync('datos/perfiles/p-prueba-fabric', `${D}/perfiles/p-prueba-fabric`, { recursive: true });
const base = { ...JSON.parse(readFileSync('datos/config.json', 'utf8')), apagados: [], vistas: {}, idioma: process.argv[2] ?? 'es', movimiento: 'epico' };
const bien = (que, x) => console.log(x ? 'bien ' : 'FALLA', que);
const leer = () => JSON.parse(readFileSync(`${D}/config.json`, 'utf8'));
let puerto = 9351;
async function con(c, hacer) {
  writeFileSync(`${D}/config.json`, JSON.stringify({ ...base, ...c }));
  const app = await abrir({ datos: D, puerto: puerto++ });
  const p = app.pagina;
  p.setDefaultTimeout(8000);
  await p.waitForTimeout(1300);
  const { x, y, width, height } = await p.locator('main canvas').boundingBox();
  const tocar = async (espera = 450) => {
    await p.mouse.click(x + width * 0.6, y + height * 0.25);
    await p.waitForTimeout(espera);
  };
  try {
    await hacer(p, tocar);
  } catch (e) {
    console.log('FALLA', e.message.split('\n')[0]);
  }
  if (app.errores.length) console.log('errores', app.errores);
  await app.cerrar();
  await new Promise((r) => setTimeout(r, 700));
}
let quedo;
await con({ fondo: 'perfil', fotos: [] }, async (p, tocar) => {
  const vistas = [];
  for (let i = 0; i < 3; i++) {
    await tocar();
    vistas.push(Object.values(leer().vistas)[0]);
  }
  bien(`pasa por ${vistas.join(', ')}`, new Set(vistas).size === 3);
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${D}/uno.png` });
  for (let i = 0; i < 6; i++) await tocar(70);
  await p.waitForTimeout(1600);
  await p.screenshot({ path: `${D}/rapido.png` });
  quedo = Object.values(leer().vistas)[0];
  bien(`seis toques seguidos llegan a ${quedo}`, quedo === 'escena/cueva');
  await p.locator('[data-fondo]').click();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${D}/lista.png` });
  await tocar();
  console.log(Object.values(leer().vistas)[0], await p.locator('.globo').isHidden());
  bien('con la lista abierta solo la cierra', Object.values(leer().vistas)[0] === quedo && (await p.locator('.globo').isHidden()));
  await p.locator('[data-nav=configurar]').first().dispatchEvent('click');
  await p.waitForTimeout(500);
  await p.locator('.config nav button', { hasText: base.idioma === 'es' ? 'Acerca' : 'About' }).click();
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${D}/acerca.png` });
  bien('acerca de', (await p.locator('[data-web]').evaluateAll((l) => l.map((b) => b.dataset.web))).join(' ').startsWith('https://github.com/FabriCTD https://github.com/FabriCTD/knokim mailto:contacto@lu1hpf.com https://modrinth.com/shader/'));
  await p.locator('.autores').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${D}/autores.png` });
  const malo = await p.evaluate(() => window.__TAURI_INTERNALS__.invoke('abrir_enlace', { url: 'mailto:otro@x.com' }).then(() => 'abrió', (e) => e.codigo));
  bien('otro mail no se abre', malo === 'enlace_invalido');
});
await con({ fondo: 'perfil', fotos: [], vistas: leer().vistas }, async () => bien('al reabrir sigue el mismo', Object.values(leer().vistas)[0] === quedo));
await con({ fondo: 'fija', fotos: ['escena/valle'] }, async (p, tocar) => {
  await tocar();
  bien('fija de Knokim pasa a la siguiente', leer().fotos[0] === 'escena/aurora');
});
mkdirSync(`${D}/fondos`, { recursive: true });
cpSync('interfaz/public/escenas/nether.webp', `${D}/fondos/mia.webp`);
await con({ fondo: 'fija', fotos: ['fondo/mia.webp'] }, async (p, tocar) => {
  bien('la propia se ofrece', await p.evaluate(() => window.__TAURI_INTERNALS__.invoke('ver').then((v) => v.fondos.includes('mia.webp'))));
  await tocar();
  await p.screenshot({ path: `${D}/propia.png` });
  bien('una sola propia no cambia', leer().fotos[0] === 'fondo/mia.webp');
});
await con({ fondo: 'perfil', fotos: [], apagados: ['clic_fondo'] }, async (p, tocar) => {
  await tocar();
  bien('apagado no cambia', !Object.keys(leer().vistas).length);
});
process.exit(0);
