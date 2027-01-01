// Rompe Minecraft a propósito y mira que Knokim lo explique y lo arregle: node pruebas/crasheo.mjs <fabric|neoforge|cartel|culpable|memoria> [idioma]
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const [caso = 'fabric', idioma = 'es'] = process.argv.slice(2);
const datos = resolve('datos');
const id = `p-falla-${caso}`;
const perfil = `${datos}/perfiles/${id}`;
const mods = `${perfil}/juego/mods`;
const neo = caso === 'neoforge';
rmSync(perfil, { recursive: true, force: true });
mkdirSync(mods, { recursive: true });
writeFileSync(`${perfil}/perfil.json`, JSON.stringify({ id, nombre: caso === 'fabric' ? (idioma === 'es' ? 'Valle con amigos' : 'Valley with friends') : `Falla ${caso}`, mc: '1.21.1', loader: neo ? 'neoforge' : 'fabric', loader_version: neo ? '21.1.269' : '0.20.1', memoria_mb: caso === 'memoria' ? 900000 : 2048, java_extra: caso === 'memoria' ? ['-Xms900000m'] : [], creado: 1, jugado: Math.floor(Date.now() / 1000) + 9, segundos: 0 }));

function jar(nombre, archivos) {
  const c = `${datos}/temporal/jar-${nombre}`;
  rmSync(c, { recursive: true, force: true });
  for (const [f, texto] of Object.entries(archivos)) {
    mkdirSync(`${c}/${f}`.replace(/\/[^/]+$/, ''), { recursive: true });
    writeFileSync(`${c}/${f}`, texto);
  }
  execFileSync('python', ['-c', 'import shutil,sys;shutil.move(shutil.make_archive(sys.argv[1],"zip",sys.argv[1]),sys.argv[2])', c, `${mods}/${nombre}.jar`]);
}
/** Una clase de Java que apaga el juego sin dejar ningún error: nada nombra al mod. */
function claseQueApaga() {
  const u2 = (...n) => Buffer.from(n.flatMap((x) => [x >> 8, x & 255]));
  const u4 = (n) => u2(n >>> 16, n & 65535);
  const texto = (x) => Buffer.concat([Buffer.from([1]), u2(x.length), Buffer.from(x)]);
  const ref = (tipo, ...n) => Buffer.concat([Buffer.from([tipo]), u2(...n)]);
  const tabla = [
    texto('roto/Roto'), ref(7, 1), texto('java/lang/Object'), ref(7, 3), texto('net/fabricmc/api/ClientModInitializer'), ref(7, 5),
    texto('<init>'), texto('()V'), ref(12, 7, 8), ref(10, 4, 9), texto('Code'), texto('onInitializeClient'),
    texto('java/lang/Runtime'), ref(7, 13), texto('getRuntime'), texto('()Ljava/lang/Runtime;'), ref(12, 15, 16), ref(10, 14, 17),
    texto('halt'), texto('(I)V'), ref(12, 19, 20), ref(10, 14, 21),
  ];
  const metodo = (nombre, codigo) => Buffer.concat([u2(1, nombre, 8, 1, 11), u4(12 + codigo.length), u2(2, 1), u4(codigo.length), Buffer.from(codigo), u2(0, 0)]);
  return Buffer.concat([
    u4(0xcafebabe), u2(0, 52, tabla.length + 1), ...tabla, u2(0x21, 2, 4, 1, 6, 0, 2),
    metodo(7, [0x2a, 0xb7, 0, 10, 0xb1]),
    metodo(12, [0xb8, 0, 18, 0x04, 0xb6, 0, 22, 0xb1]),
    u2(0),
  ]);
}
const base = `${datos}/perfiles/p-prueba-fabric/juego/mods`;
if (caso === 'fabric') for (const f of readdirSync(base).filter((f) => !f.startsWith('balm'))) copyFileSync(`${base}/${f}`, `${mods}/${f}`);
if (neo) jar('pide-balm', { 'META-INF/neoforge.mods.toml': 'modLoader="lowcodefml"\nloaderVersion="[1,)"\nlicense="MIT"\n[[mods]]\nmodId="pidebalm"\nversion="1.0"\ndisplayName="Pide Balm"\n[[dependencies.pidebalm]]\nmodId="balm"\ntype="required"\nversionRange="[21.0,)"\nordering="NONE"\nside="BOTH"\n' });
const ficha = (id, name, extra = {}) => ({ 'fabric.mod.json': JSON.stringify({ schemaVersion: 1, id, version: '1', name, ...extra }) });
if (caso === 'cartel') jar('roto', ficha('roto', 'Mod Roto', { mixins: ['roto.mixins.json'] }));
if (caso === 'culpable') {
  for (const f of readdirSync(base).filter((f) => f.startsWith('fabric-api'))) copyFileSync(`${base}/${f}`, `${mods}/${f}`);
  for (let i = 1; i <= 5; i++) jar(`bueno${i}`, ficha(`bueno${i}`, `Bueno ${i}`, i > 3 ? { depends: { 'fabric-api': '*' } } : {}));
  jar('roto', { ...ficha('roto', 'Mod Roto', { depends: { 'fabric-api': '*' }, entrypoints: { client: ['roto.Roto'] } }), 'roto/Roto.class': claseQueApaga() });
}
const antes = readdirSync(mods).sort().join();

const config = JSON.parse(readFileSync(`${datos}/config.json`, 'utf8'));
writeFileSync(`${datos}/config.json`, JSON.stringify({ ...config, idioma, color: '#ffd60a', colorDeFoto: false, tono: 'tinte' }));
const k = await abrir({ datos });
let p = k.pagina;
const errores = [...k.errores];
const foto = (n) => p.screenshot({ path: `datos/crasheo-${caso}-${idioma}-${n}.png` });
/** La ventana se rearma cuando el juego se duerme y vuelve. */
async function dialogo(ms = 75000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    try {
      if (await p.locator('dialog[open]').count()) return (await p.waitForTimeout(450), p);
    } catch {
      const otra = await k.conectar().catch(() => undefined);
      if (!otra) continue;
      p = otra.pagina;
      p.on('pageerror', (e) => errores.push(String(e)));
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('no apareció el diálogo');
}
const registro = () => readFileSync(`${perfil}/juego/logs/knokim-salida.log`, 'utf8');
const conJava = (hacer) => execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${k.proceso.pid}' | Where-Object Name -like 'java*' | ForEach-Object { ${hacer} }`]);
/** Si el juego llegó al menú, se cierra como lo haría una persona: con la cruz. */
async function cerrarJuegoAlLlegar() {
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (registro().includes('Sound engine started')) {
      await new Promise((r) => setTimeout(r, 4000));
      return void conJava('(Get-Process -Id $_.ProcessId).CloseMainWindow()');
    }
    if (await p.locator('dialog[open]').count().catch(() => 0)) return;
  }
}
const leer = async () => (await p.innerText('dialog[open]')).replace(/\n+/g, ' | ');
try {
  await p.waitForTimeout(900);
  if (await p.locator('#app[data-modo=inicio]').count()) throw new Error('pide configurar');
  const t = Date.now();
  await p.click('[data-jugar]');
  await dialogo();
  console.log(`explicado a los ${((Date.now() - t) / 1000).toFixed(0)} s:`, await leer());
  await foto(1);
  if (caso === 'fabric') {
    // La que va en la web: solo el aviso y al doble de tamaño.
    const c = await p.context().newCDPSession(p);
    const r = await p.locator('dialog[open]').boundingBox();
    const { data } = await c.send('Page.captureScreenshot', { clip: { ...r, scale: 2 }, captureBeyondViewport: false });
    writeFileSync(`web/src/imagenes/crasheo-${idioma}.png`, Buffer.from(data, 'base64'));
  }
  if (caso === 'culpable') {
    await p.click('[data-culpable]');
    await p.waitForTimeout(400);
    await foto(2);
    await p.click('dialog [value=si]');
    for (let i = 0; i < 8; i++) {
      await cerrarJuegoAlLlegar();
      await dialogo();
      const bien = await p.locator('dialog [value=bien]').count();
      console.log('tanda:', await leer(), '| prendidos:', readdirSync(mods).filter((f) => f.endsWith('.jar')).join(' '));
      await foto(3 + i);
      if (await p.locator('[data-principal]').count()) break;
      if (bien) {
        await p.click('dialog [value=bien]');
        await p.waitForTimeout(700);
        console.log('sigue:', await leer());
        if (await p.locator('[data-principal]').count()) break;
      }
      await p.click('dialog [value=si]');
    }
    await foto('final');
    console.log('quedaron como antes:', readdirSync(mods).sort().join() === antes);
  } else if (caso === 'fabric' || neo) {
    await p.click('[data-principal]');
    await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 40000 });
    console.log('mods:', readdirSync(mods).join(' '));
    await p.waitForSelector('[data-fase=saliendo], [data-fase=abierto]', { timeout: 60000 }).catch(() => {});
    for (let i = 0; i < 60 && !registro().includes('Sound engine started'); i++) await new Promise((r) => setTimeout(r, 1000));
    console.log('después del arreglo llega al menú:', registro().includes('Sound engine started'));
  }
} catch (e) {
  console.log('FALLA', e.message.split('\n')[0]);
  await foto('error').catch(() => {});
} finally {
  console.log('errores', errores.concat(k.errores));
  // El juego que abrió esta prueba.
  conJava('Stop-Process -Id $_.ProcessId -Force');
  await k.cerrar();
  writeFileSync(`${datos}/config.json`, JSON.stringify(config, null, 2));
}
