import { open } from '@tauri-apps/plugin-dialog';
import { avisar, esperar, todos, uno } from './dom.ts';
import { Figura, cargar, retrato } from './figura.ts';
import { type CuentaVista, type Skin, explicar, imagen, pedir } from './nucleo.ts';
import { limpiar, t } from './textos.ts';
import { ICONOS } from './vista.ts';

interface Puesta {
  archivo: string;
  nombre: string;
  fina: boolean;
  de: 'cuenta' | 'mia' | 'clasica';
}

const srcDe = (archivo: string): string => imagen('skin', [archivo]);
const activa = <T extends { state: string }>(l: T[] | undefined): T | undefined => l?.find((x) => x.state === 'ACTIVE');

/** Probarse skins en 3D, guardarlas y ponérselas a la cuenta. */
export class PantallaSkins {
  private figura: Figura | undefined;
  private mias: Skin[] = [];
  private clasicas: string[] = [];
  private actual: Puesta | undefined;
  private elegida: Puesta | undefined;
  private capas: { id: string; nombre: string; archivo: string; activa: boolean }[] = [];
  private ocupada = false;
  private revisada = '';

  constructor(
    private readonly caja: HTMLElement,
    private readonly cuenta: () => CuentaVista | undefined,
    private readonly cambio: (v: CuentaVista[]) => void,
    private readonly quieto: () => boolean,
  ) {
    caja.addEventListener('click', (e) => {
      const d = (e.target as Element).closest<HTMLElement>('button')?.dataset;
      if (!d || !this.abierta) return;
      if (d['skin']) this.elegir(this.todas().find((s) => s.archivo === d['skin']));
      else if (d['modelo']) void this.cambiarModelo(d['modelo'] === 'fina');
      else if ('ponerSkin' in d) void this.poner();
      else if ('capa' in d) void this.ponerCapa(d['capa'] || null);
      else if ('quitarSkin' in d) void this.quitar();
      else if ('archivoSkin' in d) void this.buscarArchivo();
    });
    caja.addEventListener('submit', (e) => {
      if (!this.abierta) return;
      e.preventDefault();
      void this.traerDe(uno<HTMLInputElement>('[data-jugador]', caja));
    });
    caja.addEventListener('change', (e) => {
      const c = e.target as HTMLInputElement;
      if (c.matches('[data-nombre-skin]')) void this.renombrar(c.value);
    });
  }

  private get abierta(): boolean {
    return !!this.caja.querySelector('.skins');
  }

  private todas(): Puesta[] {
    return [
      ...(this.actual ? [this.actual] : []),
      ...this.mias.map((s): Puesta => ({ archivo: s.archivo, nombre: s.nombre, fina: s.fina, de: 'mia' })),
      ...this.clasicas.map((n): Puesta => ({ archivo: `juego-wide-${n}.png`, nombre: n.charAt(0).toUpperCase() + n.slice(1), fina: false, de: 'clasica' })),
    ];
  }

  async abrir(): Promise<void> {
    this.caja.innerHTML = `<div class="pagina-alto"><h1>${t('skins')}</h1><p data-de></p></div>
      <div class="skins"><div class="probador"><div class="figura"></div><div class="probador-pie"></div></div>
      <div class="ropero"><div class="traer-skin"><form class="campo">${ICONOS.buscar}<input type="text" data-jugador placeholder="${t('skin_jugador')}" aria-label="${t('skin_jugador')}" maxlength="16" autocomplete="off" spellcheck="false"><button class="plano">${t('skin_traer')}</button></form><button class="plano gris" data-archivo-skin>${t('desde_archivo')}</button></div><div class="percha"></div></div></div>`;
    try {
      this.figura ??= new Figura(this.quieto);
      const c = this.figura.lienzo;
      c.tabIndex = 0;
      c.setAttribute('role', 'img');
      uno('.figura', this.caja).replaceChildren(c);
    } catch (e) {
      console.error(e);
      uno('.figura', this.caja).innerHTML = `<p class="vacio">${t('sin_3d')}</p>`;
    }
    await this.recargar();
    void this.mirarCuenta();
  }

  async recargar(ver?: string): Promise<void> {
    try {
      ({ mias: this.mias, clasicas: this.clasicas } = await pedir('ver_skins', {}));
      await this.leerCuenta();
    } catch (e) {
      avisar(explicar(e));
    }
    if (!this.abierta) return;
    const v = this.todas();
    this.elegida = v.find((s) => s.archivo === (ver ?? this.elegida?.archivo)) ?? v[0];
    this.pintar();
    await this.probar(false);
  }

  /** Sin internet se sigue con lo que ya se sabía de la cuenta. */
  private async leerCuenta(): Promise<void> {
    const c = this.cuenta();
    const s = activa(c?.skins);
    const bajar = (url: string): Promise<string> => pedir('textura', { url }).catch(() => '');
    const archivo = s ? await bajar(s.url) : '';
    this.actual = s && archivo ? { archivo, nombre: t('skin_actual'), fina: s.variant.toUpperCase() === 'SLIM', de: 'cuenta' } : undefined;
    const capas = await Promise.all((c?.capas ?? []).map(async (x) => ({ id: x.id, nombre: x.alias, archivo: await bajar(x.url), activa: x.state === 'ACTIVE' })));
    this.capas = capas.filter((x) => x.archivo);
  }

  private async mirarCuenta(): Promise<void> {
    const c = this.cuenta();
    if (!c || this.revisada === c.uuid) return;
    this.revisada = c.uuid;
    try {
      this.cambio(await pedir('mirar_cuenta', {}));
      if (this.abierta) await this.recargar();
    } catch (e) {
      this.revisada = '';
      console.info('sin datos nuevos de la cuenta', e);
    }
  }

  private async probar(gira = true): Promise<void> {
    const [f, s] = [this.figura, this.elegida];
    if (!f || !s) return;
    f.lienzo.setAttribute('aria-label', t('skin_figura', { x: s.nombre }));
    try {
      await f.poner(srcDe(s.archivo), s.fina, gira);
      const capa = this.capas.find((c) => c.activa);
      await f.ponerCapa(capa ? srcDe(capa.archivo) : '');
    } catch (e) {
      console.error(e);
      avisar(t('falla_skin_mal'));
    }
  }

  private elegir(s: Puesta | undefined): void {
    if (!s || s.archivo === this.elegida?.archivo) return;
    this.elegida = s;
    for (const b of todos('[data-skin]', this.caja)) b.setAttribute('aria-pressed', String(b.dataset['skin'] === s.archivo));
    this.pintarPie();
    void this.probar();
  }

  private pintar(): void {
    const c = this.cuenta();
    uno('[data-de]', this.caja).textContent = c ? c.nombre : t('skins_texto');
    const ficha = (s: Puesta): string => `<button class="skin" data-skin="${limpiar(s.archivo)}" aria-pressed="${s.archivo === this.elegida?.archivo}"><canvas aria-hidden="true"></canvas><span>${limpiar(s.nombre)}</span></button>`;
    const grupo = (titulo: string, v: Puesta[], vacio = ''): string => (v.length || vacio ? `<section><h2>${titulo}</h2>${v.length ? `<div class="perchero">${v.map(ficha).join('')}</div>` : `<p class="vacio">${vacio}</p>`}</section>` : '');
    const v = this.todas();
    const capas = this.capas.length
      ? `<section><h2>${t('capas')}</h2><div class="perchero"><button class="skin capa" data-capa="" aria-pressed="${!this.capas.some((x) => x.activa)}"><i></i><span>${t('sin_capa')}</span></button>${this.capas.map((x) => `<button class="skin capa" data-capa="${limpiar(x.id)}" aria-pressed="${x.activa}"><canvas data-tela="${limpiar(x.archivo)}" aria-hidden="true"></canvas><span>${limpiar(x.nombre)}</span></button>`).join('')}</div></section>`
      : '';
    uno('.percha', this.caja).innerHTML = grupo(t('skin_cuenta'), v.filter((s) => s.de === 'cuenta')) + capas + grupo(t('skins_tuyas'), v.filter((s) => s.de === 'mia'), t('sin_skins')) + grupo(t('skins_juego'), v.filter((s) => s.de === 'clasica'), this.clasicas.length ? '' : t('sin_clasicas'));
    for (const b of todos('[data-skin]', this.caja)) {
      const s = v.find((x) => x.archivo === b.dataset['skin'])!;
      cargar(srcDe(s.archivo)).then((i) => retrato(i, s.fina, uno<HTMLCanvasElement>('canvas', b)), () => b.toggleAttribute('data-rota', true));
    }
    for (const a of this.caja.querySelectorAll<HTMLCanvasElement>('[data-tela]')) {
      void cargar(srcDe(a.dataset['tela']!)).then((i) => {
        const n = i.naturalWidth / 64;
        [a.width, a.height] = [10 * n, 16 * n];
        a.getContext('2d')!.drawImage(i, n, n, 10 * n, 16 * n, 0, 0, 10 * n, 16 * n);
      }, () => undefined);
    }
    this.pintarPie();
  }

  private pintarPie(): void {
    const s = this.elegida;
    uno('.probador-pie', this.caja).innerHTML = s
      ? `<div class="probador-nombre">${s.de === 'mia' ? `<input type="text" data-nombre-skin value="${limpiar(s.nombre)}" aria-label="${t('nombre')}" maxlength="40" spellcheck="false"><button class="solo" data-quitar-skin aria-label="${limpiar(t('quitar_x', { x: s.nombre }))}">${ICONOS.borrar}</button>` : `<b>${limpiar(s.nombre)}</b>`}</div>
      <div class="clases" role="group" aria-label="${t('skin_brazos')}">${(['ancha', 'fina'] as const).map((m) => `<button data-modelo="${m}" aria-pressed="${(m === 'fina') === s.fina}"${s.de === 'cuenta' ? ' disabled' : ''}>${t(`brazos_${m}`)}</button>`).join('')}</div>
      ${this.cuenta() ? `<button class="tecla" data-poner-skin${s.de === 'cuenta' ? ' disabled' : ''}>${t(s.de === 'cuenta' ? 'ya_puesta' : 'ponermela')}</button>` : `<button class="tecla" data-nav="cuenta">${t('entrar_skin')}</button>`}`
      : '';
  }

  private async cambiarModelo(fina: boolean): Promise<void> {
    const s = this.elegida;
    if (!s || s.fina === fina || s.de === 'cuenta') return;
    s.fina = fina;
    // Cada personaje de Minecraft trae su imagen para cada modelo.
    if (s.de === 'clasica') s.archivo = s.archivo.replace(/^juego-(wide|slim)-/, `juego-${fina ? 'slim' : 'wide'}-`);
    this.pintarPie();
    uno(`[data-modelo=${fina ? 'fina' : 'ancha'}]`, this.caja).focus({ preventScroll: true });
    await this.probar(false);
    if (s.de === 'mia') await this.guardar(s);
  }

  private async renombrar(nombre: string): Promise<void> {
    const s = this.elegida;
    if (!s || s.de !== 'mia' || !nombre.trim()) return this.pintarPie();
    s.nombre = nombre.trim();
    await this.guardar(s);
  }

  private async guardar(s: Puesta): Promise<void> {
    try {
      await pedir('cambiar_skin', { archivo: s.archivo, nombre: s.nombre, fina: s.fina });
      ({ mias: this.mias } = await pedir('ver_skins', {}));
      if (this.abierta) this.pintar();
    } catch (e) {
      avisar(explicar(e));
    }
  }

  private async poner(): Promise<void> {
    const s = this.elegida;
    if (!s) return;
    await this.conCuenta(async () => {
      this.cambio(await pedir('poner_skin', { archivo: s.archivo, fina: s.fina }));
      avisar(t('skin_puesta', { x: s.nombre }));
      this.elegida = undefined;
      await this.recargar();
      this.figura?.saludar();
    });
  }

  private async ponerCapa(id: string | null): Promise<void> {
    await this.conCuenta(async () => {
      this.cambio(await pedir('poner_capa', { id }));
      await this.recargar();
      this.figura?.espalda(!!id);
    });
  }

  private async conCuenta(hacer: () => Promise<void>): Promise<void> {
    if (this.ocupada) return;
    this.ocupada = true;
    const b = this.caja.querySelector<HTMLButtonElement>('[data-poner-skin]');
    if (b) esperar(b, t('poniendo_skin'));
    try {
      await hacer();
    } catch (e) {
      avisar(explicar(e));
      if (this.abierta) this.pintarPie();
    } finally {
      this.ocupada = false;
    }
  }

  private async quitar(): Promise<void> {
    const s = this.elegida;
    if (!s || s.de !== 'mia') return;
    try {
      await pedir('quitar_skin', { archivo: s.archivo });
      avisar(t('skin_quitada', { x: s.nombre }));
      await this.recargar();
    } catch (e) {
      avisar(explicar(e));
    }
  }

  private async buscarArchivo(): Promise<void> {
    const v = await open({ multiple: true, filters: [{ name: t('skins'), extensions: ['png'] }] });
    if (v?.length) await this.sumar(v);
  }

  async sumar(archivos: string[]): Promise<void> {
    try {
      const v = await pedir('sumar_skins', { archivos });
      await this.recargar(v[0]?.archivo);
    } catch (e) {
      avisar(explicar(e));
      await this.recargar();
    }
  }

  private async traerDe(campo: HTMLInputElement): Promise<void> {
    const nombre = campo.value.trim();
    if (!nombre || campo.disabled) return;
    campo.disabled = true;
    try {
      const s = await pedir('skin_de_jugador', { nombre });
      campo.value = '';
      await this.recargar(s.archivo);
      this.figura?.saludar();
    } catch (e) {
      avisar(explicar(e));
    } finally {
      campo.disabled = false;
      campo.focus({ preventScroll: true });
    }
  }
}
