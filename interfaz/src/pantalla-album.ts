import { elegir, mostrar } from './dialogo.ts';
import { avisar, uno } from './dom.ts';
import { type Foto, type Tarjeta, explicar, imagen, pedir } from './nucleo.ts';
import { hora, idioma, limpiar, t } from './textos.ts';
import { ICONOS } from './vista.ts';

/** Minecraft pone la fecha en el nombre. El archivo puede tener otra si se copió de otro lado. */
function cuando(f: Foto): number {
  const m = /^(\d{4})-(\d\d)-(\d\d)_(\d\d)\.(\d\d)\.(\d\d)/.exec(f.archivo);
  if (!m) return f.fecha;
  const [a, mes, d, h, min, s] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  return new Date(a, mes - 1, d, h, min, s).getTime() / 1000;
}

const mesDe = (f: Foto): string => {
  const x = new Intl.DateTimeFormat(idioma, { month: 'long', year: 'numeric' }).format(cuando(f) * 1000);
  return x.charAt(0).toUpperCase() + x.slice(1);
};
const diaDe = (f: Foto): string => new Intl.DateTimeFormat(idioma, { day: 'numeric', month: 'long', year: 'numeric' }).format(cuando(f) * 1000);

async function copiarFoto(src: string): Promise<void> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
  c.getContext('2d')!.drawImage(img, 0, 0);
  const png = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  if (!png) throw new Error('sin imagen');
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
}

export class PantallaAlbum {
  private fotos: Foto[] = [];
  private filtro = '';

  constructor(
    private readonly caja: HTMLElement,
    private readonly perfiles: () => Tarjeta[],
    private readonly deFondo: (clave: string) => void,
    private readonly borrada: (clave: string) => void,
  ) {
    caja.addEventListener('click', (e) => {
      const n = (e.target as Element).closest<HTMLElement>('[data-captura]')?.dataset['captura'];
      if (n) void this.ver(Number(n));
    });
    caja.addEventListener('change', (e) => {
      const s = e.target as HTMLSelectElement;
      if (!s.matches('[data-de-perfil]')) return;
      this.filtro = s.value;
      this.pintar();
    });
  }

  private nombre(id: string): string {
    return this.perfiles().find((p) => p.id === id)?.nombre ?? '';
  }

  private vistas(): Foto[] {
    return this.filtro ? this.fotos.filter((f) => f.perfil === this.filtro) : this.fotos;
  }

  async abrir(): Promise<void> {
    this.caja.innerHTML = `<div class="pagina-alto"><h1>${t('album')}</h1><p data-cuantas role="status">${t('buscando_capturas')}</p></div><div class="album"></div>`;
    try {
      this.fotos = (await pedir('album', {})).sort((a, b) => cuando(b) - cuando(a));
    } catch (e) {
      avisar(explicar(e));
      this.fotos = [];
    }
    if (!this.fotos.some((f) => f.perfil === this.filtro)) this.filtro = '';
    this.pintar();
  }

  private pintar(): void {
    const caja = this.caja.querySelector<HTMLElement>('.album');
    if (!caja) return;
    const v = this.vistas();
    const alto = caja.scrollTop;
    const de = [...new Set(this.fotos.map((f) => f.perfil))];
    uno('.pagina-alto', this.caja).innerHTML = `<h1>${t('album')}</h1><p data-cuantas role="status">${v.length ? t('n_capturas', { n: v.length }) : ''}</p>${
      de.length > 1 ? `<label class="calidad"><span class="oculto">${t('perfil_de_capturas')}</span><select data-de-perfil><option value="">${t('todos_los_perfiles')}</option>${de.map((id) => `<option value="${limpiar(id)}"${id === this.filtro ? ' selected' : ''}>${limpiar(this.nombre(id))}</option>`).join('')}</select></label>` : ''
    }`;
    if (!v.length) {
      caja.innerHTML = `<div class="album-vacio">${ICONOS.foto}<b>${t('sin_capturas')}</b><p>${t('sin_capturas_d')}</p></div>`;
      return;
    }
    const meses = new Map<string, string[]>();
    v.forEach((f, i) => {
      const m = mesDe(f);
      const rotulo = limpiar(`${diaDe(f)}, ${hora(cuando(f))}, ${this.nombre(f.perfil)}`);
      const b = `<button data-captura="${i}" aria-label="${rotulo}"><img src="${limpiar(imagen('foto', [f.perfil, f.archivo], 480))}" alt="" loading="lazy" decoding="async"></button>`;
      meses.set(m, [...(meses.get(m) ?? []), b]);
    });
    caja.innerHTML = [...meses].map(([m, l]) => `<section><h2>${limpiar(m)}</h2><div class="capturas">${l.join('')}</div></section>`).join('');
    caja.scrollTop = alto;
  }

  private async ver(desde: number): Promise<void> {
    let n = desde;
    let hay = true;
    await mostrar(
      `<h2 id="dialogo-titulo" class="oculto">${t('album')}</h2><div class="visor-foto"><img alt=""><button type="button" class="visor-va" data-va="-1" aria-label="${t('anterior')}">${ICONOS.atras}</button><button type="button" class="visor-va" data-va="1" aria-label="${t('siguiente')}">${ICONOS.atras}</button></div>
      <div class="visor-pie"><p role="status"></p><div class="acciones"><button type="button" class="plano resalta" data-hace="fondo">${t('usar_de_fondo')}</button><button type="button" class="plano gris" data-hace="copiar">${t('copiar')}</button><button type="button" class="plano gris" data-hace="mostrar">${t('ver_en_carpeta')}</button><button type="button" class="plano gris" data-hace="borrar">${t('borrar')}</button><button class="plano" value="">${t('cerrar')}</button></div></div>`,
      (d) => {
        d.classList.add('visor');
        const pintar = (): void => {
          const v = this.vistas();
          if (!v.length) {
            hay = false;
            return d.close();
          }
          n = (n + v.length) % v.length;
          const f = v[n]!;
          const img = uno<HTMLImageElement>('img', d);
          img.src = imagen('foto', [f.perfil, f.archivo]);
          img.alt = `${diaDe(f)}, ${this.nombre(f.perfil)}`;
          uno('.visor-pie p', d).innerHTML = `<b>${limpiar(diaDe(f))}</b><small>${hora(cuando(f))}, ${limpiar(this.nombre(f.perfil))}, ${t('foto_de_n', { i: n + 1, n: v.length })}</small>`;
          for (const b of d.querySelectorAll<HTMLElement>('.visor-va')) b.hidden = v.length < 2;
        };
        d.addEventListener('click', (e) => {
          const b = (e.target as Element).closest<HTMLElement>('button')?.dataset;
          if (b?.['va']) {
            n += Number(b['va']);
            pintar();
          } else if (b?.['hace']) void this.hacer(b['hace'], this.vistas()[n]!).then((se) => se && pintar());
        });
        d.addEventListener('keydown', (e) => {
          const va = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!va) return;
          e.preventDefault();
          e.stopPropagation();
          n += va;
          pintar();
        });
        pintar();
      },
    );
    if (hay) this.caja.querySelector<HTMLElement>(`[data-captura="${n}"]`)?.focus({ preventScroll: false });
  }

  /** Devuelve si la foto ya no está. */
  private async hacer(que: string, f: Foto): Promise<boolean> {
    const clave = `${f.perfil}/${f.archivo}`;
    try {
      if (que === 'fondo') {
        this.deFondo(clave);
        avisar(t('quedo_de_fondo'));
      } else if (que === 'copiar') {
        await copiarFoto(imagen('foto', [f.perfil, f.archivo]));
        avisar(t('foto_copiada'));
      } else if (que === 'mostrar') await pedir('mostrar_foto', { perfil: f.perfil, archivo: f.archivo });
      else if ((await elegir(t('borrar_captura'), t('borrar_captura_d'), [['si', t('a_papelera')]])) === 'si') {
        await pedir('quitar_foto', { perfil: f.perfil, archivo: f.archivo });
        this.fotos = this.fotos.filter((x) => x !== f);
        this.borrada(clave);
        this.pintar();
        return true;
      }
    } catch (e) {
      avisar(que === 'copiar' ? t('no_copio') : explicar(e));
    }
    return false;
  }
}
