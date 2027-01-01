/** Los fondos que vienen con Knokim: capturas de Minecraft con shaders libres. De quién es cada una está en CREDITOS.md. */
export const ESCENAS = ['valle', 'aurora', 'aldea', 'islas', 'cerezos', 'nether', 'montana', 'bosque', 'noche', 'end', 'laguna', 'nevada', 'almas', 'cueva', 'desierto', 'hielo'] as const;
export type Escena = (typeof ESCENAS)[number];

export const esEscena = (x: string): x is Escena => (ESCENAS as readonly string[]).includes(x);

export const urlEscena = (cual: Escena, ancho: number): string => `escenas/${cual}${ancho > 0 && ancho <= 320 ? '-chica' : ''}.webp`;

/** Siempre la misma para el mismo perfil. */
export function escenaDe(id: string): Escena {
  let h = 0;
  for (const c of id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return ESCENAS[h % ESCENAS.length]!;
}

/** Quién sacó las fotos, para mostrarlo en Acerca de. */
export const AUTORES: [shader: string, autor: string, pagina: string][] = [
  ['Glimmer', 'jbritain', 'https://modrinth.com/shader/glimmer-shaders'],
  ['Aurora Fantasy', 'in2bubble', 'https://modrinth.com/shader/aurora-fantasy'],
  ['Forget-Me-Not Shaders', 'ambrosia', 'https://modrinth.com/shader/forgetmenot'],
  ['E-LITE shaders', 'Entokito', 'https://modrinth.com/shader/lite-shaders'],
  ['MakeUp - Ultra Fast', 'KDXavier', 'https://modrinth.com/shader/makeup-ultra-fast-shaders'],
  ['Sundial Lite', 'GeForceLegend', 'https://modrinth.com/shader/sundial-lite'],
  ['Baked Potato Shaders', 'GenWasTaken', 'https://modrinth.com/shader/baked-potato-shaders'],
  ['Pixel Perfect', 'epcr', 'https://modrinth.com/shader/pixel-perfect-shaders'],
];
