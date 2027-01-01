// Los diseños del ícono en Configuración y el que termina usando Windows.
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const datos = resolve('datos');
const idioma = process.argv[2] ?? 'es';
const original = readFileSync(`${datos}/config.json`, 'utf8');
writeFileSync(`${datos}/config.json`, JSON.stringify({ ...JSON.parse(original), idioma }));
const icos = () => readdirSync(datos).filter((f) => f.endsWith('.ico'));
const k = await abrir({ datos });
const p = k.pagina;
p.setDefaultTimeout(6000);
const tocar = (s) => p.locator(s).first().dispatchEvent('click');
try {
  await p.waitForTimeout(500);
  await tocar('[data-nav=configurar]');
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: idioma === 'es' ? 'Ícono' : 'Icon', exact: true }).click();
  await p.waitForTimeout(600);
  await p.screenshot({ path: `datos/icono-${idioma}-1.png` });
  for (const d of await p.locator('[data-icono]').evaluateAll((l) => l.map((b) => b.dataset.icono))) {
    await tocar(`[data-icono=${d}]`);
    await p.waitForTimeout(1100);
    console.log(d, icos().join(' '), JSON.parse(readFileSync(`${datos}/config.json`, 'utf8')).iconoPuesto);
  }
  await tocar('[data-icono-igual]');
  await p.waitForTimeout(200);
  await tocar('[data-color-icono="#ff4d5e"]');
  await tocar('[data-icono=oscura]');
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `datos/icono-${idioma}-2.png` });
  await tocar('[data-otro-color]');
  await p.waitForTimeout(300);
  await p.locator('.hex').fill('#8ad14b');
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `datos/icono-${idioma}-3.png` });
  console.log('color propio', JSON.parse(readFileSync(`${datos}/config.json`, 'utf8')).iconoPuesto, icos().join(' '));
  await p.locator('.config nav button', { hasText: idioma === 'es' ? 'Restablecer' : 'Reset' }).click();
  await tocar('[data-restablecer=aspecto]');
  await p.locator('dialog [value=si]').click();
  await p.waitForTimeout(1200);
  console.log('diseño original', JSON.parse(readFileSync(`${datos}/config.json`, 'utf8')).iconoPuesto, 'archivos', icos().length);
} catch (e) {
  console.log('FALLA', e.message.slice(0, 500));
  await p.screenshot({ path: 'datos/icono-error.png' }).catch(() => {});
} finally {
  console.log('errores', k.errores);
  await k.cerrar();
  writeFileSync(`${datos}/config.json`, original);
  for (const f of icos()) rmSync(`${datos}/${f}`);
}
