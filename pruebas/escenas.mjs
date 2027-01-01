// Los fondos que trae Knokim: elegir uno, que roten, que queden al reabrir y que tapen al perfil sin fotos.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const datos = resolve('datos');
const idioma = process.argv[2] ?? 'es';
const original = readFileSync(`${datos}/config.json`, 'utf8');
writeFileSync(`${datos}/config.json`, JSON.stringify({ ...JSON.parse(original), idioma, fondo: 'perfil', fotos: [] }));
const config = () => JSON.parse(readFileSync(`${datos}/config.json`, 'utf8'));
let k = await abrir({ datos });
try {
  k.pagina.setDefaultTimeout(6000);
  const tocar = (s) => k.pagina.locator(s).first().dispatchEvent('click');
  await k.pagina.waitForTimeout(1500);
  await k.pagina.screenshot({ path: `datos/escenas-${idioma}-0.png` });
  await tocar('[data-fondo]');
  await k.pagina.waitForTimeout(700);
  const lista = await k.pagina.locator('.globo [data-foto^="escena/"]').evaluateAll((l) => l.map((b) => [b.dataset.foto, b.getAttribute('aria-label'), b.querySelector('img').naturalWidth]));
  console.log(lista.map((x) => x.join(' ')).join('\n'));
  await k.pagina.screenshot({ path: `datos/escenas-${idioma}-1.png` });
  for (const [foto] of lista) {
    await tocar(`.globo [data-foto="${foto}"]`);
    await k.pagina.waitForTimeout(1300);
    await k.pagina.screenshot({ path: `datos/escenas-${idioma}-${foto.slice(7)}.png` });
    await tocar(`.globo [data-foto="${foto}"]`).catch(() => {});
    await k.pagina.waitForTimeout(150);
  }
  await tocar('.globo [data-foto="escena/aurora"]');
  await k.pagina.waitForTimeout(1300);
  console.log('guardado', config().fondo, config().fotos.join(' '));
  await k.cerrar();
  await new Promise((r) => setTimeout(r, 900));
  const antes = k.errores;
  k = await abrir({ datos });
  await k.pagina.waitForTimeout(1500);
  await k.pagina.screenshot({ path: `datos/escenas-${idioma}-2.png` });
  console.log('reabierta', config().fondo, config().fotos.join(' '), 'abre en', k.ms, 'ms', 'errores antes', antes);
} catch (e) {
  console.log('FALLA', e.message.slice(0, 500));
} finally {
  console.log('errores', k.errores);
  await k.cerrar();
  writeFileSync(`${datos}/config.json`, original);
}
