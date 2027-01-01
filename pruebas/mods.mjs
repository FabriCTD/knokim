/** Ficha de un mod, plan de dependencias y choques, con mods reales de Modrinth sobre una copia del perfil de prueba. */
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { abrir } from './app.mjs';

const D = 'datos/prueba-mods';
rmSync(D, { recursive: true, force: true });
for (const f of ['config.json', 'perfiles']) cpSync(`datos/${f}`, `${D}/${f}`, { recursive: true });
const c = JSON.parse(readFileSync(`${D}/config.json`, 'utf8'));
writeFileSync(`${D}/config.json`, JSON.stringify({ ...c, dependencias: 'preguntar', apagados: [], idioma: process.argv[2] ?? 'es' }));
const MODS = `${D}/perfiles/p-prueba-fabric/juego/mods`;
const hay = () => readdirSync(MODS).sort();
const app = await abrir({ datos: D, puerto: 9335 });
const p = app.pagina;
p.setDefaultTimeout(12000);
const foto = (n) => p.screenshot({ path: `${D}/${n}.png` });
const buscar = async (texto, id) => {
  await p.click('[data-lado=modrinth]');
  await p.fill('[data-filtro]', texto);
  await p.waitForSelector(`[data-instalar="${id}"]`);
};
try {
  await p.click('aside [data-nav=mods]', { position: { x: 20, y: 20 } });
  await p.waitForSelector('.hoja');
  await p.mouse.move(900, 700);
  console.log('faltan', await p.locator('.hoja em').allTextContents());
  await p.click('.hoja [data-archivo^="sodium"]');
  await p.waitForSelector('.prosa');
  await p.waitForTimeout(1200);
  await foto('ficha');
  for (const x of ['fotos', 'versiones', 'dependencias']) {
    const b = p.locator(`[data-pestana=${x}]`);
    if (!(await b.count())) { console.log('sin', x); continue; }
    await b.click();
    await p.waitForTimeout(700);
    await foto(`ficha-${x}`);
  }
  await p.keyboard.press('Escape');
  console.log('volvió a la lista', !(await p.locator('.ficha').count()), await p.locator('.hoja').count());
  await p.click('[role=switch][data-activar^="balm"]');
  await p.waitForSelector('dialog');
  await p.waitForTimeout(400);
  await foto('lo-usan');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  console.log('cancelar no toca nada', hay().filter((x) => x.endsWith('.disabled')).length === 0, 'sigue en mods', await p.locator('.hoja').count());
  await buscar('indium', 'Orvt0mRa');
  await p.click('[data-instalar="Orvt0mRa"]');
  await p.waitForSelector('dialog');
  await p.waitForTimeout(600);
  await foto('plan-indium');
  await p.click('dialog button[value=""]');
  await buscar('mod menu', 'mOgUt4GM');
  await p.click('[data-instalar="mOgUt4GM"]');
  await p.waitForSelector('dialog');
  await p.waitForTimeout(600);
  await foto('plan-menu');
  await p.click('[data-seguir-plan]');
  await p.waitForSelector('dialog', { state: 'detached' });
  await p.waitForSelector('[data-instalar="mOgUt4GM"]:disabled:text-matches("nstal(ado|led)$")');
  console.log('quedaron', hay());
  await p.click('[data-lado=instalados]');
  await p.click('.hoja [data-archivo^="sodium"]');
  await p.click('[data-fijar]');
  await p.waitForSelector('[data-fijar][aria-checked=true]');
  await p.keyboard.press('Escape');
  await buscar('indium', 'Orvt0mRa');
  await p.click('[data-instalar="Orvt0mRa"]');
  await p.waitForSelector('.choque');
  await p.waitForTimeout(500);
  await foto('choque');
  console.log('choque:', await p.locator('.choque p').allTextContents());
  await p.click('.choque [data-apagar]');
  await p.waitForSelector('[data-seguir-plan]:not(:disabled)');
  await p.waitForTimeout(400);
  await foto('choque-apagado');
  await p.click('dialog button[value=""]');
  console.log('punto de restauración', readdirSync(`${D}/perfiles/p-prueba-fabric/puntos`).length);
} catch (e) {
  await foto('error');
  console.log('FALLA', e.message.split('\n').slice(0, 3).join(' '));
}
console.log('errores', app.errores);
await app.cerrar();
process.exit(0);
