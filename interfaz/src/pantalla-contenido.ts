import { open } from '@tauri-apps/plugin-dialog';
import { type Gustos, iconoModrinth, instalarConPlan } from './dialogo.ts';
import { FichaMod } from './ficha-mod.ts';
import { avisar, esperar, llano, uno } from './dom.ts';
import { Lista } from './lista.ts';
import { type Contenido, type Hallazgo, type Mod, type PiezaPuesta, type Tarjeta, explicar, imagen, pedir } from './nucleo.ts';
import { cifra, limpiar, t } from './textos.ts';
import { ICONOS, clases, dibujo, version } from './vista.ts';

export type Cual = 'recurso' | 'shader' | 'datos';
const TITULO = { recurso: 'recursos', shader: 'shaders', datos: 'datapacks' } as const;
const VACIO = { recurso: 'sin_texturas', shader: 'sin_shaders', datos: 'sin_datapacks' } as const;
const PUESTO = { recurso: 'textura_puesta', shader: 'shader_puesto', datos: 'shader_puesto' } as const;
type Lado = 'instalados' | 'modrinth';

/** Texturas, shaders y datapacks de un perfil: cuáles van, en qué orden y con qué calidad. */
export class PantallaContenido {
  private raiz = document.createElement('div');
  private perfil: Tarjeta | undefined;
  private clase: Cual = 'recurso';
  /** Solo para los datapacks: van adentro de un mundo. */
  mundo = '';
  private lado: Lado = 'instalados';
  private hay: Contenido = { piezas: [], falta: null };
  private hallazgos: Hallazgo[] = [];
  private total = 0;
  private texto = '';
  private reloj = 0;
  private buscando = false;
  private lista: Lista<PiezaPuesta> | Lista<Hallazgo> | undefined;
  private ficha: FichaMod | undefined;
  private readonly instalando = new Set<string>();

  constructor(private readonly caja: HTMLElement, private readonly cambio: () => Promise<void>, private readonly gustos: () => Gustos) {}

  async abrir(p: Tarjeta, clase: Cual): Promise<void> {
    [this.perfil, this.clase, this.hay] = [p, clase, { piezas: [], falta: null }];
    this.mundo = clase === 'datos' ? (p.mundos[0]?.carpeta ?? '') : '';
    this.raiz = document.createElement('div');
    this.raiz.className = 'contenido';
    this.raiz.addEventListener('click', (e) => this.tocar(e));
    this.raiz.addEventListener('input', (e) => this.escribir(e));
    this.raiz.addEventListener('change', (e) => {
      const s = e.target as HTMLSelectElement;
      if (s.matches('[data-mundo]')) {
        this.mundo = s.value;
        void this.recargar();
      }
      if (s.dataset['calidad']) void this.hacer(() => pedir('calidad_shader', { perfil: p.id, archivo: s.dataset['calidad']!, calidad: s.value || null }));
    });
    this.caja.replaceChildren(this.raiz);
    if (clase === 'datos' && !this.mundo) {
      this.raiz.innerHTML = `${this.alto()}<p class="vacio">${t('sin_mundo_datos')}</p>`;
      return;
    }
    this.ir('instalados');
    await this.recargar();
  }

  volver(): boolean {
    const habia = !!this.ficha && this.raiz.isConnected;
    if (habia) this.ficha!.volver();
    return habia;
  }

  async recargar(): Promise<void> {
    const [p, c, mundo] = [this.perfil, this.clase, this.mundo];
    if (!p || !this.raiz.isConnected) return;
    try {
      const hay = await pedir('listar_contenido', { perfil: p.id, clase: c, mundo });
      if (this.perfil !== p || this.clase !== c || this.mundo !== mundo) return;
      this.hay = hay;
      this.contar();
      this.avisoShaders();
      if (this.lado === 'instalados') this.filtrar(false);
      else (this.lista as Lista<Hallazgo>).poner(this.hallazgos, false);
    } catch (e) {
      avisar(explicar(e));
    }
  }

  private async hacer(f: () => Promise<unknown>): Promise<void> {
    try {
      await f();
    } catch (e) {
      avisar(explicar(e));
    }
    await this.recargar();
  }

  private ir(lado: Lado): void {
    const p = this.perfil!;
    [this.lado, this.texto, this.ficha] = [lado, '', undefined];
    const buscar = lado === 'instalados' ? t('filtrar') : t('buscar_modrinth', { v: p.mc });
    this.raiz.innerHTML = `${this.alto()}
      <div class="mandos"><div class="lados" role="tablist"><button role="tab" data-parte="instalados" aria-selected="${lado === 'instalados'}">${t('instalados')} <small></small></button><button role="tab" data-parte="modrinth" aria-selected="${lado === 'modrinth'}">${t('en_modrinth')}</button></div>
      <label class="campo">${ICONOS.buscar}<input type="text" data-busca autocomplete="off" spellcheck="false" placeholder="${limpiar(buscar)}" aria-label="${t('buscar')}"></label>${this.clase === 'datos' ? `<label class="calidad"><span>${t('en_mundo')}</span><select data-mundo>${p.mundos.map((m) => `<option value="${limpiar(m.carpeta)}"${m.carpeta === this.mundo ? ' selected' : ''}>${limpiar(m.nombre)}</option>`).join('')}</select></label>` : ''}<button class="plano gris" data-archivo-mio>${t('desde_archivo')}</button></div>
      <div class="aviso-shaders" hidden></div><p class="nota" role="status"></p><div class="hojas"></div>`;
    this.contar();
    this.avisoShaders();
    const hojas = uno('.hojas', this.raiz);
    if (lado === 'instalados') {
      this.lista = new Lista<PiezaPuesta>(hojas, 68, (x) => this.fila(x));
      this.filtrar();
    } else {
      this.hallazgos = [];
      this.lista = new Lista<Hallazgo>(hojas, 76, (h) => this.filaHallazgo(h), () => this.hallazgos.length < this.total && void this.buscar(this.hallazgos.length));
      void this.buscar();
    }
  }

  private alto(): string {
    const p = this.perfil!;
    return `<div class="pagina-alto"><h1>${t(TITULO[this.clase])}</h1><p>${limpiar(p.nombre)}, ${version(p)}</p>${clases(this.clase)}</div>`;
  }

  private contar(): void {
    const n = this.raiz.querySelector('[data-parte=instalados] small');
    if (n) n.textContent = this.hay.piezas.length ? String(this.hay.piezas.length) : '';
  }

  private avisoShaders(): void {
    const caja = this.raiz.querySelector<HTMLElement>('.aviso-shaders');
    if (!caja || this.clase !== 'shader') return;
    const vanilla = this.perfil!.loader === 'vanilla';
    caja.hidden = !vanilla && !this.hay.falta;
    caja.innerHTML = vanilla ? `<p>${t('shaders_vanilla')}</p>` : `<p>${t('shaders_falta', { x: this.perfil!.loader === 'forge' ? 'Oculus' : 'Iris' })}</p><button class="plano resalta" data-poner-mod>${t('instalar')}</button>`;
  }

  private nota(texto: string): void {
    uno('.nota', this.raiz).textContent = texto;
  }

  private filtrar(arriba = true): void {
    const busca = llano(this.texto);
    const v = this.hay.piezas.filter((x) => llano(`${x.nombre} ${x.archivo}`).includes(busca));
    this.nota(v.length ? (this.clase === 'recurso' && this.puestas().length > 1 ? t('orden_texturas') : this.clase === 'datos' ? t('nota_datapacks') : '') : this.texto ? t('nada_hallado') : t(VACIO[this.clase]));
    (this.lista as Lista<PiezaPuesta>).poner(v, arriba);
  }

  private puestas(): string[] {
    return this.hay.piezas.filter((x) => x.activo).map((x) => x.archivo);
  }

  private escribir(e: Event): void {
    const c = e.target as HTMLInputElement;
    if (!c.matches('[data-busca]')) return;
    this.texto = c.value;
    clearTimeout(this.reloj);
    if (this.lado === 'instalados') this.filtrar();
    else this.reloj = window.setTimeout(() => void this.buscar(), 260);
  }

  private async buscar(desde = 0): Promise<void> {
    const [p, clase, texto, raiz] = [this.perfil!, this.clase, this.texto, this.raiz];
    if (desde && this.buscando) return;
    this.buscando = true;
    if (!desde) this.nota(t('cargando'));
    const sigue = (): boolean => texto === this.texto && raiz === this.raiz && raiz.isConnected && this.lado === 'modrinth';
    try {
      const r = await pedir('buscar_mods', { perfil: p.id, clase, texto, desde });
      if (!sigue()) return;
      this.hallazgos = desde ? [...this.hallazgos, ...r.hits] : r.hits;
      this.total = r.total_hits;
      this.nota(this.hallazgos.length ? '' : t('nada_hallado'));
      (this.lista as Lista<Hallazgo>).poner(this.hallazgos, !desde);
    } catch (e) {
      if (sigue()) this.nota(explicar(e));
      this.total = this.hallazgos.length;
    } finally {
      this.buscando = false;
    }
  }

  private icono(x: PiezaPuesta): string {
    return iconoModrinth(x.origen?.icono ?? null) || (this.clase === 'recurso' ? imagen('recurso', [this.perfil!.id, x.archivo]) : '');
  }

  private fila(x: PiezaPuesta): string {
    const a = limpiar(x.archivo);
    const puestas = this.puestas();
    const i = puestas.indexOf(x.archivo);
    const mover = this.clase === 'recurso' && i >= 0 && puestas.length > 1 ? `<button class="solo" data-mover="-1" data-cual="${a}" aria-label="${limpiar(t('subir_x', { x: x.nombre }))}"${i ? '' : ' disabled'}>${ICONOS.subir}</button><button class="solo" data-mover="1" data-cual="${a}" aria-label="${limpiar(t('bajar_x', { x: x.nombre }))}"${i < puestas.length - 1 ? '' : ' disabled'}>${ICONOS.baja}</button>` : '';
    const calidad = x.calidades.length ? `<label class="calidad"><span>${t('calidad')}</span><select data-calidad="${a}"><option value="">${t('calidad_autor')}</option>${x.calidades.map((c) => `<option${c === x.calidad ? ' selected' : ''}>${limpiar(c)}</option>`).join('')}</select></label>` : '';
    return `<div class="hoja${x.activo ? '' : ' apagada'}"><button class="a-ficha" data-mirar="${limpiar(x.origen?.proyecto ?? '')}" data-cual="${a}">${dibujo(this.icono(x), x.nombre)}<span><b>${limpiar(x.nombre)}</b><small>${limpiar(x.detalle || x.origen?.numero || '')}</small></span></button>${calidad}${mover}
      <button class="solo" data-sacar="${a}" aria-label="${limpiar(t('quitar_x', { x: x.nombre }))}">${ICONOS.borrar}</button>
      <button role="switch" aria-checked="${x.activo}" data-usar="${a}" aria-label="${limpiar(t('activar_x', { x: x.nombre }))}"><i></i></button></div>`;
  }

  private filaHallazgo(h: Hallazgo): string {
    const puesto = this.hay.piezas.some((x) => x.origen?.proyecto === h.project_id);
    const va = this.instalando.has(h.project_id);
    return `<div class="hoja alta"><button class="a-ficha" data-mirar="${limpiar(h.project_id)}">${dibujo(iconoModrinth(h.icon_url), h.title)}<span><b>${limpiar(h.title)} <small>${limpiar(t('de_autor', { autor: h.author }))}</small></b><small>${limpiar(h.description)}</small></span></button><small class="cuenta">${t('descargas', { n: cifra(h.downloads) })}</small>
      <button class="plano resalta" data-bajar="${limpiar(h.project_id)}"${puesto ? ' disabled' : va ? ' aria-busy="true" disabled' : ''}>${t(puesto ? 'instalado' : va ? 'instalando' : 'instalar')}</button></div>`;
  }

  private tocar(e: Event): void {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b || !this.perfil || b.closest('.ficha')) return;
    const d = b.dataset;
    const [perfil, clase, mundo] = [this.perfil.id, this.clase, this.mundo];
    if (d['parte']) this.ir(d['parte'] as Lado);
    else if (d['mirar'] !== undefined) this.verFicha(d['mirar'], d['cual']);
    else if (d['bajar']) void this.instalar(d['bajar'], null);
    else if (d['usar']) {
      const a = d['usar'];
      const v = this.puestas();
      const puestas = v.includes(a) ? v.filter((x) => x !== a) : clase === 'shader' ? [a] : [a, ...v];
      b.setAttribute('aria-checked', String(puestas.includes(a)));
      void this.hacer(() => pedir('ordenar_contenido', { perfil, clase, mundo, puestas }));
    } else if (d['mover']) {
      const v = this.puestas();
      const i = v.indexOf(d['cual']!);
      const k = i + Number(d['mover']);
      [v[i], v[k]] = [v[k]!, v[i]!];
      void this.hacer(() => pedir('ordenar_contenido', { perfil, clase, mundo, puestas: v })).then(() => this.raiz.querySelector<HTMLElement>(`[data-mover="${d['mover']}"][data-cual="${CSS.escape(d['cual']!)}"]:not(:disabled)`)?.focus({ preventScroll: true }));
    } else if (d['sacar']) {
      const x = this.hay.piezas.find((y) => y.archivo === d['sacar']);
      void this.hacer(async () => {
        await pedir('quitar_contenido', { perfil, clase, mundo, archivo: d['sacar']! });
        avisar(t('se_quito', { x: x?.nombre ?? '' }));
      });
    } else if ('ponerMod' in d) void this.ponerMod(b);
    else if ('archivoMio' in d) void this.elegirArchivo();
  }

  private async elegirArchivo(): Promise<void> {
    const archivos = await open({ multiple: true, filters: [{ name: 'ZIP', extensions: ['zip'] }] });
    if (!archivos?.length) return;
    await this.hacer(async () => {
      const { puestos, sin_mundo } = await pedir('soltar', { perfil: this.perfil!.id, archivos, mundo: this.mundo });
      avisar(puestos ? t('se_agregaron', { n: puestos }) : t(sin_mundo ? 'datapack_sin_mundo' : 'nada_agregado'));
    });
  }

  private async ponerMod(b: HTMLButtonElement): Promise<void> {
    const decia = b.textContent ?? '';
    esperar(b, t('instalando'));
    await this.hacer(async () => {
      const n = await instalarConPlan(this.perfil!.id, [{ proyecto: this.hay.falta!, version: null }], this.gustos());
      if (n) avisar(t('puestos', { n }));
    });
    if (b.isConnected) {
      b.removeAttribute('aria-busy');
      b.disabled = false;
      b.textContent = decia;
    }
    await this.cambio();
  }

  private verFicha(proyecto: string, archivo?: string): void {
    const atras = [...this.raiz.children] as HTMLElement[];
    const volverA = document.activeElement as HTMLElement | null;
    const comoMod = (x: PiezaPuesta | undefined): Mod | undefined =>
      x && { archivo: x.archivo, activo: x.activo, tam: x.tam, ficha: { id: '', nombre: x.nombre, version: x.origen?.numero ?? '', loaders: [], mc: '', pide: [], da: [], trae: [], choca: [] }, origen: x.origen && { ...x.origen, fijo: false } };
    this.ficha = new FichaMod(this.raiz, this.perfil!.id, this.clase, {
      instalado: (pr) => comoMod(this.hay.piezas.find((x) => x.origen?.proyecto === pr)),
      instalar: (pr, v) => this.instalar(pr, v),
      cerrar: () => {
        this.ficha?.cerrar();
        this.ficha = undefined;
        for (const e of atras) e.inert = false;
        volverA?.focus({ preventScroll: true });
      },
    });
    for (const e of atras) e.inert = true;
    void this.ficha.abrir(proyecto, comoMod(this.hay.piezas.find((x) => x.archivo === archivo)));
  }

  private async instalar(proyecto: string, v: string | null): Promise<void> {
    if (this.instalando.has(proyecto)) return;
    this.instalando.add(proyecto);
    const b = this.raiz.querySelector<HTMLButtonElement>(`[data-bajar="${proyecto}"]`);
    if (b) esperar(b, t('instalando'));
    await this.hacer(async () => {
      try {
        await pedir('instalar_contenido', { perfil: this.perfil!.id, clase: this.clase, mundo: this.mundo, proyecto, version: v });
        avisar(t(PUESTO[this.clase]));
      } finally {
        this.instalando.delete(proyecto);
      }
    });
    this.ficha?.repintar();
  }
}
