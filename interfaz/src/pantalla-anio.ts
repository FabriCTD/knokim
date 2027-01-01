/** El año en Minecraft, de a una pantalla por vez. */
import { save } from '@tauri-apps/plugin-dialog';
import { avisar, todos, uno } from './dom.ts';
import { dibujarIcono } from './icono.ts';
import { type Partida, type Tarjeta, explicar, pedir } from './nucleo.ts';
import { type Lugar, type Resumen, anioDe, anios, resumir } from './resumen.ts';
import { armarTapa } from './tapa.ts';
import { type Clave, limpiar, t } from './textos.ts';
import { ICONOS, NOMBRE_LOADER, urlFoto } from './vista.ts';

const idioma = (): string => document.documentElement.lang;
const numero = (n: number, decimales = 0): string => new Intl.NumberFormat(idioma(), { maximumFractionDigits: decimales }).format(n);
const fechaDe = (dia: string, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(idioma(), { timeZone: 'UTC', ...o }).format(new Date(`${dia}T12:00:00Z`));
const mesLargo = (m: number): string => fechaDe(`2026-${String(m + 1).padStart(2, '0')}-15`, { month: 'long' });
const mesCorto = (m: number): string => fechaDe(`2026-${String(m + 1).padStart(2, '0')}-15`, { month: 'short' }).replace('.', '').slice(0, 3);

/** Menos de una hora se cuenta en minutos, que dicen más que un 0,4. */
export function duracion(s: number): { n: number; decimales: number; unidad: Clave } {
  const h = s / 3600;
  if (h < 1) return { n: Math.max(1, Math.round(s / 60)), decimales: 0, unidad: Math.round(s / 60) <= 1 ? 'minuto' : 'minutos' };
  const [n, decimales] = h < 10 ? [Math.round(h * 10) / 10, 1] : [Math.round(h), 0];
  return { n, decimales, unidad: n === 1 ? 'hora' : 'horas' };
}
const tiempo = (s: number): string => {
  if (!s) return `0 ${t('minutos')}`;
  const d = duracion(s);
  return `${numero(d.n, d.decimales)} ${t(d.unidad)}`;
};

/** Un servidor se guarda por su dirección; acá se muestra con el nombre que le puso la persona. */
const nombreDe = (x: Lugar, perfiles: Tarjeta[]): string =>
  x.tipo === 'servidor' ? (perfiles.flatMap((p) => p.servidores).find((s) => s.direccion === x.nombre)?.nombre ?? x.nombre) : x.nombre;

interface Hoja {
  id: string;
  fondo: string;
  html: string;
}

const gigante = (n: number, decimales = 0): string => `<b class="anio-cifra" data-cuenta="${n}" data-decimales="${decimales}">${numero(n, decimales)}</b>`;

const MOMENTOS: [hasta: number, clave: Clave][] = [[6, 'de_madrugada'], [12, 'a_la_manana'], [19, 'a_la_tarde'], [24, 'a_la_noche']];

function momentoDe(horas: number[]): Clave {
  const partes = MOMENTOS.map(([hasta, k], i) => [horas.slice(MOMENTOS[i - 1]?.[0] ?? 0, hasta).reduce((a, b) => a + b, 0), k] as const);
  return partes.reduce((a, b) => (b[0] > a[0] ? b : a))[1];
}

const HAZANAS = ['distancia', 'bloques', 'bichos', 'saltos', 'muertes'] as const;

function hazana(k: (typeof HAZANAS)[number], n: number): string {
  if (k !== 'distancia') return numero(n);
  const m = n / 100;
  return m < 1000 ? `${numero(m)} m` : `${numero(m / 1000, m < 100_000 ? 1 : 0)} km`;
}

function hojas(r: Resumen, perfiles: Tarjeta[]): Hoja[] {
  const d = duracion(r.segundos);
  const nombre = (x: Lugar): string => nombreDe(x, perfiles);
  const propias = perfiles.flatMap((p) => p.fotos.slice(0, 4).map((f) => `${p.id}/${f}`));
  const fondos = [...propias.slice(0, 6), 'escena/aurora', 'escena/valle', 'escena/cerezos', 'escena/nether', 'escena/islas', 'escena/end'];
  const mayor = Math.max(...r.meses);
  const hora = Math.max(...r.horas);
  const [primero, ...resto] = r.lugares.slice(0, 5);
  const hechas = HAZANAS.filter((k) => r.hazanas[k]);
  const lista: Omit<Hoja, 'fondo'>[] = [
    { id: 'total', html: `<h2>${t('anio_titulo', { a: r.anio })}</h2><p class="anio-gran">${gigante(d.n, d.decimales)}<span>${t(d.unidad)}</span></p><p>${r.segundos >= 48 * 3600 ? `${t('dias_enteros', { n: numero(r.segundos / 86_400, 1) })} ` : ''}${t('dias_jugados', { n: r.dias })}</p>` },
    ...(r.meses.filter(Boolean).length > 1 ? [{
      id: 'meses',
      html: `<h2>${limpiar(t('tu_mes', { m: mesLargo(r.mes) }))}</h2><p>${t('tu_mes_p', { h: tiempo(mayor) })}</p>
        <ol class="anio-meses">${r.meses.map((s, i) => `<li${i === r.mes ? ' data-mayor' : ''} style="--v:${mayor ? s / mayor : 0}; --n:${i}"><i></i><span aria-hidden="true">${limpiar(mesCorto(i))}</span><span class="oculto">${limpiar(mesLargo(i))}, ${tiempo(s)}</span></li>`).join('')}</ol>`,
    }] : []),
    ...(primero ? [{
      id: 'lugar',
      html: `<h2>${t(primero.tipo === 'mundo' ? 'tu_mundo' : 'tu_servidor')}</h2><p class="anio-nombre">${limpiar(nombre(primero))}</p><p>${tiempo(primero.segundos)}</p>
        ${resto.length ? `<ol class="anio-lista" start="2">${resto.map((x, i) => `<li style="--n:${i}"><b>${limpiar(nombre(x))}</b><small>${tiempo(x.segundos)}</small></li>`).join('')}</ol>` : ''}`,
    }] : []),
    {
      id: 'horas',
      html: `<h2>${t('jugas_mas', { x: t(momentoDe(r.horas)) })}</h2>
        <div class="anio-reloj" aria-hidden="true">${r.horas.map((s, i) => `<i style="--v:${hora ? s / hora : 0}; --n:${i}"${s === hora ? ' data-mayor' : ''}></i>`).join('')}</div><p class="anio-ejes" aria-hidden="true"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>24 h</span></p>
        <dl><div><dt>${t('partida_larga')}</dt><dd>${tiempo(r.larga.segundos)}</dd><dd>${limpiar(fechaDe(r.larga.dia, { day: 'numeric', month: 'long' }))}</dd></div><div><dt>${t('racha')}</dt><dd>${t('n_dias', { n: r.racha })}</dd></div></dl>`,
    },
    ...(hechas.length > 1 ? [{ id: 'hazanas', html: `<h2>${t('hazanas')}</h2><dl>${hechas.map((k, i) => `<div style="--n:${i}"><dt>${t(`hazana_${k}`)}</dt><dd>${hazana(k, r.hazanas[k]!)}</dd></div>`).join('')}</dl><p class="nota">${t('hazanas_nota')}</p>` }] : []),
    { id: 'final', html: `<canvas class="anio-foto" width="1080" height="1350" role="img" aria-label="${limpiar(t('anio_titulo', { a: r.anio }))}, ${tiempo(r.segundos)}"></canvas><div><h2>${t('anio_final', { a: r.anio })}</h2><p>${t('anio_final_p')}</p><button type="button" class="tecla" data-guardar-foto>${t('guardar_imagen')}</button></div>` },
  ];
  return lista.map((h, i) => ({ ...h, fondo: fondos[i % fondos.length]! }));
}

const foto = async (src: string): Promise<HTMLImageElement> => {
  const i = new Image();
  i.crossOrigin = 'anonymous';
  i.src = src;
  await i.decode();
  return i;
};

/** La imagen para pasar. No lleva direcciones de servidores: son de quien los maneja. */
async function pintarFoto(c: HTMLCanvasElement, r: Resumen, fondo: string, color: string, nombre: (l: Lugar) => string): Promise<void> {
  const g = c.getContext('2d')!;
  const [w, h, borde] = [c.width, c.height, 84];
  await document.fonts.ready;
  const img = await foto(urlFoto(fondo, 1920)).catch(() => foto(urlFoto('escena/aurora', 1920)));
  const e = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  g.drawImage(img, (w - img.naturalWidth * e) / 2, (h - img.naturalHeight * e) / 2, img.naturalWidth * e, img.naturalHeight * e);
  g.fillStyle = 'rgb(10 10 10 / .72)';
  g.fillRect(0, 0, w, h);
  const titulos = getComputedStyle(document.documentElement).getPropertyValue('--titulos');
  const letra = (px: number, familia = titulos): void => {
    g.font = `700 ${px}px ${familia}`;
    g.fontStretch = familia === titulos ? 'condensed' : 'normal';
  };
  /** Achica hasta que entra: hay nombres de mundo larguísimos. */
  const texto = (s: string, x: number, y: number, px: number, ancho: number, familia = titulos): void => {
    let n = px;
    for (letra(n, familia); g.measureText(s).width > ancho && n > 20; letra(n, familia)) n -= 2;
    g.fillText(s, x, y);
  };
  const d = duracion(r.segundos);
  g.fillStyle = '#f2f2f0';
  texto(t('anio_titulo', { a: r.anio }), borde, 168, 76, w - borde * 2);
  g.fillStyle = color;
  texto(numero(d.n, d.decimales), borde - 8, 540, 420, w - borde * 2);
  g.fillStyle = '#f2f2f0';
  texto(t(d.unidad), borde, 640, 76, w - borde * 2);
  const [base, ancho] = [900, (w - borde * 2 + 12) / 12];
  const mayor = Math.max(...r.meses);
  r.meses.forEach((s, i) => {
    const alto = Math.max(6, (s / mayor) * 170);
    g.fillStyle = i === r.mes ? color : 'rgb(242 242 240 / .34)';
    g.fillRect(borde + i * ancho, base - alto, ancho - 12, alto);
  });
  const lugar = r.lugares.find((x) => x.tipo === 'mundo') ?? r.lugares.find((x) => nombre(x) !== x.nombre);
  const datos: [string, string][] = [
    [t('mes_fuerte'), mesLargo(r.mes)],
    ...(lugar ? [[t(lugar.tipo === 'mundo' ? 'mundo_fuerte' : 'servidor_fuerte'), nombre(lugar)] as [string, string]] : []),
    [t('racha'), t('n_dias', { n: r.racha })],
    ...(r.versiones[0] ? [[t('version_fuerte'), r.versiones[0].nombre] as [string, string]] : []),
  ];
  datos.forEach(([k, v], i) => {
    const [x, y] = [borde + (i % 2) * ((w - borde * 2) / 2), 1000 + Math.floor(i / 2) * 130];
    g.fillStyle = '#c9c9c4';
    texto(k, x, y, 30, w / 2 - borde - 24, 'Archivo, sans-serif');
    g.fillStyle = '#f2f2f0';
    texto(v.charAt(0).toUpperCase() + v.slice(1), x, y + 58, 56, w / 2 - borde - 24);
  });
  const logo = await foto(`data:image/svg+xml,${encodeURIComponent(dibujarIcono('tecla', color).replace('<svg ', '<svg width="56" height="56" '))}`);
  g.drawImage(logo, borde, 1240, 56, 56);
  g.fillStyle = '#f2f2f0';
  texto('knok.im', borde + 74, 1281, 38, 400, 'Archivo, sans-serif');
}

let leidas: Partida[] | undefined;
/** Se lee una vez por sesión; después de jugar se vuelve a leer. */
export const olvidar = (): void => void (leidas = undefined);
export async function leerHistorial(): Promise<Partida[]> {
  return (leidas ??= await pedir('ver_historial', {}));
}

export async function abrirAnio(perfiles: Tarjeta[], color: string, quieto: boolean): Promise<void> {
  const d = document.createElement('dialog');
  d.className = 'anio';
  d.setAttribute('aria-label', t('resumen_anio'));
  d.innerHTML = `<canvas class="anio-fondo"></canvas><div class="anio-sombra"></div>
    <div class="anio-alto" data-tauri-drag-region><div class="anio-pasos" role="tablist"></div><div class="anio-cuales"></div><div class="anio-pie"><button type="button" data-mover="-1" aria-label="${t('anterior')}">${ICONOS.atras}</button><button type="button" data-mover="1" aria-label="${t('siguiente')}">${ICONOS.atras}</button></div><button type="button" data-cerrar aria-label="${t('cerrar')}">${ICONOS.cerrar}</button></div>
    <section tabindex="-1" autofocus aria-live="polite"><p class="anio-espera">${t('leyendo_historial')}</p></section>`;
  uno('#app').append(d);
  const lienzo = uno<HTMLCanvasElement>('.anio-fondo', d);
  const fondo = armarTapa(lienzo, quieto);
  fondo.relieve = 0;
  const mide = new ResizeObserver(() => fondo.medir());
  mide.observe(lienzo);
  let cerrado = false;
  d.addEventListener('close', () => {
    cerrado = true;
    mide.disconnect();
    // Las pestañas tienen un tope de contextos de video: el de acá se devuelve.
    lienzo.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    d.remove();
  });
  d.addEventListener('click', (e) => (e.target as Element).closest('[data-cerrar]') && d.close());
  d.showModal();
  fondo.medir();

  let partidas: Partida[];
  try {
    partidas = await leerHistorial();
  } catch (e) {
    d.close();
    return avisar(explicar(e));
  }
  if (cerrado) return;
  const seccion = uno('section', d);
  let anio = anioDe(partidas);
  let r: Resumen | null = null;
  let lista: Hoja[] = [];
  let va = 0;
  let cuenta = 0;
  const nombre = (x: Lugar): string => nombreDe(x, perfiles);

  const contar = (): void => {
    cancelAnimationFrame(cuenta);
    const e = seccion.querySelector<HTMLElement>('[data-cuenta]');
    if (!e || quieto) return;
    const [hasta, decimales, inicio] = [Number(e.dataset['cuenta']), Number(e.dataset['decimales']), performance.now()];
    const paso = (a: number): void => {
      const k = Math.min(1, (a - inicio) / 1100);
      e.textContent = numero(hasta * (1 - (1 - k) ** 4), k < 1 ? 0 : decimales);
      if (k < 1) cuenta = requestAnimationFrame(paso);
    };
    cuenta = requestAnimationFrame(paso);
  };

  const pintar = (x = 0.5, y = 0.6): void => {
    const h = lista[va];
    todos('[data-hoja]', d).forEach((b, i) => b.setAttribute('aria-selected', String(i === va)));
    uno<HTMLButtonElement>('[data-mover="-1"]', d).disabled = va === 0;
    uno<HTMLButtonElement>('[data-mover="1"]', d).disabled = va >= lista.length - 1;
    if (!h || !r) return;
    d.dataset['hoja'] = h.id;
    seccion.innerHTML = `<div class="anio-hoja">${h.html}</div>`;
    fondo.mostrar(urlFoto(h.fondo, 1920), x, y).catch(() => fondo.mostrar(urlFoto('escena/aurora', 1920), x, y));
    contar();
    const c = seccion.querySelector<HTMLCanvasElement>('.anio-foto');
    if (c) void pintarFoto(c, r, h.fondo, color, nombre).catch((e: unknown) => avisar(explicar(e)));
  };

  const elegirAnio = (a: number): void => {
    anio = a;
    r = resumir(partidas, a, NOMBRE_LOADER);
    lista = r ? hojas(r, perfiles) : [];
    va = 0;
    const hay = anios(partidas).slice(0, 5);
    uno('.anio-cuales', d).innerHTML = hay.length > 1 ? hay.map((x) => `<button type="button" data-cual="${x}" aria-pressed="${x === anio}">${x}</button>`).join('') : '';
    uno('.anio-pasos', d).innerHTML = lista.map((_, i) => `<button type="button" role="tab" data-hoja="${i}" aria-label="${t('pantalla_n', { n: i + 1 })}"><i></i></button>`).join('');
    uno('.anio-pie', d).hidden = !r;
    if (!r) {
      d.dataset['hoja'] = 'nada';
      seccion.innerHTML = `<div class="anio-hoja"><h2>${t('anio_nada', { a })}</h2><p>${t('anio_nada_p')}</p></div>`;
      void fondo.mostrar(urlFoto('escena/valle', 1920));
    } else pintar();
  };

  const mover = (n: number, x?: number, y?: number): void => {
    const nueva = Math.max(0, Math.min(lista.length - 1, va + n));
    if (nueva === va) return;
    va = nueva;
    pintar(x ?? (n > 0 ? 1 : 0), y ?? 0.6);
  };

  d.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button')?.dataset;
    if (b?.['mover']) mover(Number(b['mover']));
    else if (b?.['hoja']) mover(Number(b['hoja']) - va);
    else if (b?.['cual']) elegirAnio(Number(b['cual']));
    else if (b && 'guardarFoto' in b) void guardar();
    // Tocar la foto avanza, como en una historia.
    else if (!b && !(e.target as Element).closest('.anio-alto, .anio-foto')) mover(1, e.clientX / innerWidth, e.clientY / innerHeight);
  });
  d.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') mover(e.key === 'ArrowRight' ? 1 : -1);
  });

  const guardar = async (): Promise<void> => {
    try {
      const archivo = await save({ defaultPath: `Minecraft ${anio}.png`, filters: [{ name: 'PNG', extensions: ['png'] }] });
      const c = seccion.querySelector<HTMLCanvasElement>('.anio-foto');
      if (!archivo || !c) return;
      await pedir('guardar_imagen', { archivo, png: c.toDataURL('image/png').split(',')[1]! });
      const b = seccion.querySelector('[data-guardar-foto]');
      if (b) b.textContent = t('imagen_guardada');
    } catch (e) {
      const b = seccion.querySelector('[data-guardar-foto]');
      if (b) b.textContent = explicar(e);
    }
  };
  elegirAnio(anio);
}

