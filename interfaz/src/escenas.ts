/** Los fondos que vienen con Knokim. Son mundos hechos por código en `escenas/`, guardados como fotos. */
export const ESCENAS = ['valle', 'aurora', 'aldea', 'islas', 'cerezos', 'nether', 'cueva', 'desierto', 'end', 'bosque'] as const;
export type Escena = (typeof ESCENAS)[number];

export const esEscena = (x: string): x is Escena => (ESCENAS as readonly string[]).includes(x);

export const urlEscena = (cual: Escena, ancho: number): string => `escenas/${cual}${ancho > 0 && ancho <= 320 ? '-chica' : ''}.webp`;

/** Siempre la misma para el mismo perfil. */
export function escenaDe(id: string): Escena {
  let h = 0;
  for (const c of id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return ESCENAS[h % ESCENAS.length]!;
}
