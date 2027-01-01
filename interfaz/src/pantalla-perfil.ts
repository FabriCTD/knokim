import { elegir } from './dialogo.ts';
import { avisar, esperar, llano, uno } from './dom.ts';
import { type Elegido, elegirIcono, verElegido } from './elegir-icono.ts';
import { compartir } from './compartir.ts';
import { ponerMotivo } from './crasheo.ts';
import { Lista } from './lista.ts';
import { type Catalogo, type Loader, type Tarjeta, explicar, pedir } from './nucleo.ts';
import { type Estilo, encima } from './config.ts';
import { type Clave, cifra, fecha, hora, limpiar, momento, peso, t } from './textos.ts';
import { COLORES, NOMBRE_LOADER, dibujoPerfil, logoLoader, opciones, origenes, tapaDe, tenir, versionConLogo } from './vista.ts';

let catalogo: Catalogo | undefined;

/** Crear un perfil: nombre, versión y con qué mods. */
export class PantallaCrear {
  private mc = '';
  private loader: Loader = 'vanilla';
  private estables = true;
  private busca = '';
  private lista: Lista<Catalogo['versions'][number]> | undefined;
  private vuelta = 0;
  private mirando: Promise<string> = Promise.resolve('');
  private creando = false;
  private icono: Elegido = { icono: '', archivo: null };

  constructor(private readonly caja: HTMLElement, private readonly creado: (id: string) => Promise<void>) {
    caja.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button');
      const d = b?.dataset;
      if (!d) return;
      if ('icono' in d) void this.cambiarIcono();
      else if ('loader' in d) {
        this.loader = d['valor'] as Loader;
        this.marcar();
      } else if (d['mc']) {
        this.mc = d['mc'];
        this.marcar();
      } else if ('estables' in d) {
        this.estables = !this.estables;
        b!.setAttribute('aria-checked', String(this.estables));
        this.filtrar();
      }
    });
    caja.addEventListener('input', (e) => {
      if (!(e.target as Element).matches('[data-busca-version]')) return;
      this.busca = llano((e.target as HTMLInputElement).value);
      this.filtrar();
    });
    caja.addEventListener('submit', (e) => {
      e.preventDefault();
      if ((e.target as Element).matches('.crear')) void this.crear();
    });
  }

  async abrir(): Promise<void> {
    this.busca = '';
    this.caja.innerHTML = `<div class="pagina-alto"><h1>${t('nuevo_titulo')}</h1><p>${t('nuevo_texto')}</p>${origenes('cero')}</div>
      <form class="crear"><div class="columna"><div class="con-icono"><button type="button" class="poner-icono" data-icono aria-label="${t('cambiar_icono')}" data-nombre="${t('cambiar_icono')}"><img src="${limpiar(verElegido(this.icono, this.loader))}" alt=""></button><label class="grande">${t('nombre')}<input name="nombre" maxlength="60" autocomplete="off" spellcheck="false"></label></div>
      ${opciones(t('loader'), 'data-loader', this.loader, (['vanilla', 'fabric', 'neoforge', 'forge', 'quilt'] as const).map((l) => [l, `${logoLoader(l)}${l === 'vanilla' ? t('ninguno') : NOMBRE_LOADER[l]}`]))}
      <p class="nota" role="status"></p><button class="tecla" type="submit" disabled>${t('crear')}</button></div>
      <div class="columna versiones"><label class="campo"><input type="text" data-busca-version autocomplete="off" spellcheck="false" placeholder="${t('version')}" aria-label="${t('version')}"></label>
      <div class="llaves"><button type="button" role="switch" aria-checked="${this.estables}" data-estables><b>${t('solo_estables')}</b><i></i></button></div><div class="hojas"></div></div></form>`;
    uno('.ops', this.caja).style.setProperty('--c', '3');
    tenir(this.caja, '.logo-loader[src]:not([src=""])');
    this.lista = new Lista(uno('.hojas', this.caja), 46, (v) => `<button type="button" class="linea" data-mc="${limpiar(v.id)}" aria-pressed="${v.id === this.mc}"><b>${limpiar(v.id)}</b><small>${v.id === catalogo?.latest.release ? t('ultima') : v.releaseTime.slice(0, 4)}</small></button>`);
    this.nota(t('leyendo_versiones'));
    try {
      catalogo = await pedir('catalogo', {});
      this.mc ||= catalogo.latest.release;
      this.filtrar();
      this.marcar();
      uno<HTMLInputElement>('[name=nombre]', this.caja).focus({ preventScroll: true });
    } catch (e) {
      if (this.caja.querySelector('.crear')) this.nota(explicar(e));
    }
  }

  private nota(texto: string): void {
    uno('.nota', this.caja).textContent = texto;
  }

  private filtrar(): void {
    if (!catalogo) return;
    this.lista?.poner(catalogo.versions.filter((v) => (!this.estables || v.type === 'release') && v.id.includes(this.busca)));
  }

  private get nombre(): string {
    return this.loader === 'vanilla' ? `Minecraft ${this.mc}` : `${NOMBRE_LOADER[this.loader]} ${this.mc}`;
  }

  private marcar(): void {
    for (const b of this.caja.querySelectorAll<HTMLElement>('[data-mc]')) b.setAttribute('aria-pressed', String(b.dataset['mc'] === this.mc));
    this.verIcono();
    for (const b of this.caja.querySelectorAll<HTMLElement>('[data-loader]')) b.setAttribute('aria-pressed', String(b.dataset['valor'] === this.loader));
    uno<HTMLInputElement>('[name=nombre]', this.caja).placeholder = this.nombre;
    this.mirando = this.comprobar();
  }

  private verIcono(): void {
    const img = uno<HTMLImageElement>('.poner-icono img', this.caja);
    img.src = verElegido(this.icono, this.loader);
    img.classList.toggle('bloque', !this.icono.vista);
  }

  private async cambiarIcono(): Promise<void> {
    const e = await elegirIcono(this.icono.icono, this.loader);
    if (!e) return;
    this.icono = e;
    this.verIcono();
  }

  /** Avisa antes de crear, no cuando la persona ya apretó Jugar. Devuelve por qué no se puede, o nada. */
  private async comprobar(): Promise<string> {
    const boton = uno<HTMLButtonElement>('.crear .tecla', this.caja);
    const esta = ++this.vuelta;
    const seguir = (disabled: boolean): void => {
      boton.removeAttribute('aria-busy');
      boton.disabled = disabled;
      boton.textContent = t('crear');
    };
    this.nota('');
    if (this.loader === 'vanilla') {
      seguir(!this.mc);
      return '';
    }
    // Se puede apretar igual: crea apenas termina de mirar.
    boton.disabled = false;
    boton.setAttribute('aria-busy', 'true');
    boton.textContent = t('buscando_loader', { x: NOMBRE_LOADER[this.loader] });
    let mensaje = '';
    try {
      const v = await pedir('opciones_loader', { loader: this.loader, mc: this.mc });
      if (!v.length) mensaje = t('sin_loader_aca', { loader: NOMBRE_LOADER[this.loader], version: this.mc });
    } catch (e) {
      const codigo = (e as { codigo?: string }).codigo;
      mensaje = codigo === 'sin_loader' || codigo === 'no_existe' ? t('sin_loader_aca', { loader: NOMBRE_LOADER[this.loader], version: this.mc }) : explicar(e);
    }
    if (esta !== this.vuelta) return this.mirando;
    if (boton.isConnected) {
      seguir(!!mensaje);
      this.nota(mensaje);
    }
    return mensaje;
  }

  private async crear(): Promise<void> {
    if (this.creando) return;
    this.creando = true;
    try {
      if (!(await this.mirando) && this.caja.querySelector('.crear')) await this.hacer();
    } finally {
      this.creando = false;
    }
  }

  private async hacer(): Promise<void> {
    const nombre = uno<HTMLInputElement>('[name=nombre]', this.caja).value.trim() || this.nombre;
    const boton = uno<HTMLButtonElement>('.crear .tecla', this.caja);
    esperar(boton, t('creando'));
    try {
      const p = await pedir('crear_perfil', { nombre, mc: this.mc, loader: this.loader, loaderVersion: '' });
      // Un perfil sin su dibujo sirve igual: se avisa y se sigue.
      const { icono, archivo } = this.icono;
      if (icono || archivo) await pedir('icono_de_perfil', { id: p.id, icono, archivo }).catch((e: unknown) => avisar(explicar(e)));
      this.icono = { icono: '', archivo: null };
      await this.creado(p.id);
    } catch (e) {
      boton.removeAttribute('aria-busy');
      boton.disabled = false;
      boton.textContent = t('crear');
      this.nota(explicar(e));
    }
  }
}

const GB = 1024;

export class PantallaPerfil {
  private p: Tarjeta | undefined;
  private reloj = 0;

  constructor(private readonly caja: HTMLElement, private readonly cambio: (id?: string) => Promise<void>, private readonly salir: () => void, private readonly memoriaGeneral: () => number | null, private readonly estilos: { ver: (id: string) => Estilo | undefined; todos: () => Estilo; poner: (id: string, e: Estilo | undefined) => void }) {
    caja.addEventListener('click', (e) => {
      const d = (e.target as Element).closest<HTMLElement>('button')?.dataset;
      if (!d || !this.p || !caja.querySelector('.ajustes')) return;
      if ('icono' in d) void this.cambiarIcono(this.p);
      else if ('memoriaAuto' in d) {
        this.p.memoria_mb = this.p.memoria_mb === null ? 4 * GB : null;
        this.pintarMemoria();
        this.guardar();
      } else if ('carpeta' in d) void pedir('abrir_carpeta', { perfil: this.p.id }).catch((x: unknown) => avisar(explicar(x)));
      else if ('compartir' in d) void compartir(this.p);
      else if ('estiloPropio' in d) this.ponerEstilo(this.estilos.ver(this.p.id) ? undefined : this.estilos.todos());
      else if (d['estiloColor']) this.ponerEstilo({ color: d['estiloColor'] });
      else if (d['estilo']) this.ponerEstilo({ [d['estilo']]: d['valor'] });
      else if ('duplicar' in d) void this.duplicar(this.p);
      else if (d['punto']) void this.volverA(this.p, d['punto'], Number(d['fecha']));
      else if ('borrar' in d) uno('.confirmar', caja).hidden = false;
      else if ('noBorrar' in d) uno('.confirmar', caja).hidden = true;
      else if ('siBorrar' in d) void this.borrar(this.p);
    });
    caja.addEventListener('input', (e) => {
      const campo = e.target as HTMLInputElement;
      if (!this.p || !campo.closest('.ajustes')) return;
      if (campo.name === 'estilo-color') return this.ponerEstilo({ color: campo.value }, false);
      if (campo.name === 'nombre') this.p.nombre = campo.value;
      else if (campo.name === 'memoria') {
        this.p.memoria_mb = Number(campo.value) * GB;
        this.pintarMemoria();
      }
      this.guardar();
    });
    caja.addEventListener('submit', (e) => e.preventDefault());
  }

  abrir(p: Tarjeta): void {
    this.p = { ...p };
    this.caja.innerHTML = `<div class="pagina-alto"><h1>${limpiar(p.nombre)}</h1><p>${versionConLogo(p)}${p.segundos >= 3600 ? `, ${t('tiempo_jugado', { h: Math.floor(p.segundos / 3600) })}` : ''}</p></div>
      <form class="ajustes"><div class="con-icono"><button type="button" class="poner-icono" data-icono aria-label="${t('cambiar_icono')}" data-nombre="${t('cambiar_icono')}">${dibujoPerfil(p)}</button><label class="grande">${t('nombre')}<input name="nombre" maxlength="60" value="${limpiar(p.nombre)}" autocomplete="off" spellcheck="false"></label></div>
      <fieldset><legend>${t('memoria')}</legend><div class="llaves"><button type="button" role="switch" data-memoria-auto><b>${t('memoria_auto')}</b><i></i></button></div><p class="nota" data-memoria-nota hidden></p>
      <label class="volumen" data-memoria><input type="range" name="memoria" min="1" max="16" step="0.5" aria-label="${t('memoria')}"><output></output></label></fieldset>
      <fieldset data-su-estilo></fieldset>
      <fieldset hidden data-puntos><legend>${t('volver_atras')}</legend><p class="nota">${t('puntos_nota')}</p><ul></ul></fieldset>
      <div class="acciones"><button type="button" class="plano resalta" data-compartir>${t('compartir')}</button><button type="button" class="plano gris" data-carpeta>${t('abrir_carpeta')}</button><button type="button" class="plano gris" data-duplicar>${t('duplicar')}</button><button type="button" class="plano gris" data-borrar>${t('borrar')}</button></div>
      <div class="confirmar" hidden><p>${limpiar(t('borrar_perfil_p', { nombre: p.nombre, n: p.mundos.length }))}</p><div><button type="button" class="plano resalta" data-si-borrar>${t('a_papelera')}</button><button type="button" class="plano" data-no-borrar>${t('cancelar')}</button></div></div></form>`;
    this.pintarMemoria();
    this.pintarEstilo();
    void this.pintarPuntos(p.id);
  }

  private ponerEstilo(e: Partial<Estilo> | undefined, pinta = true): void {
    const { id } = this.p!;
    this.estilos.poner(id, e && { ...(this.estilos.ver(id) ?? this.estilos.todos()), ...e });
    if (pinta) this.pintarEstilo();
  }

  private pintarEstilo(): void {
    const caja = uno('[data-su-estilo]', this.caja);
    const e = this.estilos.ver(this.p!.id);
    const foco = caja.contains(document.activeElement) ? JSON.stringify({ ...(document.activeElement as HTMLElement).dataset }) : '';
    const propio = e && !COLORES.includes(e.color);
    const ops = (cual: 'tema' | 'tono', titulo: Clave, lista: [string, Clave][]): string => opciones(t(titulo), `data-estilo="${cual}"`, e![cual], lista.map(([v, n]) => [v, t(n)]));
    caja.innerHTML = `<legend>${t('estilo_perfil')}</legend><div class="llaves"><button type="button" role="switch" data-estilo-propio aria-checked="${!!e}"><b>${t('estilo_propio')}</b><i></i></button></div>${
      e ? `<div class="colores">${COLORES.map((h) => `<button type="button" data-estilo-color="${h}" style="--h:${h}" aria-label="${t('color_n', { c: h })}" aria-pressed="${e.color === h}"></button>`).join('')}<label class="otro" ${propio ? 'data-puesto ' : ''}style="--h:${propio ? e.color : 'var(--alto)'}; color:${propio ? encima(e.color) : 'inherit'}">${t('otro')}<input type="color" name="estilo-color" value="${e.color}"></label></div>
        ${ops('tema', 'tema', [['oscuro', 'tema_oscuro'], ['claro', 'tema_claro'], ['oled', 'tema_oled'], ['sistema', 'tema_sistema']])}
        ${e.tema === 'claro' || e.tema === 'oled' ? '' : ops('tono', 'tono', [['tinte', 'tono_tinte'], ['negro', 'tono_negro'], ['grafito', 'tono_grafito']])}` : ''
    }`;
    if (foco) [...caja.querySelectorAll<HTMLElement>('button')].find((b) => JSON.stringify({ ...b.dataset }) === foco)?.focus({ preventScroll: true });
  }

  private async cambiarIcono(p: Tarjeta): Promise<void> {
    const e = await elegirIcono(p.icono, p.loader, tapaDe(p, 160));
    if (!e) return;
    try {
      p.icono = await pedir('icono_de_perfil', { id: p.id, icono: e.icono, archivo: e.archivo });
      uno('.poner-icono', this.caja).innerHTML = dibujoPerfil(p);
      await this.cambio();
    } catch (x) {
      avisar(explicar(x));
    }
  }

  private async pintarPuntos(id: string): Promise<void> {
    const puntos = await pedir('listar_puntos', { perfil: id }).catch(() => []);
    const caja = this.caja.querySelector<HTMLElement>('[data-puntos]');
    if (!caja || this.p?.id !== id) return;
    caja.hidden = !puntos.length;
    let dia = '';
    uno('ul', caja).innerHTML = puntos
      .map((x) => {
        const este = fecha(x.fecha);
        const alto = este === dia ? '' : `<li class="dia">${este}</li>`;
        dia = este;
        return `${alto}<li><span><b>${ponerMotivo(x)}</b><small>${hora(x.fecha)}, ${t(x.mods === 1 ? 'un_mod' : 'n_mods', { n: x.mods })}</small></span><button type="button" class="plano gris" data-punto="${limpiar(x.id)}" data-fecha="${x.fecha}">${t('volver_aca')}</button></li>`;
      })
      .join('');
  }

  private async volverA(p: Tarjeta, id: string, cuando: number): Promise<void> {
    try {
      const c = await pedir('mirar_punto', { perfil: p.id, id });
      const nombres = (l: string[]): string => (l.length > 6 ? `${l.slice(0, 6).join(', ')} ${t('y_mas', { n: l.length - 6 })}` : l.join(', '));
      const cambia = [c.vuelven.length && t('vuelven', { x: nombres(c.vuelven) }), c.se_van.length && t('se_van', { x: nombres(c.se_van) }), c.config && t('vuelve_config')].filter(Boolean);
      if (!cambia.length) return avisar(t('ya_estaba_asi'));
      if (!(await elegir(t('volver_al', { x: momento(cuando) }), `${cambia.join(' ')} ${t('volver_nota')}`, [['si', t('volver_aca')]]))) return;
      await pedir('volver_a_punto', { perfil: p.id, id });
      avisar(t('volvio'));
      await this.cambio();
    } catch (e) {
      avisar(explicar(e));
    }
    await this.pintarPuntos(p.id);
  }

  private pintarMemoria(): void {
    const m = this.p!.memoria_mb;
    uno('[data-memoria-auto]', this.caja).setAttribute('aria-checked', String(m === null));
    const fila = uno('[data-memoria]', this.caja);
    fila.hidden = m === null;
    const nota = uno('[data-memoria-nota]', this.caja);
    nota.hidden = m !== null;
    if (m === null) return void this.contarMemoria(nota, this.p!.id);
    uno<HTMLInputElement>('input', fila).value = String(m / GB);
    uno('output', fila).textContent = t('mb_n', { n: m / GB });
  }

  private async contarMemoria(nota: HTMLElement, perfil: string): Promise<void> {
    const general = this.memoriaGeneral();
    if (general) return void (nota.textContent = t('memoria_general', { gb: cifra(general) }));
    const m = await pedir('memoria_de', { perfil }).catch(() => undefined);
    if (!m) return void (nota.hidden = true);
    const gb = (mb: number): string => cifra(mb / GB);
    const { mods, mods_mb, texturas_mb, sumada_mb } = m.carga;
    nota.textContent = [
      t('memoria_toca', { gb: gb(m.mb), total: Math.round(m.total_mb / GB) }),
      mods ? t(mods === 1 ? 'memoria_mod' : 'memoria_mods', { mods, peso: peso(mods_mb * 1048576 || 1024) }) : '',
      texturas_mb >= 20 ? t('memoria_texturas') : '',
      sumada_mb ? t('memoria_sumada', { gb: gb(sumada_mb) }) : '',
      m.mb < m.ideal_mb ? t('memoria_ocupada', { gb: gb(m.ideal_mb) }) : '',
    ].filter(Boolean).join(' ');
  }

  private guardar(): void {
    const p = this.p!;
    clearTimeout(this.reloj);
    this.reloj = window.setTimeout(() => {
      if (!p.nombre.trim()) return;
      pedir('editar_perfil', { id: p.id, nombre: p.nombre, memoriaMb: p.memoria_mb, javaExtra: p.java_extra }).then(() => this.cambio(), (e: unknown) => avisar(explicar(e)));
    }, 350);
  }

  private async duplicar(p: Tarjeta): Promise<void> {
    try {
      const nuevo = await pedir('duplicar_perfil', { id: p.id, nombre: t('copia_de', { nombre: p.nombre }).slice(0, 60) });
      await this.cambio(nuevo.id);
      this.salir();
    } catch (e) {
      avisar(explicar(e));
    }
  }

  private async borrar(p: Tarjeta): Promise<void> {
    clearTimeout(this.reloj);
    try {
      await pedir('borrar_perfil', { id: p.id });
      await this.cambio();
      this.salir();
    } catch (e) {
      avisar(explicar(e));
    }
  }
}
