// Cuánta memoria le toca a un perfil, con Minecraft abierto de verdad.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const datos = resolve('datos');
const original = readFileSync(`${datos}/config.json`, 'utf8');
writeFileSync(`${datos}/config.json`, JSON.stringify({ ...JSON.parse(original), idioma: 'es', memoria: null, alJugar: 'queda' }));
const k = await abrir({ datos });
const p = k.pagina;
p.setDefaultTimeout(8000);
const conJava = (hacer) => execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${k.proceso.pid}' | Where-Object Name -like 'java*' | ForEach-Object { ${hacer} }`]).toString();
try {
  await p.waitForTimeout(600);
  await p.locator('[data-perfil][aria-label^="Prueba Fabric,"]').first().dispatchEvent('click');
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'Ajustes del perfil' }).click();
  await p.waitForFunction(() => document.querySelector('[data-memoria-nota]')?.textContent);
  console.log('dice:', await p.innerText('[data-memoria-nota]'));
  await p.screenshot({ path: 'datos/memoria-1.png' });
  await p.locator('[data-nav=inicio]').first().dispatchEvent('click');
  await p.waitForTimeout(500);
  await p.locator('[data-jugar]').dispatchEvent('click');
  const salida = `${datos}/perfiles/p-prueba-fabric/juego/logs/knokim-salida.log`;
  for (let i = 0; i < 45; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (conJava('1') && readFileSync(salida, 'utf8').includes('Sound engine started')) break;
  }
  console.log('recibe:', conJava('$_.CommandLine').match(/-Xm[xs]\S+|-Xlog\S+/g));
  console.log(readFileSync(`${datos}/perfiles/p-prueba-fabric/juego/logs/knokim-memoria.log`, 'utf8').split('\n').slice(-5).join('\n'));
} catch (e) {
  console.log('FALLA', e.message.slice(0, 400));
} finally {
  console.log('errores', k.errores);
  conJava('Stop-Process -Id $_.ProcessId -Force');
  await k.cerrar();
  writeFileSync(`${datos}/config.json`, original);
}
