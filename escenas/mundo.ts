export type V3 = [number, number, number];

export interface Vista {
  ojo: V3;
  mira: V3;
  lente?: number;
  sol: V3;
  colorSol: V3;
  arriba: V3;
  abajo: V3;
  niebla: V3;
  densa: number;
  rayos?: number;
  disco?: number;
  suave?: number;
  luna?: boolean;
  estrellas?: number;
  aurora?: number;
  nube?: V3;
  agua?: V3;
  expone?: number;
}

/** Color en hexadecimal, costado si es distinto, y cómo es su superficie. */
interface Bloque {
  c: string;
  lado?: string;
  tipo?: 'hojas' | 'agua' | 'farol' | 'brillo' | 'pastito' | 'flor';
  veta?: 'pasto' | 'tablas' | 'ladrillo' | 'tronco' | 'capas';
  luz?: V3;
}

export const BLOQUES = {
  pasto: { c: '#6fa83e', lado: '#7a5638', veta: 'pasto' },
  pastoFrio: { c: '#5f9a6a', lado: '#70543c', veta: 'pasto' },
  pastoRosa: { c: '#84b84c', lado: '#7a5638', veta: 'pasto' },
  nieve: { c: '#f1f6fb', lado: '#7c6450', veta: 'pasto' },
  nieveLisa: { c: '#f1f6fb' },
  tierra: { c: '#7a5638' },
  camino: { c: '#a08a52', lado: '#7a5638' },
  piedra: { c: '#84868a' },
  piedraOscura: { c: '#4a4c52' },
  adoquin: { c: '#8b8b8b', veta: 'ladrillo' },
  ladrillo: { c: '#74767b', veta: 'ladrillo' },
  musgo: { c: '#62803a' },
  arena: { c: '#e6d6a0' },
  arenisca: { c: '#dcca90', veta: 'capas' },
  areniscaTallada: { c: '#e4d49c', veta: 'ladrillo' },
  barro: { c: '#a85f3c', veta: 'capas' },
  barroNaranja: { c: '#c8783a', veta: 'capas' },
  barroClaro: { c: '#d0ab84', veta: 'capas' },
  roble: { c: '#b08f58', lado: '#6a5030', veta: 'tronco' },
  abeto: { c: '#80603a', lado: '#3e2c1a', veta: 'tronco' },
  cerezo: { c: '#dba8a0', lado: '#3c2430', veta: 'tronco' },
  palma: { c: '#b08f58', lado: '#8f6f48', veta: 'tronco' },
  tablas: { c: '#b58f58', veta: 'tablas' },
  tablasOscuras: { c: '#6e4c2c', veta: 'tablas' },
  tejas: { c: '#4d3420', veta: 'tablas' },
  tejasRojas: { c: '#9a4434', veta: 'ladrillo' },
  tejasAzules: { c: '#3d6672', veta: 'ladrillo' },
  cal: { c: '#e9e2d2' },
  lanaRoja: { c: '#b2352c' },
  hojas: { c: '#4d8a2a', tipo: 'hojas' },
  hojasClaras: { c: '#6aa436', tipo: 'hojas' },
  hojasAbeto: { c: '#35603c', tipo: 'hojas' },
  hojasCerezo: { c: '#f2a9c6', tipo: 'hojas' },
  hojasPalma: { c: '#56a034', tipo: 'hojas' },
  helecho: { c: '#6aa63c', tipo: 'pastito' },
  liana: { c: '#5c8a34', tipo: 'hojas' },
  petalos: { c: '#f5b6cf', lado: '#7a5638', veta: 'pasto' },
  trigo: { c: '#d6b04a', tipo: 'pastito' },
  cactus: { c: '#6ea044', lado: '#4c8032', veta: 'tronco' },
  amapola: { c: '#d0322a', tipo: 'flor' },
  diente: { c: '#f2cf3a', tipo: 'flor' },
  lirio: { c: '#3f7a30' },
  florRosa: { c: '#ee6fb6', tipo: 'flor' },
  agua: { c: '#2f6ea0', tipo: 'agua' },
  hielo: { c: '#a4c8f2' },
  infierno: { c: '#6c3634' },
  infiernoRojo: { c: '#8a2a22' },
  ladrilloInfierno: { c: '#34181c', veta: 'ladrillo' },
  arenaAlmas: { c: '#4c382c' },
  basalto: { c: '#4a484e', veta: 'tronco' },
  lava: { c: '#ff7a1a', tipo: 'brillo', luz: [3, 0.9, 0.14] },
  piedraLuz: { c: '#ffd27a', tipo: 'farol', luz: [5, 3.1, 1.2] },
  farol: { c: '#ffcf86', tipo: 'farol', luz: [5.4, 3, 1] },
  ventana: { c: '#ffd890', tipo: 'farol', luz: [3, 1.6, 0.55] },
  baya: { c: '#ffb050', tipo: 'farol', luz: [4.4, 1.9, 0.4] },
  finPiedra: { c: '#e2e4a8' },
  obsidiana: { c: '#1b1426' },
  purpura: { c: '#a67aa8', veta: 'ladrillo' },
  coral: { c: '#7c5a80' },
  coralFlor: { c: '#c49ac6' },
  cristal: { c: '#ffb0f4', tipo: 'farol', luz: [5, 2, 5.4] },
  amatista: { c: '#9a70d4' },
} satisfies Record<string, Bloque>;

export type Nombre = keyof typeof BLOQUES;
const NOMBRES = Object.keys(BLOQUES) as Nombre[];
const NUMERO = Object.fromEntries(NOMBRES.map((n, i) => [n, i + 1])) as Record<Nombre, number>;
const lineal = (hex: string): V3 => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as V3;

function azar(semilla: string): () => number {
  let h = 2166136261;
  for (const c of semilla) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9;
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
}

export class Mundo {
  readonly datos: Uint8Array;
  readonly luces: { p: V3; c: V3 }[] = [];
  readonly r: () => number;
  private readonly tablas = new Map<number, number>();

  constructor(readonly w: number, readonly h: number, readonly d: number, private readonly semilla: string) {
    this.datos = new Uint8Array(w * h * d);
    this.r = azar(semilla);
  }

  paleta(): Float32Array {
    const v = new Float32Array(256 * 3 * 4);
    NOMBRES.forEach((n, k) => {
      const b: Bloque = BLOQUES[n];
      const i = (k + 1) * 4;
      const tipo = { hojas: 1, agua: 2, farol: 3, brillo: 4, pastito: 5, flor: 6 };
      const veta = { pasto: 1, tablas: 2, ladrillo: 3, tronco: 4, capas: 5 };
      v.set([...lineal(b.c), b.tipo ? tipo[b.tipo] : 0], i);
      v.set(b.luz ?? [0, 0, 0], i + 1024);
      v.set([...lineal(b.lado ?? b.c), b.veta ? veta[b.veta] : 0], i + 2048);
    });
    return v;
  }

  private dentro(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.h && z < this.d;
  }

  pon(x: number, y: number, z: number, n: Nombre | null, soloAire = false): void {
    [x, y, z] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    if (!this.dentro(x, y, z)) return;
    const i = x + this.w * (y + this.h * z);
    if (soloAire && this.datos[i]) return;
    this.datos[i] = n ? NUMERO[n] : 0;
  }

  hay(x: number, y: number, z: number): Nombre | null {
    [x, y, z] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    return this.dentro(x, y, z) ? (NOMBRES[this.datos[x + this.w * (y + this.h * z)]! - 1] ?? null) : null;
  }

  caja(x: number, y: number, z: number, w: number, h: number, d: number, n: Nombre | null): void {
    for (let k = 0; k < d; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.pon(x + i, y + j, z + k, n);
  }

  /** Aire alrededor de la cámara, para que ninguna hoja tape la foto. */
  despejar([x, y, z]: V3, r: number, largo: number): void {
    for (let k = 0; k < largo; k++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if ((this.hay(x + i, y + j, z + k) ?? 'x').startsWith('hojas')) this.pon(x + i, y + j, z + k, null);
  }

  /** El bloque alumbra lo de alrededor. Entran 48 por escena. */
  farol(x: number, y: number, z: number, n: Nombre, fuerza = 9): void {
    this.pon(x, y, z, n);
    const luz = (BLOQUES[n] as Bloque).luz!;
    this.luces.push({ p: [Math.floor(x) + 0.5, Math.floor(y) + 0.5, Math.floor(z) + 0.5], c: luz.map((c) => c * fuerza) as V3 });
  }

  /** En las cuevas se busca desde abajo del techo. */
  suelo(x: number, z: number, desde = this.h - 1): number {
    for (let y = desde; y >= 0; y--) {
      const b = this.hay(x, y, z);
      if (b && !['hojas', 'pastito', 'flor'].includes((BLOQUES[b] as Bloque).tipo ?? '')) return y;
    }
    return -1;
  }

  private nudo(x: number, z: number, k: number): number {
    const c = x * 374761393 + z * 668265263 + k * 982451653;
    let v = this.tablas.get(c);
    if (v === undefined) this.tablas.set(c, (v = azar(`${this.semilla}${x},${z},${k}`)()));
    return v;
  }

  ruido(x: number, z: number, escala: number, k = 0): number {
    const [u, v] = [x / escala, z / escala];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const s = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
    const [a, b] = [s(u - i), s(v - j)];
    return (this.nudo(i, j, k) * (1 - a) + this.nudo(i + 1, j, k) * a) * (1 - b) + (this.nudo(i, j + 1, k) * (1 - a) + this.nudo(i + 1, j + 1, k) * a) * b;
  }

  monte(x: number, z: number, escala: number, k = 0): number {
    return this.ruido(x, z, escala, k) * 0.6 + this.ruido(x, z, escala / 2.1, k + 1) * 0.27 + this.ruido(x, z, escala / 4.5, k + 2) * 0.13;
  }

  terreno(alto: (x: number, z: number) => number, de: (x: number, y: number, z: number, tope: number) => Nombre, mar = -1): void {
    for (let z = 0; z < this.d; z++) {
      for (let x = 0; x < this.w; x++) {
        const t = Math.max(0, Math.min(this.h - 2, Math.round(alto(x, z))));
        for (let y = 0; y <= Math.max(t, mar); y++) this.pon(x, y, z, y <= t ? de(x, y, z, t) : 'agua');
      }
    }
  }

  bola(x: number, y: number, z: number, rx: number, ry: number, n: Nombre, rota = 0.2): void {
    for (let k = -Math.ceil(rx); k <= rx; k++) for (let j = -Math.ceil(ry); j <= ry; j++) for (let i = -Math.ceil(rx); i <= rx; i++) {
      const e = (i * i + k * k) / (rx * rx) + (j * j) / (ry * ry);
      if (e < 1 - this.r() * rota) this.pon(x + i, y + j, z + k, n, true);
    }
  }

  arbol(x: number, z: number, n: Nombre = 'hojas', tronco: Nombre = 'roble', alto = 5 + Math.floor(this.r() * 3)): void {
    const y = this.suelo(x, z) + 1;
    for (let i = 0; i < alto; i++) this.pon(x, y + i, z, tronco);
    for (let j = alto - 3; j <= alto; j++) {
      const w = j < alto - 1 ? 2 : 1;
      for (let k = -w; k <= w; k++) for (let i = -w; i <= w; i++) {
        if (Math.abs(i) === w && Math.abs(k) === w && (j === alto || this.r() < 0.5)) continue;
        this.pon(x + i, y + j, z + k, n, true);
      }
    }
  }

  arbolon(x: number, z: number, n: Nombre, tronco: Nombre, alto: number, copa: number): void {
    const y = this.suelo(x, z) + 1;
    this.caja(x, y - 1, z, 2, alto, 2, tronco);
    const ramas = 4 + Math.floor(this.r() * 3);
    for (let i = 0; i < ramas; i++) {
      const a = (i / ramas) * 6.283 + this.r();
      const l = copa * (0.6 + this.r() * 0.35);
      for (let t = 0; t < l; t++) this.pon(x + Math.cos(a) * t, y + alto - 5 + t * 0.55, z + Math.sin(a) * t, tronco);
      this.bola(x + Math.cos(a) * l, y + alto - 4 + l * 0.55, z + Math.sin(a) * l, copa * 0.62, copa * 0.4, n);
    }
    this.bola(x + 0.5, y + alto + copa * 0.25, z + 0.5, copa * 0.8, copa * 0.55, n);
  }

  pino(x: number, z: number, alto: number, nevado = false): void {
    const y = this.suelo(x, z) + 1;
    for (let i = 0; i < alto - 1; i++) this.pon(x, y + i, z, 'abeto');
    for (let j = 2; j <= alto; j++) {
      const desde = alto - j;
      const w = desde === 0 ? 0 : Math.min(5, Math.max(1, Math.floor(desde * 0.32) + (desde % 3 === 0 ? 0 : desde % 3 === 1 ? 1 : 0)));
      for (let k = -w; k <= w; k++) for (let i = -w; i <= w; i++) {
        if (Math.hypot(i, k) > w + 0.35) continue;
        this.pon(x + i, y + j, z + k, 'hojasAbeto', true);
      }
    }
    if (!nevado) return;
    for (let k = -6; k <= 6; k++) for (let i = -6; i <= 6; i++) {
      for (let j = alto + 1; j > 0; j--) {
        if (this.hay(x + i, y + j, z + k) !== 'hojasAbeto') continue;
        if (this.r() < 0.8) this.pon(x + i, y + j, z + k, 'nieveLisa');
        break;
      }
    }
  }

  /** Techo a dos aguas de frente a la cámara, paredes con vigas, ventanas prendidas y puerta. */
  casa(x: number, z: number, w: number, d: number, h: number, pared: Nombre, techo: Nombre, viga: Nombre = 'abeto', prendida = true): void {
    const y = this.suelo(x + w / 2, z) + 1;
    this.caja(x, y - 4, z, w, 4, d, 'adoquin');
    this.caja(x, y, z, w, h, d, pared);
    this.caja(x + 1, y, z + 1, w - 2, h, d - 2, null);
    for (const [i, k] of [[0, 0], [w - 1, 0], [0, d - 1], [w - 1, d - 1]] as const) this.caja(x + i, y, z + k, 1, h, 1, viga);
    for (let j = 0; j <= Math.ceil(w / 2); j++) {
      this.caja(x + j - 1, y + h + j - 1, z - 1, 1, 1, d + 2, techo);
      this.caja(x + w - j, y + h + j - 1, z - 1, 1, 1, d + 2, techo);
      if (j > 0 && w - 2 * j > 0) for (const k of [0, d - 1]) this.caja(x + j, y + h + j - 1, z + k, w - 2 * j, 1, 1, pared);
    }
    const centro = Math.floor(w / 2);
    this.caja(x + centro, y, z, 1, 2, 1, 'tablasOscuras');
    const ventana = (i: number, j: number, k: number): void => (prendida ? this.farol(x + i, y + j, z + k, 'ventana', 2.6) : this.pon(x + i, y + j, z + k, 'hielo'));
    for (let i = 2; i < w - 1; i += 3) if (Math.abs(i - centro) > 0) ventana(i, 1, 0);
    for (let k = 2; k < d - 1; k += 3) ventana(0, 1, k);
    if (w > 8) ventana(centro, h + 1, 0);
  }

  poste(x: number, z: number, n: Nombre = 'abeto', alto = 3, fuerza = 10): void {
    const y = this.suelo(x, z) + 1;
    this.caja(x, y, z, 1, alto, 1, n);
    this.farol(x, y + alto, z, 'farol', fuerza);
  }

  flores(x0: number, z0: number, w: number, d: number, n: number, cuales: Nombre[], sobre: Nombre[], desde?: number): void {
    for (let i = 0; i < n; i++) {
      const [x, z] = [x0 + this.r() * w, z0 + this.r() * d];
      const y = this.suelo(x, z, desde);
      const b = this.hay(x, y, z);
      if (b && sobre.includes(b) && !this.hay(x, y + 1, z)) this.pon(x, y + 1, z, cuales[Math.floor(this.r() * cuales.length)]!);
    }
  }
}
