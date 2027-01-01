/** Un perfil que no entra en un mensaje de Discord: se parte, se copia y se vuelve a leer entero. */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { abrir } from './app.mjs';

const D = 'datos/prueba-discord';
rmSync(D, { recursive: true, force: true });
for (const f of ['config.json', 'perfiles/p-prueba-fabric']) cpSync(`datos/${f}`, `${D}/${f}`, { recursive: true });
const c = JSON.parse(readFileSync(`${D}/config.json`, 'utf8'));
writeFileSync(`${D}/config.json`, JSON.stringify({ ...c, apagados: [], idioma: process.argv[2] ?? 'es' }));
const P = `${D}/perfiles/p-prueba-fabric`;
const indice = JSON.parse(readFileSync(`${P}/mods.json`, 'utf8'));
mkdirSync(`${P}/juego/mods`, { recursive: true });
// Versiones inventadas: alcanzan para armar el enlace, y al mirarlo tienen que figurar como borradas.
for (let i = 0; i < 400; i++) {
  writeFileSync(`${P}/juego/mods/relleno-${i}.jar`, '');
  indice[`relleno-${i}.jar`] = { proyecto: `zz${i}`, version: `zzzz${String(i).padStart(4, '0')}`, numero: '1', fijo: false };
}
writeFileSync(`${P}/mods.json`, JSON.stringify(indice));
const app = await abrir({ datos: D, puerto: 9341 });
const p = app.pagina;
p.setDefaultTimeout(15000);
const bien = (que, x) => console.log(x ? 'bien ' : 'FALLA', que);
try {
  await p.evaluate(() => {
    window.copiado = [];
    navigator.clipboard.writeText = async (x) => void window.copiado.push(x);
  });
  await p.locator('[data-nav=perfil]').dispatchEvent('click');
  await p.click('[data-compartir]');
  await p.click('[data-discord]');
  await p.waitForTimeout(400);
  const n = await p.locator('[data-parte]').count();
  for (let i = 0; i < n; i++) await p.click(`[data-parte="${i}"]`);
  await p.screenshot({ path: `${D}/partes.png` });
  const partes = await p.evaluate(() => window.copiado);
  bien(`${n} partes de ${partes.map((x) => x.length)} letras`, n === 2 && partes.every((x) => x.length <= 2000));
  await p.keyboard.press('Escape');
  await p.locator('aside [data-nav=crear]').dispatchEvent('click');
  await p.click('[data-origen=paquete]');
  await p.click('[data-abrir-enlace]');
  await p.fill('textarea.enlace', partes[0]);
  await p.click('dialog [value=si]');
  await p.waitForFunction(() => !document.querySelector('dialog'));
  await p.waitForTimeout(300);
  console.log('con una sola parte dice', await p.textContent('#aviso, .aviso, [role=alert]').catch(() => '?'));
  await p.screenshot({ path: `${D}/falta.png` });
  await p.click('[data-abrir-enlace]');
  await p.fill('textarea.enlace', partes.map((x, i) => `fabri hoy a las 15:0${i}\n${x.replaceAll('`', '')}`).reverse().join('\n'));
  await p.click('dialog [value=si]');
  await p.waitForSelector('dialog li img');
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${D}/junto.png` });
  const texto = await p.textContent('dialog');
  bien('las partes desordenadas arman el perfil', texto.includes('404 mods') && texto.includes('400'));
} catch (e) {
  await p.screenshot({ path: `${D}/error.png` });
  console.log('FALLA', e.message.split('\n').slice(0, 3).join(' '));
}
console.log('errores', app.errores);
await app.cerrar();
process.exit(0);
