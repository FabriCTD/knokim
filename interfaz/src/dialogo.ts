import { avisar, uno } from './dom.ts';
import { type AMano, type Choque, type Loader, type Mod, type Perfil, type Paso, type PedidoMod, type Plan, explicar, pedir } from './nucleo.ts';
import { limpiar, peso, t } from './textos.ts';
import { NOMBRE_LOADER, dibujo } from './vista.ts';

export const iconoModrinth = (url: string | null): string => (url?.startsWith('https://cdn.modrinth.com/') ? url : '');

/** Abre un diálogo y devuelve el valor del botón que lo cerró. Escape y tocar afuera cuentan como cancelar. */
export function mostrar(html: string, armar?: (d: HTMLDialogElement) => void): Promise<string> {
  const d = document.createElement('dialog');
  d.setAttribute('aria-labelledby', 'dialogo-titulo');
  d.innerHTML = `<form method="dialog">${html}</form>`;
  uno('#app').append(d);
  armar?.(d);
  d.addEventListener('click', (e) => e.target === d && d.close());
  d.showModal();
  return new Promise((listo) =>
    d.addEventListener('close', () => {
      d.remove();
      listo(d.returnValue);
    }),
  );
}

export const elegir = (titulo: string, texto: string, botones: [valor: string, nombre: string][]): Promise<string> =>
  mostrar(`<h2 id="dialogo-titulo">${limpiar(titulo)}</h2><p>${limpiar(texto)}</p>
    <div class="dialogo-pie"><button class="plano" value="">${t('cancelar')}</button>${botones.map(([v, n], i) => `<button class="plano ${i ? 'gris' : 'resalta'}" value="${v}"${i ? '' : ' autofocus'}>${limpiar(n)}</button>`).join('')}</div>`);

/** CurseForge no deja que otros programas bajen sus archivos: se abre cada página y el archivo se arrastra a Knokim. */
export async function mostrarAMano(p: Perfil, lista: AMano[]): Promise<void> {
  await mostrar(
    `<h2 id="dialogo-titulo" tabindex="-1" autofocus>${t('a_mano_titulo', { n: lista.length })}</h2><p>${limpiar(t('a_mano_texto', { x: p.nombre, v: `${NOMBRE_LOADER[p.loader]} ${p.mc}` }))}</p>
    <div class="dialogo-cuerpo"><ul>${lista.map((x) => `<li><span><b>${limpiar(x.nombre)}</b></span><button type="button" class="plano gris" data-pagina-de="${limpiar(x.url)}">${t('abrir_pagina')}</button></li>`).join('')}</ul></div>
    <div class="dialogo-pie"><button class="plano resalta" value="">${t('listo')}</button></div>`,
    (d) => d.addEventListener('click', (e) => {
      const url = (e.target as Element).closest<HTMLElement>('[data-pagina-de]')?.dataset['paginaDe'];
      if (url) void pedir('abrir_enlace', { url }).catch((x: unknown) => avisar(explicar(x)));
    }),
  );
}

const cambio = (p: Paso): string => (p.antes && p.antes !== p.numero ? `${limpiar(p.antes)} <i aria-hidden="true">→</i><span class="oculto">${t('pasa_a')}</span> <b>${limpiar(p.numero)}</b>` : limpiar(p.numero));

const filaPaso = (p: Paso): string =>
  `<li>${dibujo(iconoModrinth(p.icono), p.nombre)}<span><b>${limpiar(p.nombre)}</b><small>${p.por ? `${limpiar(t(p.motivo === 'cambia' ? 'cambia_por' : 'lo_pide', { x: p.por }))}<br>` : ''}${cambio(p)}</small></span><small>${peso(p.tam)}</small></li>`;

function frase(c: Choque): string {
  const exige = c.pide === '*' ? '' : c.pide;
  if (c.que === 'falta') return t('choque_falta', { a: c.a, b: `${c.b} ${exige}`.trim() });
  if (c.que === 'no_se_llevan') return t('choque_no_se_llevan', { a: c.a, b: c.b });
  if (c.que === 'loader') return t('choque_loader', { a: c.a, pide: exige, tiene: c.tiene });
  return t(c.fijo ? 'choque_fijo' : 'choque_pide_otra', { a: c.a, b: c.b, pide: exige, tiene: c.tiene });
}

function cuerpo(plan: Plan, apagados: string[], marcados: Set<string>, mirando: boolean, loader: Loader): string {
  const de = (m: Paso['motivo']): Paso[] => plan.pasos.filter((p) => p.motivo === m && p.antes !== p.numero);
  const [pedidos, faltan, cambian] = [de('pedido'), de('hace_falta'), de('cambia')];
  const uno = pedidos[0];
  const titulo = pedidos.length > 1 ? t('plan_varios', { n: pedidos.length }) : uno ? t(uno.antes ? 'plan_actualizar' : 'plan_instalar', { x: uno.nombre }) : t('plan_arreglar');
  const parte = (nombre: string, l: Paso[]): string => (l.length ? `<h3>${nombre}</h3><ul>${l.map(filaPaso).join('')}</ul>` : '');
  const n = pedidos.length + faltan.length + cambian.length;
  const problemas = plan.choques
    .map((c) => `<li class="choque"><p>${limpiar(frase(c))}</p>${c.archivo ? `<button type="button" class="plano gris" data-apagar="${limpiar(c.archivo)}">${limpiar(t('apagar_x', { x: c.nombre_archivo }))}</button>` : ''}</li>`)
    .join('');
  return `<h2 id="dialogo-titulo" tabindex="-1" autofocus>${limpiar(titulo)}</h2>
    <div class="dialogo-cuerpo">
      ${problemas ? `<h3>${t('hay_problema')}</h3><ul>${problemas}</ul>` : ''}
      ${parte(t('tambien_hace_falta'), faltan)}${parte(t('cambia_version'), cambian)}${pedidos.length > 1 ? parte(t('se_actualizan'), pedidos) : ''}
      ${plan.loader ? `<h3>${t('cambia_loader')}</h3><ul><li><span><b>${NOMBRE_LOADER[loader]}</b><small>${limpiar(t('lo_pide', { x: plan.loader.por }))}<br>${limpiar(plan.loader.antes)} <i aria-hidden="true">→</i><span class="oculto">${t('pasa_a')}</span> <b>${limpiar(plan.loader.a)}</b></small></span></li></ul>` : ''}
      ${apagados.length ? `<p class="nota">${t('se_apagan', { n: apagados.length })}</p>` : ''}
      ${plan.opcionales.length ? `<h3>${t('recomienda_autor')}</h3><ul>${plan.opcionales.map((o) => `<li><label>${dibujo(iconoModrinth(o.icono), o.nombre)}<span><b>${limpiar(o.nombre)}</b><small>${limpiar(o.texto)}</small></span><input type="checkbox" value="${limpiar(o.proyecto)}"${marcados.has(o.proyecto) ? ' checked' : ''}></label></li>`).join('')}</ul>` : ''}
    </div>
    <p class="nota">${t('se_puede_volver')}</p>
    <div class="dialogo-pie"><button class="plano" value="">${t('cancelar')}</button><button type="button" class="plano ${problemas ? 'gris' : 'resalta'}" data-seguir-plan${mirando ? ' aria-busy="true" disabled' : ''}>${mirando ? t('mirando') : problemas ? t('instalar_igual') : t('instalar_n', { n: n + marcados.size })}</button></div>`;
}

export interface Gustos {
  solas: boolean;
  opcionales: boolean;
  loader: (perfil: string) => Loader;
}

/** Mira qué hace falta, pregunta solo si hay algo para decidir y lo aplica. Devuelve cuántos puso, o `null` si se canceló. */
export async function instalarConPlan(perfil: string, pedidos: PedidoMod[], gustos: Gustos): Promise<number | null> {
  const loader = gustos.loader(perfil);
  let apagar: string[] = [];
  const marcados = new Set<string>();
  const mirar = (): Promise<Plan> => pedir('planear_mods', { perfil, pedidos: [...pedidos, ...[...marcados].map((proyecto) => ({ proyecto, version: null }))], apagar });
  let plan = await mirar();
  const ofrecidos = gustos.opcionales ? plan.opcionales : [];
  const hayQuePreguntar = (): boolean => plan.choques.length > 0 || (!gustos.solas && (!!plan.loader || ofrecidos.length > 0 || plan.pasos.some((p) => p.motivo !== 'pedido' && p.antes !== p.numero)));
  if (hayQuePreguntar()) {
    const r = await mostrar('', (d) => {
      const caja = uno('form', d);
      const pintar = (mirando = false): void => {
        caja.innerHTML = cuerpo({ ...plan, opcionales: ofrecidos }, apagar, marcados, mirando, loader);
      };
      const otraVez = async (): Promise<boolean> => {
        pintar(true);
        try {
          plan = await mirar();
          return true;
        } catch (e) {
          avisar(explicar(e));
          return false;
        } finally {
          pintar();
        }
      };
      pintar();
      caja.addEventListener('click', (e) => {
        const b = (e.target as Element).closest<HTMLElement>('button')?.dataset;
        if (b?.['apagar']) {
          apagar = [...apagar, b['apagar']];
          void otraVez();
        } else if (b && 'seguirPlan' in b) {
          const habia = plan.choques.length;
          if (!marcados.size) return d.close('si');
          // Los recomendados también pueden traer lo suyo: si aparece un problema nuevo, se muestra antes de tocar nada.
          void otraVez().then((bien) => bien && plan.choques.length <= habia && d.close('si'));
        }
      });
      caja.addEventListener('change', (e) => {
        const c = e.target as HTMLInputElement;
        if (c.checked) marcados.add(c.value);
        else marcados.delete(c.value);
        uno('[data-seguir-plan]', caja).textContent = plan.choques.length ? t('instalar_igual') : t('instalar_n', { n: plan.pasos.filter((p) => p.antes !== p.numero).length + marcados.size });
      });
    });
    if (r !== 'si') return null;
  }
  const tocar = plan.pasos.filter((p) => p.antes !== p.numero || p.motivo !== 'pedido');
  await pedir('aplicar_plan', { perfil, versiones: tocar.map((p) => p.version), apagar, dormidos: tocar.filter((p) => p.dormido).map((p) => p.version), loader: plan.loader?.a ?? null });
  return tocar.length;
}

const nombres = (m: Mod): string[] => [m.ficha.id, ...m.ficha.da, ...m.ficha.trae.map((x) => x.id)].filter(Boolean);

/** Los mods prendidos que dejarían de andar sin este. */
export function quienLoUsa(mods: Mod[], m: Mod): Mod[] {
  const otros = mods.filter((x) => x.activo && x !== m);
  const quedan = new Set(otros.flatMap(nombres));
  const pierde = new Set(nombres(m).filter((id) => !quedan.has(id)));
  return otros.filter((x) => x.ficha.pide.some((p) => pierde.has(p.id)));
}

export const queLeFalta = (mods: Mod[]): ((m: Mod) => string | undefined) => {
  const hay = new Set(mods.filter((x) => x.activo).flatMap(nombres));
  return (m) => (m.activo ? m.ficha.pide.find((p) => !hay.has(p.id))?.id : undefined);
};
