import { invoke } from '@tauri-apps/api/core';
import type { Config } from './config.ts';
import { enLinux, existe, t } from './textos.ts';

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
  icono: string;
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
  bloques: string[];
  jugando: { perfil: string; abierta: boolean } | null;
}

export interface Mod {
  archivo: string;
  activo: boolean;
  tam: number;
  ficha: { id: string; nombre: string; version: string; loaders: Loader[]; mc: string; pide: IdVersion[]; da: string[]; trae: IdVersion[]; choca: IdVersion[] };
  origen: { proyecto: string; version: string; numero: string; fijo: boolean } | null;
}

export type Clase = 'mod' | 'recurso' | 'shader' | 'datos' | 'paquete' | 'servidor';

export interface PiezaPuesta {
  archivo: string;
  nombre: string;
  detalle: string;
  activo: boolean;
  tam: number;
  origen: { proyecto: string; version: string; numero: string; nombre: string; icono: string | null } | null;
  calidades: string[];
  calidad: string | null;
}

export interface Contenido {
  piezas: PiezaPuesta[];
  falta: string | null;
}

export interface AMano {
  nombre: string;
  url: string;
}

export interface IdVersion {
  id: string;
  version: string;
}

export interface PedidoMod {
  proyecto: string;
  version: string | null;
}

export interface Paso {
  proyecto: string;
  version: string;
  nombre: string;
  icono: string | null;
  numero: string;
  antes: string | null;
  tam: number;
  motivo: 'pedido' | 'hace_falta' | 'cambia';
  por: string | null;
  dormido: boolean;
}

export interface Choque {
  que: 'falta' | 'pide_otra' | 'no_se_llevan' | 'loader';
  a: string;
  b: string;
  pide: string;
  tiene: string;
  archivo: string | null;
  nombre_archivo: string;
  fijo: boolean;
}

export interface Plan {
  pasos: Paso[];
  opcionales: { proyecto: string; nombre: string; texto: string; icono: string | null }[];
  choques: Choque[];
  loader: { antes: string; a: string; por: string } | null;
}

export interface VersionMod {
  id: string;
  version_number: string;
  version_type: 'release' | 'beta' | 'alpha';
  changelog: string | null;
  date_published: string;
  game_versions: string[];
  loaders: string[];
  files: { primary: boolean; size: number }[];
}

export interface Completo {
  proyecto: {
    id: string;
    slug: string;
    title: string;
    description: string;
    body: string;
    icon_url: string | null;
    downloads: number;
    updated: string;
    license: { id: string; name: string } | null;
    source_url: string | null;
    issues_url: string | null;
    wiki_url: string | null;
    discord_url: string | null;
    gallery: { url: string; title: string | null; featured: boolean }[];
  };
  autores: string[];
  versiones: VersionMod[];
  dependencias: { proyecto: string; nombre: string; texto: string; icono: string | null; tipo: string }[];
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
  de: 'oficial' | 'prism' | 'modrinth' | 'curseforge' | 'gdlauncher' | 'atlauncher' | 'multimc';
  piezas: Pieza[];
}

export interface Skin {
  archivo: string;
  nombre: string;
  fina: boolean;
  agregada: number;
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

export type Arreglo =
  | { que: 'instalar'; id: string; rango: string }
  | { que: 'actualizar' | 'apagar'; archivo: string; nombre: string }
  | { que: 'memoria'; mas: boolean };

export interface Problema {
  codigo: string;
  certeza: 'seguro' | 'probable' | 'no_se';
  datos: Record<string, string>;
  arreglos: Arreglo[];
}

export interface Diagnostico {
  problemas: Problema[];
  detalle: string;
}

export interface Busqueda {
  sospechosos: number;
  faltan: number;
  pruebas: number;
  culpables: { archivo: string; nombre: string }[];
}

export interface Memoria {
  mb: number;
  ideal_mb: number;
  total_mb: number;
  carga: { mods: number; mods_mb: number; texturas_mb: number; distancia: number; sumada_mb: number };
}

export interface Punto {
  id: string;
  motivo: string;
  fecha: number;
  mods: number;
}

export interface Cambios {
  vuelven: string[];
  se_van: string[];
  config: boolean;
}

export interface Partida {
  perfil: string;
  mc: string;
  loader: string;
  dia: string;
  hora: number;
  segundos: number;
  tramos: { tipo: string; nombre: string; segundos: number }[];
  hazanas: Record<string, number>;
}

export interface Falta {
  id: string;
  version: string;
  nombre: string;
  icono: string | null;
  apagado: string | null;
  tiene: string | null;
}

export interface Sobra {
  archivo: string;
  nombre: string;
  visual: boolean;
  lo_usan: string[];
}

export interface Otra {
  mc: string;
  loader: Loader | null;
  crear: Loader;
}

export interface Revision {
  otra: Otra | null;
  faltan: Falta[];
  distintos: Falta[];
  sobran: Sobra[];
  no_dice: boolean;
}

export interface Final {
  estado: string;
  perfil: string;
  codigo?: number | null;
  tipo?: string;
  valor?: string;
  fallo?: boolean;
  falla?: Falla;
  diagnostico?: Diagnostico | null;
  busqueda?: Busqueda | null;
  /** El servidor que no dejó entrar porque falta algo. */
  rechazo?: string | null;
}

export interface Foto {
  perfil: string;
  archivo: string;
  fecha: number;
}

export interface Lugar {
  que: 'onedrive' | 'dropbox' | 'drive' | 'disco';
  carpeta: string;
}

/** Las copias de un mundo, de la más nueva a la más vieja. */
export interface Guardado {
  id: string;
  perfil: string;
  carpeta: string;
  nombre: string;
  copias: { archivo: string; fecha: number; tam: number }[];
}

export interface Hecho {
  copiados: number;
  iguales: number;
  fallas: [nombre: string, falla: Falla][];
}

interface Ordenes {
  album: [Record<string, never>, Foto[]];
  quitar_foto: [{ perfil: string; archivo: string }, null];
  mostrar_foto: [{ perfil: string; archivo: string }, null];
  lugares_copia: [Record<string, never>, Lugar[]];
  ver_copias: [{ carpeta: string }, Guardado[]];
  copiar_mundos: [{ carpeta: string; perfil: string | null; cuantas: number }, Hecho];
  traer_copia: [{ carpeta: string; id: string; mundo: string; archivo: string; perfil: string }, string];
  abrir_copias: [{ carpeta: string }, null];
  arreglar: [{ perfil: string; arreglo: Arreglo }, null];
  buscar_culpable: [{ perfil: string; anduvo: boolean | null }, Busqueda];
  dejar_de_buscar: [{ perfil: string }, null];
  listar_puntos: [{ perfil: string }, Punto[]];
  poner_icono: [{ pngs: string[] }, null];
  memoria_de: [{ perfil: string }, Memoria];
  volver_a_punto: [{ perfil: string; id: string }, null];
  mirar_punto: [{ perfil: string; id: string }, Cambios];
  ver_historial: [Record<string, never>, Partida[]];
  guardar_imagen: [{ archivo: string; png: string }, null];
  revisar_servidor: [{ perfil: string; direccion: string }, Revision];
  preparar_servidor: [{ perfil: string; poner: Falta[]; apagar: string[] }, string[]];
  buscar_version: [Record<string, never>, Nueva | null];
  actualizar: [Record<string, never>, null];
  cuentas: [Record<string, never>, CuentaVista[]];
  entrar_cuenta: [{ vuelta: Record<'idioma' | 'foto' | 'acento' | 'sobre' | 'titulo' | 'texto' | 'titulo_no' | 'texto_no' | 'boton', string> }, CuentaVista[]];
  elegir_cuenta: [{ uuid: string }, CuentaVista[]];
  quitar_cuenta: [{ uuid: string }, CuentaVista[]];
  medir_espacio: [Record<string, never>, Espacio];
  limpiar_temporal: [Record<string, never>, null];
  abrir_datos: [Record<string, never>, null];
  mirar_otros: [Record<string, never>, Propuesta[]];
  mirar_carpeta: [{ carpeta: string }, Propuesta[]];
  traer: [{ elecciones: { propuesta: number; nombre: string; piezas: number[] }[] }, Perfil[]];
  cancelar_traer: [Record<string, never>, null];
  ver: [Record<string, never>, Panorama];
  guardar_config: [{ config: Config }, null];
  catalogo: [Record<string, never>, Catalogo];
  opciones_loader: [{ loader: Loader; mc: string }, { version: string; estable: boolean }[]];
  crear_perfil: [{ nombre: string; mc: string; loader: Loader; loaderVersion: string }, Perfil];
  mirar_imagen: [{ archivo: string }, string];
  preparar_bloques: [Record<string, never>, string[]];
  icono_de_perfil: [{ id: string; icono: string; archivo: string | null }, string];
  editar_perfil: [{ id: string; nombre: string; memoriaMb: number | null; javaExtra: string[] }, null];
  duplicar_perfil: [{ id: string; nombre: string }, Perfil];
  borrar_perfil: [{ id: string }, null];
  listar_mods: [{ perfil: string }, Mod[]];
  alternar_mod: [{ perfil: string; archivo: string; activo: boolean }, string];
  quitar_mod: [{ perfil: string; archivo: string }, null];
  buscar_mods: [{ perfil: string; clase: Clase; texto: string; desde: number }, { hits: Hallazgo[]; total_hits: number }];
  ver_mod: [{ perfil: string; clase: Clase; proyecto: string }, Completo];
  listar_contenido: [{ perfil: string; clase: Clase; mundo: string }, Contenido];
  instalar_contenido: [{ perfil: string; clase: Clase; mundo: string; proyecto: string; version: string | null }, string];
  ordenar_contenido: [{ perfil: string; clase: Clase; mundo: string; puestas: string[] }, null];
  quitar_contenido: [{ perfil: string; clase: Clase; mundo: string; archivo: string }, null];
  calidad_shader: [{ perfil: string; archivo: string; calidad: string | null }, null];
  traer_servidor: [{ proyecto: string; perfil: string }, { perfil: Perfil; a_mano: AMano[] }];
  traer_paquete: [{ proyecto: string; version: string | null; archivo: string | null }, { perfil: Perfil; a_mano: AMano[] }];
  compartir_perfil: [{ perfil: string }, { receta: Receta; enlace: string; partes: string[] }];
  exportar_perfil: [{ perfil: string; archivo: string }, string[]];
  mirar_enlace: [{ texto: string }, Vistazo];
  traer_enlace: [{ texto: string }, { perfil: Perfil; a_mano: AMano[] }];
  enlace_pendiente: [Record<string, never>, string | null];
  planear_mods: [{ perfil: string; pedidos: PedidoMod[]; apagar: string[] }, Plan];
  aplicar_plan: [{ perfil: string; versiones: string[]; apagar: string[]; dormidos: string[]; loader: string | null }, string[]];
  fijar_mod: [{ perfil: string; archivo: string; fijo: boolean }, null];
  abrir_enlace: [{ url: string }, null];
  novedades: [{ perfil: string }, Novedad[]];
  soltar: [{ perfil: string; archivos: string[]; mundo: string }, { puestos: number; paquete: string | null; sin_mundo: boolean }];
  consultar_servidor: [{ direccion: string }, EstadoServidor];
  agregar_servidor: [{ perfil: string; nombre: string; direccion: string }, null];
  quitar_servidor: [{ perfil: string; direccion: string }, null];
  sumar_fondos: [{ archivos: string[] }, string[]];
  ver_skins: [Record<string, never>, { mias: Skin[]; clasicas: string[] }];
  sumar_skins: [{ archivos: string[] }, Skin[]];
  skin_de_jugador: [{ nombre: string }, Skin];
  cambiar_skin: [{ archivo: string; nombre: string; fina: boolean }, null];
  quitar_skin: [{ archivo: string }, null];
  textura: [{ url: string }, string];
  mirar_cuenta: [Record<string, never>, CuentaVista[]];
  poner_skin: [{ archivo: string; fina: boolean }, CuentaVista[]];
  poner_capa: [{ id: string | null }, CuentaVista[]];
  abrir_carpeta: [{ perfil: string }, null];
  jugar: [{ perfil: string; tipo: string; valor: string }, null];
  cancelar: [Record<string, never>, null];
  como_termino: [Record<string, never>, Final | null];
}

export interface Receta {
  nombre: string;
  mc: string;
  loader: Loader;
  loader_version: string;
  mods: string[];
  texturas: string[];
  shader: string | null;
  faltan: string[];
}

export interface Vistazo {
  receta: Receta;
  piezas: { nombre: string; icono: string | null; tipo: 'mod' | 'recurso' | 'shader' }[];
  tam: number;
  perdidas: number;
}

export const pedir = <K extends keyof Ordenes>(orden: K, datos: Ordenes[K][0]): Promise<Ordenes[K][1]> => invoke(orden, datos);

export const imagen = (tipo: 'mundo' | 'foto' | 'fondo' | 'mod' | 'recurso' | 'skin' | 'traer' | 'icono' | 'bloque', partes: string[], ancho = 0): string =>
  `${enLinux ? 'imagen://localhost' : 'http://imagen.localhost'}/${[tipo, ...partes].map(encodeURIComponent).join('/')}${ancho ? `?ancho=${ancho}` : ''}`;

export function explicar(e: unknown): string {
  const f = e as Partial<Falla>;
  const clave = `falla_${f?.codigo ?? 'interno'}`;
  console.error(f?.codigo ?? e, f?.causa ?? '');
  return t(existe(clave) ? clave : 'falla_interno', f?.datos ?? {});
}
