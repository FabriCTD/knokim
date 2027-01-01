/**
 * Publica una versión de Knokim, en dos pasos:
 *   npm run publicar             arma, firma y sube un borrador que nadie ve
 *   npm run publicar -- --salir  lo hace público; la web y los launchers se enteran solos
 * Para probar sin subir nada:
 *   npm run publicar -- --armar
 */
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';

const REPO = 'FabriCTD/knokim';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const marca = `v${version}`;
const carpeta = `entregas/${marca}`;
const soloArmar = process.argv.includes('--armar');
// El que baja la gente, con la cara propia. Adentro lleva el otro, que es también el que usan las actualizaciones.
const exe = `${carpeta}/Knokim-instalador.exe`;
const paquete = `${carpeta}/Knokim-actualizacion.exe`;
const correr = (orden, datos, mas = {}) => execFileSync(orden, datos, { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'], ...mas });
const cortar = (motivo) => {
  console.error(motivo);
  process.exit(1);
};
const huella = () => createHash('sha256').update(readFileSync(exe)).digest('hex');
const analisis = () => `https://www.virustotal.com/gui/file/${huella()}`;

if (process.argv.includes('--salir')) {
  if (!existsSync(exe)) cortar(`Falta ${exe}: primero corré npm run publicar.`);
  const pregunta = createInterface({ input: process.stdin, output: process.stdout });
  const r = await pregunta.question(`¿Subiste el instalador a VirusTotal y ${analisis()} muestra el resultado? (si/no) `);
  pregunta.close();
  if (!/^s[ií]$/i.test(r.trim())) cortar('No se publicó.');
  correr('gh', ['release', 'edit', marca, '-R', REPO, '--draft=false', '--latest']);
  console.log(`Salió ${marca}. La web se actualiza en un par de minutos.`);
  process.exit(0);
}

/** Firmar con otra clave dejaría a todos sin poder actualizar, y recién se notaría después de publicar. */
function firmaBien(archivo) {
  const linea = (s) => Buffer.from(Buffer.from(s, 'base64').toString('utf8').split('\n')[1], 'base64');
  const clave = linea(JSON.parse(readFileSync('app/tauri.conf.json', 'utf8')).plugins.updater.pubkey);
  const firma = linea(readFileSync(`${archivo}.sig`, 'utf8'));
  const publica = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), clave.subarray(10)]), format: 'der', type: 'spki' });
  return firma.subarray(2, 10).equals(clave.subarray(2, 10)) && verify(null, createHash('blake2b512').update(readFileSync(archivo)).digest(), publica, firma.subarray(10));
}

// La clave vive al lado del repositorio, nunca adentro.
const guardada = resolve('../knokim-clave/knokim.key');
if (!process.env.TAURI_SIGNING_PRIVATE_KEY && existsSync(guardada)) {
  process.env.TAURI_SIGNING_PRIVATE_KEY = guardada;
  process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ??= '';
}
for (const v of ['KNOKIM_MICROSOFT', 'TAURI_SIGNING_PRIVATE_KEY']) if (!process.env[v]) cortar(`Falta la variable ${v}.`);
if (!soloArmar && !existsSync('novedades.md')) cortar('Falta novedades.md: es lo que va a leer la gente al actualizar.');
if (!soloArmar && correr('git', ['status', '--porcelain']).trim()) cortar('Hay cambios sin guardar en git.');

correr('npx', ['tauri', 'build', '--config', 'app/publicar.json'], { shell: true, stdio: 'inherit' });
mkdirSync(carpeta, { recursive: true });
const armado = `target/release/bundle/nsis/Knokim_${version}_x64-setup.exe`;
copyFileSync(armado, paquete);
copyFileSync(`${armado}.sig`, `${paquete}.sig`);
if (!firmaBien(paquete)) cortar('La firma no es de la clave que lleva Knokim. No se publica.');

correr('npx', ['vite', 'build', '-c', 'instalador/vite.config.ts'], { shell: true, stdio: 'inherit' });
correr('cargo', ['build', '--release', '-p', 'knokim-instalador', '--features', 'tauri/custom-protocol'], { stdio: 'inherit', env: { ...process.env, KNOKIM_PAQUETE: resolve(paquete), KNOKIM_CONF: undefined } });
copyFileSync('target/release/knokim-instalador.exe', exe);
if (soloArmar) {
  console.log(`Armado y firmado en ${carpeta}. No se subió nada.`);
  process.exit(0);
}

// El mismo aviso que publica la web, por si algún día la web no contesta.
writeFileSync(
  `${carpeta}/v.json`,
  JSON.stringify({
    version,
    notes: readFileSync('novedades.md', 'utf8').trim(),
    pub_date: new Date().toISOString(),
    platforms: { 'windows-x86_64': { url: `https://github.com/${REPO}/releases/download/${marca}/Knokim-actualizacion.exe`, signature: readFileSync(`${paquete}.sig`, 'utf8').trim() } },
  }),
);
correr('gh', ['release', 'create', marca, '-R', REPO, '--draft', '--title', `Knokim ${version}`, '--notes-file', 'novedades.md', '--target', 'main', exe, paquete, `${paquete}.sig`, `${carpeta}/v.json`]);
console.log(`Borrador listo. Subí ${exe} a https://www.virustotal.com y después corré: npm run publicar -- --salir`);
