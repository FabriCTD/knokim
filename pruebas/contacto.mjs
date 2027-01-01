// El contacto se abre desde el panel izquierdo y arma el correo: node pruebas/contacto.mjs
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const k = await abrir({ datos: resolve('datos') });
const p = k.pagina;
p.setDefaultTimeout(6000);
try {
  await p.waitForTimeout(1200);
  await p.screenshot({ path: 'fotos/w-portada.png' });
  await p.click('[data-nav=contacto]', { position: { x: 20, y: 20 } });
  await p.waitForTimeout(700);
  await p.fill('.contacto textarea', 'Hola & chau\nsegunda línea');
  await p.screenshot({ path: 'fotos/w-contacto.png' });
  await p.click('[data-copiar-carta]');
  await p.waitForTimeout(400);
  const copiado = await p.locator('#aviso').textContent();
  const raro = await p.evaluate(() => window.__TAURI_INTERNALS__.invoke('abrir_enlace', { url: 'mailto:otro@ejemplo.com?subject=x' }).then(() => 'abrió', (e) => e.codigo));
  const bien = /opiado|opied/.test(copiado) && raro === 'enlace_invalido' && !k.errores.filter((e) => !e.includes('enlace_invalido')).length;
  console.log(bien ? 'bien' : 'MAL', copiado, raro, k.errores);
  if (!bien) process.exitCode = 1;
} finally {
  await k.cerrar();
}
