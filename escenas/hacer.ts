/**
 * Saca las fotos de los fondos que vienen con Knokim.
 *   node escenas/hacer.ts                 todas, en calidad final
 *   node escenas/hacer.ts valle,end 60 640   solo esas, 60 pasadas, 640 de ancho, en datos/
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { chromium } from 'playwright-core';

const [cuales, pasadas, medida] = process.argv.slice(2);
const borrador = !!medida;
const ancho = Number(medida ?? 1920);
const alto = Math.round((ancho * 9) / 16);
const nav = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] });
const p = await nav.newPage();
p.setDefaultTimeout(0);
p.on('pageerror', (e) => console.log(String(e)));
await p.route('http://escenas/**', (r) => {
  const ruta = new URL(r.request().url()).pathname.slice(1);
  if (!ruta) return r.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
  return r.fulfill({ contentType: 'text/javascript', body: stripTypeScriptTypes(readFileSync(ruta, 'utf8'), { mode: 'transform' }) });
});
await p.goto('http://escenas/');
const todas = await p.evaluate(async () => {
  Object.assign(window, await import('http://escenas/escenas/mundos.ts' as string), await import('http://escenas/escenas/trazador.ts' as string));
  const g = document.createElement('canvas').getContext('webgl2')!;
  const placa = g.getParameter(g.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL) as string;
  return { placa, nombres: Object.keys((window as unknown as { MUNDOS: object }).MUNDOS) };
});
console.log(todas.placa);
mkdirSync('interfaz/public/escenas', { recursive: true });
for (const n of cuales && cuales !== 'todas' ? cuales.split(',') : todas.nombres) {
  const t = Date.now();
  const v = await p.evaluate(async ({ n, ancho, alto, pasadas }) => {
    const { MUNDOS, revelar } = window as unknown as typeof import('./mundos.ts') & typeof import('./trazador.ts');
    const { mundo, vista, muestras } = MUNDOS[n as keyof typeof MUNDOS]();
    const c = await revelar(mundo, vista, ancho, alto, pasadas || muestras);
    const chica = document.createElement('canvas');
    [chica.width, chica.height] = [320, 180];
    const g = chica.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(c, 0, 0, 320, 180);
    return [c.toDataURL('image/webp', 0.84), chica.toDataURL('image/webp', 0.86)];
  }, { n, ancho, alto, pasadas: Number(pasadas ?? 0) });
  const [grande, chica] = v.map((x) => Buffer.from(x.split(',')[1]!, 'base64'));
  if (borrador) writeFileSync(`datos/escena-${n}.webp`, grande!);
  else {
    writeFileSync(`interfaz/public/escenas/${n}.webp`, grande!);
    writeFileSync(`interfaz/public/escenas/${n}-chica.webp`, chica!);
  }
  console.log(n, `${((Date.now() - t) / 1000).toFixed(1)} s`, `${Math.round(grande!.length / 1024)} KB`);
}
await nav.close();
