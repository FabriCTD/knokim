// Aprieta Jugar en el programa real, comprueba que se duerme, cierra el juego y mira que vuelva.
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { abrir } from './app.mjs';

const k = await abrir({ datos: resolve('datos') });
const ps = (c) => execSync(`powershell -NoProfile -Command "${c}"`).toString().trim();
const javas = () => ps(`Get-CimInstance Win32_Process -Filter 'ParentProcessId=${k.proceso.pid}' | Where-Object Name -like 'java*' | ForEach-Object ProcessId`);
const memoria = () => ps(`$t=@(${k.proceso.pid}); $a=Get-CimInstance Win32_Process; for($i=0;$i -lt 4;$i++){$t+=@($a|Where-Object{$t -contains $_.ParentProcessId -and $_.Name -notlike 'java*'}).ProcessId|Where-Object{$_}}; [math]::Round((Get-Process -Id ($t|Select-Object -Unique) -EA 0|Measure-Object PrivateMemorySize64 -Sum).Sum/1MB)`);
let { pagina: p } = k;
try {
  if (await p.locator('[data-modo=inicio]').count()) await p.click('[data-atras]', { timeout: 5000 });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: 'fotos/j1.png' });
  console.log('despierto', memoria(), 'MB');
  const t = Date.now();
  await p.click('[data-jugar]', { timeout: 5000 });
  await p.waitForTimeout(700);
  await p.screenshot({ path: 'fotos/j2.png' });
  await p.waitForSelector('[data-fase=saliendo], [data-fase=abierto]', { timeout: 60000 });
  console.log('Minecraft abierto a los', Date.now() - t, 'ms');
  await p.waitForTimeout(900);
  await p.screenshot({ path: 'fotos/j3.png' });
  await new Promise((r) => setTimeout(r, 4500));
  console.log('dormido', memoria(), 'MB, ventana cerrada:', p.isClosed());
  const j = javas();
  console.log('java', j);
  process.kill(Number(j));
  await new Promise((r) => setTimeout(r, 1500));
  const otra = await k.conectar();
  p = otra.pagina;
  await p.waitForSelector('.launcher');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: 'fotos/j4.png' });
  console.log('volvió:', await p.textContent('[data-estado]'), '|', await p.textContent('[data-datos]'));
  await otra.nav.close();
} finally {
  console.log(k.errores);
  await k.cerrar();
}
