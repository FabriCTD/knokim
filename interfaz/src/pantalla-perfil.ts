import { avisar, llano, uno } from './dom.ts';
import { ponerMotivo } from './crasheo.ts';
import { Lista } from './lista.ts';
import { type Catalogo, type Loader, type Tarjeta, explicar, pedir } from './nucleo.ts';
import { cifra, limpiar, momento, peso, t } from './textos.ts';
import { NOMBRE_LOADER, opciones, origenes, version } from './vista.ts';

let catalogo: Catalogo | undefined;

/** Crear un perfil: nombre, versión y con qué mods. */
export class PantallaCrear {
  private mc = '';
  private loader: Loader = 'vanilla';
  private estables = true;
  private busca = '';
  private lista: Lista<Catalogo['versions'][number]> | undefined;
  private vuelta = 0;

  constructor(private readonly caja: HTMLElement, private readonly creado: (id: string) => Promise<void>) {
    caja.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button');
      const d = b?.dataset;
      if (!d) return;
      if ('loader' in d) {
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
      <form class="crear"><div class="columna"><label class="grande">${t('nombre')}<input name="nombre" maxlength="60" autocomplete="off" spellcheck="false"></label>
      ${opciones(t('loader'), 'data-loader', this.loader, [['vanilla', t('ninguno')], ['fabric', 'Fabric'], ['neoforge', 'NeoForge'], ['forge', 'Forge'], ['quilt', 'Quilt']])}
      <p class="nota" role="status"></p><button class="tecla" type="submit" disabled>${t('crear')}</button></div>
      <div class="columna versiones"><label class="campo"><input type="text" data-busca-version autocomplete="off" spellcheck="false" placeholder="${t('version')}" aria-label="${t('version')}"></label>
      <div class="llaves"><button type="button" role="switch" aria-checked="${this.estables}" data-estables><b>${t('solo_estables')}</b><i></i></button></div><div class="hojas"></div></div></form>`;
    uno('.ops', this.caja).style.setProperty('--c', '3');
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
    for (const b of this.caja.querySelectorAll<HTMLElement>('[data-loader]')) b.setAttribute('aria-pressed', String(b.dataset['valor'] === this.loader));
    uno<HTMLInputElement>('[name=nombre]', this.caja).placeholder = this.nombre;
    void this.comprobar();
  }

  /** Avisa antes de crear, no cuando la persona ya apretó Jugar. */
  private async comprobar(): Promise<void> {
    const boton = uno<HTMLButtonElement>('.crear .tecla', this.caja);
    const esta = ++this.vuelta;
    if (this.loader === 'vanilla') {
      boton.disabled = !this.mc;
      this.nota('');
      return;
    }
    boton.disabled = true;
    let mensaje = '';
    try {
      const v = await pedir('opciones_loader', { loader: this.loader, mc: this.mc });
      if (!v.length) mensaje = t('sin_loader_aca', { loader: NOMBRE_LOADER[this.loader], version: this.mc });
    } catch (e) {
      const codigo = (e as { codigo?: string }).codigo;
      mensaje = codigo === 'sin_loader' || codigo === 'no_existe' ? t('sin_loader_aca', { loader: NOMBRE_LOADER[this.loader], version: this.mc }) : explicar(e);
    }
    if (esta !== this.vuelta || !boton.isConnected) return;
    boton.disabled = !!mensaje;
    this.nota(mensaje);
  }

  private async crear(): Promise<void> {
    const nombre = uno<HTMLInputElement>('[name=nombre]', this.caja).value.trim() || this.nombre;
    try {
      const p = await pedir('crear_perfil', { nombre, mc: this.mc, loader: this.loader, loaderVersion: '' });
      await this.creado(p.id);
    } catch (e) {
      this.nota(explicar(e));
    }
  }
}

const GB = 1024;

export class PantallaPerfil {
  private p: Tarjeta | undefined;
  private reloj = 0;

  constructor(private readonly caja: HTMLElement, private readonly cambio: (id?: string) => Promise<void>, private readonly salir: () => void, private readonly memoriaGeneral: () => number | null) {
    caja.addEventListener('click', (e) => {
      const d = (e.target as Element).closest<HTMLElement>('button')?.dataset;
      if (!d || !this.p || !caja.querySelector('.ajustes')) return;
      if ('memoriaAuto' in d) {
        this.p.memoria_mb = this.p.memoria_mb === null ? 4 * GB : null;
        this.pintarMemoria();
        this.guardar();
      } else if ('carpeta' in d) void pedir('abrir_carpeta', { perfil: this.p.id }).catch((x: unknown) => avisar(explicar(x)));
      else if ('duplicar' in d) void this.duplicar(this.p);
      else if (d['punto']) void this.volverA(this.p, d['punto']);
      else if ('borrar' in d) uno('.confirmar', caja).hidden = false;
      else if ('noBorrar' in d) uno('.confirmar', caja).hidden = true;
      else if ('siBorrar' in d) void this.borrar(this.p);
    });
    caja.addEventListener('input', (e) => {
      const campo = e.target as HTMLInputElement;
      if (!this.p || !campo.closest('.ajustes')) return;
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
    this.caja.innerHTML = `<div class="pagina-alto"><h1>${limpiar(p.nombre)}</h1><p>${version(p)}${p.segundos >= 3600 ? `, ${t('tiempo_jugado', { h: Math.floor(p.segundos / 3600) })}` : ''}</p></div>
      <form class="ajustes"><label class="grande">${t('nombre')}<input name="nombre" maxlength="60" value="${limpiar(p.nombre)}" autocomplete="off" spellcheck="false"></label>
      <fieldset><legend>${t('memoria')}</legend><div class="llaves"><button type="button" role="switch" data-memoria-auto><b>${t('memoria_auto')}</b><i></i></button></div><p class="nota" data-memoria-nota hidden></p>
      <label class="volumen" data-memoria><input type="range" name="memoria" min="1" max="16" step="0.5" aria-label="${t('memoria')}"><output></output></label></fieldset>
      <fieldset hidden data-puntos><legend>${t('volver_atras')}</legend><p class="nota">${t('puntos_nota')}</p><ul></ul></fieldset>
      <div class="acciones"><button type="button" class="plano gris" data-carpeta>${t('abrir_carpeta')}</button><button type="button" class="plano gris" data-duplicar>${t('duplicar')}</button><button type="button" class="plano gris" data-borrar>${t('borrar')}</button></div>
      <div class="confirmar" hidden><p>${limpiar(t('borrar_perfil_p', { nombre: p.nombre, n: p.mundos.length }))}</p><div><button type="button" class="plano resalta" data-si-borrar>${t('a_papelera')}</button><button type="button" class="plano" data-no-borrar>${t('cancelar')}</button></div></div></form>`;
    this.pintarMemoria();
    void this.pintarPuntos(p.id);
  }

  private async pintarPuntos(id: string): Promise<void> {
    const puntos = await pedir('listar_puntos', { perfil: id }).catch(() => []);
    const caja = this.caja.querySelector<HTMLElement>('[data-puntos]');
    if (!caja || this.p?.id !== id) return;
    caja.hidden = !puntos.length;
    uno('ul', caja).innerHTML = puntos
      .map((x) => `<li><span><b>${ponerMotivo(x)}</b><small>${momento(x.fecha)}, ${t(x.mods === 1 ? 'un_mod' : 'n_mods', { n: x.mods })}</small></span><button type="button" class="plano gris" data-punto="${limpiar(x.id)}">${t('volver_aca')}</button></li>`)
      .join('');
  }

  private async volverA(p: Tarjeta, id: string): Promise<void> {
    try {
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
