import { save } from '@tauri-apps/plugin-dialog';
import { iconoModrinth, mostrar } from './dialogo.ts';
import { avisar, uno } from './dom.ts';
import { type Perfil, type Receta, explicar, pedir } from './nucleo.ts';
import { limpiar, peso, t } from './textos.ts';
import { dibujo, version } from './vista.ts';

const cuenta = (r: Receta): string =>
  [
    r.mods.length && t('n_mods', { n: r.mods.length }),
    r.texturas.length && t('n_texturas', { n: r.texturas.length }),
    r.shader && t('un_shader'),
  ].filter(Boolean).join(', ') || t('sin_mods_aun');

const faltantes = (titulo: string, l: string[]): string =>
  l.length ? `<h3>${titulo}</h3><ul class="corta">${l.map((x) => `<li>${limpiar(x)}</li>`).join('')}</ul>` : '';

async function guardarArchivo(p: Perfil): Promise<void> {
  const archivo = await save({ defaultPath: `${p.nombre.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Knokim'}.mrpack`, filters: [{ name: t('modpacks'), extensions: ['mrpack'] }] });
  if (!archivo) return;
  const faltan = await pedir('exportar_perfil', { perfil: p.id, archivo });
  avisar(faltan.length ? t('guardado_sin', { n: faltan.length }) : t('guardado'));
}

/** El enlace lleva la lista; el archivo, además, la configuración. */
export async function compartir(p: Perfil): Promise<void> {
  const r = await mostrar(`<h2 id="dialogo-titulo" tabindex="-1" autofocus>${limpiar(t('compartir_x', { x: p.nombre }))}</h2><p role="status">${t('armando_enlace')}</p>
    <div class="dialogo-pie"><button class="plano" value="">${t('cancelar')}</button></div>`, (d) => {
    void pedir('compartir_perfil', { perfil: p.id }).then(
      ({ receta, enlace, partes }) => {
        uno('form', d).innerHTML = `<h2 id="dialogo-titulo">${limpiar(t('compartir_x', { x: p.nombre }))}</h2><p>${limpiar(version(receta))}, ${cuenta(receta)}</p>
          <div class="dialogo-cuerpo"><input class="enlace" readonly value="${limpiar(enlace)}" aria-label="${t('enlace')}">${partes.length ? `<div class="llaves"><button type="button" role="switch" aria-checked="false" data-discord><span><b>${t('partir_discord')}</b><small>${t('partir_discord_p', { n: partes.length })}</small></span><i></i></button></div><div class="partes" hidden>${partes.map((_, i) => `<button type="button" class="plano gris" data-parte="${i}">${t('copiar_parte', { i: i + 1 })}</button>`).join('')}</div>` : ''}<p class="nota">${t('compartir_nota')}</p>${faltantes(t('no_viajan'), receta.faltan)}</div>
          <div class="dialogo-pie"><button class="plano" value="">${t('cerrar')}</button><button class="plano gris" value="archivo">${t('guardar_archivo')}</button><button type="button" class="plano resalta" data-copiar>${t('copiar_enlace')}</button></div>`;
        const campo = uno<HTMLInputElement>('.enlace', d);
        campo.addEventListener('focus', () => campo.select());
        uno('[data-copiar]', d).addEventListener('click', (e) => {
          const b = e.currentTarget as HTMLElement;
          void navigator.clipboard.writeText(enlace).then(() => (b.textContent = t('copiado')), () => avisar(t('no_copio')));
        });
        d.addEventListener('click', (e) => {
          const b = (e.target as Element).closest<HTMLElement>('[data-discord], [data-parte]');
          if (!b) return;
          const i = b.dataset['parte'];
          if (i) return void navigator.clipboard.writeText(partes[Number(i)]!).then(() => (b.textContent = t('copiada_parte', { i: Number(i) + 1 })), () => avisar(t('no_copio')));
          const va = b.getAttribute('aria-checked') !== 'true';
          b.setAttribute('aria-checked', String(va));
          uno('.partes', d).hidden = !va;
          uno('[data-copiar]', d).hidden = va;
        });
        uno('[data-copiar]', d).focus();
      },
      (e: unknown) => {
        d.close();
        avisar(explicar(e));
      },
    );
  });
  if (r === 'archivo') await guardarArchivo(p).catch((e: unknown) => avisar(explicar(e)));
}

export const pegarEnlace = async (): Promise<string> => {
  let texto = '';
  const r = await mostrar(`<h2 id="dialogo-titulo">${t('abrir_compartido')}</h2><p>${t('abrir_compartido_p')}</p>
    <div class="dialogo-cuerpo"><textarea class="enlace" rows="4" spellcheck="false" autofocus aria-label="${t('enlace')}" placeholder="https://knok.im/p/#"></textarea></div>
    <div class="dialogo-pie"><button class="plano" value="">${t('cancelar')}</button><button class="plano resalta" value="si">${t('ver_que_trae')}</button></div>`, (d) => {
    uno('textarea', d).addEventListener('input', (e) => (texto = (e.target as HTMLTextAreaElement).value));
  });
  return r === 'si' ? texto.trim() : '';
};

/** Muestra qué trae y devuelve el nombre del perfil si la persona lo quiere. */
export async function confirmarEnlace(texto: string): Promise<string | null> {
  let nombre = '';
  const r = await mostrar(`<h2 id="dialogo-titulo" tabindex="-1" autofocus>${t('abrir_compartido')}</h2><p role="status">${t('mirando_enlace')}</p>
    <div class="dialogo-pie"><button class="plano" value="">${t('cancelar')}</button></div>`, (d) => {
    void pedir('mirar_enlace', { texto }).then(
      ({ receta, piezas, tam, perdidas }) => {
        nombre = receta.nombre;
        uno('form', d).innerHTML = `<h2 id="dialogo-titulo" tabindex="-1">${limpiar(receta.nombre || version(receta))}</h2><p>${limpiar(version(receta))}, ${cuenta(receta)}${tam ? `, ${peso(tam)}` : ''}</p>
          <div class="dialogo-cuerpo">${perdidas ? `<p class="nota">${t('ya_no_estan', { n: perdidas })}</p>` : ''}${faltantes(t('no_vienen'), receta.faltan)}
          ${piezas.length ? `<h3>${t('se_baja')}</h3><ul>${piezas.map((x) => `<li>${dibujo(iconoModrinth(x.icono), x.nombre)}<span><b>${limpiar(x.nombre)}</b><small>${t(`tipo_${x.tipo}`)}</small></span></li>`).join('')}</ul>` : ''}</div>
          <p class="nota">${t('confia_enlace')}</p>
          <div class="dialogo-pie"><button class="plano" value="">${t('cancelar')}</button><button class="plano resalta" value="si">${t('crear_perfil_igual')}</button></div>`;
        uno('[value=si]', d).focus();
      },
      (e: unknown) => {
        d.close();
        avisar(explicar(e));
      },
    );
  });
  return r === 'si' ? nombre : null;
}
