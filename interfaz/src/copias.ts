import { listen } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import type { Config } from './config.ts';
import { mostrar } from './dialogo.ts';
import { avisar } from './dom.ts';
import { type Guardado, type Hecho, type Lugar, type Tarjeta, explicar, pedir } from './nucleo.ts';
import { enLinux, limpiar, momento, peso, t } from './textos.ts';
import { opciones } from './vista.ts';

const NUBES = { onedrive: 'OneDrive', drive: 'Google Drive', dropbox: 'Dropbox' } as const;

/** La copia de los mundos en otro disco o en la carpeta de una nube. */
export class Copias {
  private lugares: Lugar[] = [];
  private guardados: Guardado[] = [];
  private va: { van: number; total: number; nombre: string } | undefined;
  private dice = '';
  private mal = false;

  constructor(
    private readonly config: () => Config['copias'],
    private readonly cambiar: (c: Partial<Config['copias']>) => void,
    private readonly perfiles: () => Tarjeta[],
    private readonly actual: () => Tarjeta | undefined,
    private readonly recargar: () => Promise<void>,
    private readonly repintar: () => void,
  ) {
    void listen<{ van: number; total: number; nombre: string }>('avance_copia', (e) => {
      if (!this.va) return;
      this.va = e.payload;
      this.repintar();
    });
  }

  html(): string {
    const c = this.config();
    if (!c.carpeta) {
      return `<fieldset><legend>${t('copia_donde')}</legend><div class="lugares">${this.lugares.map((l) => `<button class="plano gris" data-copia-en="${limpiar(l.carpeta)}"><b>${l.que === 'disco' ? t('disco_x', { x: limpiar(enLinux ? (l.carpeta.split('/').at(-1) ?? '') : l.carpeta.slice(0, 2)) }) : NUBES[l.que]}</b><small>${limpiar(l.carpeta)}</small></button>`).join('')}<button class="plano gris" data-copia-elegir><b>${t('otra_carpeta')}</b><small>${t('otra_carpeta_d')}</small></button></div></fieldset>
        ${this.estado()}<p class="nota">${t('copia_nube_nota')}</p>`;
    }
    const { va } = this;
    return `<div class="opcion copia-lugar"><div><b>${t('copia_se_guarda')}</b><p>${limpiar(c.carpeta)}</p></div><div class="acciones"><button class="plano gris" data-copia-elegir>${t('cambiar')}</button><button class="plano gris" data-copia-abrir>${t('abrir_carpeta')}</button></div></div>
      <button class="tecla" data-copiar-ya${va ? ' aria-busy="true" disabled' : ''}>${t(va ? 'copiando_mundos' : 'copiar_ahora')}</button>
      ${va ? `<p class="nota" role="status">${va.total ? t('copiando_x', { x: limpiar(va.nombre), h: va.van + 1, t: va.total }) : t('copiando_mira')}</p>` : this.estado()}
      <div class="llaves"><button type="button" role="switch" data-copia-sola aria-checked="${c.sola}"><b>${t('copia_sola')}</b><i></i></button></div>
      ${opciones(t('copia_cuantas'), 'data-copia-cuantas', String(c.cuantas), ['3', '5', '10'].map((n) => [n, n]))}
      <fieldset><legend>${t('copia_guardadas')}</legend>${
        this.guardados.length
          ? `<div class="guardados">${this.guardados.map((g, i) => `<div class="opcion"><div><b>${limpiar(g.nombre || g.carpeta)}</b><p>${limpiar(g.perfil)}, ${momento(g.copias[0]!.fecha)}, ${peso(g.copias[0]!.tam)}</p></div><button class="plano gris" data-recuperar="${i}">${t('recuperar')}</button></div>`).join('')}</div>`
          : `<p class="nota">${t('copia_ninguna')}</p>`
      }</fieldset>`;
  }

  private estado(): string {
    return this.dice ? `<p class="nota${this.mal ? ' mal' : ''}" role="status">${limpiar(this.dice)}</p>` : '';
  }

  async entrar(): Promise<void> {
    if (!this.va) this.dice = '';
    this.lugares = await pedir('lugares_copia', {}).catch(() => []);
    await this.leer();
    this.repintar();
  }

  private async leer(): Promise<void> {
    const { carpeta } = this.config();
    if (!carpeta) return;
    try {
      this.guardados = await pedir('ver_copias', { carpeta });
    } catch (e) {
      this.guardados = [];
      [this.dice, this.mal] = [explicar(e), true];
    }
  }

  tocar(d: DOMStringMap): boolean {
    if (d['copiaEn']) void this.usar(d['copiaEn']);
    else if ('copiaElegir' in d) void open({ directory: true }).then((c) => (c ? this.usar(c) : undefined));
    else if ('copiaAbrir' in d) void pedir('abrir_copias', { carpeta: this.config().carpeta }).catch((e: unknown) => avisar(explicar(e)));
    else if ('copiarYa' in d) void this.copiar();
    else if ('copiaSola' in d) this.cambiar({ sola: !this.config().sola });
    else if ('copiaCuantas' in d) this.cambiar({ cuantas: Number(d['valor']) });
    else if (d['recuperar']) void this.recuperar(this.guardados[Number(d['recuperar'])]!);
    else return false;
    this.repintar();
    return true;
  }

  private async usar(carpeta: string): Promise<void> {
    try {
      this.guardados = await pedir('ver_copias', { carpeta });
      this.dice = '';
      this.cambiar({ carpeta });
    } catch (e) {
      [this.dice, this.mal] = [explicar(e), true];
    }
    this.repintar();
  }

  private async copiar(perfil: string | null = null): Promise<Hecho | undefined> {
    if (this.va) return;
    const { carpeta, cuantas } = this.config();
    this.va = { van: 0, total: 0, nombre: '' };
    this.repintar();
    let h: Hecho | undefined;
    try {
      h = await pedir('copiar_mundos', { carpeta, perfil, cuantas });
      const [falla] = h.fallas;
      this.mal = !!falla;
      this.dice = [
        h.copiados ? t('copia_hecha', { n: h.copiados }) : falla ? '' : t(h.iguales ? 'copia_al_dia' : 'copia_sin_mundos'),
        falla ? t('copia_fallo', { x: falla[0], por: explicar(falla[1]) }) : '',
      ].filter(Boolean).join(' ');
    } catch (e) {
      [this.dice, this.mal] = [explicar(e), true];
    }
    this.va = undefined;
    if (h) await this.leer();
    this.repintar();
    return h;
  }

  /** Al cerrar el juego. Si salió bien no interrumpe. */
  async alCerrar(perfil: string): Promise<void> {
    const c = this.config();
    if (!c.sola || !c.carpeta) return;
    await this.copiar(perfil);
    if (this.mal) avisar(t('copia_sola_fallo', { por: this.dice }));
  }

  private async recuperar(g: Guardado): Promise<void> {
    const suyo = this.perfiles().find((p) => p.id === g.id) ?? this.actual();
    if (!suyo) return avisar(t('copia_sin_perfil'));
    const archivo = await mostrar(`<h2 id="dialogo-titulo">${limpiar(t('recuperar_x', { x: g.nombre || g.carpeta }))}</h2><p>${limpiar(t('recuperar_d', { p: suyo.nombre }))}</p>
      <div class="dialogo-cuerpo versiones-mundo">${g.copias.map((c, i) => `<button class="plano ${i ? 'gris' : 'resalta'}" value="${limpiar(c.archivo)}"${i ? '' : ' autofocus'}><b>${momento(c.fecha)}</b><small>${peso(c.tam)}</small></button>`).join('')}</div>
      <div class="dialogo-pie"><button class="plano" value="">${t('cancelar')}</button></div>`);
    if (!archivo) return;
    try {
      const quedo = await pedir('traer_copia', { carpeta: this.config().carpeta, id: g.id, mundo: g.carpeta, archivo, perfil: suyo.id });
      await this.recargar();
      avisar(t('recuperado_d', { x: quedo, p: suyo.nombre }));
    } catch (e) {
      avisar(explicar(e));
    }
  }
}
