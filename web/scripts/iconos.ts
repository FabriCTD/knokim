/** Todos los tamaños del ícono salen de favicon.svg. */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const svg = readFileSync('public/favicon.svg', 'utf8');
const nav = await chromium.launch({ channel: 'msedge' });
const p = await nav.newPage();
async function sacar(lado: number, margen = 0, fondo = 'transparent'): Promise<Buffer> {
  await p.setViewportSize({ width: lado, height: lado });
  await p.setContent(`<style>*{margin:0}body{width:${lado}px;height:${lado}px;box-sizing:border-box;padding:${margen}px;background:${fondo}}svg{display:block;width:100%;height:100%}</style>${svg}`);
  return p.screenshot({ omitBackground: fondo === 'transparent' });
}
for (const lado of [192, 512]) writeFileSync(`public/icono-${lado}.png`, await sacar(lado));
// El iPhone pinta de negro lo transparente.
writeFileSync('public/apple-touch-icon.png', await sacar(180, 22, '#1b1a16'));

const lados = [16, 32, 48];
const fotos: Buffer[] = [];
for (const l of lados) fotos.push(await sacar(l));
const cabeza = Buffer.alloc(6 + 16 * lados.length);
cabeza.writeUInt16LE(1, 2);
cabeza.writeUInt16LE(lados.length, 4);
let desde = cabeza.length;
lados.forEach((l, i) => {
  const o = 6 + 16 * i;
  cabeza.writeUInt8(l, o);
  cabeza.writeUInt8(l, o + 1);
  cabeza.writeUInt16LE(1, o + 4);
  cabeza.writeUInt16LE(32, o + 6);
  cabeza.writeUInt32LE(fotos[i]!.length, o + 8);
  cabeza.writeUInt32LE(desde, o + 12);
  desde += fotos[i]!.length;
});
writeFileSync('public/favicon.ico', Buffer.concat([cabeza, ...fotos]));
await nav.close();
