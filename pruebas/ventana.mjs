/** La ventana de Configuración: se abre, se recorre, restablece con aviso, deshace y se cierra de las tres formas. */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { abrir } from './app.mjs';

const idioma = process.argv[2] ?? 'es';
const D = `datos/prueba-ventana-${idioma}`;
rmSync(D, { recursive: true, force: true });
mkdirSync(`${D}/perfiles`, { recursive: true });
cpSync('datos/perfiles/p-prueba-fabric', `${D}/perfiles/p-prueba-fabric`, { recursive: true });
writeFileSync(`${D}/config.json`, JSON.stringify({ ...JSON.parse(readFileSync('datos/config.json', 'utf8')), idioma, color: '#ff4d5e', movimiento: 'suave', memoria: 6, apagados: ['ping', 'relieve'], vistas: {}, fondo: 'perfil' }));
const leer = () => JSON.parse(readFileSync(`${D}/config.json`, 'utf8'));
const bien = (que, x) => console.log(x ? 'bien ' : 'FALLA', que);
const app = await abrir({ datos: D, puerto: idioma === 'es' ? 9361 : 9362 });
const p = app.pagina;
p.setDefaultTimeout(6000);
const abierta = () => p.locator('[data-modo=ajustes]').count();
const abrirla = async () => {
  await p.locator('aside [data-nav=configurar]').click({ position: { x: 20, y: 20 } });
  await p.waitForTimeout(900);
};
try {
  await p.waitForTimeout(900);
  await abrirla();
  bien('el foco entra a la ventana', await p.evaluate(() => !!document.activeElement.closest('.config-caja')));
  const n = await p.locator('.config nav [data-paso]').count();
  for (let i = 0; i < n; i++) {
    await p.click(`.config nav [data-paso="${i}"]`);
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${D}/${String(i).padStart(2, '0')}.png` });
    const sale = await p.evaluate(() => {
      const c = document.querySelector('.config-cuerpo');
      const m = document.querySelector('.config-mira')?.getBoundingClientRect();
      const l = document.querySelector('.launcher').getBoundingClientRect();
      return [c.scrollWidth - c.clientWidth, m ? Math.round(Math.abs(m.x - l.x) + Math.abs(m.y - l.y) + Math.abs(m.width - l.width)) : 0];
    });
    if (sale.some((x) => x > 1)) console.log('FALLA sección', i, 'desborde y corrimiento de la vista', sale);
  }
  bien(`${n} secciones`, n === 23);
  await p.click('[data-restablecer=aspecto]');
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${D}/aviso.png` });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  bien('cancelar no cambia nada y no cierra', leer().color === '#ff4d5e' && (await abierta()));
  await p.click('[data-restablecer=aspecto]');
  await p.click('dialog [value=si]');
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${D}/hecho.png` });
  let c = leer();
  bien('solo el aspecto', c.color === '#ffd60a' && c.memoria === 6 && c.apagados.join() === 'ping' && c.idioma === idioma);
  await p.click('[data-deshacer-config]');
  await p.waitForTimeout(600);
  c = leer();
  bien('deshacer', c.color === '#ff4d5e' && c.apagados.length === 2);
  await p.click('[data-restablecer=todo]');
  await p.click('dialog [value=si]');
  await p.waitForTimeout(600);
  c = leer();
  bien('todo', c.memoria === null && !c.apagados.length && c.idioma === idioma);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  bien('Escape cierra y devuelve el foco', !(await abierta()) && (await p.evaluate(() => document.activeElement?.dataset?.nav !== undefined || document.activeElement === document.body)));
  await abrirla();
  await p.mouse.click(20, 500);
  await p.waitForTimeout(400);
  bien('tocar afuera cierra', !(await abierta()));
  await abrirla();
  await p.click('[data-cerrar-config]');
  await p.waitForTimeout(700);
  bien('la cruz cierra', !(await abierta()));
  await p.screenshot({ path: `${D}/cerrada.png` });
} catch (e) {
  await p.screenshot({ path: `${D}/error.png` });
  console.log('FALLA', e.message.split('\n').slice(0, 4).join(' '));
}
if (app.errores.length) console.log('errores', app.errores);
await app.cerrar();
process.exit(0);
