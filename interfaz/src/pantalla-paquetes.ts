import { listen } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import { confirmarEnlace, pegarEnlace } from './compartir.ts';
import { iconoModrinth, mostrarAMano } from './dialogo.ts';
import { FichaMod } from './ficha-mod.ts';
import { avisar, uno } from './dom.ts';
import { Lista } from './lista.ts';
import { type Avance, type Hallazgo, explicar, pedir } from './nucleo.ts';
import { cifra, limpiar, peso, t } from './textos.ts';
import { ICONOS, dibujo, origenes } from './vista.ts';

interface Cual {
  proyecto?: string;
  version?: string | null;
  archivo?: string;
  enlace?: string;
  nombre?: string;
}

export type Origen = 'paquete' | 'servidor';

/** Modpacks y servidores de Modrinth: dejan un perfil listo para jugar. */
export class PantallaPaquetes {
  private raiz = document.createElement('div');
  private hallazgos: Hallazgo[] = [];
  private total = 0;
  private texto = '';
  private reloj = 0;
  private buscando = false;
  private trayendo = false;
  private clase: Origen = 'paquete';
  private lista: Lista<Hallazgo> | undefined;
  private ficha: FichaMod | undefined;

  constructor(private readonly caja: HTMLElement, private readonly listo: (id: string) => Promise<void>, private readonly perfil: () => string) {
    void listen<Avance>('avance_traer', ({ payload: a }) => {
      const pie = this.raiz.querySelector('.paquete-va');
      if (!this.trayendo || !pie) return;
      uno('p', pie).textContent = a.esperando ? t('esperando') : a.etapa === 'mods' && a.total ? t('bajando_paquete', { h: peso(a.hechos), t: peso(a.total) }) : t('leyendo_paquete');
      uno('i', pie).style.transform = `scaleX(${a.total ? a.hechos / a.total : 0})`;
    });
  }

  abrir(clase: Origen = 'paquete'): void {
    // Con una descarga en marcha se vuelve a la misma pantalla, no a una nueva.
    if (this.trayendo) return this.caja.replaceChildren(this.raiz);
    this.clase = clase;
    const es = clase === 'servidor';
    this.raiz = document.createElement('div');
    this.raiz.className = 'contenido';
    this.raiz.addEventListener('click', (e) => this.tocar(e));
    this.raiz.addEventListener('input', (e) => {
      this.texto = (e.target as HTMLInputElement).value;
      clearTimeout(this.reloj);
      this.reloj = window.setTimeout(() => void this.buscar(), 260);
    });
    this.caja.replaceChildren(this.raiz);
    [this.texto, this.hallazgos, this.ficha] = ['', [], undefined];
    this.raiz.innerHTML = `<div class="pagina-alto"><h1>${t(es ? 'servidores' : 'modpacks')}</h1><p>${t(es ? 'servidores_texto' : 'modpacks_texto')}</p>${origenes(clase)}</div>
      <div class="mandos"><label class="campo">${ICONOS.buscar}<input type="text" autocomplete="off" spellcheck="false" placeholder="${t(es ? 'buscar_servidores' : 'buscar_modpacks')}" aria-label="${t(es ? 'buscar_servidores' : 'buscar_modpacks')}"></label>${es ? '' : `<button class="plano gris" data-abrir-archivo>${t('desde_archivo')}</button><button class="plano gris" data-abrir-enlace>${t('desde_enlace')}</button>`}</div>
      <p class="nota" role="status"></p><div class="hojas"></div>`;
    this.lista = new Lista<Hallazgo>(uno('.hojas', this.raiz), 76, (h) => this.fila(h), () => this.hallazgos.length < this.total && void this.buscar(this.hallazgos.length));
    void this.buscar();
  }

  volver(): boolean {
    const habia = !!this.ficha && this.raiz.isConnected;
    if (habia) this.ficha!.volver();
    return habia;
  }

  private nota(texto: string): void {
    uno('.nota', this.raiz).textContent = texto;
  }

  private async buscar(desde = 0): Promise<void> {
    const [texto, raiz] = [this.texto, this.raiz];
    if (desde && this.buscando) return;
    this.buscando = true;
    if (!desde) this.nota(t('cargando'));
    const sigue = (): boolean => texto === this.texto && raiz === this.raiz;
    try {
      const r = await pedir('buscar_mods', { perfil: '', clase: this.clase, texto, desde });
      if (!sigue()) return;
      this.hallazgos = desde ? [...this.hallazgos, ...r.hits] : r.hits;
      this.total = r.total_hits;
      this.nota(this.hallazgos.length ? '' : t('nada_hallado'));
      this.lista?.poner(this.hallazgos, !desde);
    } catch (e) {
      if (sigue()) this.nota(explicar(e));
      this.total = this.hallazgos.length;
    } finally {
      this.buscando = false;
    }
  }

  private fila(h: Hallazgo): string {
    return `<div class="hoja alta"><button class="a-ficha" data-mirar="${limpiar(h.project_id)}">${dibujo(iconoModrinth(h.icon_url), h.title)}<span><b>${limpiar(h.title)} <small>${limpiar(t('de_autor', { autor: h.author }))}</small></b><small>${limpiar(h.description)}</small></span></button><small class="cuenta">${t('descargas', { n: cifra(h.downloads) })}</small>
      <button class="plano resalta" data-bajar="${limpiar(h.project_id)}">${t(this.clase === 'servidor' ? 'agregar' : 'instalar')}</button></div>`;
  }

  private tocar(e: Event): void {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b || b.closest('.ficha')) return;
    const d = b.dataset;
    if (d['mirar']) this.verFicha(d['mirar']);
    else if (d['bajar']) void this.traer({ proyecto: d['bajar'] });
    else if ('pararPaquete' in d) void pedir('cancelar_traer', {});
    else if ('abrirEnlace' in d) void pegarEnlace().then((x) => void (x && this.deEnlace(x)));
    else if ('abrirArchivo' in d) {
      void open({ filters: [{ name: t('modpacks'), extensions: ['mrpack', 'zip'] }] }).then((archivo) => void (archivo && this.traer({ archivo })));
    }
  }

  private verFicha(proyecto: string): void {
    const atras = [...this.raiz.children] as HTMLElement[];
    this.ficha = new FichaMod(this.raiz, '', this.clase, {
      instalado: () => undefined,
      instalar: (p, version) => this.traer({ proyecto: p, version }),
      cerrar: () => {
        this.ficha?.cerrar();
        this.ficha = undefined;
        for (const e of atras) e.inert = false;
      },
    });
    for (const e of atras) e.inert = true;
    void this.ficha.abrir(proyecto);
  }

  async deEnlace(enlace: string): Promise<void> {
    if (this.trayendo) return avisar(t('falla_ya_trayendo'));
    const nombre = await confirmarEnlace(enlace);
    if (nombre !== null) await this.traer({ enlace, nombre });
  }

  async traer({ proyecto = '', version = null, archivo, enlace, nombre: dado }: Cual): Promise<void> {
    if (this.trayendo) return avisar(t('falla_ya_trayendo'));
    if (!this.raiz.isConnected) this.abrir();
    this.trayendo = true;
    const nombre = dado || (this.hallazgos.find((h) => h.project_id === proyecto)?.title ?? archivo?.split(/[\\/]/).pop() ?? t('modpacks'));
    const pie = document.createElement('div');
    pie.className = 'paquete-va';
    pie.innerHTML = `<div><b>${limpiar(nombre)}</b><p role="status">${t('leyendo_paquete')}</p><span><i></i></span></div><button class="plano gris" data-parar-paquete>${t('cancelar')}</button>`;
    this.raiz.append(pie);
    const tapados = [...this.raiz.children].filter((x) => x !== pie && !x.matches('.pagina-alto')) as HTMLElement[];
    for (const x of tapados) x.inert = true;
    try {
      const servidor = this.clase === 'servidor' && !archivo && !enlace;
      const r = enlace ? await pedir('traer_enlace', { texto: enlace }) : servidor ? await pedir('traer_servidor', { proyecto, perfil: this.perfil() }) : await pedir('traer_paquete', { proyecto, version, archivo: archivo ?? null });
      this.trayendo = false;
      await this.listo(r.perfil.id);
      avisar(t(servidor ? 'servidor_listo' : 'paquete_listo', { x: r.perfil.nombre }));
      if (r.a_mano.length) await mostrarAMano(r.perfil, r.a_mano);
    } catch (e) {
      avisar(explicar(e));
      pie.remove();
      for (const x of tapados) x.inert = false;
      if (this.ficha) for (const x of this.raiz.children) (x as HTMLElement).inert = !x.matches('.ficha');
    } finally {
      this.trayendo = false;
    }
  }
}
