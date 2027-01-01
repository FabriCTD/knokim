/** Lo único que hay que tocar el día que el repositorio sea público. */
export const REPO = 'FabriCTD/knokim';

/** Con `true`, el botón baja el instalador aunque GitHub no conteste. Con `false`, la página se fija sola si ya hay uno. */
export const PUBLICADO: boolean = false;

export const INSTALADOR = 'Knokim-instalador.exe';
export const DESCARGA = `https://github.com/${REPO}/releases/latest/download/${INSTALADOR}`;
export const CODIGO = `https://github.com/${REPO}`;
export const ULTIMA = `https://api.github.com/repos/${REPO}/releases/latest`;
