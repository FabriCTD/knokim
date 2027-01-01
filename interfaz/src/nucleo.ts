import { invoke } from '@tauri-apps/api/core';
import type { Config } from './config.ts';
import { existe, t } from './textos.ts';

export type Loader = 'vanilla' | 'fabric' | 'quilt' | 'forge' | 'neoforge';

export interface Mundo {
  carpeta: string;
  nombre: string;
  version: string;
  modo: number;
  extremo: boolean;
  dia: number;
  jugado: number;
  con_foto: boolean;
}

export interface Servidor {
  nombre: string;
  direccion: string;
  icono: string;
}

export interface EstadoServidor {
  gente: number;
  tope: number;
  version: string;
  ping_ms: number;
  icono: string;
}

export interface Perfil {
  id: string;
  nombre: string;
  mc: string;
  loader: Loader;
  loader_version: string;
  memoria_mb: number | null;
  java_extra: string[];
  creado: number;
  jugado: number | null;
  segundos: number;
}

export interface Tarjeta extends Perfil {
  mundos: Mundo[];
  servidores: Servidor[];
  fotos: string[];
  mods: number;
}

export interface Panorama {
  perfiles: Tarjeta[];
  fondos: string[];
  jugando: { perfil: string; abierta: boolean } | null;
}

export interface Mod {
  archivo: string;
  activo: boolean;
  tam: number;
  ficha: { id: string; nombre: string; version: string; loaders: Loader[]; mc: string; pide: { id: string; version: string }[] };
  origen: { proyecto: string; version: string; numero: string; fijo: boolean } | null;
}

export interface Novedad {
  archivo: string;
  proyecto: string;
  version: string;
  de: string;
  a: string;
}

export interface Hallazgo {
  project_id: string;
  slug: string;
  title: string;
  description: string;
  author: string;
  icon_url: string | null;
  downloads: number;
}

export interface Avance {
  etapa: string;
  detalle: string;
  hechos: number;
  total: number;
  esperando: boolean;
}

export interface Falla {
  codigo: string;
  datos: Record<string, string>;
  causa: string;
}

export interface Catalogo {
  latest: { release: string; snapshot: string };
  versions: { id: string; type: string; releaseTime: string }[];
}

export type TipoPieza = 'mundo' | 'mod' | 'servidor' | 'recurso' | 'shader' | 'capturas' | 'ajustes' | 'config';

export interface Pieza {
  tipo: TipoPieza;
  ruta: string;
  nombre: string;
  detalle: string;
  tam: number;
  jugado: number;
}

export interface Propuesta {
  nombre: string;
  mc: string;
  loader: Loader;
  loader_version: string;
  de: 'oficial' | 'prism';
  piezas: Pieza[];
}

export interface CuentaVista {
  uuid: string;
  nombre: string;
  activa: boolean;
  skins: { url: string; state: string; variant: string }[];
  capas: { id: string; url: string; state: string; alias: string }[];
}

export interface Espacio {
  perfiles: number;
  juego: number;
  java: number;
  temporal: number;
  libre: number;
}

export interface Nueva {
  version: string;
  notas: string;
}

interface Ordenes {
  buscar_version: [Record<string, never>, Nueva | null];
  actualizar: [Record<string, never>, null];
  cuentas: [Record<string, never>, CuentaVista[]];
  entrar_cuenta: [{ listo: string }, CuentaVista[]];
  elegir_cuenta: [{ uuid: string }, CuentaVista[]];
  quitar_cuenta: [{ uuid: string }, CuentaVista[]];
  medir_espacio: [Record<string, never>, Espacio];
  limpiar_temporal: [Record<string, never>, null];
  abrir_datos: [Record<string, never>, null];
  mirar_otros: [Record<string, never>, Propuesta[]];
  traer: [{ elecciones: { propuesta: number; nombre: string; piezas: number[] }[] }, Perfil[]];
  cancelar_traer: [Record<string, never>, null];
  ver: [Record<string, never>, Panorama];
  guardar_config: [{ config: Config }, null];
  catalogo: [Record<string, never>, Catalogo];
  opciones_loader: [{ loader: Loader; mc: string }, { version: string; estable: boolean }[]];
  crear_perfil: [{ nombre: string; mc: string; loader: Loader; loaderVersion: string }, Perfil];
  editar_perfil: [{ id: string; nombre: string; memoriaMb: number | null; javaExtra: string[] }, null];
  duplicar_perfil: [{ id: string; nombre: string }, Perfil];
  borrar_perfil: [{ id: string }, null];
  listar_mods: [{ perfil: string }, Mod[]];
  alternar_mod: [{ perfil: string; archivo: string; activo: boolean }, string];
  quitar_mod: [{ perfil: string; archivo: string }, null];
  buscar_mods: [{ perfil: string; texto: string; desde: number }, { hits: Hallazgo[]; total_hits: number }];
  instalar_mod: [{ perfil: string; proyecto: string; version: string | null }, string[]];
  novedades: [{ perfil: string }, Novedad[]];
  soltar: [{ perfil: string; archivos: string[] }, number];
  consultar_servidor: [{ direccion: string }, EstadoServidor];
  agregar_servidor: [{ perfil: string; nombre: string; direccion: string }, null];
  quitar_servidor: [{ perfil: string; direccion: string }, null];
  sumar_fondos: [{ archivos: string[] }, string[]];
  abrir_carpeta: [{ perfil: string }, null];
  jugar: [{ perfil: string; tipo: string; valor: string }, null];
  cancelar: [Record<string, never>, null];
  como_termino: [Record<string, never>, { estado: string; perfil: string; codigo?: number; falla?: Falla } | null];
}

export const pedir = <K extends keyof Ordenes>(orden: K, datos: Ordenes[K][0]): Promise<Ordenes[K][1]> => invoke(orden, datos);

export const imagen = (tipo: 'mundo' | 'foto' | 'fondo' | 'mod' | 'skin' | 'traer', partes: string[], ancho = 0): string =>
  `http://imagen.localhost/${[tipo, ...partes].map(encodeURIComponent).join('/')}${ancho ? `?ancho=${ancho}` : ''}`;

export function explicar(e: unknown): string {
  const f = e as Partial<Falla>;
  const clave = `falla_${f?.codigo ?? 'interno'}`;
  console.error(f?.codigo ?? e, f?.causa ?? '');
  return t(existe(clave) ? clave : 'falla_interno', f?.datos ?? {});
}
