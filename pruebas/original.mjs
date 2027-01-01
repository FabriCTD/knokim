// El ícono original es amarillo aunque el color salga de la foto, y las esquinas tienen sección propia: node pruebas/original.mjs
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const datos = resolve('datos/prueba-original');
rmSync(datos, { recursive: true, force: true });
mkdirSync(datos, { recursive: true });
let k = await abrir({ datos });
await k.pagina.evaluate(() => window.__TAURI_INTERNALS__.invoke('guardar_config', { config: { idioma: 'es', listo: true, color: '#ff4fa3', colorDeFoto: true } }));
await k.pagina.reload();
const p = k.pagina;
p.setDefaultTimeout(6000);
const bien = (q, si) => { console.log(si ? 'bien' : 'MAL', q); if (!si) process.exitCode = 1; };
const logo = () => p.evaluate(() => document.querySelector('aside .logo svg, aside svg').outerHTML.toLowerCase());
try {
  await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelector('[data-nav=contacto]').click());
  await p.waitForTimeout(500);
  await p.locator('.config nav button', { hasText: 'Ícono' }).click();
  await p.click('[data-icono-original]');
  await p.waitForTimeout(700);
  bien('el original es amarillo', (await logo()).includes('#ffd60a'));
  await p.locator('.config nav button', { hasText: 'Esquinas' }).click();
  await p.click('.config [data-valor=redondas]');
  await p.waitForTimeout(300);
  bien('las esquinas cambian', (await p.getAttribute('#app', 'data-esquinas')) === 'redondas');
  await p.screenshot({ path: 'fotos/w-esquinas.png' });
} finally {
  console.log(k.errores);
  await k.cerrar();
}
