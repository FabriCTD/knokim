// Cuánto tarda en mostrar la interfaz, alternando dos programas: node pruebas/arranque.mjs viejo.exe nuevo.exe
import { abrir } from './app.mjs';
import { resolve } from 'node:path';
const exes = process.argv.slice(2);
const t = exes.map(() => []);
for (let i = 0; i < 6; i++) for (const [n, exe] of exes.entries()) {
  const k = await abrir({ datos: resolve('datos'), exe });
  t[n].push(await k.pagina.evaluate(() => Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1)));
  await k.cerrar();
  await new Promise((r) => setTimeout(r, 400));
}
t.forEach((l, n) => console.log(exes[n], 'primer cuadro con contenido', l.sort((a, b) => a - b)[3], 'ms', l.join(' ')));
