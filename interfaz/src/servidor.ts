/** Lo que se pregunta antes de entrar a un servidor. */
import { elegir, iconoModrinth, mostrar } from './dialogo.ts';
import { uno } from './dom.ts';
import { type Falla, type Falta, type Otra, type Revision, type Sobra, type Tarjeta, pedir } from './nucleo.ts';
import { limpiar, t } from './textos.ts';
import { dibujo, version } from './vista.ts';

export interface Entrada {
  p: Tarjeta;
  direccion: string;
  nombre: string;
  perfiles: Tarjeta[];
  /** Lo que la persona ya dijo que no molesta en este servidor. */
  dejados: string[];
  /** Solo avisa si falta algo, sin abrir el juego cuando está todo bien. */
  soloSiFalta: boolean;
  /** Se dejó de esperar mientras el servidor contestaba. */
  sigue: () => boolean;
  preparando: () => void;
}

export type Salida = { que: 'entrar' | 'nada' | 'cambio'; dejar: string[] } | { que: 'otro'; perfil: string } | { que: 'crear'; otra: Otra };

const marca = (f: Falta): string => `${f.id}@${f.version}`;

const fila = (f: Falta): string =>
  `<li>${dibujo(iconoModrinth(f.icono), f.nombre)}<span><b>${limpiar(f.nombre)}</b><small>${f.tiene ? `${limpiar(f.tiene)} <i aria-hidden="true">→</i><span class="oculto">${t('pasa_a')}</span> <b>${limpiar(f.version)}</b>` : f.apagado ? t('esta_apagado') : limpiar(f.version)}</small></span></li>`;

const parte = (titulo: string, l: Falta[]): string => (l.length ? `<h3>${titulo}</h3><ul>${l.map(fila).join('')}</ul>` : '');

/** Devuelve los archivos que se apagan, o `null` si no quiere entrar. */
async function preguntar(e: Entrada, r: Revision, sobran: Sobra[]): Promise<string[] | null> {
  const visuales = sobran.filter((s) => s.visual).length;
  const dudosos = sobran.filter((s) => !s.visual);
  const obliga = r.faltan.length > 0;
  const hace = obliga || r.distintos.length > 0;
  let apagar = new Set<string>();
  const v = await mostrar(
    `<h2 id="dialogo-titulo" tabindex="-1" autofocus>${limpiar(t('antes_de_entrar', { x: e.nombre }))}</h2>
    <p>${t(obliga ? 'servidor_faltan' : hace ? 'servidor_distintos' : 'servidor_sobran')}</p>
    <div class="dialogo-cuerpo">${parte(t('te_faltan'), r.faltan)}${parte(t('otra_version'), r.distintos)}
      ${dudosos.length ? `<h3>${t('te_sobran')}</h3>${hace ? `<p class="nota">${t('servidor_sobran')}</p>` : ''}<ul>${dudosos.map((s) => `<li><label><span><b>${limpiar(s.nombre)}</b><small>${t('apagar_este')}</small></span><input type="checkbox" value="${limpiar(s.archivo)}"></label></li>`).join('')}</ul>${visuales ? `<p class="nota">${t('hay_visuales', { n: visuales })}</p>` : ''}` : ''}
    </div>
    ${hace ? `<p class="nota">${t('se_puede_volver')}</p>` : ''}
    <div class="dialogo-pie"><button class="plano" value="">${t('cancelar')}</button>${hace && !obliga ? `<button class="plano gris" value="igual">${t('entrar_igual')}</button>` : ''}<button class="plano resalta" value="si" data-va>${t(hace ? 'instalar_y_entrar' : 'dejar_y_entrar')}</button></div>`,
    (d) => {
      const casillas = [...d.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
      d.addEventListener('change', (x) => {
        const c = x.target as HTMLInputElement;
        // Sin una librería, los que la usan no abren: se apagan con ella. Y prender uno prende lo que necesita.
        const cola = [c.value];
        for (let a = cola.pop(); a; a = cola.pop()) {
          for (const s of dudosos) {
            const toca = c.checked ? dudosos.find((y) => y.archivo === a)?.lo_usan.includes(s.archivo) : s.lo_usan.includes(a);
            const suya = casillas.find((y) => y.value === s.archivo);
            if (!toca || !suya || suya.checked === c.checked) continue;
            suya.checked = c.checked;
            cola.push(s.archivo);
          }
        }
        apagar = new Set(casillas.filter((y) => y.checked).map((y) => y.value));
        if (!hace) uno('[data-va]', d).textContent = apagar.size ? t('apagar_y_entrar', { n: apagar.size }) : t('dejar_y_entrar');
      });
    },
  );
  if (!v) return null;
  if (v === 'igual') r.faltan = r.distintos = [];
  return [...apagar];
}

async function otroPerfil(e: Entrada, otra: Otra): Promise<Salida> {
  const sirven = e.perfiles.filter((x) => x.mc === otra.mc && (!otra.loader || x.loader === otra.loader) && x.id !== e.p.id);
  const sirve = sirven.find((x) => x.loader === e.p.loader) ?? sirven[0];
  const r = await elegir(t('servidor_otra', { x: e.nombre, v: otra.loader ? version({ mc: otra.mc, loader: otra.loader }) : `Minecraft ${otra.mc}` }), t('servidor_otra_p', { p: e.p.nombre, v: version(e.p) }), [
    ...(sirve ? [['otro', t('jugar_con', { x: sirve.nombre })] as [string, string]] : []),
    ['crear', t('crear_x', { x: version({ mc: otra.mc, loader: otra.crear }) })],
    ['igual', t('entrar_igual')],
  ]);
  if (r === 'otro' && sirve) return { que: 'otro', perfil: sirve.id };
  if (r === 'crear') return { que: 'crear', otra };
  return { que: r === 'igual' ? 'entrar' : 'nada', dejar: e.dejados };
}

export async function comprobar(e: Entrada): Promise<Salida> {
  const nada: Salida = { que: 'nada', dejar: e.dejados };
  let dejar = e.dejados;
  let toco = false;
  const listo = (): Salida => ({ que: e.soloSiFalta && !toco ? 'nada' : toco ? 'cambio' : 'entrar', dejar });
  // Un mod nuevo puede traer otro que también falta: se vuelve a mirar hasta que esté todo.
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    let r: Revision;
    try {
      r = await pedir('revisar_servidor', { perfil: e.p.id, direccion: e.direccion });
    } catch (x) {
      if (!e.sigue()) return nada;
      const codigo = (x as Partial<Falla>).codigo;
      if (codigo === 'direccion_invalida') throw x;
      // Si no se pudo mirar por otro motivo, no es razón para no dejar jugar.
      if (codigo !== 'servidor_apagado' || e.soloSiFalta) return listo();
      const igual = await elegir(t('no_responde', { x: e.nombre }), t('no_responde_p'), [['si', t('entrar_igual')]]);
      return igual ? { que: 'entrar', dejar } : nada;
    }
    if (!e.sigue()) return nada;
    if (r.otra) return otroPerfil(e, r.otra);
    r.faltan = r.faltan.filter((f) => !dejar.includes(marca(f)));
    r.distintos = r.distintos.filter((f) => !dejar.includes(marca(f)));
    const sobran = r.sobran.filter((s) => !dejar.includes(s.archivo));
    if (!r.faltan.length && !r.distintos.length && !sobran.some((s) => !s.visual)) return listo();
    const distintos = r.distintos.map(marca);
    const apagar = await preguntar(e, r, sobran);
    if (!apagar) return nada;
    const poner = [...r.faltan, ...r.distintos];
    dejar = [...new Set([...dejar, ...sobran.filter((s) => !apagar.includes(s.archivo)).map((s) => s.archivo), ...(poner.length ? [] : distintos)])];
    if (!poner.length && !apagar.length) return { que: toco ? 'cambio' : 'entrar', dejar };
    e.preparando();
    const no = await pedir('preparar_servidor', { perfil: e.p.id, poner, apagar });
    toco = true;
    if (!no.length) continue;
    const nombres = poner.filter((f) => no.includes(f.id));
    dejar = [...dejar, ...nombres.map(marca)];
    const igual = await elegir(t('no_encontre_n', { n: no.length }), t('no_encontre_p', { x: nombres.map((f) => f.nombre).join(', ') }), [['si', t('entrar_igual')]]);
    // Cancelar no lo da por aceptado: la próxima vez se vuelve a avisar.
    return igual ? { que: 'cambio', dejar } : { que: 'nada', dejar: e.dejados };
  }
  return listo();
}
