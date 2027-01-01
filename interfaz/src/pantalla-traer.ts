import { listen } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import { avisar, llano, uno } from './dom.ts';
import { Lista } from './lista.ts';
import { type Avance, type Pieza, type Propuesta, type TipoPieza, explicar, imagen, pedir } from './nucleo.ts';
import { type Clave, fecha, limpiar, peso, t } from './textos.ts';
import { ICONOS, dibujo, versionConLogo } from './vista.ts';

const GRUPOS: { nombre: Clave; tipos: TipoPieza[] }[] = [
  { nombre: 'mundos', tipos: ['mundo'] },
  { nombre: 'mods', tipos: ['mod'] },
  { nombre: 'servidores', tipos: ['servidor'] },
  { nombre: 'recursos', tipos: ['recurso'] },
  { nombre: 'shaders', tipos: ['shader'] },
  { nombre: 'lo_demas', tipos: ['ajustes', 'config', 'capturas'] },
];
const FIJOS: Partial<Record<TipoPieza, [Clave, Clave]>> = { ajustes: ['pieza_ajustes', 'pieza_ajustes_d'], config: ['pieza_config', 'pieza_config_d'], capturas: ['pieza_capturas', 'pieza_capturas_d'] };

const LAUNCHERS: Record<Exclude<Propuesta['de'], 'oficial'>, [string, string]> = {
  modrinth: ['Modrinth App', 'modrinth.svg'],
  prism: ['Prism', 'prism.svg'],
  curseforge: ['CurseForge', 'curseforge.svg'],
  multimc: ['MultiMC', 'multimc.png'],
  atlauncher: ['ATLauncher', 'atlauncher.svg'],
  gdlauncher: ['GDLauncher', 'gdlauncher.svg'],
};

const de = (p: Propuesta): string => (p.de === 'oficial' ? t('de_oficial') : `${t('de_launcher', { x: LAUNCHERS[p.de][0] })} <img class="logo-loader" src="launchers/${LAUNCHERS[p.de][1]}" alt="">`);

/** Traer de otro launcher: se elige cada mundo, mod y servidor por separado. */
export class PantallaTraer {
  private propuestas: Propuesta[] | undefined;
  private buscando: Promise<Propuesta[]> | undefined;
  private van: Set<number>[] = [];
  private cual = 0;
  private grupo = 0;
  private texto = '';
  private copiando = false;
  private primera = false;
  private lista: Lista<number> | undefined;

  constructor(private readonly caja: HTMLElement, private readonly listo: (id: string | undefined) => Promise<void>, private readonly deCero: () => void) {
    caja.addEventListener('click', (e) => {
      const d = (e.target as Element).closest<HTMLElement>('button')?.dataset;
      if (!d || !caja.querySelector('.traer')) return;
      if (d['cual']) {
        this.cual = Number(d['cual']);
        this.grupo = 0;
        this.pintar();
      } else if (d['lleva']) {
        const i = Number(d['lleva']);
        this.van[i] = this.van[i]!.size ? new Set() : this.todas(i);
        this.cual = i;
        this.pintar();
      } else if (d['grupo']) {
        this.grupo = Number(d['grupo']);
        this.pintar();
      } else if (d['pieza']) {
        const [n, va] = [Number(d['pieza']), this.van[this.cual]!];
        if (!va.delete(n)) va.add(n);
        this.refrescar();
      } else if ('todas' in d) {
        const ver = this.visibles();
        const va = this.van[this.cual]!;
        const todas = ver.every((n) => va.has(n));
        for (const n of ver) todas ? va.delete(n) : va.add(n);
        this.refrescar();
      } else if ('traer' in d) void this.traer();
      else if ('parar' in d) void pedir('cancelar_traer', {});
      else if ('deCero' in d) this.deCero();
      else if ('otraCarpeta' in d) void this.otraCarpeta();
    });
    caja.addEventListener('input', (e) => {
      const c = e.target as HTMLInputElement;
      if (c.matches('[data-filtro-traer]')) {
        this.texto = c.value;
        this.refrescar(true);
      } else if (c.matches('[data-nombre-traer]')) this.propuestas![this.cual]!.nombre = c.value;
    });
    void listen<Avance>('avance_traer', ({ payload: a }) => {
      const nota = caja.querySelector<HTMLElement>('.traer-pie p');
      if (!this.copiando || !nota) return;
      nota.textContent = t('copiando_x', { x: a.detalle, h: peso(a.hechos), t: peso(a.total) });
      uno('.traer-pie i', caja).style.transform = `scaleX(${a.total ? a.hechos / a.total : 0})`;
    });
  }

  /** Se puede llamar antes de abrir, para que la pantalla ya tenga todo. */
  buscar(): Promise<Propuesta[]> {
    this.buscando ??= pedir('mirar_otros', {}).then(
      (v) => {
        this.propuestas = v;
        // Un perfil sin mundos suele ser una prueba vieja: arranca apagado. Afuera del oficial puede ser un modpack sin estrenar.
        this.van = v.map((p, i) => (p.de !== 'oficial' || p.piezas.some((x) => x.tipo === 'mundo') ? this.todas(i) : new Set()));
        return v;
      },
      (e: unknown) => {
        this.buscando = undefined;
        throw e;
      },
    );
    return this.buscando;
  }

  private async otraCarpeta(): Promise<void> {
    const carpeta = await open({ directory: true, title: t('otra_carpeta') });
    if (typeof carpeta !== 'string' || !this.caja.querySelector('.traer')) return;
    try {
      const antes = this.propuestas?.length ?? 0;
      const v = await pedir('mirar_carpeta', { carpeta });
      if (v.length === antes) return avisar(t('nada_en_carpeta'));
      this.propuestas = v;
      for (let i = antes; i < v.length; i++) this.van.push(this.todas(i));
      this.buscando = Promise.resolve(v);
      [this.cual, this.grupo] = [antes, 0];
      this.armar();
      uno('.origen[data-elegido=true]', this.caja).scrollIntoView({ block: 'nearest' });
    } catch (e) {
      avisar(explicar(e));
    }
  }

  async abrir(primera: boolean): Promise<void> {
    this.primera = primera;
    if (!primera && !this.copiando) this.buscando = undefined;
    [this.cual, this.grupo, this.texto] = [0, 0, ''];
    this.caja.innerHTML = `<div class="pagina-alto"><h1>${t('traer_titulo')}</h1><p>${t('traer_texto')}</p></div>
      <div class="traer"><p class="nota" role="status">${t('buscando_otros')}</p></div>`;
    try {
      const v = await this.buscar();
      const caja = this.caja.querySelector('.traer');
      if (!caja) return;
      if (v.length) this.armar();
      else caja.innerHTML = `<p class="nota">${t('nada_que_traer')}</p><div><button class="plano gris" data-otra-carpeta>${t('otra_carpeta')}</button> <button class="plano gris" data-de-cero>${t('crear_perfil')}</button></div>`;
    } catch (e) {
      const nota = this.caja.querySelector('.traer .nota');
      if (nota) nota.textContent = explicar(e);
    }
  }

  private armar(): void {
    uno('.traer', this.caja).innerHTML = `<div class="traer-lados"><div class="origenes"></div><div class="columna detalle"></div></div>
      <div class="traer-pie"><i></i><p role="status"></p><button class="plano gris" data-otra-carpeta>${t('otra_carpeta')}</button>${this.primera ? `<button class="plano" data-de-cero>${t('empezar_de_cero')}</button>` : ''}<button class="tecla" data-traer></button></div>`;
    this.pintar();
  }

  private todas(i: number): Set<number> {
    return new Set(this.propuestas![i]!.piezas.keys());
  }

  private get piezas(): Pieza[] {
    return this.propuestas![this.cual]!.piezas;
  }

  private delGrupo(g: number): number[] {
    return this.piezas.flatMap((p, i) => (GRUPOS[g]!.tipos.includes(p.tipo) ? [i] : []));
  }

  private visibles(): number[] {
    const busca = llano(this.texto);
    return this.delGrupo(this.grupo).filter((i) => llano(this.piezas[i]!.nombre).includes(busca));
  }

  private pintar(): void {
    const p = this.propuestas![this.cual]!;
    if (!this.delGrupo(this.grupo).length) this.grupo = GRUPOS.findIndex((_, g) => this.delGrupo(g).length);
    this.texto = '';
    uno('.detalle', this.caja).innerHTML = `<label class="grande"><input data-nombre-traer maxlength="60" value="${limpiar(p.nombre)}" aria-label="${t('nombre')}" autocomplete="off" spellcheck="false"></label>
      <div class="lados" role="tablist">${GRUPOS.map((g, i) => (this.delGrupo(i).length ? `<button role="tab" data-grupo="${i}" aria-selected="${i === this.grupo}">${t(g.nombre)} <small></small></button>` : '')).join('')}</div>
      <div class="mandos"><label class="campo">${ICONOS.buscar}<input type="text" data-filtro-traer autocomplete="off" spellcheck="false" placeholder="${t('filtrar')}" aria-label="${t('filtrar')}"></label><button class="plano gris" data-todas></button></div><div class="hojas"></div>`;
    // La lista anterior puede dibujar una vez más cuando ya se cambió de perfil.
    this.lista = new Lista<number>(uno('.hojas', this.caja), 60, (n) => (this.piezas[n] ? this.fila(n) : ''));
    this.refrescar(true);
  }

  private refrescar(arriba = false): void {
    const [va, ver] = [this.van[this.cual]!, this.visibles()];
    this.lista?.poner(ver, arriba);
    uno('[data-todas]', this.caja).textContent = t(ver.length && ver.every((n) => va.has(n)) ? 'ninguno_va' : 'todos_van');
    for (const b of this.caja.querySelectorAll<HTMLElement>('[data-grupo]')) {
      const del = this.delGrupo(Number(b.dataset['grupo']));
      uno('small', b).textContent = `${del.filter((n) => va.has(n)).length}/${del.length}`;
    }
    const propuestas = this.propuestas!;
    uno('.origenes', this.caja).innerHTML = propuestas
      .map((p, i) => {
        const s = this.van[i]!;
        return `<div class="origen" data-elegido="${i === this.cual}"><button data-cual="${i}" aria-pressed="${i === this.cual}"><b>${limpiar(p.nombre)}</b><small>${versionConLogo(p)}, ${de(p)}</small><small>${s.size ? peso(this.tam(i)) : t('no_va')}</small></button><button role="switch" data-lleva="${i}" aria-checked="${s.size > 0}" aria-label="${limpiar(t('traer_x', { x: p.nombre }))}"><i></i></button></div>`;
      })
      .join('');
    const van = propuestas.flatMap((_, i) => (this.van[i]!.size ? [i] : []));
    const mundos = van.reduce((n, i) => n + propuestas[i]!.piezas.filter((x, k) => x.tipo === 'mundo' && this.van[i]!.has(k)).length, 0);
    const boton = uno<HTMLButtonElement>('.traer-pie .tecla', this.caja);
    boton.textContent = t('traer');
    boton.disabled = !van.length;
    uno('.traer-pie p', this.caja).textContent = van.length ? t('resumen_traer', { p: van.length === 1 ? t('un_perfil') : t('n_perfiles', { n: van.length }), m: mundos === 1 ? t('un_mundo') : t('n_mundos', { n: mundos }), t: peso(van.reduce((n, i) => n + this.tam(i), 0)) }) : t('elegi_algo');
  }

  private tam(i: number): number {
    return this.propuestas![i]!.piezas.reduce((n, x, k) => n + (this.van[i]!.has(k) ? x.tam : 0), 0);
  }

  private fila(n: number): string {
    const p = this.piezas[n]!;
    const va = this.van[this.cual]!.has(n);
    const fijo = FIJOS[p.tipo];
    const nombre = fijo ? t(fijo[0]) : p.nombre;
    const detalle = fijo ? t(fijo[1], { n: p.detalle }) : p.tipo === 'mundo' ? `${t('dia_n', { n: p.detalle })}, ${t('jugaste', { fecha: fecha(p.jugado) })}` : p.detalle;
    const foto = p.tipo === 'mundo' || p.tipo === 'mod' ? dibujo(imagen('traer', [String(this.cual), String(n)]), nombre) : dibujo('', nombre);
    return `<button class="hoja${va ? '' : ' apagada'}" role="switch" data-pieza="${n}" aria-checked="${va}">${foto}<span><b>${limpiar(nombre)}</b><small>${limpiar(detalle)}</small></span>${p.tam ? `<small class="cuenta">${peso(p.tam)}</small>` : ''}<i></i></button>`;
  }

  private async traer(): Promise<void> {
    const elecciones = this.van.flatMap((s, i) => (s.size ? [{ propuesta: i, nombre: this.propuestas![i]!.nombre, piezas: [...s] }] : []));
    if (!elecciones.length || this.copiando) return;
    this.copiando = true;
    const pie = uno('.traer-pie', this.caja);
    uno('.traer-lados', this.caja).inert = true;
    pie.dataset['copia'] = '';
    const boton = uno<HTMLButtonElement>('.tecla', pie);
    delete boton.dataset['traer'];
    boton.dataset['parar'] = '';
    boton.textContent = t('cancelar');
    try {
      const hechos = await pedir('traer', { elecciones });
      this.buscando = undefined;
      avisar(hechos.length === 1 ? t('traido_uno') : t('traidos', { n: hechos.length }));
      await this.listo(hechos[0]?.id);
    } catch (e) {
      avisar(explicar(e));
      // Los perfiles que ya se terminaron de copiar quedan.
      await this.listo(undefined);
      if (!pie.isConnected) return;
      uno('.traer-lados', this.caja).inert = false;
      delete pie.dataset['copia'];
      delete boton.dataset['parar'];
      boton.dataset['traer'] = '';
      this.refrescar();
    } finally {
      this.copiando = false;
    }
  }
}
