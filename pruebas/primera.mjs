import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const datos = resolve('datos/prueba-vacia');
rmSync(datos, { recursive: true, force: true });
mkdirSync('fotos', { recursive: true });
const k = await abrir({ datos });
const { pagina: p } = k;
const foto = (n) => p.screenshot({ path: `fotos/${n}.png` });
try {
  await p.waitForTimeout(1300);
  await foto('1-inicio');
  await p.click('[data-clave=idioma][data-valor=en]');
  await p.waitForTimeout(500);
  await foto('2-ingles');
  await p.click('[data-clave=idioma][data-valor=es]');
  await p.click('[data-paso="7"]');
  await p.click('[data-seguir]');
  // Con otros launchers en la compu, primero pregunta qué traer.
  await p.waitForSelector('.linea, .origen', { timeout: 20000 });
  if (await p.locator('.origen').count()) { await foto('2-traer'); await p.getByRole('button', { name: 'Empezar de cero' }).click(); }
  await p.waitForSelector('.linea', { timeout: 20000 });
  await p.click('[data-loader][data-valor=fabric]');
  await p.waitForSelector('.crear .tecla:not([disabled])', { timeout: 20000 });
  await p.waitForTimeout(500);
  await foto('3-crear');
  await p.fill('[name=nombre]', 'Mi mundito');
  await p.click('.crear .tecla');
  await p.waitForSelector('[data-perfil]');
  await p.waitForTimeout(1300);
  await foto('4-portada');
  await p.click('[data-agregar]');
  await p.fill('[name=direccion]', 'https://x');
  await p.click('.pregunta .listo');
  await p.waitForTimeout(300);
  await foto('5-error');
  await p.fill('[name=direccion]', 'mc.hypixel.net');
  await p.click('.pregunta .listo');
  await p.waitForSelector('.ping', { timeout: 9000 });
  await p.click('[data-nav=buscar-mods]');
  await p.waitForSelector('[data-instalar]', { timeout: 15000 });
  await p.waitForTimeout(900);
  await foto('6-modrinth');
  await p.fill('[data-filtro]', 'mod menu');
  await p.waitForTimeout(1500);
  await p.click('[data-instalar]');
  await p.click('[data-seguir-plan]:not([disabled])', { timeout: 20000 });
  await p.waitForSelector('[data-instalar]:has-text("Instalado")', { timeout: 30000 });
  await p.click('[data-lado=instalados]');
  await p.waitForTimeout(700);
  await foto('7-instalados');
  await p.click('[data-activar]');
  await p.keyboard.press('Escape');
  await p.click('[data-nav=perfil]');
  await p.waitForTimeout(500);
  await p.click('[data-memoria-auto]');
  await p.waitForTimeout(700);
  await foto('8-ajustes');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(900);
  await foto('9-portada');
} finally {
  await foto('ultima').catch(() => {});
  console.log('abrió en', k.ms, 'ms. Errores:', k.errores);
  await k.cerrar();
}
