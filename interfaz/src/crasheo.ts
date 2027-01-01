import { mostrar } from './dialogo.ts';
import { avisar, uno } from './dom.ts';
import { type Arreglo, type Busqueda, type Diagnostico, type Problema, type Punto, type Tarjeta, explicar, pedir } from './nucleo.ts';
import { type Clave, limpiar, momento, t } from './textos.ts';

/** Qué hacer al cerrar el diálogo: nada, olvidar el cierre porque ya se arregló, jugar de nuevo o abrir una tanda de la búsqueda. */
export type Sigue = 'nada' | 'arreglado' | 'jugar' | 'prueba';

const MAS_VUELTAS = ['sin_internet', 'servidor', 'perfil_en_uso', 'disco_lleno', 'sin_permiso'];

function nombreDe(a: Arreglo, p: Problema): string {
  if (a.que === 'instalar') return t(p.codigo === 'falta_mod' ? 'plan_instalar' : 'cambiar_version_de', { x: p.datos['falta'] ?? p.datos['otro'] ?? a.id });
  if (a.que === 'memoria') return t(a.mas ? 'mas_memoria' : 'menos_memoria');
  return t(a.que === 'apagar' ? 'apagar_x' : 'actualizar_x', { x: a.nombre });
}

const frase = (p: Problema): string => {
  const tiene = p.datos['tiene'] ? t('tenes_x', { x: p.datos['tiene'] }) : '';
  return limpiar(`${t(`crasheo_${p.codigo}` as Clave, p.datos)} ${p.codigo === 'version_equivocada' && tiene ? `${tiene}.` : ''}`.trim());
};

export const ponerMotivo = (p: Punto): string => t(`punto_${p.motivo}` as Clave);

/** Explica el cierre, aplica lo que se elija y dice cómo seguir. */
export async function mostrarCrasheo(perfil: Tarjeta, d: Diagnostico): Promise<Sigue> {
  const quedan = d.problemas.map((p) => ({ ...p, arreglos: [...p.arreglos] }));
  const seguro = quedan.every((p) => p.certeza === 'seguro');
  const puntos = seguro ? [] : await pedir('listar_puntos', { perfil: perfil.id }).catch(() => []);
  // El más nuevo que cambie algo: volver a lo mismo que ya falla no arregla nada.
  let punto: Punto | undefined;
  for (const x of puntos.filter((y) => y.motivo !== 'busqueda').slice(0, 5)) {
    const c = await pedir('mirar_punto', { perfil: perfil.id, id: x.id }).catch(() => null);
    if (!c || (!c.vuelven.length && !c.se_van.length && !c.config)) continue;
    punto = x;
    break;
  }
  let haciendo = '';
  let error = '';

  const html = (): string => {
    const resolubles = quedan.length > 0 && quedan.every((p) => p.arreglos.length);
    const principal = !quedan.length ? t('jugar_de_nuevo') : quedan.length > 1 ? t('arreglar_todo') : resolubles ? t('x_y_jugar', { x: nombreDe(quedan[0]!.arreglos[0]!, quedan[0]!) }) : t('jugar_de_nuevo');
    const apaga = quedan.some((p) => p.arreglos.some((a) => a.que === 'apagar'));
    const nada = haciendo ? ' disabled' : '';
    return `<h2 id="dialogo-titulo" tabindex="-1" autofocus>${t('crasheo_titulo')}</h2>
      <p>${limpiar(t(seguro ? 'crasheo_seguro' : quedan.some((p) => p.certeza !== 'no_se') ? 'crasheo_probable' : 'crasheo_nose', { x: perfil.nombre }))}</p>
      <div class="dialogo-cuerpo"><ul class="problemas">${quedan
        .map((p, i) => {
          // Con un solo problema, su primer arreglo ya es el botón principal.
          const otros = p.arreglos.map((a, k) => [a, k] as const).slice(quedan.length > 1 ? 0 : 1);
          return `<li class="problema"><p>${frase(p)}</p>${otros.length ? `<div>${otros.map(([a, k]) => `<button type="button" class="plano gris" data-arreglo="${i},${k}"${nada}>${limpiar(nombreDe(a, p))}</button>`).join('')}</div>` : ''}</li>`;
        })
        .join('')}</ul>
      ${seguro || (perfil.mods < 2 && !punto) ? '' : `<h3>${t('tambien_podes')}</h3><ul>${perfil.mods > 1 ? `<li><span><b>${t('culpable_titulo')}</b><small>${t('culpable_corto')}</small></span><button type="button" class="plano gris" data-culpable${nada}>${t('buscar')}</button></li>` : ''}${punto ? `<li><span><b>${t('volver_atras')}</b><small>${limpiar(`${ponerMotivo(punto)}, ${momento(punto.fecha)}`)}</small></span><button type="button" class="plano gris" data-punto${nada}>${t('volver_aca')}</button></li>` : ''}</ul>`}
      <details><summary>${t('ver_detalle')}</summary><pre>${limpiar(d.detalle || t('sin_detalle'))}</pre><button type="button" class="plano gris" data-copiar>${t('copiar')}</button></details></div>
      <p class="nota" role="status">${limpiar(error || haciendo || (apaga ? t('apagar_aviso') : t('se_puede_volver')))}</p>
      <div class="dialogo-pie"><button class="plano" value="">${t('cerrar')}</button><button type="button" class="plano resalta" data-principal${haciendo ? ' aria-busy="true" disabled' : ''}>${limpiar(haciendo || principal)}</button></div>`;
  };

  const r = await mostrar('', (dialogo) => {
    const caja = uno('form', dialogo);
    const pintar = (): void => {
      const abierto = caja.querySelector('details')?.open ?? false;
      caja.innerHTML = html();
      uno<HTMLDetailsElement>('details', caja).open = abierto;
    };
    const hacer = async (texto: string, cosa: () => Promise<unknown>): Promise<boolean> => {
      [haciendo, error] = [texto, ''];
      pintar();
      try {
        await cosa();
        return true;
      } catch (e) {
        error = explicar(e);
        throw e;
      } finally {
        haciendo = '';
        if (dialogo.open) pintar();
      }
    };
    const aplicar = async (p: Problema, a: Arreglo): Promise<boolean> => {
      try {
        await hacer(nombreDe(a, p), () => pedir('arreglar', { perfil: perfil.id, arreglo: a }));
        quedan.splice(quedan.indexOf(p), 1);
        return true;
      } catch (e) {
        // Lo que no va a funcionar nunca se saca, así el botón principal pasa a ser el arreglo que sigue.
        if (!MAS_VUELTAS.includes((e as { codigo?: string }).codigo ?? '')) p.arreglos.splice(p.arreglos.indexOf(a), 1);
        return false;
      } finally {
        if (dialogo.open) pintar();
      }
    };
    pintar();
    caja.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button')?.dataset;
      if (!b) return;
      if (b['arreglo']) {
        const [i, k] = b['arreglo'].split(',').map(Number) as [number, number];
        const p = quedan[i]!;
        void aplicar(p, p.arreglos[k]!);
      } else if ('culpable' in b) dialogo.close('culpable');
      else if ('punto' in b) void hacer(t('volviendo'), () => pedir('volver_a_punto', { perfil: perfil.id, id: punto!.id })).then(() => dialogo.close('jugar'), () => undefined);
      else if ('copiar' in b) void navigator.clipboard.writeText(d.detalle).then(() => avisar(t('copiado')), () => avisar(t('no_copio')));
      else if ('principal' in b) {
        void (async () => {
          for (const p of [...quedan]) if (p.arreglos[0] && !(await aplicar(p, p.arreglos[0]))) return;
          dialogo.close('jugar');
        })();
      }
    });
  });
  if (r === 'culpable') return empezarBusqueda(perfil);
  if (r === 'jugar') return 'jugar';
  // Si se abre de nuevo, que no ofrezca lo que ya se arregló.
  d.problemas = quedan;
  return quedan.length ? 'nada' : 'arreglado';
}

async function empezarBusqueda(perfil: Tarjeta): Promise<Sigue> {
  const n = Math.max(1, Math.ceil(Math.log2(perfil.mods)));
  const r = await mostrar(`<h2 id="dialogo-titulo" tabindex="-1" autofocus>${t('culpable_titulo')}</h2><p>${t('culpable_texto', { n })}</p><p>${t('culpable_mundo')}</p>
    <div class="dialogo-pie"><button class="plano" value="">${t('cancelar')}</button><button class="plano resalta" value="si">${t('empezar')}</button></div>`);
  if (r !== 'si') return 'nada';
  return seguirBusqueda(perfil, await pedir('buscar_culpable', { perfil: perfil.id, anduvo: null }), true);
}

/** Después de cada tanda. Cerrar el diálogo deja de buscar y prende lo que estaba prendido. */
export async function mostrarBusqueda(perfil: Tarjeta, fallo: boolean): Promise<Sigue> {
  if (!fallo) {
    const r = await mostrar(`<h2 id="dialogo-titulo" tabindex="-1" autofocus>${t('anduvo_titulo')}</h2><p>${t('anduvo_texto')}</p>
      <div class="dialogo-pie"><button class="plano" value="">${t('dejar_de_buscar')}</button><button class="plano gris" value="mal">${t('fallo_igual')}</button><button class="plano resalta" value="bien">${t('anduvo_bien')}</button></div>`);
    if (!r) return dejar(perfil);
    fallo = r === 'mal';
  }
  return seguirBusqueda(perfil, await pedir('buscar_culpable', { perfil: perfil.id, anduvo: !fallo }), false);
}

async function dejar(perfil: Tarjeta): Promise<Sigue> {
  await pedir('dejar_de_buscar', { perfil: perfil.id });
  avisar(t('busqueda_dejada'));
  return 'nada';
}

async function seguirBusqueda(perfil: Tarjeta, b: Busqueda, primera: boolean): Promise<Sigue> {
  if (!b.culpables.length) {
    if (primera) return 'prueba';
    const r = await mostrar(`<h2 id="dialogo-titulo" tabindex="-1" autofocus>${t('quedan_n', { n: b.sospechosos })}</h2><p>${t('quedan_texto', { n: b.faltan })}</p><p>${t('culpable_mundo')}</p>
      <div class="dialogo-pie"><button class="plano" value="">${t('dejar_de_buscar')}</button><button class="plano resalta" value="si" autofocus>${t('seguir')}</button></div>`);
    return r === 'si' ? 'prueba' : dejar(perfil);
  }
  await pedir('dejar_de_buscar', { perfil: perfil.id });
  const x = b.culpables.map((c) => c.nombre).join(', ');
  const uno = b.culpables.length === 1 ? b.culpables[0] : undefined;
  return mostrarCrasheo(perfil, {
    detalle: b.culpables.map((c) => c.archivo).join('\n'),
    problemas: uno
      ? [{ codigo: 'culpable', certeza: 'seguro', datos: { mod: x }, arreglos: [{ que: 'actualizar', ...uno }, { que: 'apagar', ...uno }] }]
      : [{ codigo: 'culpables', certeza: 'seguro', datos: { mod: x }, arreglos: b.culpables.map((c) => ({ que: 'apagar', ...c })) }],
  });
}
