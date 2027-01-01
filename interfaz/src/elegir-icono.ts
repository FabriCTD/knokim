import { open } from '@tauri-apps/plugin-dialog';
import { bloque, bloques } from './bloques.ts';
import { mostrar } from './dialogo.ts';
import { urlEscena } from './escenas.ts';
import { ICONOS, NOMBRE_LOADER, tenir } from './vista.ts';
import { type Loader, pedir } from './nucleo.ts';
import { type Clave, limpiar, t } from './textos.ts';

export interface Elegido {
  icono: string;
  /** Una imagen de la persona, todavía sin copiar. */
  archivo: string | null;
  /** La misma imagen achicada, para mostrarla antes de guardar. */
  vista?: string;
}

export function verElegido(e: Elegido, loader: Loader = 'vanilla'): string {
  if (e.vista) return e.vista;
  const [de, cual = ''] = e.icono.split('/');
  const elegido = de === 'bloque' ? bloque(cual) : '';
  return elegido || (loader === 'vanilla' ? bloque('cesped') || urlEscena('valle', 320) : `loaders/${loader}.svg`);
}

/** Los bloques, el logo del loader, la foto del perfil si ya tiene, o una imagen propia. */
export async function elegirIcono(actual: string, loader: Loader, foto?: string): Promise<Elegido | undefined> {
  const puesto = actual || (loader === 'vanilla' ? 'bloque/cesped' : 'loader');
  const uno = (valor: string, nombre: string, src: string, clase = ''): string =>
    `<button value="${valor}" aria-pressed="${valor === puesto}" aria-label="${limpiar(nombre)}" data-nombre="${limpiar(nombre)}"><img src="${limpiar(src)}" alt=""${clase}></button>`;
  const r = await mostrar(`<h2 id="dialogo-titulo" tabindex="-1" autofocus>${t('elegi_icono')}</h2>
    <div class="dialogo-cuerpo"><div class="bloques">${loader === 'vanilla' ? '' : uno('loader', NOMBRE_LOADER[loader], `loaders/${loader}.svg`)}${bloques.map((b) => uno(`bloque/${b}`, t(`bloque_${b}` as Clave), bloque(b))).join('')}${foto ? uno('foto', t('foto_perfil'), foto, ' class="foto"') : ''}<button value="propio" class="sumar">${ICONOS.mas}<small>${t('tu_imagen')}</small></button></div></div>
    <div class="dialogo-pie"><button class="plano" value="">${t('cancelar')}</button></div>`, (d) => tenir(d, '.bloques img:not(.foto)'));
  if (!r) return undefined;
  if (r !== 'propio') return { icono: r, archivo: null };
  const archivo = await open({ filters: [{ name: t('tu_imagen'), extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
  return archivo ? { icono: '', archivo, vista: await pedir('mirar_imagen', { archivo }) } : undefined;
}
