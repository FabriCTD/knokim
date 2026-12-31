// Primer uso con lo que haya en el launcher oficial: apaga todo, prende un solo mundo y mira qué se copió.
import { readdirSync, existsSync, rmSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const datos = resolve('datos/prueba-traer');
rmSync(datos, { recursive: true, force: true });
mkdirSync('fotos', { recursive: true });
const k = await abrir({ datos });
const { pagina: p } = k;
const foto = (n) => p.screenshot({ path: `fotos/${n}.png` });
try {
  await p.waitForTimeout(600);
  for (let i = 0; i < 7; i++) await p.click('[data-seguir]');
  await p.waitForTimeout(400);
  await foto('t1-juego');
  await p.click('[data-seguir]');
  await p.waitForSelector('.origen', { timeout: 20000 });
  await p.waitForTimeout(900);
  await foto('t2-traer');
  await p.click('.detalle [data-grupo="1"]');
  await p.waitForTimeout(500);
  await foto('t3-mods');
  for (const l of await p.$$('.origen [aria-checked=true]')) void l;
  while (await p.$('.origen [data-lleva][aria-checked=true]')) await p.click('.origen [data-lleva][aria-checked=true]');
  await p.click('[data-cual="3"]');
  await p.click('.detalle [data-pieza]');
  await p.waitForTimeout(300);
  await foto('t4-uno');
  await p.click('[data-traer]');
  await p.waitForSelector('[data-perfil]', { timeout: 30000 });
  await p.waitForTimeout(1500);
  await foto('t5-listo');
  for (const x of readdirSync(`${datos}/perfiles`)) {
    const j = `${datos}/perfiles/${x}/juego`;
    console.log('copiado:', readdirSync(j).map((c) => `${c}(${existsSync(`${j}/${c}`) ? readdirSync(`${j}/${c}`).length : 0})`).join(' '));
  }
} finally {
  await foto('ultima').catch(() => {});
  console.log('errores', k.errores);
  await k.cerrar();
}
