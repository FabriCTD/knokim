// El nombre de un mod al pasar el cursor, con el teclado, y el toque que abre su ficha.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { abrir } from './app.mjs';

const D = 'datos/prueba-cartelito';
rmSync(D, { recursive: true, force: true });
mkdirSync(`${D}/perfiles`, { recursive: true });
cpSync('datos/perfiles/p-prueba-fabric', `${D}/perfiles/p-prueba-fabric`, { recursive: true });
writeFileSync(`${D}/config.json`, JSON.stringify({ idioma: 'es', empezado: true, guiado: true }));
const bien = (que, si) => console.log(si ? 'bien' : 'MAL ', que);
const k = await abrir({ datos: D, puerto: 9374 });
const p = k.pagina;
p.setDefaultTimeout(9000);
try {
  const mod = p.locator('.grilla .mod');
  await mod.nth(1).waitFor();
  await p.waitForTimeout(900);
  const visto = () => p.evaluate(() => { const c = document.querySelector('.cartelito'); return c.matches(':popover-open') ? c.textContent : ''; });
  await mod.nth(0).hover();
  await p.waitForTimeout(130);
  const nombre = await mod.nth(0).getAttribute('data-nombre');
  bien(`al pasar el cursor dice ${await visto()}`, (await visto()) === nombre);
  await p.screenshot({ path: 'datos/cartelito-1.png' });
  const [c, m] = await p.evaluate(() => [document.querySelector('.cartelito').getBoundingClientRect().bottom, document.querySelector('.grilla .mod').getBoundingClientRect().top]);
  bien('queda arriba y no lo tapa', c <= m);
  await p.mouse.move(700, 200);
  await p.waitForTimeout(80);
  bien('al salir se va', (await visto()) === '');
  await mod.nth(0).focus();
  await p.keyboard.press('ArrowRight');
  bien(`con la flecha dice ${await visto()}`, (await visto()) === (await mod.nth(1).getAttribute('data-nombre')));
  await p.keyboard.press('Enter');
  await p.waitForSelector('.ficha h1, .ficha h2');
  await p.waitForTimeout(900);
  await p.screenshot({ path: 'datos/cartelito-2.png' });
  bien('Enter abre la ficha del mod', (await p.locator('.ficha').innerText()).length > 20);
  bien('el cartelito no queda colgado', (await visto()) === '');
  console.log('errores', k.errores);
} catch (e) {
  console.log('FALLA', e.message.slice(0, 400));
  await p.screenshot({ path: 'datos/cartelito-error.png' });
} finally {
  await k.cerrar();
}
