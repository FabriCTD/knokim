import { type Gustos, elegir, iconoModrinth, instalarConPlan, queLeFalta, quienLoUsa } from './dialogo.ts';
import { FichaMod } from './ficha-mod.ts';
import { avisar, esperar, llano, todos, uno } from './dom.ts';
import { Lista } from './lista.ts';
import { type Hallazgo, type Mod, type Novedad, type Tarjeta, explicar, imagen, pedir } from './nucleo.ts';
import { cifra, limpiar, t } from './textos.ts';
import { ICONOS, clases, dibujo, version } from './vista.ts';

type Lado = 'instalados' | 'modrinth';

export class PantallaMods {
  private perfil: Tarjeta | undefined;
  private lado: Lado = 'instalados';
  private mods: Mod[] = [];
  private hallazgos: Hallazgo[] = [];
  private total = 0;
  private buscando = false;
  private texto = '';
  private reloj = 0;
  private lista: Lista<Mod> | Lista<Hallazgo> | undefined;
  private ficha: FichaMod | undefined;
  private falta: (m: Mod) => string | undefined = () => undefined;
  private readonly instalando = new Set<string>();

  constructor(
    private readonly caja: HTMLElement,
    private readonly novedades: (perfil: string) => Novedad[] | undefined,
    private readonly cambio: () => Promise<void>,
    private readonly gustos: () => Gustos,
  ) {
    caja.addEventListener('input', (e) => {
      const campo = e.target as HTMLInputElement;
      if (!campo.matches('[data-filtro]')) return;
      this.texto = campo.value;
      clearTimeout(this.reloj);
      this.reloj = window.setTimeout(() => (this.lado === 'instalados' ? this.filtrar() : void this.buscar()), this.lado === 'instalados' ? 0 : 260);
    });
    caja.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button');
      if (!b || !this.perfil) return;
      const d = b.dataset;
      if (d['ficha'] !== undefined) this.verFicha(d['ficha'], d['archivo']);
      else if (d['lado']) this.ir(d['lado'] as Lado);
      else if (d['activar']) void this.alternar(d['activar'], b);
      else if (d['quitar']) void this.quitar(d['quitar']);
      else if (d['arreglar']) void this.instalar(d['arreglar'], d['version'] ?? null);
      else if (d['instalar']) void this.instalar(d['instalar'], null);
      else if (d['subirMod']) void this.instalar(d['subirMod'], d['version'] ?? null);
    });
  }

  /** Con `archivo`, entra directo a la ficha de ese mod si vino de Modrinth. */
  async abrir(p: Tarjeta, lado: Lado = 'instalados', archivo?: string): Promise<void> {
    this.perfil = p;
    this.mods = [];
    this.lado = p.loader === 'vanilla' ? 'instalados' : lado;
    this.ir(this.lado);
    await this.recargar();
    const proyecto = archivo && this.perfil === p && this.mods.find((m) => m.archivo === archivo)?.origen?.proyecto;
    if (proyecto) this.verFicha(proyecto, archivo);
  }

  private verFicha(proyecto: string, archivo?: string): void {
    const atras = [...this.caja.children] as HTMLElement[];
    const volverA = document.activeElement as HTMLElement | null;
    this.ficha = new FichaMod(this.caja, this.perfil!.id, 'mod', {
      instalado: (pr) => this.mods.find((m) => m.origen?.proyecto === pr),
      instalar: (pr, v) => this.instalar(pr, v),
      cerrar: () => {
        this.ficha?.cerrar();
        this.ficha = undefined;
        for (const e of atras) e.inert = false;
        volverA?.focus({ preventScroll: true });
      },
    });
    for (const e of atras) e.inert = true;
    void this.ficha.abrir(proyecto, this.mods.find((m) => m.archivo === archivo));
  }

  /** Devuelve si había una ficha para cerrar. */
  volver(): boolean {
    const habia = !!this.caja.querySelector('.ficha') && !!this.ficha;
    if (habia) this.ficha!.volver();
    return habia;
  }

  async recargar(): Promise<void> {
    const p = this.perfil;
    if (!p) return;
    try {
      const mods = await pedir('listar_mods', { perfil: p.id });
      if (this.perfil !== p) return;
      this.mods = mods;
      this.falta = queLeFalta(mods);
      this.contar();
      if (this.lado === 'instalados') this.filtrar(false);
      else this.lista && (this.lista as Lista<Hallazgo>).poner(this.hallazgos, false);
    } catch (e) {
      avisar(explicar(e));
    }
  }

  private contar(): void {
    const n = this.caja.querySelector('[data-lado=instalados] small');
    if (n) n.textContent = this.mods.length ? String(this.mods.length) : '';
  }

  private ir(lado: Lado): void {
    const p = this.perfil!;
    this.lado = lado;
    this.ficha = undefined;
    this.texto = '';
    const vanilla = p.loader === 'vanilla';
    this.caja.innerHTML = `<div class="pagina-alto"><h1>${t('mods')}</h1><p>${limpiar(p.nombre)}, ${version(p)}</p>${clases('mod')}</div>
      ${vanilla ? `<p class="vacio">${t('vanilla_sin_mods')}</p>` : `<div class="mandos"><div class="lados" role="tablist"><button role="tab" data-lado="instalados" aria-selected="${lado === 'instalados'}">${t('instalados')} <small></small></button><button role="tab" data-lado="modrinth" aria-selected="${lado === 'modrinth'}">${t('en_modrinth')}</button></div>
      <label class="campo">${ICONOS.buscar}<input type="text" data-filtro autocomplete="off" spellcheck="false" placeholder="${lado === 'instalados' ? t('filtrar_mods') : t('buscar_modrinth', { v: version(p) })}" aria-label="${t('buscar')}"></label></div>
      <p class="nota" role="status"></p><div class="hojas"></div>`}`;
    this.lista = undefined;
    if (vanilla) return;
    this.contar();
    const hojas = uno('.hojas', this.caja);
    if (lado === 'instalados') {
      this.lista = new Lista<Mod>(hojas, 64, (m) => this.filaMod(m));
      this.filtrar();
    } else {
      this.lista = new Lista<Hallazgo>(hojas, 76, (h) => this.filaHallazgo(h), () => this.hallazgos.length < this.total && void this.buscar(this.hallazgos.length));
      void this.buscar();
    }
  }

  private nota(texto: string): void {
    uno('.nota', this.caja).textContent = texto;
  }

  private filtrar(arriba = true): void {
    const busca = llano(this.texto);
    const v = this.mods.filter((m) => llano(`${m.ficha.nombre} ${m.archivo}`).includes(busca));
    this.nota(v.length ? '' : this.texto ? t('nada_hallado') : t('sin_mods'));
    (this.lista as Lista<Mod>).poner(v, arriba);
  }

  private async buscar(desde = 0): Promise<void> {
    const p = this.perfil!;
    if (desde && this.buscando) return;
    const texto = this.texto;
    this.buscando = true;
    if (!desde) this.nota(t('cargando'));
    try {
      const r = await pedir('buscar_mods', { perfil: p.id, clase: 'mod', texto, desde });
      if (texto !== this.texto || this.lado !== 'modrinth' || this.perfil !== p) return;
      this.hallazgos = desde ? [...this.hallazgos, ...r.hits] : r.hits;
      this.total = r.total_hits;
      this.nota(this.hallazgos.length ? '' : t('nada_hallado'));
      (this.lista as Lista<Hallazgo>).poner(this.hallazgos, !desde);
    } catch (e) {
      if (this.lado === 'modrinth') this.nota(explicar(e));
      // Sin esto, el final de la lista volvería a pedir sin parar.
      this.total = this.hallazgos.length;
    } finally {
      this.buscando = false;
    }
  }

  private filaMod(m: Mod): string {
    const { nombre, version: v } = m.ficha;
    const falta = this.falta(m);
    const nueva = this.novedades(this.perfil!.id)?.find((n) => n.archivo === m.archivo);
    return `<div class="hoja${m.activo ? '' : ' apagada'}"><button class="a-ficha" data-ficha="${limpiar(m.origen?.proyecto ?? '')}" data-archivo="${limpiar(m.archivo)}">${dibujo(imagen('mod', [this.perfil!.id, m.archivo]), nombre)}<span><b>${limpiar(nombre)}</b><small>${falta ? `<em>${limpiar(t('faltan_x', { x: falta }))}</em>` : limpiar(v)}${m.origen?.fijo ? ` <em>${t('fijo')}</em>` : ''}</small></span></button>
      ${falta && m.origen ? `<button class="plano resalta" data-arreglar="${limpiar(m.origen.proyecto)}" data-version="${limpiar(m.origen.version)}">${t('instalar_falta')}</button>` : ''}
      ${nueva ? `<button class="plano resalta" data-subir-mod="${limpiar(nueva.proyecto)}" data-version="${limpiar(nueva.version)}"${this.instalando.has(nueva.proyecto) ? ' aria-busy="true" disabled' : ''}>${t(this.instalando.has(nueva.proyecto) ? 'instalando' : 'actualizar')}</button>` : ''}
      <button class="solo" data-quitar="${limpiar(m.archivo)}" aria-label="${limpiar(t('quitar_x', { x: nombre }))}">${ICONOS.borrar}</button>
      <button role="switch" aria-checked="${m.activo}" data-activar="${limpiar(m.archivo)}" aria-label="${limpiar(t('activar_x', { x: nombre }))}"><i></i></button></div>`;
  }

  private filaHallazgo(h: Hallazgo): string {
    const puesto = this.mods.some((m) => m.origen?.proyecto === h.project_id);
    const va = this.instalando.has(h.project_id);
    return `<div class="hoja alta"><button class="a-ficha" data-ficha="${limpiar(h.project_id)}">${dibujo(iconoModrinth(h.icon_url), h.title)}<span><b>${limpiar(h.title)} <small>${limpiar(t('de_autor', { autor: h.author }))}</small></b><small>${limpiar(h.description)}</small></span></button><small class="cuenta">${t('descargas', { n: cifra(h.downloads) })}</small>
      <button class="plano resalta" data-instalar="${limpiar(h.project_id)}"${puesto ? ' disabled' : va ? ' aria-busy="true" disabled' : ''}>${t(puesto ? 'instalado' : va ? 'instalando' : 'instalar')}</button></div>`;
  }

  private async alternar(archivo: string, b: HTMLElement): Promise<void> {
    const m = this.mods.find((x) => x.archivo === archivo);
    if (!m) return;
    const usan = m.activo ? quienLoUsa(this.mods, m) : [];
    if (usan.length) {
      const r = await this.preguntarUso(m, usan, 'apagar');
      if (!r) return;
      if (r === 'todos') return this.apagarTodos([...usan, m]);
    }
    try {
      m.archivo = await pedir('alternar_mod', { perfil: this.perfil!.id, archivo, activo: !m.activo });
      m.activo = !m.activo;
      this.falta = queLeFalta(this.mods);
      // Se toca solo esta fila para que la llave alcance a moverse.
      b.setAttribute('aria-checked', String(m.activo));
      b.dataset['activar'] = m.archivo;
      const hoja = b.closest('.hoja')!;
      hoja.classList.toggle('apagada', !m.activo);
      uno('[data-quitar]', hoja).dataset['quitar'] = m.archivo;
    } catch (e) {
      avisar(explicar(e));
    }
  }

  private preguntarUso(m: Mod, usan: Mod[], que: 'apagar' | 'quitar'): Promise<string> {
    const nombres = usan.slice(0, 6).map((x) => x.ficha.nombre).join(', ') + (usan.length > 6 ? ` +${usan.length - 6}` : '');
    return elegir(t('lo_usan_titulo', { x: m.ficha.nombre }), t('lo_usan', { x: nombres }), que === 'apagar' ? [['todos', t('apagar_todos', { n: usan.length + 1 })], ['solo', t('apagar_solo')]] : [['solo', t('quitar_igual')]]);
  }

  private async apagarTodos(lista: Mod[]): Promise<void> {
    try {
      for (const m of lista) await pedir('alternar_mod', { perfil: this.perfil!.id, archivo: m.archivo, activo: false });
      avisar(t('se_apagaron', { n: lista.length }));
    } catch (e) {
      avisar(explicar(e));
    }
    await this.recargar();
  }

  private async quitar(archivo: string): Promise<void> {
    const m = this.mods.find((x) => x.archivo === archivo);
    const usan = m?.activo ? quienLoUsa(this.mods, m) : [];
    if (m && usan.length && !(await this.preguntarUso(m, usan, 'quitar'))) return;
    try {
      await pedir('quitar_mod', { perfil: this.perfil!.id, archivo });
      this.mods = this.mods.filter((x) => x.archivo !== archivo);
      this.falta = queLeFalta(this.mods);
      this.contar();
      this.filtrar(false);
      avisar(t('se_quito', { x: m?.ficha.nombre ?? archivo }));
      await this.cambio();
    } catch (e) {
      avisar(explicar(e));
    }
  }

  private async instalar(proyecto: string, v: string | null): Promise<void> {
    if (this.instalando.has(proyecto)) return;
    this.instalando.add(proyecto);
    for (const b of todos(`[data-instalar="${proyecto}"], [data-subir-mod="${proyecto}"]`, this.caja) as HTMLButtonElement[]) {
      esperar(b, t('instalando'));
    }
    try {
      const n = await instalarConPlan(this.perfil!.id, [{ proyecto, version: v }], this.gustos());
      if (n) avisar(t('puestos', { n }));
    } catch (e) {
      avisar(explicar(e));
    } finally {
      this.instalando.delete(proyecto);
      await this.cambio();
      await this.recargar();
      this.ficha?.repintar();
    }
  }
}
