// Abre el Knokim de verdad y lo maneja por el puerto de depuración de WebView2.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

export async function abrir({ datos, exe = process.env.KNOKIM_EXE ?? 'target/debug/knokim.exe', puerto = 9333 }) {
  const inicio = performance.now();
  const proceso = spawn(exe, [], {
    env: { ...process.env, KNOKIM_DATOS: datos, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${puerto}` },
    stdio: 'inherit',
  });
  const conectar = async () => {
    for (let i = 0; i < 150; i++) {
      try {
        const nav = await chromium.connectOverCDP(`http://127.0.0.1:${puerto}`);
        const pagina = nav.contexts()[0]?.pages()[0];
        if (pagina) return { nav, pagina };
        await nav.close();
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    throw new Error('Knokim no abrió');
  };
  const { nav, pagina } = await conectar();
  const errores = [];
  pagina.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  pagina.on('pageerror', (e) => errores.push(String(e)));
  await pagina.waitForSelector('.launcher');
  return { proceso, nav, pagina, errores, conectar, ms: Math.round(performance.now() - inicio), cerrar: async () => { await nav.close().catch(() => {}); proceso.kill(); } };
}
