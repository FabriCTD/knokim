/** Abre la web ya armada en varios tamaños, prueba lo que se toca y guarda capturas en .capturas. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { servir } from './servir.ts';

const idioma = process.argv[3] ?? 'es';
const puerto = idioma === 'es' ? 4391 : 4392;
const s = await servir('dist', puerto);
const nav = await chromium.launch({ channel: 'msedge' });
mkdirSync('.capturas', { recursive: true });
const medidas = (process.argv[2] ?? '1440x900,1920x1080,1024x768,390x844,320x640').split(',');
const bien = (m: string, que: string, si: boolean): void => console.log(si ? 'bien' : 'MAL ', m, que);
await Promise.all(
  medidas.map(async (m) => {
    const [width, height] = m.split('x').map(Number) as [number, number];
    const p = await nav.newPage({ viewport: { width, height } });
    p.on('pageerror', (e) => console.log('MAL ', m, String(e)));
    p.on('console', (e) => e.type() === 'error' && console.log('MAL ', m, e.text().slice(0, 160), e.location().url.slice(0, 90)));
    await p.goto(`http://127.0.0.1:${puerto}/${idioma === 'en' ? 'en/' : ''}`);
    await p.waitForSelector('.tapa.listo');
    await p.waitForTimeout(1300);
    await p.screenshot({ path: `.capturas/arriba-${idioma}-${width}.png` });
    bien(m, 'todo lo de la portada entra', await p.evaluate(() => [...document.querySelectorAll('.titular > *')].every((e) => (innerHeight < 700 || e.getBoundingClientRect().bottom <= innerHeight + 1) && e.getBoundingClientRect().top >= 60)));
    if (width === 1440) {
      const credito = (): Promise<string | null> => p.textContent('.credito a');
      const antes = await credito();
      await p.mouse.click(1000, 200);
      await p.waitForTimeout(420);
      await p.screenshot({ path: `.capturas/cambiando-${idioma}.png` });
      await p.waitForTimeout(1200);
      bien(m, `tocar el fondo cambia la foto, ${antes} a ${await credito()}`, antes !== (await credito()));
      await p.screenshot({ path: `.capturas/otra-${idioma}.png` });
      await p.focus('[data-otra-foto]');
      const dos = await credito();
      await p.keyboard.press('Enter');
      await p.waitForTimeout(1300);
      bien(m, 'con el teclado también', dos !== (await credito()));
    }
    await p.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 90)); }
    });
    await p.waitForTimeout(1500);
    for (const [i, x] of (await p.locator('main > section').all()).entries()) {
      await x.scrollIntoViewIfNeeded();
      if (i && (width === 1440 || width === 390)) await x.screenshot({ path: `.capturas/${idioma}-${width}-${i}.png` });
    }
    const d = await p.evaluate(() => ({
      sobra: document.documentElement.scrollWidth - innerWidth,
      chicos: [...document.querySelectorAll<HTMLElement>('a,button')].filter((e) => e.checkVisibility() && !e.closest('p, .saltar') && !e.matches('.saltar') && e.getBoundingClientRect().height < 44).map((e) => e.textContent || e.ariaLabel),
      rotas: [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src),
      demo: !!document.querySelector('iframe.listo'),
    }));
    bien(m, `medidas ${JSON.stringify(d)}`, d.sobra <= 0 && !d.chicos.length && !d.rotas.length && d.demo === width >= 900);
    if (width === 1440) {
      const mod = p.locator('.muro ul:nth-child(2) li:nth-child(5)');
      await mod.scrollIntoViewIfNeeded();
      await mod.locator('a').focus();
      await p.waitForTimeout(400);
      bien(m, 'el nombre del mod aparece', (await mod.locator('span').evaluate((e) => getComputedStyle(e).opacity)) === '1');

      await p.locator('.red').scrollIntoViewIfNeeded();
      await p.waitForTimeout(3500);
      const llegaron = (): Promise<number> => p.$$eval('.llegan b', (l) => l.reduce((n, e) => n + Number(e.textContent), 0));
      const antes = await llegaron();
      await p.click('[data-pausa]');
      const parados = await llegaron();
      await p.waitForTimeout(1500);
      bien(m, `llegan cosas por los cables, ${antes}, y se pueden pausar`, antes > 0 && parados === (await llegaron()));
      await p.screenshot({ path: `.capturas/red-${idioma}.png` });

      await p.locator('.teclas').scrollIntoViewIfNeeded();
      await p.click('[data-mitades]');
      await p.waitForFunction(() => document.querySelector('.teclas [data-es=malo]'), undefined, { timeout: 20000 });
      bien(m, 'encuentra un solo mod roto', (await p.locator('.teclas [data-es=malo]').count()) === 1 && (await p.locator('.teclas [data-es=bueno]').count()) === 31);
      await p.screenshot({ path: `.capturas/mitades-${idioma}.png` });

      await p.click('[data-color="#58b8ff"]');
      await p.waitForTimeout(500);
      const deAdentro = await p.frameLocator('iframe').locator('#app').evaluate((e) => e.style.getPropertyValue('--acento'));
      bien(m, `el color cambia en la página y en el launcher, ${deAdentro}`, deAdentro === '#58b8ff');
      // El personaje es un lienzo: se compara lo que dibuja.
      const figura = p.locator('.figura canvas');
      const foto = async (): Promise<string> => (await figura.screenshot()).toString('base64');
      await figura.scrollIntoViewIfNeeded();
      await p.emulateMedia({ reducedMotion: 'reduce' });
      await p.waitForTimeout(700);
      const buzo = await foto();
      await p.click('[data-ropa=astronauta]');
      await p.waitForTimeout(500);
      const astronauta = await foto();
      await p.mouse.move(20, 200);
      await p.waitForTimeout(500);
      bien(m, 'el personaje cambia de ropa y mira al mouse', buzo !== astronauta && astronauta !== (await foto()));
      await p.screenshot({ path: `.capturas/ropa-${idioma}.png` });
      await p.emulateMedia({ reducedMotion: 'no-preference' });

      await p.click('[data-dia="1"]');
      const quedan = await p.locator('.iconos img:not([data-fuera])').count();
      bien(m, `al volver al martes quedan ${quedan} mods`, quedan === 6);
      await p.locator('.ram input').fill('280');
      bien(m, 'con más mods da más memoria', /8 GB/.test((await p.locator('.ram b').textContent())!));
      await p.click('[data-entrar]');
      await p.waitForTimeout(3300);
      bien(m, 'revisa el server y entra', (await p.locator('.server').getAttribute('data-paso')) === 'listo');
      await p.locator('[data-cuenta]').nth(2).click();
      await p.locator('.gusto input').first().fill('26');
      await p.waitForTimeout(400);
      await p.screenshot({ path: `.capturas/hace-${idioma}.png` });
      await p.evaluate(() => document.querySelector('#probar')!.scrollIntoView({ behavior: 'instant' }));
      await p.waitForTimeout(1500);
      await p.frameLocator('iframe').locator('[data-jugar]').click();
      bien(m, 'adentro se puede tocar Jugar', true);
      await p.screenshot({ path: `.capturas/azul-${idioma}.png` });
    }
    await p.close();
  }),
);
// Con movimiento reducido todo se ve terminado y nada queda escondido.
const q = await nav.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
await q.goto(`http://127.0.0.1:${puerto}/${idioma === 'en' ? 'en/' : ''}`);
await q.waitForTimeout(800);
bien('quieto', 'sin escena fija, sin botones de movimiento y con las barras llenas', await q.evaluate(() => getComputedStyle(document.querySelector('.escenario')!).position === 'relative' && !document.querySelector<HTMLElement>('[data-pausa]')!.checkVisibility() && document.querySelector('tbody tr:last-child i')!.getBoundingClientRect().width > 300));
await q.screenshot({ path: `.capturas/quieto-${idioma}.png`, fullPage: true });
await nav.close();
s.close();
