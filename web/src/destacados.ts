import fijos from '../demo/mods.json';

export interface Mod { slug: string; title: string; icon_url: string }

const CUANTOS = 30;
const NUEVOS = 10;
const DIA = 86_400;

async function buscar(index: 'downloads' | 'follows', limit: number, mas: string[][]): Promise<Mod[]> {
  const facets = JSON.stringify([['project_type:mod'], ['categories!=library'], ...mas]);
  const r = await fetch(`https://api.modrinth.com/v2/search?${new URLSearchParams({ index, limit: String(limit), facets })}`, {
    headers: { 'user-agent': 'FabriCTD/knokim (knok.im)' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`Modrinth contestó ${r.status}`);
  const { hits } = (await r.json()) as { hits: { slug: string; title: string; icon_url: string | null }[] };
  return hits.filter((m): m is Mod => !!m.icon_url?.startsWith('https://cdn.modrinth.com/')).map(({ slug, title, icon_url }) => ({ slug, title, icon_url }));
}

/** Modrinth no publica un ranking semanal. Van los nuevos que más se bajan y, entre ellos, favoritos que cambian cada semana. */
async function pedir(): Promise<Mod[]> {
  try {
    const hoy = Math.floor(Date.now() / 1000);
    const [nuevos, favoritos] = await Promise.all([buscar('downloads', 20, [[`created_timestamp>${hoy - 90 * DIA}`]]), buscar('follows', 90, [])]);
    const desde = (Math.floor(hoy / (7 * DIA)) * (CUANTOS - NUEVOS)) % favoritos.length;
    const turno = [...favoritos.slice(desde), ...favoritos.slice(0, desde)];
    const lista = new Map<string, Mod>();
    for (let i = 0; lista.size < CUANTOS && turno.length; i++) {
      const m = i % 3 === 1 && nuevos.length ? nuevos.shift()! : turno.shift()!;
      lista.set(m.slug, m);
    }
    if (lista.size < CUANTOS) throw new Error('Modrinth mandó pocos mods');
    return [...lista.values()];
  } catch (e) {
    // Que Modrinth no conteste no puede frenar la publicación de la web.
    console.warn('Van los mods de siempre.', e);
    return fijos;
  }
}

let espera: Promise<Mod[]> | undefined;
export const destacados = (): Promise<Mod[]> => (espera ??= pedir());
