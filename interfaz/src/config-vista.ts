import type { Config } from './config.ts';
import type { Espacio, Nueva } from './nucleo.ts';
import { type Clave, limpiar, peso, t } from './textos.ts';
import { type Ingreso, PASOS, htmlCuentas, htmlIcono, llaves, opciones } from './vista.ts';

export interface EstadoVersion {
  nueva: Nueva | null;
  paso: 'quieto' | 'buscando' | 'al_dia' | 'bajando';
  falla: string;
}

export interface Datos {
  version: EstadoVersion;
  config: Config;
  fotos: string[];
  ingreso: Ingreso;
  espacio: Espacio | undefined;
  /** Memoria de la PC, en GB. */
  ram: number;
}

export interface Seccion {
  id: string;
  nombre: Clave;
  texto: Clave;
  /** Muestra la portada en chico al lado, para ver el cambio en el momento. */
  mira?: true;
  html: (d: Datos) => string;
}

const dePaso = (nombre: Clave): ((d: Datos) => string) => {
  const p = PASOS.find((x) => x.nombre === nombre)!;
  return (d) => p.html(d.config, d.fotos, d.ingreso);
};

const campo = (clave: string, titulo: Clave, valor: string | number, extra = ''): string =>
  `<label class="dato"><b>${t(titulo)}</b><input data-campo="${clave}" value="${limpiar(String(valor))}" autocomplete="off" spellcheck="false" ${extra}></label>`;

const memoria = ({ config: c, ram }: Datos): string => `<fieldset><legend>${t('memoria_todos')}</legend>
  <div class="llaves"><button type="button" role="switch" data-memoria-general aria-checked="${c.memoria === null}"><b>${t('memoria_auto')}</b><i></i></button></div>
  ${c.memoria === null ? '' : `<label class="volumen"><input type="range" data-campo="memoria" min="1" max="${Math.max(2, Math.floor(ram * 0.75))}" step="0.5" value="${c.memoria}" aria-label="${t('memoria')}"><output>${t('mb_n', { n: c.memoria })}</output></label>`}
  <p class="nota">${c.memoria === null ? t('memoria_auto_nota') : t('memoria_nota', { n: ram })}</p></fieldset>`;

const juego = (d: Datos): string => `${dePaso('paso_juego')(d)}
  ${opciones(t('ventana_juego'), 'data-clave="ventana"', d.config.ventana, [['normal', t('ventana_normal')], ['medida', t('ventana_medida')], ['completa', t('ventana_completa')]])}
  ${d.config.ventana === 'medida' ? `<div class="par">${campo('ancho', 'ancho', d.config.ancho, 'inputmode="numeric" maxlength="4"')}${campo('alto', 'alto', d.config.alto, 'inputmode="numeric" maxlength="4"')}</div>` : ''}
  ${memoria(d)}
  ${campo('javaExtra', 'java_args', d.config.javaExtra, 'placeholder="-XX:+UseZGC"')}<p class="nota">${t('java_args_nota')}</p>`;

const espacio = ({ espacio: e }: Datos): string => {
  if (!e) return `<p class="nota">${t('midiendo')}</p>`;
  const filas: [Clave, number][] = [['esp_perfiles', e.perfiles], ['esp_juego', e.juego], ['esp_java', e.java], ['esp_temporal', e.temporal]];
  const total = filas.reduce((n, [, x]) => n + x, 0);
  return `<div class="espacio">${filas.map(([n, x]) => `<div><b>${t(n)}</b><small>${peso(x)}</small><i style="--p:${total ? x / total : 0}"></i></div>`).join('')}</div>
    <p class="nota">${t('esp_libre', { t: peso(total), l: peso(e.libre) })}</p>
    <div class="acciones"><button class="plano gris" data-abrir-datos>${t('abrir_carpeta')}</button><button class="plano gris" data-limpiar-temporal${e.temporal ? '' : ' disabled'}>${t('limpiar_temporal')}</button></div>`;
};

const acerca = ({ config: c, version: v }: Datos): string => `<p class="nota">${t('acerca_version', { v: __VERSION__ })}</p>
  ${v.nueva
    ? `<div class="version-nueva"><b>${t('hay_version', { v: limpiar(v.nueva.version) })}</b>${v.nueva.notas ? `<p>${limpiar(v.nueva.notas)}</p>` : ''}<button class="tecla" data-actualizar${v.paso === 'bajando' ? ' disabled' : ''}><i></i><span>${t(v.paso === 'bajando' ? 'bajando_version' : 'actualizar_ya')}</span></button><small>${t('actualizar_nota')}</small></div>`
    : `<div class="acciones"><button class="plano gris" data-buscar-version${v.paso === 'buscando' ? ' disabled' : ''}>${t(v.paso === 'buscando' ? 'buscando_version' : 'buscar_version')}</button></div>${v.paso === 'al_dia' ? `<p class="nota" role="status">${t('version_al_dia')}</p>` : ''}`}
  ${v.falla ? `<p class="error" role="alert">${limpiar(v.falla)}</p>` : ''}
  ${llaves(c, 'avisos', ['avisos_version'])}<p class="nota">${t('acerca_legal')}</p>`;

export const SECCIONES: Seccion[] = [
  { id: 'cuentas', nombre: 'tu_cuenta', texto: 'cuentas_texto', html: (d) => htmlCuentas(d.ingreso) },
  { id: 'juego', nombre: 'paso_juego', texto: 'juego_texto', html: juego },
  { id: 'mods', nombre: 'mods', texto: 'mods_texto', html: ({ config: c }) => `${opciones(t('dependencias'), 'data-clave="dependencias"', c.dependencias, [['preguntar', t('dep_preguntar'), t('dep_preguntar_d')], ['solas', t('dep_solas'), t('dep_solas_d')]])}${llaves(c, 'avisos', ['avisos_mods', 'opcionales'])}` },
  { id: 'color', nombre: 'paso_color', texto: 'color_texto', mira: true, html: dePaso('paso_color') },
  { id: 'icono', nombre: 'icono', texto: 'icono_texto', html: ({ config: c }) => htmlIcono(c) },
  { id: 'fondo', nombre: 'paso_fondo', texto: 'fondo_texto', mira: true, html: dePaso('paso_fondo') },
  { id: 'portada', nombre: 'paso_portada', texto: 'portada_texto', mira: true, html: dePaso('paso_portada') },
  { id: 'movimiento', nombre: 'paso_movimiento', texto: 'mov_texto', mira: true, html: dePaso('paso_movimiento') },
  { id: 'sonido', nombre: 'paso_sonido', texto: 'son_texto', html: dePaso('paso_sonido') },
  { id: 'idioma', nombre: 'paso_idioma', texto: 'idioma_texto', html: dePaso('paso_idioma') },
  { id: 'traer', nombre: 'paso_traer', texto: 'traer_texto', html: () => `<button class="tecla" data-nav="traer">${t('elegir_que_traer')}</button>` },
  { id: 'espacio', nombre: 'espacio', texto: 'espacio_texto', html: espacio },
  { id: 'acerca', nombre: 'acerca', texto: 'acerca_texto', html: acerca },
];

export const htmlConfig = (cual: number, d: Datos): string => {
  const s = SECCIONES[cual]!;
  return `<h2>${t(s.nombre)}</h2><p>${t(s.texto)}</p>${s.html(d)}`;
};
