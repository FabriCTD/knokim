import type { APIRoute } from 'astro';
import knokim from '../../../package.json';
import { lanzamiento, virustotal } from '../lanzamiento.ts';
import { CODIGO } from '../sitio.ts';

/** La lee el launcher para saber si hay una versión nueva. El formato es el del actualizador de Tauri. */
export const GET: APIRoute = async () => {
  const v = await lanzamiento();
  return Response.json({
    version: v?.version ?? knokim.version,
    publicada: !!v,
    notes: v?.notas ?? '',
    ...(v && { pub_date: v.fecha, size: v.bytes, sha256: v.sha256, virustotal: virustotal(v.sha256) }),
    platforms: { 'windows-x86_64': { url: v?.paquete ?? `${CODIGO}/releases`, signature: v?.firma ?? '' } },
  });
};
