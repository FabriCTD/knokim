// Los legales en Acerca de, y que las letras con cola del título no se corten: node pruebas/legales.mjs [es|en]
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const idioma = process.argv[2] ?? 'es';
const datos = resolve(`datos/prueba-legales-${idioma}`);
rmSync(datos, { recursive: true, force: true });
mkdirSync(`${datos}/perfiles/p-uno/juego`, { recursive: true });
writeFileSync(`${datos}/config.json`, JSON.stringify({ idioma, sonido: 'nada' }));
writeFileSync(`${datos}/perfiles/p-uno/perfil.json`, JSON.stringify({ id: 'p-uno', nombre: 'Jugy pagÁ', mc: '1.21.1', loader: 'fabric', creado: 1 }));
const k = await abrir({ datos, puerto: idioma === 'es' ? 9351 : 9352 });
const p = k.pagina;
p.setDefaultTimeout(9000);
try {
  await p.waitForTimeout(2200);
  await p.screenshot({ path: `datos/legales-${idioma}-titulo.png` });
  await p.click('[data-nav=cuenta]', { position: { x: 20, y: 20 } });
  await p.locator('.config nav button', { hasText: idioma === 'es' ? 'Acerca de' : 'About' }).click();
  const b = p.locator('.config [data-web*="knok.im"]');
  await b.first().scrollIntoViewIfNeeded();
  await p.waitForTimeout(500);
  console.log(await b.evaluateAll((l) => l.map((e) => `${e.textContent} ${e.dataset.web}`)));
  await p.screenshot({ path: `datos/legales-${idioma}.png` });
  console.log('errores', k.errores);
} catch (e) {
  console.log('FALLA', e.message.slice(0, 400));
} finally {
  await k.cerrar();
}
