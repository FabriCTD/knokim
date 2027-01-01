import { type Bloque, type Config, INICIAL, type Llave, colorDeIcono, encima } from './config.ts';
import { bloque } from './bloques.ts';
import { escenaDe, esEscena, urlEscena } from './escenas.ts';
import { DISENOS, dibujarIcono } from './icono.ts';
import { type CuentaVista, type EstadoServidor, type Loader, type Mundo, type Servidor, type Tarjeta, imagen } from './nucleo.ts';
import { htmlSelector } from './selector-color.ts';
import { type Clave, fecha, limpiar, t } from './textos.ts';

const trazo = (d: string): string => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICONOS = {
  contacto: trazo('<path d="M4 6h16v12H4zM4 7l8 6.5L20 7"/>'),
  atras: trazo('<path d="m14 6-6 6 6 6"/>'),
  inicio: trazo('<path d="M4 11 12 4l8 7v9h-5.5v-6h-5v6H4z"/>'),
  buscar: trazo('<path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.3 15.3l5.2 5.2"/>'),
  mods: trazo('<path d="m12 3.5 8 4.3v8.4l-8 4.3-8-4.3V7.8zM4 7.8l8 4.3 8-4.3M12 12.1v8.4"/>'),
  skins: trazo('<path d="M8 3.5h8v7H8zM5 20.5v-6h14v6"/>'),
  configurar: trazo('<path d="M4 7h8M18 7h2M12 4.5h6v5h-6zM4 17h2M12 17h8M6 14.5h6v5H6z"/>'),
  mas: trazo('<path d="M12 5v14M5 12h14"/>'),
  foto: trazo('<path d="M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 3-3 5 5M15.5 8.5h.1"/>'),
  cerrar: trazo('<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>'),
  menos: trazo('<path d="M6 12h12"/>'),
  cuadro: trazo('<path d="M6.5 6.5h11v11h-11z"/>'),
  subir: trazo('<path d="m6 14 6-6 6 6"/>'),
  baja: trazo('<path d="m6 10 6 6 6-6"/>'),
  agarre: trazo('<path d="M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1"/>'),
  cuenta: trazo('<path d="M7 4h10v9H7zM4 20.500v-3.500h16v3.500"/>'.replaceAll('500', '5')),
  borrar: trazo('<path d="M5 7h14M9.5 7V4.500h5V7M7 7v12.500h10V7"/>'.replaceAll('500', '5')),
  jugar: '<svg class="ico lleno" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15L19.5 12z"/></svg>',
};

const LOGO = '<span class="logo"></span>';

const BLOQUES: Bloque[] = ['mundos', 'servidores', 'mods'];
const boton = (nav: string, icono: string, clave: Clave): string => `<button data-nav="${nav}" data-ta="${clave}">${icono}<span data-t="${clave}"></span></button>`;

export const HTML = `
<div class="barra" data-tauri-drag-region></div>
<section class="guiado" data-ta="configuracion" inert>
  <div class="guiado-alto" data-tauri-drag-region>${LOGO}<div class="pestanas" role="tablist"></div></div>
  <div class="paso"></div>
  <div class="guiado-bajo"><button class="plano" data-atras></button><button class="tecla" data-seguir></button></div>
</section>
<section class="config" inert><div class="config-caja" role="dialog" aria-modal="true" data-ta="configuracion"><nav></nav><div class="config-lado"><div class="config-cabeza"></div><div class="config-cuerpo paso"></div></div><button class="config-cerrar" data-cerrar-config data-ta="cerrar">${ICONOS.cerrar}</button></div></section>
<div class="launcher">
  <aside>
    <div class="marca" data-tauri-drag-region>${LOGO}<span>knokim</span></div>
    <nav data-ta="secciones">${boton('inicio', ICONOS.inicio, 'inicio')}${boton('mods', ICONOS.mods, 'mods')}${boton('skins', ICONOS.skins, 'skins')}${boton('album', ICONOS.foto, 'album')}${boton('configurar', ICONOS.configurar, 'configurar')}</nav>
    <div class="cabeza-perfiles"><h2 data-t="perfiles"></h2></div>
    <div class="perfiles"></div>
    <nav class="pie">${boton('crear', ICONOS.mas, 'crear_perfil')}${boton('contacto', ICONOS.contacto, 'contacto')}${boton('cuenta', ICONOS.cuenta, 'tu_cuenta')}</nav>
  </aside>
  <main>
    <canvas></canvas><div class="sombra"></div><div class="personaje" hidden></div>
    <header data-tauri-drag-region><button class="buscar" data-buscar>${ICONOS.buscar}<span data-t="buscar_todo"></span><kbd>Ctrl K</kbd></button><span class="avisos"><button class="nueva" data-nueva hidden></button></span></header>
    <section class="frente"><h1 data-titulo></h1><p data-datos></p>
      <div class="accion"><button class="tecla jugar" data-jugar><i></i><span data-texto></span></button><p data-estado role="status"></p></div>
      <div class="pregunta" hidden></div>
      <div class="esquina"><button data-nav="perfil">${ICONOS.configurar}<span data-t="ajustar_perfil"></span></button><button data-fondo aria-expanded="false">${ICONOS.foto}<span data-t="fondo"></span></button></div>
      <div class="globo" hidden></div></section>
    <section class="abajo">${BLOQUES.map((b) => `<div class="bloque" data-bloque="${b}"><div class="cabeza"><h2 data-t="${b}"></h2><small></small>${b === 'servidores' ? `<button class="agregar" data-agregar>${ICONOS.mas}<span data-t="agregar"></span></button>` : ''}</div><div class="filas"></div></div>`).join('')}</section>
    <section class="pagina" hidden></section>
  </main>
  <div class="paleta" hidden><div role="dialog" data-ta="buscar"><input type="text" data-tp="a_donde" data-ta="buscar" autocomplete="off" spellcheck="false"><div class="resultados"></div></div></div>
  <div class="final" inert><p data-t="abierto"></p><small data-final></small><button class="tecla" data-volver data-t="volver"></button></div>
</div>
<div class="soltar" hidden><p data-t="soltar_aca"></p></div>
<div class="ventana"><button data-ventana="minimize" data-ta="minimizar">${ICONOS.menos}</button><button data-ventana="toggleMaximize" data-ta="agrandar">${ICONOS.cuadro}</button><button data-ventana="close" data-ta="cerrar">${ICONOS.cerrar}</button></div>`;

const fichas = (atributo: string, actual: string, lista: [string, Clave][]): string =>
  `<div class="clases" role="tablist">${lista.map(([v, n]) => `<button role="tab" ${atributo}="${v}" aria-selected="${v === actual}">${t(n)}</button>`).join('')}</div>`;
export const clases = (actual: string): string => fichas('data-clase', actual, [['mod', 'mods'], ['recurso', 'recursos'], ['shader', 'shaders'], ['datos', 'datapacks']]);
export const origenes = (actual: string): string => fichas('data-origen', actual, [['cero', 'de_cero'], ['paquete', 'modpack'], ['servidor', 'servidor'], ['otro', 'otro_launcher']]);

export const NOMBRE_LOADER = { vanilla: 'Minecraft', fabric: 'Fabric', quilt: 'Quilt', forge: 'Forge', neoforge: 'NeoForge' } as const;
export const version = (p: Pick<Tarjeta, 'loader' | 'mc'>): string => `${NOMBRE_LOADER[p.loader]} ${p.mc}`;
/** El logo oficial de cada uno. Minecraft no presta el suyo, así que va un bloque. */
export const logoLoader = (l: Loader): string => `<img class="logo-loader" src="${l === 'vanilla' ? bloque('cesped') : `loaders/${l}.svg`}" alt=""${l === 'vanilla' && !bloque('cesped') ? ' hidden' : ''}>`;
export const versionConLogo = (p: Pick<Tarjeta, 'loader' | 'mc'>): string => `<span class="con-logo">${logoLoader(p.loader)}${version(p)}</span>`;

export function iconoDe(p: Tarjeta): { src: string; foto: boolean } {
  const [de, cual = ''] = (p.icono ?? '').split('/');
  if (de === 'foto') return { src: tapaDe(p, 96), foto: true };
  if (de === 'propio') return { src: imagen('icono', [p.id, cual]), foto: true };
  // Un bloque elegido puede no estar todavía si nunca se bajó ningún Minecraft.
  const elegido = de === 'bloque' ? bloque(cual) : '';
  if (elegido) return { src: elegido, foto: false };
  if (p.loader !== 'vanilla') return { src: `loaders/${p.loader}.svg`, foto: false };
  const pasto = bloque('cesped');
  return pasto ? { src: pasto, foto: false } : { src: tapaDe(p, 96), foto: true };
}
/** Le pasa a cada botón el color de su ícono, para que elegido combine con él. */
export function tenir(caja: ParentNode, cuales: string): void {
  for (const img of caja.querySelectorAll<HTMLImageElement>(cuales))
    void colorDeIcono(img.src).then((c) => img.closest<HTMLElement>('button')?.style.setProperty('--ic', c), () => undefined);
}
export function dibujoPerfil(p: Tarjeta): string {
  const { src, foto } = iconoDe(p);
  return `<img src="${limpiar(src)}" alt=""${foto ? '' : ' class="bloque"'}>`;
}

export function urlFoto(clave: string, ancho = 0): string {
  const i = clave.indexOf('/');
  const [de, archivo] = [clave.slice(0, i), clave.slice(i + 1)];
  if (de === 'escena' && esEscena(archivo)) return urlEscena(archivo, ancho);
  return de === 'fondo' ? imagen('fondo', [archivo], ancho) : imagen('foto', [de, archivo], ancho);
}

export function tapaDe(p: Tarjeta | undefined, ancho: number): string {
  if (!p) return urlEscena('valle', ancho);
  if (p.fotos[0]) return urlFoto(`${p.id}/${p.fotos[0]}`, ancho);
  return urlEscena(escenaDe(p.id), ancho);
}

/** `src` sale siempre de este programa; el nombre puede venir de cualquier lado. */
export const dibujo = (src: string, nombre: string): string =>
  src ? `<img src="${limpiar(src)}" alt="" data-inicial="${limpiar(nombre.charAt(0))}" loading="lazy">` : `<i class="sin" aria-hidden="true">${limpiar([...nombre][0] ?? '?')}</i>`;

export const filaPerfil = (p: Tarjeta, i: number): string =>
  `<button data-perfil="${i}" aria-label="${limpiar(p.nombre)}, ${version(p)}">${dibujoPerfil(p)}<span><b>${limpiar(p.nombre)}</b><small>${versionConLogo(p)}</small></span></button>`;

const modoDe = (m: Mundo): string => (m.extremo ? t('extremo') : t((['modo0', 'modo1', 'modo2', 'modo3'] as const)[m.modo] ?? 'modo0'));

export function filasMundos(p: Tarjeta | undefined): string {
  if (!p?.mundos.length) return `<p class="vacio">${t('sin_mundos')}</p>`;
  return `<i class="halo"></i>${p.mundos
    .map((m, i) => {
      const foto = dibujo(m.con_foto ? imagen('mundo', [p.id, m.carpeta]) : '', m.nombre);
      const nombre = `<b>${limpiar(m.nombre)}</b>`;
      return i
        ? `<button class="fila" data-mundo="${i}" style="--n:${Math.min(i, 8)}">${foto}${nombre}<small>${fecha(m.jugado)}</small>${ICONOS.jugar}</button>`
        : `<button class="fila ultimo" data-mundo="0" style="--n:0">${foto}<span>${nombre}<small>${t('dia', { modo: modoDe(m), dia: m.dia })}</small><small>${t('jugaste_el', { fecha: fecha(m.jugado) })}</small></span>${ICONOS.jugar}</button>`;
    })
    .join('')}`;
}

export type Estado = EstadoServidor | 'consultando' | 'apagado';

function gente(e: Estado | undefined, larga: boolean): string {
  if (!e) return t('sin_consultar');
  if (e === 'consultando') return t('consultando');
  if (e === 'apagado') return t('apagado');
  if (larga) return t('gente_de', { n: e.gente, tope: e.tope });
  return e.gente ? t('gente', { n: e.gente }) : t('vacio');
}

const barras = (e: Estado | undefined): string => {
  if (!e || typeof e === 'string') return '';
  const p = e.ping_ms;
  return `<i class="ping" data-nombre="${p} ms" style="--p:${p < 50 ? 4 : p < 100 ? 3 : p < 180 ? 2 : 1}"><i></i><i></i><i></i><i></i></i>`;
};

export function filasServidores(lista: Servidor[], estados: Map<string, Estado>): string {
  if (!lista.length) return `<p class="vacio">${t('sin_servidores')}</p>`;
  return `<i class="halo"></i>${lista
    .map((s, i) => {
      const e = estados.get(s.direccion);
      const icono = (typeof e === 'object' && e.icono) || s.icono;
      const foto = dibujo(/^[\w+/=]+$/.test(icono) ? `data:image/png;base64,${icono}` : '', s.nombre);
      const nombre = `<b>${limpiar(s.nombre)}</b>`;
      return i
        ? `<button class="fila" data-servidor="${i}" style="--n:${Math.min(i, 8)}">${foto}${nombre}<small>${gente(e, false)}</small>${barras(e)}${ICONOS.jugar}</button>`
        : `<button class="fila ultimo" data-servidor="0" style="--n:0">${foto}<span>${nombre}<small>${gente(e, true)}</small><small>${limpiar(typeof e === 'object' ? e.version : '')}</small></span>${barras(e)}${ICONOS.jugar}</button>`;
    })
    .join('')}`;
}

export const formularioServidor = (): string => `<form><p><b>${t('agregar_servidor')}</b></p>
  <label>${t('direccion')}<input name="direccion" required placeholder="${t('direccion_ej')}" autocomplete="off" spellcheck="false"></label>
  <label>${t('nombre')}<input name="nombre" maxlength="40" placeholder="${t('nombre_ej')}" autocomplete="off"></label>
  <p class="error" role="alert"></p>
  <div><button class="listo" type="submit">${t('agregar')}</button><button class="plano" type="button" data-nada>${t('cancelar')}</button></div></form>`;

type Opcion = [valor: string, nombre: string, detalle?: string];
export const opciones = (titulo: string, atributo: string, actual: string, lista: Opcion[]): string =>
  `<fieldset><legend>${titulo}</legend><div class="ops" style="--c:${lista.length}">${lista.map(([v, n, d]) => `<button type="button" ${atributo} data-valor="${v}" aria-pressed="${actual === v}"><b>${n}</b>${d ? `<small>${d}</small>` : ''}</button>`).join('')}</div></fieldset>`;
export const deConfig = (c: Config, clave: keyof Config, titulo: Clave, lista: [string, Clave, Clave?][]): string =>
  opciones(t(titulo), `data-clave="${clave}"`, String(c[clave]), lista.map(([v, n, d]) => [v, t(n), d && t(d)] as Opcion));

/** Se recuerda entre repintados del paso. */
export const selectorAbierto = { si: false };
export const COLORES = ['#ffd60a', '#ff7a1a', '#ff4d5e', '#ff7ac6', '#3d7bff', '#2fd3e6', '#35d07f', '#f2f2f0'];

function nombreFoto(f: string, n: number): string {
  const cual = f.slice(f.indexOf('/') + 1);
  return f.startsWith('escena/') && esEscena(cual) ? t(`escena_${cual}`) : t('foto_n', { n });
}

export const elegirFotos = (c: Config, fotos: string[]): string =>
  `<div class="fotos">${fotos.map((f, i) => `<button data-foto="${limpiar(f)}" aria-pressed="${c.fondo !== 'perfil' && c.fotos.includes(f)}" aria-label="${limpiar(nombreFoto(f, i + 1))}" title="${limpiar(nombreFoto(f, i + 1))}"><img src="${limpiar(urlFoto(f, 240))}" alt="" loading="lazy"></button>`).join('')}<button class="sumar" data-sumar>${ICONOS.mas}<small>${t('tus_fotos')}</small></button></div>`;

export const llaves = (c: Config, titulo: Clave, lista: Llave[]): string =>
  `<fieldset><legend>${t(titulo)}</legend><div class="llaves">${lista.map((k) => `<button type="button" role="switch" data-llave="${k}" aria-checked="${!c.apagados.includes(k)}"><b>${t(`llave_${k}`)}</b><i></i></button>`).join('')}</div></fieldset>`;

export interface Ingreso {
  cuentas: CuentaVista[];
  /** El navegador está abierto y falta que la persona termine ahí. */
  entrando: boolean;
  falla: string;
  /** Compilación de desarrollo: se puede seguir sin cuenta. */
  prueba: boolean;
}

export const htmlCuentas = ({ cuentas, entrando, falla }: Ingreso): string => `${
  cuentas.length
    ? `<div class="cuentas">${cuentas
        .map(
          (c) => `<div class="cuenta-fila"><button data-usar-cuenta="${limpiar(c.uuid)}" aria-pressed="${c.activa}"><b>${limpiar(c.nombre)}</b><small>${t(c.activa ? 'cuenta_en_uso' : 'usar_cuenta')}</small></button><button class="plano" data-quitar-cuenta="${limpiar(c.uuid)}">${t('quitar')}</button></div>`,
        )
        .join('')}</div>`
    : ''
}<button class="tecla entrar" data-entrar-cuenta>${t(entrando ? 'abrir_de_nuevo' : cuentas.length ? 'sumar_cuenta' : 'entrar_microsoft')}</button>
  <p class="nota${falla ? ' mal' : ''}" role="status">${entrando ? t('segui_en_navegador') : limpiar(falla) || t('cuenta_nota')}</p>`;

const colores = (actual: string, para: 'color' | 'icono', ninguno = false): string => {
  const propio = !COLORES.includes(actual);
  return `<div class="colores">${COLORES.map((h) => `<button data-${para === 'icono' ? 'color-icono' : 'color'}="${h}" style="--h:${h}" aria-label="${t('color_n', { c: h })}" aria-pressed="${!ninguno && actual === h}"></button>`).join('')}<button class="otro" data-otro-color aria-pressed="${!ninguno && propio}" style="--h:${propio ? actual : 'var(--alto)'}; color:${propio ? encima(actual) : 'inherit'}">${t('otro')}</button></div>`;
};

export const htmlIcono = (c: Config): string => {
  const color = c.colorIcono ?? c.color;
  return `<div class="iconos" role="group" aria-label="${t('icono_diseno')}">${DISENOS.map((d) => `<button data-icono="${d}" aria-pressed="${c.icono === d}">${dibujarIcono(d, color)}<small>${t(`icono_${d}`)}</small></button>`).join('')}</div>
    ${c.icono === INICIAL.icono && color === INICIAL.color ? '' : `<div class="acciones"><button class="plano gris" data-icono-original>${t('icono_original')}</button></div>`}
    <div class="llaves"><button role="switch" aria-checked="${c.colorIcono === null}" data-icono-igual><b>${t('icono_igual')}</b><i></i></button></div>
    ${c.colorIcono === null ? '' : `${colores(c.colorIcono, 'icono')}${selectorAbierto.si ? htmlSelector(c.colorIcono) : ''}`}
    <p class="nota">${t('icono_nota')}</p>`;
};

export const PASOS: { nombre: Clave; titulo: Clave; texto: Clave; html: (c: Config, fotos: string[], i: Ingreso) => string }[] = [
  {
    nombre: 'paso_idioma',
    titulo: 'idioma_titulo',
    texto: 'idioma_texto',
    html: (c) => {
      const actual = c.idioma === 'sistema' ? document.documentElement.lang : c.idioma;
      return opciones(t('idioma'), 'data-clave="idioma"', actual, [['es', 'Español'], ['en', 'English']]);
    },
  },
  {
    nombre: 'tu_cuenta',
    titulo: 'cuenta_titulo',
    texto: 'cuenta_texto',
    html: (_c, _f, i) => `${htmlCuentas(i)}<p class="nota original-si">${t(i.prueba ? 'cuenta_prueba' : 'cuenta_original')}</p>`,
  },
  {
    nombre: 'paso_color',
    titulo: 'color_titulo',
    texto: 'color_texto',
    html: (c) =>
      `${colores(c.color, 'color', c.colorDeFoto)}
      ${selectorAbierto.si ? htmlSelector(c.color) : ''}
      <div class="llaves"><button role="switch" aria-checked="${c.colorDeFoto}" data-clave="colorDeFoto" data-valor="${!c.colorDeFoto}"><b>${t('color_foto')}</b><i></i></button></div>
      ${deConfig(c, 'tema', 'tema', [['oscuro', 'tema_oscuro'], ['claro', 'tema_claro'], ['oled', 'tema_oled', 'tema_oled_d'], ['sistema', 'tema_sistema']])}
      ${c.tema === 'claro' || c.tema === 'oled' ? '' : deConfig(c, 'tono', 'tono', [['tinte', 'tono_tinte'], ['negro', 'tono_negro'], ['grafito', 'tono_grafito']])}`,
  },
  {
    nombre: 'paso_fondo',
    titulo: 'fondo_titulo',
    texto: 'fondo_texto',
    html: (c, fotos) =>
      `${deConfig(c, 'fondo', 'que_se_ve', [['perfil', 'de_cada_perfil'], ['fija', 'una_fija'], ['rotan', 'rotando']])}${elegirFotos(c, fotos)}${llaves(c, 'al_tocarlo', ['clic_fondo'])}${deConfig(c, 'tamano', 'tamano', [['franja', 'arriba'], ['completa', 'toda']])}`,
  },
  {
    nombre: 'paso_portada',
    titulo: 'portada_titulo',
    texto: 'portada_texto',
    html: (c) =>
      `<div class="orden">${c.orden.map((b, i) => `<div data-orden="${b}"><span class="agarre">${ICONOS.agarre}</span><b>${t(b)}</b><button class="flecha" data-subir="${b}" aria-label="${t('subir_x', { x: t(b) })}"${i ? '' : ' disabled'}>${ICONOS.subir}</button><button role="switch" aria-label="${t('mostrar_x', { x: t(b) })}" aria-checked="${!c.ocultos.includes(b)}" data-ocultar="${b}"><i></i></button></div>`).join('')}</div>
      ${deConfig(c, 'menu', 'menu_izq', [['expande', 'menu_expande'], ['abierto', 'menu_abierto'], ['chico', 'menu_chico']])}
      ${deConfig(c, 'lista', 'listas', [['comoda', 'comodas'], ['compacta', 'compactas']])}
      ${llaves(c, 'se_ve', ['titulo', 'datos', 'buscador', 'boton_perfil', 'boton_fondo', 'hora'])}`,
  },
  {
    nombre: 'paso_movimiento',
    titulo: 'mov_titulo',
    texto: 'mov_texto',
    html: (c) =>
      `${deConfig(c, 'movimiento', 'animaciones', [['epico', 'epico', 'epico_d'], ['suave', 'suave', 'suave_d'], ['quieto', 'quieto', 'quieto_d']])}${c.movimiento === 'epico' ? llaves(c, 'de_a_una', ['relieve', 'golpes', 'temblor', 'entradas']) : ''}`,
  },
  {
    nombre: 'paso_sonido',
    titulo: 'son_titulo',
    texto: 'son_texto',
    html: (c) =>
      `${deConfig(c, 'sonido', 'donde_suena', [['todo', 'en_todo'], ['jugar', 'solo_jugar'], ['nada', 'en_nada']])}${deConfig(c, 'teclado', 'tecla', [['suave', 'tecla_suave'], ['seca', 'tecla_seca'], ['grave', 'tecla_grave']])}
      <label class="volumen">${t('volumen')}<input type="range" data-volumen min="0" max="1" step="0.05" value="${c.volumen}"></label>`,
  },
  {
    nombre: 'paso_juego',
    titulo: 'juego_titulo',
    texto: 'juego_texto',
    html: (c) =>
      `${deConfig(c, 'jugar', 'boton_jugar', [['menu', 'jugar_menu'], ['mundo', 'jugar_mundo'], ['servidor', 'jugar_servidor']])}
      ${deConfig(c, 'alJugar', 'mientras', [['duerme', 'duerme'], ['cierra', 'cierra'], ['queda', 'queda']])}
      ${llaves(c, 'avisos', ['avisos_mods', 'ping'])}`,
  },
];
