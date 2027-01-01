const form = document.querySelector<HTMLFormElement>('.contacto form')!;
const estado = form.querySelector<HTMLElement>('[data-estado]')!;
const copiar = form.querySelector<HTMLButtonElement>('[data-copiar]')!;

function carta(): { asunto: string; cuerpo: string } {
  const d = new FormData(form);
  const de = (x: string): string => String(d.get(x) ?? '').trim();
  const nombre = de('nombre');
  return { asunto: `Knokim, ${de('motivo').toLowerCase()}`, cuerpo: `${de('mensaje')}${nombre ? `\n\n${form.dataset['firma']!.replace('{x}', nombre)}` : ''}` };
}

// Nada sale de la página: se abre el programa de correo de la persona con todo escrito, y manda ella.
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const { asunto, cuerpo } = carta();
  location.href = `mailto:${form.dataset['correo']}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo.replaceAll('\n', '\r\n'))}`;
  estado.textContent = estado.dataset['abierto']!;
  copiar.hidden = false;
});

copiar.addEventListener('click', () => {
  const { asunto, cuerpo } = carta();
  void navigator.clipboard.writeText(`${form.dataset['correo']}\n${asunto}\n\n${cuerpo}`).then(() => (estado.textContent = form.dataset['copiado']!));
});
