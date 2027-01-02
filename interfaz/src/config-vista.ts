import { LARGO_BOTON, aCodigo } from './aspecto.ts';
import type { Config } from './config.ts';
import type { Espacio, Nueva } from './nucleo.ts';
import { AUTORES } from './escenas.ts';
import { type Clave, limpiar, peso, t, idioma } from './textos.ts';
import { type Ingreso, PASOS, deConfig, htmlCuentas, htmlIcono, llaves, opciones } from './vista.ts';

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
  copias: () => string;
  /** Hay una configuración anterior para recuperar. */
  deshacer: boolean;
}

export interface Seccion {
  id: string;
  grupo: Clave;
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

const barra = (clave: 'oscuro' | 'borroso', titulo: Clave, hasta: number, valor: number): string =>
  `<label class="barra-de"><b>${t(titulo)}</b><input type="range" data-campo="${clave}" min="0" max="${hasta}" step="1" value="${valor}"></label>`;

const fondo = (d: Datos): string => `${dePaso('paso_fondo')(d)}
  ${d.config.fondo === 'rotan' ? deConfig(d.config, 'rota', 'cada_cuanto', [['12', 'rota_12'], ['60', 'rota_60'], ['300', 'rota_300'], ['abrir', 'rota_abrir']]) : ''}
  ${d.config.movimiento === 'quieto' ? '' : deConfig(d.config, 'ritmo', 'ritmo', [['lento', 'ritmo_lento'], ['normal', 'ritmo_normal'], ['rapido', 'ritmo_rapido']])}
  <fieldset><legend>${t('como_se_ve_foto')}</legend>${barra('oscuro', 'oscurecer', 100, d.config.oscuro)}${barra('borroso', 'desenfocar', 20, d.config.borroso)}</fieldset>`;

const letra = ({ config: c }: Datos): string => `${deConfig(c, 'letra', 'letra_tipo', [['knokim', 'letra_knokim'], ['moderna', 'letra_moderna'], ['maquina', 'letra_maquina'], ['libro', 'letra_libro']])}
  ${deConfig(c, 'tamLetra', 'letra_tam', [['chica', 'tam_chica'], ['normal', 'tam_normal'], ['grande', 'tam_grande'], ['enorme', 'tam_enorme']])}<p class="nota">${t('letra_tam_nota')}</p>`;

const botonJugar = ({ config: c }: Datos): string => `<fieldset><legend>${t('boton_dice')}</legend>${campo('botonTexto', 'boton_texto', c.botonTexto, `maxlength="${LARGO_BOTON}" placeholder="${t('jugar')}"`)}</fieldset>
  ${deConfig(c, 'botonForma', 'boton_forma', [['tecla', 'forma_tecla'], ['plana', 'forma_plana'], ['pastilla', 'forma_pastilla']])}
  ${deConfig(c, 'botonTam', 'tamano', [['chico', 'tam_chico'], ['normal', 'tam_normal'], ['grande', 'tam_grande']])}`;

const personaje = ({ config: c }: Datos): string => `${llaves(c, 'se_ve', ['personaje'])}
  ${c.apagados.includes('personaje') ? '' : `${deConfig(c, 'pose', 'pose', [['parado', 'pose_parado'], ['saluda', 'pose_saluda'], ['camina', 'pose_camina'], ['sentado', 'pose_sentado']])}${deConfig(c, 'lado', 'lado', [['derecha', 'lado_derecha'], ['izquierda', 'lado_izquierda']])}`}`;

const pasar = ({ config: c, deshacer }: Datos): string => `${deshacer ? `<div class="hecho" role="status"><b>${t('aspecto_puesto')}</b><button class="plano gris" data-deshacer-config>${t('deshacer')}</button></div>` : ''}
  <fieldset><legend>${t('tu_codigo')}</legend><div class="codigo"><code>${aCodigo(c)}</code><button class="plano resalta" data-copiar-aspecto>${t('copiar')}</button></div><p class="nota">${t('tu_codigo_d')}</p></fieldset>
  <form class="fila-campo" data-poner-aspecto><label><b>${t('poner_codigo')}</b><input name="codigo" autocomplete="off" spellcheck="false" placeholder="KNOKIM-" required></label><button class="plano gris">${t('poner_aspecto')}</button></form>
  <form class="fila-campo" data-guardar-aspecto><label><b>${t('guardar_aspecto')}</b><input name="nombre" maxlength="30" autocomplete="off" placeholder="${t('guardar_aspecto_ej')}" required></label><button class="plano gris">${t('guardar')}</button></form>
  ${c.guardados.length ? `<div class="guardados">${c.guardados.map((g, i) => `<div class="opcion"><b>${limpiar(g.nombre)}</b><div class="acciones"><button class="plano gris" data-usar-aspecto="${i}">${t('poner_aspecto')}</button><button class="plano" data-quitar-aspecto="${i}">${t('quitar')}</button></div></div>`).join('')}</div>` : ''}`;

const juego = ({ config: c }: Datos): string => `${deConfig(c, 'jugar', 'boton_jugar', [['menu', 'jugar_menu'], ['mundo', 'jugar_mundo'], ['servidor', 'jugar_servidor']])}
  ${deConfig(c, 'alJugar', 'mientras', [['duerme', 'duerme'], ['cierra', 'cierra'], ['queda', 'queda']])}
  ${deConfig(c, 'ventana', 'ventana_juego', [['normal', 'ventana_normal'], ['medida', 'ventana_medida'], ['completa', 'ventana_completa']])}
  ${c.ventana === 'medida' ? `<div class="par">${campo('ancho', 'ancho', c.ancho, 'inputmode="numeric" maxlength="4"')}${campo('alto', 'alto', c.alto, 'inputmode="numeric" maxlength="4"')}</div>` : ''}
  ${llaves(c, 'servidores', ['revisar_servidor'])}`;

const memoriaYJava = (d: Datos): string => `${memoria(d)}
  <fieldset><legend>Java</legend>${campo('javaExtra', 'java_args', d.config.javaExtra, 'placeholder="-XX:+UseZGC"')}<p class="nota">${t('java_args_nota')}</p></fieldset>`;

const restablecer = ({ deshacer }: Datos): string => `${deshacer ? `<div class="hecho" role="status"><b>${t('ya_restablecido')}</b><button class="plano gris" data-deshacer-config>${t('deshacer')}</button></div>` : ''}
  <div class="opcion"><div><b>${t('rest_aspecto')}</b><p>${t('rest_aspecto_d')}</p></div><button class="plano gris" data-restablecer="aspecto">${t('restablecer')}</button></div>
  <div class="opcion"><div><b>${t('rest_todo')}</b><p>${t('rest_todo_d')}</p></div><button class="plano peligro" data-restablecer="todo">${t('restablecer')}</button></div>
  <p class="nota">${t('rest_no_toca')}</p>`;

const espacio = ({ espacio: e }: Datos): string => {
  if (!e) return `<p class="nota">${t('midiendo')}</p>`;
  const filas: [Clave, number][] = [['esp_perfiles', e.perfiles], ['esp_juego', e.juego], ['esp_java', e.java], ['esp_temporal', e.temporal]];
  const total = filas.reduce((n, [, x]) => n + x, 0);
  return `<div class="espacio">${filas.map(([n, x]) => `<div><b>${t(n)}</b><small>${peso(x)}</small><i style="--p:${total ? x / total : 0}"></i></div>`).join('')}</div>
    <p class="nota">${t('esp_libre', { t: peso(total), l: peso(e.libre) })}</p>
    <div class="acciones"><button class="plano gris" data-abrir-datos>${t('abrir_carpeta')}</button><button class="plano gris" data-limpiar-temporal${e.temporal ? '' : ' disabled'}>${t('limpiar_temporal')}</button></div>`;
};

/** El mismo está permitido en `abrir_enlace`. */
const CORREO = 'contacto@lu1hpf.com';

/** Las mismas direcciones que ORDEN en web/src/textos/legales.ts. */
const LEGALES = {
  es: { terminos: 'terminos', privacidad: 'privacidad', seguridad: 'seguridad', derechos: 'derechos' },
  en: { terminos: 'en/terms', privacidad: 'en/privacy', seguridad: 'en/security', derechos: 'en/copyright' },
} as const;

const acerca = ({ config: c, version: v }: Datos): string => `<p class="nota">${t('acerca_version', { v: __VERSION__ })}</p>
  ${v.nueva
    ? `<div class="version-nueva"><b>${t('hay_version', { v: limpiar(v.nueva.version) })}</b>${v.nueva.notas ? `<p>${limpiar(v.nueva.notas)}</p>` : ''}<button class="tecla" data-actualizar${v.paso === 'bajando' ? ' aria-busy="true" disabled' : ''}><i></i><span>${t(v.paso === 'bajando' ? 'bajando_version' : 'actualizar_ya')}</span></button><small>${t('actualizar_nota')}</small></div>`
    : `<div class="acciones"><button class="plano gris" data-buscar-version${v.paso === 'buscando' ? ' aria-busy="true" disabled' : ''}>${t(v.paso === 'buscando' ? 'buscando_version' : 'buscar_version')}</button></div>${v.paso === 'al_dia' ? `<p class="nota" role="status">${t('version_al_dia')}</p>` : ''}`}
  ${v.falla ? `<p class="error" role="alert">${limpiar(v.falla)}</p>` : ''}
  ${llaves(c, 'avisos', ['avisos_version'])}
  <fieldset><legend>${t('hecho_por')}</legend><div class="acciones"><button class="plano gris" data-web="https://github.com/FabriCTD">${t('github_fabri')}</button><button class="plano gris" data-web="https://github.com/FabriCTD/knokim">${t('ver_codigo')}</button><button class="plano gris" data-web="mailto:${CORREO}">${t('escribir_mail')}</button></div><p class="nota correo">${CORREO}</p></fieldset>
  <fieldset><legend>${t('fotos_de')}</legend><p class="nota">${t('fotos_de_nota')}</p><div class="autores">${AUTORES.map(([s, a, w]) => `<button class="plano gris" data-web="${w}"><b>${s}</b><small>${a}</small></button>`).join('')}</div></fieldset>
  <fieldset><legend>${t('legales')}</legend><p class="nota">${t('acerca_legal')}</p><div class="acciones">${(['terminos', 'privacidad', 'seguridad', 'derechos'] as const).map((k) => `<button class="plano gris" data-web="https://knok.im/${LEGALES[idioma][k]}/">${t(`legal_${k}`)}</button>`).join('')}</div></fieldset>`;

/** Como en la web: no manda nada, abre el programa de correo con todo escrito. */
const contacto = (): string => `<form class="contacto" data-correo="${CORREO}">
    <label>${t('cont_motivo')}<select name="motivo">${(['cont_falla', 'cont_idea', 'cont_otra'] as const).map((m) => `<option>${t(m)}</option>`).join('')}</select></label>
    <label>${t('cont_mensaje')}<textarea name="mensaje" rows="7" required maxlength="1500"></textarea></label>
    <div class="acciones"><button class="tecla">${t('cont_abrir')}</button><button type="button" class="plano gris" data-copiar-carta>${t('cont_copiar')}</button></div>
  </form><p class="nota">${t('cont_directo')}</p><p class="nota correo">${CORREO}</p>`;

export const SECCIONES: Seccion[] = [
  { id: 'cuentas', grupo: 'grupo_cuenta', nombre: 'tu_cuenta', texto: 'cuentas_texto', html: (d) => htmlCuentas(d.ingreso) },
  { id: 'resumen', grupo: 'grupo_cuenta', nombre: 'resumen_anio', texto: 'resumen_texto', html: () => `<button class="tecla" data-anio>${t('ver_resumen')}</button>` },
  { id: 'color', grupo: 'grupo_aspecto', nombre: 'paso_color', texto: 'color_texto', mira: true, html: dePaso('paso_color') },
  { id: 'esquinas', grupo: 'grupo_aspecto', nombre: 'esquinas', texto: 'esquinas_d', mira: true, html: ({ config: c }) => deConfig(c, 'esquinas', 'esquinas', [['rectas', 'esq_rectas'], ['suaves', 'esq_suaves'], ['redondas', 'esq_redondas']]) },
  { id: 'fondo', grupo: 'grupo_aspecto', nombre: 'paso_fondo', texto: 'fondo_texto', mira: true, html: fondo },
  { id: 'letra', grupo: 'grupo_aspecto', nombre: 'letra', texto: 'letra_d', mira: true, html: letra },
  { id: 'boton', grupo: 'grupo_aspecto', nombre: 'boton_portada', texto: 'boton_portada_d', mira: true, html: botonJugar },
  { id: 'personaje', grupo: 'grupo_aspecto', nombre: 'personaje', texto: 'personaje_d', mira: true, html: personaje },
  { id: 'portada', grupo: 'grupo_aspecto', nombre: 'paso_portada', texto: 'portada_texto', mira: true, html: (d) => `${dePaso('paso_portada')(d)}${llaves(d.config, 'servidores', ['ping'])}` },
  { id: 'movimiento', grupo: 'grupo_aspecto', nombre: 'paso_movimiento', texto: 'mov_texto', mira: true, html: dePaso('paso_movimiento') },
  { id: 'sonido', grupo: 'grupo_aspecto', nombre: 'paso_sonido', texto: 'son_texto', html: dePaso('paso_sonido') },
  { id: 'icono', grupo: 'grupo_aspecto', nombre: 'icono', texto: 'icono_texto', html: ({ config: c }) => htmlIcono(c) },
  { id: 'pasar', grupo: 'grupo_aspecto', nombre: 'pasar_aspecto', texto: 'pasar_aspecto_d', mira: true, html: pasar },
  { id: 'juego', grupo: 'grupo_minecraft', nombre: 'al_jugar', texto: 'juego_texto', html: juego },
  { id: 'memoria', grupo: 'grupo_minecraft', nombre: 'memoria_java', texto: 'memoria_java_d', html: memoriaYJava },
  { id: 'mods', grupo: 'grupo_minecraft', nombre: 'mods', texto: 'mods_texto', html: ({ config: c }) => `${opciones(t('dependencias'), 'data-clave="dependencias"', c.dependencias, [['preguntar', t('dep_preguntar'), t('dep_preguntar_d')], ['solas', t('dep_solas'), t('dep_solas_d')]])}${llaves(c, 'avisos', ['avisos_mods', 'opcionales'])}` },
  { id: 'copias', grupo: 'grupo_minecraft', nombre: 'copia_mundos', texto: 'copia_mundos_d', html: (d) => d.copias() },
  { id: 'traer', grupo: 'grupo_minecraft', nombre: 'traer_otro', texto: 'traer_texto', html: () => `<button class="tecla" data-nav="traer">${t('elegir_que_traer')}</button>` },
  { id: 'idioma', grupo: 'grupo_knokim', nombre: 'paso_idioma', texto: 'idioma_texto', html: dePaso('paso_idioma') },
  { id: 'espacio', grupo: 'grupo_knokim', nombre: 'espacio', texto: 'espacio_texto', html: espacio },
  { id: 'contacto', grupo: 'grupo_knokim', nombre: 'contacto', texto: 'contacto_d', html: contacto },
  { id: 'acerca', grupo: 'grupo_knokim', nombre: 'acerca', texto: 'acerca_texto', html: acerca },
  { id: 'restablecer', grupo: 'grupo_knokim', nombre: 'restablecer', texto: 'restablecer_d', html: restablecer },
];

export const menuConfig = (cual: number): string =>
  `<h1>${t('configuracion')}</h1>${SECCIONES.map((s, i) => `${s.grupo === SECCIONES[i - 1]?.grupo ? '' : `<h2>${t(s.grupo)}</h2>`}<button data-paso="${i}"${i === cual ? ' aria-current="page"' : ''}>${t(s.nombre)}</button>`).join('')}`;

export const cabezaConfig = (cual: number): string => {
  const s = SECCIONES[cual]!;
  return `<div><h2>${t(s.nombre)}</h2><p>${t(s.texto)}</p></div>${s.mira ? '<i class="config-mira"></i>' : ''}`;
};

export const htmlConfig = (cual: number, d: Datos): string => SECCIONES[cual]!.html(d);
