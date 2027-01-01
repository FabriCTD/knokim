import { avisar, uno } from './dom.ts';
import { iconoModrinth } from './dialogo.ts';
import { type Clase, type Completo, type Loader, type Mod, type VersionMod, explicar, imagen, pedir } from './nucleo.ts';
import { cifra, fecha, limpiar, peso, t } from './textos.ts';
import { ICONOS, NOMBRE_LOADER, dibujo } from './vista.ts';

type Pestana = 'descripcion' | 'fotos' | 'versiones' | 'dependencias';

export interface AccionesFicha {
  instalado: (proyecto: string) => Mod | undefined;
  instalar: (proyecto: string, version: string | null) => Promise<void>;
  cerrar: () => void;
}

const cuando = (iso: string): string => (iso ? fecha(Date.parse(iso) / 1000) : '');

/** El texto lo escribe cualquiera: se limpia, sin estilos propios ni nada que se ejecute. */
async function seguro(md: string): Promise<string> {
  const [{ marked }, { default: purificar }] = await Promise.all([import('marked'), import('dompurify')]);
  const html = await marked.parse(md, { gfm: true, breaks: false });
  // Un documento aparte: acá adentro las imágenes todavía no se piden.
  const caja = new DOMParser().parseFromString(purificar.sanitize(html, { FORBID_TAGS: ['style', 'form', 'input', 'button', 'video', 'audio', 'iframe', 'svg', 'math'], FORBID_ATTR: ['style', 'class', 'id', 'name', 'srcset'] }), 'text/html').body;
  for (const i of caja.querySelectorAll('img')) {
    // Solo Modrinth: una imagen de otro sitio le contaría a ese sitio quién la está mirando.
    if (iconoModrinth(i.src)) i.loading = 'lazy';
    else i.replaceWith(i.alt);
  }
  for (const a of caja.querySelectorAll('a')) {
    if (!/^https:\/\//.test(a.getAttribute('href') ?? '')) a.removeAttribute('href');
    if (!a.textContent?.trim() && !a.querySelector('img')) a.remove();
  }
  return caja.innerHTML;
}

export class FichaMod {
  private readonly caja = document.createElement('div');
  private datos: Completo | undefined;
  private local: Mod | undefined;
  private pestana: Pestana = 'descripcion';
  private texto = '';
  private abierta = '';
  private readonly atras: string[] = [];

  constructor(
    donde: HTMLElement,
    private readonly perfil: string,
    private readonly clase: Clase,
    private readonly hace: AccionesFicha,
  ) {
    this.caja.className = 'ficha';
    donde.append(this.caja);
    this.caja.addEventListener('click', (e) => this.tocar(e));
  }

  /** De Modrinth, o solo lo que dice el archivo cuando no está ahí. */
  async abrir(proyecto: string, local?: Mod): Promise<void> {
    this.local = local;
    this.datos = undefined;
    this.pestana = 'descripcion';
    this.abierta = proyecto || (local?.archivo ?? '');
    const esta = this.abierta;
    this.pintar(proyecto ? t('cargando') : '');
    uno('[data-volver-mods]', this.caja).focus({ preventScroll: true });
    if (!proyecto) return;
    try {
      const datos = await pedir('ver_mod', { perfil: this.perfil, clase: this.clase, proyecto });
      const texto = await seguro(datos.proyecto.body);
      if (this.abierta !== esta || !this.caja.isConnected) return;
      this.datos = datos;
      this.texto = texto;
      this.pintar();
    } catch (e) {
      if (this.abierta === esta) this.pintar(explicar(e));
    }
  }

  cerrar(): void {
    this.caja.remove();
  }

  repintar(): void {
    if (this.datos) this.pintar();
  }

  private pintar(nota = ''): void {
    const d = this.datos;
    const m = (d && this.hace.instalado(d.proyecto.id)) ?? this.local;
    const nombre = d?.proyecto.title ?? m?.ficha.nombre ?? '';
    const icono = d ? iconoModrinth(d.proyecto.icon_url) : m && (this.clase === 'mod' || this.clase === 'recurso') ? imagen(this.clase === 'mod' ? 'mod' : 'recurso', [this.perfil, m.archivo]) : '';
    const alto = this.caja.querySelector('.ficha-cuerpo')?.scrollTop ?? 0;
    const nueva = d?.versiones.find((v) => v.version_type === 'release') ?? d?.versiones[0];
    const fijo = m?.origen?.fijo ?? false;
    const accion = !d ? '' : this.clase === 'servidor' ? `<button class="tecla" data-poner="">${t('agregar')}</button>` : !nueva ? `<p class="nota">${t('sin_version_perfil')}</p>` : !m ? `<button class="tecla" data-poner="">${t('instalar')}</button>` : m.origen?.version !== nueva.id && !fijo ? `<button class="tecla" data-poner="${limpiar(nueva.id)}">${t('actualizar')}</button>` : '';
    this.caja.innerHTML = `<button class="plano ficha-volver" data-volver-mods>${ICONOS.atras}<span>${t('atras')}</span></button>
      <div class="ficha-alto">${nombre ? dibujo(icono, nombre) : ''}<div><h1>${limpiar(nombre)}</h1>${d ? `<p>${limpiar(d.proyecto.description)}</p>` : ''}</div>${accion}</div>
      ${d ? this.linea(d, m) : ''}
      ${d ? this.pestanas(d) : ''}
      <div class="ficha-cuerpo" tabindex="-1">${nota ? `<p class="nota" role="status">${limpiar(nota)}</p>` : d ? this[this.pestana](d, m) : m ? this.suelto(m) : ''}</div>`;
    uno('.ficha-cuerpo', this.caja).scrollTop = alto;
  }

  private linea(d: Completo, m: Mod | undefined): string {
    const p = d.proyecto;
    const enlace = (url: string | null, clave: 'codigo' | 'problemas' | 'wiki' | 'discord'): string => (url?.startsWith('https://') ? `<a href="${limpiar(url)}">${t(clave)}</a>` : '');
    const datos = [
      d.autores.length ? t('de_autor', { autor: d.autores.join(', ') }) : '',
      t('descargas', { n: cifra(p.downloads) }),
      p.updated ? t('actualizado_x', { x: cuando(p.updated) }) : '',
      p.license ? t('licencia_x', { x: (p.license.name || p.license.id).replace(/^LicenseRef-/, '').replaceAll('-', ' ') }) : '',
    ].filter(Boolean);
    return `<div class="ficha-datos">${datos.map((x) => `<span>${limpiar(x)}</span>`).join('')}<a href="https://modrinth.com/project/${encodeURIComponent(p.slug)}" data-afuera>Modrinth</a>${enlace(p.source_url, 'codigo')}${enlace(p.issues_url, 'problemas')}${enlace(p.wiki_url, 'wiki')}${enlace(p.discord_url, 'discord')}</div>
      ${m ? `<div class="ficha-puesto"><span>${limpiar(t('tenes_x', { x: m.origen?.numero || m.ficha.version }))}</span>${m.origen && this.clase === 'mod' ? `<button role="switch" aria-checked="${m.origen.fijo}" data-fijar><span>${t('no_actualizar')}</span><i></i></button>` : ''}</div>` : ''}`;
  }

  private pestanas(d: Completo): string {
    const hay: [Pestana, number][] = [['descripcion', -1], ['fotos', d.proyecto.gallery.length], ['versiones', this.clase === 'servidor' ? 0 : d.versiones.length], ['dependencias', this.clase === 'mod' ? d.dependencias.length : 0]];
    return `<div class="lados" role="tablist">${hay.filter(([, n]) => n).map(([p, n]) => `<button role="tab" data-pestana="${p}" aria-selected="${p === this.pestana}">${t(`ficha_${p}`)} ${n > 0 ? `<small>${n}</small>` : ''}</button>`).join('')}</div>`;
  }

  private descripcion(): string {
    return `<article class="prosa">${this.texto}</article>`;
  }

  private fotos(d: Completo): string {
    return `<div class="galeria">${[...d.proyecto.gallery].sort((a, b) => Number(b.featured) - Number(a.featured)).filter((f) => iconoModrinth(f.url)).map((f) => `<figure><img src="${limpiar(f.url)}" alt="${limpiar(f.title ?? '')}" loading="lazy">${f.title ? `<figcaption>${limpiar(f.title)}</figcaption>` : ''}</figure>`).join('')}</div>`;
  }

  private versiones(d: Completo, m: Mod | undefined): string {
    const tipo = (v: VersionMod): string => (v.version_type === 'release' ? '' : `<em>${t(v.version_type === 'beta' ? 'version_beta' : 'version_alfa')}</em>`);
    return `<ul class="ficha-lista">${d.versiones
      .map((v) => {
        const es = m?.origen?.version === v.id;
        return `<li><span><b>${limpiar(v.version_number)} ${tipo(v)}</b><small>${this.clase === 'paquete' ? `${limpiar(v.loaders.map((l) => NOMBRE_LOADER[l as Loader] ?? '').filter(Boolean).join(', '))} ${limpiar(v.game_versions.join(', '))}, ` : ''}${cuando(v.date_published)}, ${peso(v.files.find((f) => f.primary)?.size ?? v.files[0]?.size ?? 0)}</small></span>${v.changelog?.trim() ? `<button class="plano" data-cambios="${limpiar(v.id)}" aria-expanded="false">${t('que_cambio')}</button>` : ''}<button class="plano gris" data-poner="${limpiar(v.id)}"${es ? ' disabled' : ''}>${t(es ? 'instalado' : m ? 'usar_esta' : 'instalar')}</button></li>`;
      })
      .join('')}</ul>`;
  }

  private dependencias(d: Completo): string {
    const parte = (tipo: string, clave: 'dep_necesita' | 'dep_opcional' | 'dep_choca' | 'dep_incluye'): string => {
      const l = d.dependencias.filter((x) => x.tipo === tipo);
      return l.length ? `<h3>${t(clave)}</h3><ul class="ficha-lista">${l.map((x) => `<li><button class="a-ficha" data-otro="${limpiar(x.proyecto)}">${dibujo(iconoModrinth(x.icono), x.nombre)}<span><b>${limpiar(x.nombre)}</b><small>${limpiar(x.texto)}</small></span></button>${this.hace.instalado(x.proyecto) ? `<small>${t('instalado')}</small>` : ''}</li>`).join('')}</ul>` : '';
    };
    return parte('required', 'dep_necesita') + parte('optional', 'dep_opcional') + parte('incompatible', 'dep_choca') + parte('embedded', 'dep_incluye');
  }

  private suelto(m: Mod): string {
    return `<p class="nota">${t('no_esta_modrinth')}</p><dl class="ficha-suelto">${([
      [t('version'), m.ficha.version],
      [t('archivo'), m.archivo],
      [t('tamano_archivo'), peso(m.tam)],
      [t('dep_necesita'), m.ficha.pide.map((p) => `${p.id} ${p.version === '*' ? '' : p.version}`.trim()).join(', ')],
    ] as const).filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${limpiar(v)}</dd>`).join('')}</dl>`;
  }

  private tocar(e: Event): void {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a');
    if (a) {
      e.preventDefault();
      const otro = 'afuera' in a.dataset ? undefined : this.clase === 'mod' ? /^https:\/\/modrinth\.com\/mod\/([\w-]+)\/?$/.exec(a.href)?.[1] : undefined;
      if (otro) this.seguir(otro);
      else if (a.href) void pedir('abrir_enlace', { url: a.href }).catch((x: unknown) => avisar(explicar(x)));
      return;
    }
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    const d = b.dataset;
    if ('volverMods' in d) this.volver();
    else if (d['otro']) this.seguir(d['otro']);
    else if (d['pestana']) {
      this.pestana = d['pestana'] as Pestana;
      this.pintar();
      uno('.ficha-cuerpo', this.caja).scrollTop = 0;
      uno(`[data-pestana="${this.pestana}"]`, this.caja).focus({ preventScroll: true });
    } else if ('fijar' in d) void this.fijar();
    else if (d['cambios']) void this.cambios(d['cambios'], b);
    else if (d['poner'] !== undefined && this.datos) {
      b.disabled = true;
      b.textContent = t('mirando');
      void this.hace.instalar(this.datos.proyecto.id, d['poner'] || null).finally(() => this.repintar());
    }
  }

  private seguir(otro: string): void {
    if (this.datos) this.atras.push(this.datos.proyecto.id);
    void this.abrir(otro);
  }

  /** Un paso para atrás: al mod anterior si se llegó desde otro, o a la lista. */
  volver(): void {
    const antes = this.atras.pop();
    if (antes) void this.abrir(antes);
    else this.hace.cerrar();
  }

  private async fijar(): Promise<void> {
    const m = this.datos && this.hace.instalado(this.datos.proyecto.id);
    if (!m?.origen) return;
    try {
      await pedir('fijar_mod', { perfil: this.perfil, archivo: m.archivo, fijo: !m.origen.fijo });
      m.origen.fijo = !m.origen.fijo;
      this.repintar();
      uno('[data-fijar]', this.caja).focus({ preventScroll: true });
    } catch (e) {
      avisar(explicar(e));
    }
  }

  private async cambios(id: string, b: HTMLElement): Promise<void> {
    const li = b.closest('li')!;
    const abierto = li.nextElementSibling?.classList.contains('cambios') ? li.nextElementSibling : undefined;
    b.setAttribute('aria-expanded', String(!abierto));
    if (abierto) return abierto.remove();
    const c = document.createElement('li');
    c.className = 'cambios prosa';
    c.innerHTML = await seguro(this.datos?.versiones.find((v) => v.id === id)?.changelog ?? '');
    li.after(c);
  }
}
