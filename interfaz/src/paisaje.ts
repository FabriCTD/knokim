/** Fondo para un perfil que todavía no tiene fotos: un horizonte de bloques, distinto para cada nombre. */
// Cielo arriba, cielo abajo, sol y terreno: tono, saturación y luz.
type Color = [number, number, number];
const HORAS: [Color, Color, Color, Color][] = [
  [[222, 48, 24], [22, 82, 62], [44, 95, 76], [262, 24, 34]],
  [[205, 62, 38], [196, 58, 72], [50, 90, 88], [128, 30, 36]],
  [[236, 46, 13], [218, 44, 34], [210, 30, 88], [212, 28, 27]],
  [[338, 38, 28], [32, 78, 68], [40, 95, 84], [342, 26, 32]],
  [[186, 46, 24], [164, 42, 58], [58, 80, 84], [178, 30, 28]],
  [[14, 56, 26], [38, 88, 64], [46, 95, 82], [16, 32, 30]],
];

const hechos = new Map<string, string>();

function azar(semilla: string): () => number {
  let h = 2166136261;
  for (const c of semilla) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9;
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
}

export function paisaje(semilla: string, ancho = 1280): string {
  const clave = `${semilla} ${ancho}`;
  const listo = hechos.get(clave);
  if (listo) return listo;
  const r = azar(semilla);
  const columnas = 80;
  const filas = 45;
  const chico = document.createElement('canvas');
  [chico.width, chico.height] = [columnas, filas];
  const g = chico.getContext('2d')!;
  const [alto1, bajo1, sol1, tierra] = HORAS[Math.floor(r() * HORAS.length)]!;
  const bloque = (x: number, y: number, h: number, s: number, l: number): void => {
    g.fillStyle = `hsl(${h} ${s}% ${l}%)`;
    g.fillRect(x, y, 1, 1);
  };
  for (let y = 0; y < filas; y++) {
    for (let x = 0; x < columnas; x++) {
      const k = Math.min(1, Math.floor(y / 2) / 13);
      // El tono va por el camino corto: del azul al naranja se pasa por el violeta y no por el verde.
      const giro = ((bajo1[0] - alto1[0] + 540) % 360) - 180;
      bloque(x, y, alto1[0] + giro * k, alto1[1] + (bajo1[1] - alto1[1]) * k, alto1[2] + (bajo1[2] - alto1[2]) * k + r() * 1.4);
    }
  }
  const [sx, sy, sol] = [48 + Math.floor(r() * 22), 6 + Math.floor(r() * 8), 6];
  g.fillStyle = `hsl(${sol1[0]} ${sol1[1]}% ${sol1[2]}%)`;
  g.fillRect(sx, sy, sol, sol);
  for (let capa = 0; capa < 4; capa++) {
    const [f1, f2, p1, p2] = [0.05 + r() * 0.05, 0.13 + r() * 0.1, r() * 9, r() * 9];
    for (let x = 0; x < columnas; x++) {
      const alto = Math.round(20 + capa * 6 + Math.sin(x * f1 + p1) * (6 - capa) + Math.sin(x * f2 + p2) * 2.4);
      for (let y = Math.max(0, alto); y < filas; y++) {
        const borde = y === alto ? 9 : 0;
        bloque(x, y, tierra[0] - capa * 4, tierra[1], tierra[2] + 8 - capa * 7.5 + borde + r() * 2.4 - Math.min(5, (y - alto) * 0.3));
      }
    }
  }
  const c = document.createElement('canvas');
  [c.width, c.height] = [ancho, (ancho * filas) / columnas];
  const grande = c.getContext('2d')!;
  grande.imageSmoothingEnabled = false;
  grande.drawImage(chico, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/png');
  hechos.set(clave, url);
  return url;
}
