/**
 * Publica una versión de Knokim, en dos pasos:
 *   npm run publicar             arma, firma y sube un borrador que nadie ve
 *   npm run publicar -- --salir  lo hace público; la web y los launchers se enteran solos
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const REPO = 'FabriCTD/knokim';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const marca = `v${version}`;
const carpeta = `entregas/${marca}`;
const exe = `${carpeta}/Knokim-instalador.exe`;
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

for (const v of ['KNOKIM_MICROSOFT', 'TAURI_SIGNING_PRIVATE_KEY']) if (!process.env[v]) cortar(`Falta la variable ${v}.`);
if (!JSON.parse(readFileSync('app/tauri.conf.json', 'utf8')).plugins.updater.pubkey) cortar('Falta la clave pública en app/tauri.conf.json.');
if (!existsSync('novedades.md')) cortar('Falta novedades.md: es lo que va a leer la gente al actualizar.');
if (correr('git', ['status', '--porcelain']).trim()) cortar('Hay cambios sin guardar en git.');

correr('npx', ['tauri', 'build', '--config', 'app/publicar.json'], { shell: true, stdio: 'inherit' });
mkdirSync(carpeta, { recursive: true });
const armado = `target/release/bundle/nsis/Knokim_${version}_x64-setup.exe`;
copyFileSync(armado, exe);
copyFileSync(`${armado}.sig`, `${exe}.sig`);

// El mismo aviso que publica la web, por si algún día la web no contesta.
writeFileSync(
  `${carpeta}/v.json`,
  JSON.stringify({
    version,
    notes: readFileSync('novedades.md', 'utf8').trim(),
    pub_date: new Date().toISOString(),
    platforms: { 'windows-x86_64': { url: `https://github.com/${REPO}/releases/download/${marca}/Knokim-instalador.exe`, signature: readFileSync(`${exe}.sig`, 'utf8').trim() } },
  }),
);
correr('gh', ['release', 'create', marca, '-R', REPO, '--draft', '--title', `Knokim ${version}`, '--notes-file', 'novedades.md', '--target', 'main', exe, `${exe}.sig`, `${carpeta}/v.json`]);
console.log(`Borrador listo. Subí ${exe} a https://www.virustotal.com y después corré: npm run publicar -- --salir`);
