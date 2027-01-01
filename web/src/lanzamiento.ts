import { readFileSync } from 'node:fs';
import { REPO } from './sitio.ts';

export interface Lanzamiento {
  version: string;
  notas: string;
  fecha: string;
  /** El instalador que baja la gente. */
  url: string;
  /** El que bajan el launcher y el instalador para actualizar. Es el que va firmado. */
  paquete: string;
  bytes: number;
  sha256: string;
  firma: string;
}

interface Archivo { name: string; browser_download_url: string; size: number; digest: string | null }
interface Respuesta { tag_name: string; body: string | null; published_at: string; assets: Archivo[] }

async function pedir(): Promise<Lanzamiento | null> {
  // Para ver la web como si ya hubiera una versión publicada.
  const prueba = process.env['KNOKIM_LANZAMIENTO'];
  if (prueba) return JSON.parse(readFileSync(prueba, 'utf8')) as Lanzamiento;

  const clave = process.env['GITHUB_TOKEN'];
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: clave ? { authorization: `Bearer ${clave}` } : {} });
  if (r.status === 404) return null;
  // Mejor que falle el armado a publicar una web que diga que no hay versión.
  if (!r.ok) throw new Error(`GitHub contestó ${r.status} al pedir la última versión`);
  const v = (await r.json()) as Respuesta;
  const de = (nombre: string): Archivo | undefined => v.assets.find((a) => a.name === nombre);
  const [exe, paquete, firma] = [de('Knokim-instalador.exe'), de('Knokim-actualizacion.exe'), de('Knokim-actualizacion.exe.sig')];
  if (!exe || !paquete || !firma || !exe.digest?.startsWith('sha256:')) throw new Error(`Al lanzamiento ${v.tag_name} le falta un .exe, la .sig o la huella`);
  const f = await fetch(firma.browser_download_url);
  if (!f.ok) throw new Error(`No se pudo leer la firma de ${v.tag_name}`);
  return { version: v.tag_name.replace(/^v/, ''), notas: v.body ?? '', fecha: v.published_at, url: exe.browser_download_url, paquete: paquete.browser_download_url, bytes: exe.size, sha256: exe.digest.slice(7), firma: (await f.text()).trim() };
}

let espera: Promise<Lanzamiento | null> | undefined;
export const lanzamiento = (): Promise<Lanzamiento | null> => (espera ??= pedir());

export const virustotal = (sha256: string): string => `https://www.virustotal.com/gui/file/${sha256}`;
