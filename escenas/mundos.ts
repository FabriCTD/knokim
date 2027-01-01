import { Mundo, type Nombre, type Vista } from './mundo.ts';

interface Escena {
  mundo: Mundo;
  vista: Vista;
  muestras: number;
}

const suave = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const MUNDOS = {
  valle(): Escena {
    const m = new Mundo(200, 96, 220, 'valle');
    const rio = (z: number): number => 92 + Math.sin(z / 24) * 15 + Math.sin(z / 11) * 4;
    const alto = (x: number, z: number): number => {
      const r = Math.abs(x - rio(z));
      const lado = suave(9, 62, r);
      return 11 + suave(3, 9, r) * 5 + lado * (8 + m.monte(x, z, 46) * 26) + suave(120, 205, z) * m.monte(x, z, 38, 5) * 46;
    };
    m.terreno(alto, (x, y, z, t) => (t > 54 + m.ruido(x, z, 9, 8) * 8 ? 'piedra' : y === t ? (t < 15 ? 'arena' : 'pasto') : y > t - 4 ? 'tierra' : 'piedra'), 14);
    for (let i = 0; i < 210; i++) {
      const [x, z] = [m.r() * 200, 34 + m.r() * 176];
      if (Math.abs(x - rio(z)) < 13 || m.suelo(x, z) > 56 || (x > 112 && x < 150 && z > 46 && z < 84)) continue;
      if (m.r() < 0.24) m.arbolon(x, z, 'hojas', 'roble', 8 + m.r() * 4, 5);
      else m.arbol(x, z, m.r() < 0.5 ? 'hojas' : 'hojasClaras');
    }
    m.casa(122, 62, 11, 12, 5, 'tablas', 'tejas', 'roble');
    m.casa(137, 70, 8, 9, 4, 'cal', 'tejas', 'roble');
    m.caja(124, m.suelo(124, 60) + 1, 72, 2, 17, 2, 'adoquin');
    m.flores(40, 8, 130, 90, 3200, ['helecho', 'helecho', 'helecho', 'helecho', 'amapola', 'diente'], ['pasto']);
    m.despejar([84, 33, 2], 7, 26);
    return { mundo: m, muestras: 500, vista: { ojo: [84, 33, 2], mira: [106, 25, 80], lente: 52, sol: [-0.62, 0.42, 0.34], colorSol: [5, 3.7, 2.2], arriba: [0.07, 0.25, 0.74], abajo: [0.55, 0.72, 0.88], niebla: [0.42, 0.55, 0.72], densa: 0.0014, rayos: 0.02, nube: [1.25, 1.2, 1.14], expone: 0.6 } };
  },

  islas(): Escena {
    const m = new Mundo(200, 72, 220, 'islas');
    const isla = (x: number, z: number, cx: number, cz: number, rx: number, a: number): number => {
      const d = Math.hypot((x - cx) / rx, (z - cz) / (rx * 0.72)) + (m.ruido(x, z, 11) - 0.5) * 0.35;
      return d < 1.5 ? (1 - d) * a : -99;
    };
    const alto = (x: number, z: number): number => 2 + m.ruido(x, z, 20) * 4 + Math.max(0, 5 + isla(x, z, 128, 66, 36, 15), isla(x, z, 50, 138, 24, 21) + 5, isla(x, z, 170, 190, 30, 34) + 5, isla(x, z, 14, 60, 12, 12) + 5);
    m.terreno(alto, (_x, y, _z, t) => (t < 16 ? 'arena' : y === t ? 'pasto' : y > t - 3 ? 'tierra' : 'piedra'), 13);
    const palma = (x: number, z: number, a: number, giro: number): void => {
      const y = m.suelo(x, z) + 1;
      let [px, pz] = [x, z];
      for (let i = 0; i < a; i++) {
        [px, pz] = [x + Math.cos(giro) * (i * i) / (a * 3.4), z + Math.sin(giro) * (i * i) / (a * 3.4)];
        m.pon(px, y + i, pz, 'palma');
      }
      for (let k = 0; k < 8; k++) {
        const g = (k / 8) * 6.283 + 0.3;
        for (let t = 0; t < 7; t++) {
          const caida = Math.round(0.9 - t * t * 0.085);
          m.pon(px + Math.cos(g) * t, y + a + caida, pz + Math.sin(g) * t, 'hojasPalma', true);
          if (t < 5) m.pon(px + Math.cos(g) * t + 0.6, y + a + caida, pz + Math.sin(g) * t + 0.6, 'hojasPalma', true);
        }
      }
    };
    for (const [x, z, a, g] of [[112, 50, 12, 3.6], [120, 46, 9, 4.5], [134, 52, 14, 5.6], [146, 62, 11, 0.2], [126, 68, 13, 2], [104, 62, 9, 3], [50, 128, 12, 4], [60, 134, 10, 5.5], [40, 134, 11, 3], [14, 56, 9, 4.6]] as const) palma(x, z, a, g);
    m.casa(128, 66, 9, 8, 4, 'tablas', 'hojasPalma' as Nombre, 'palma');
    for (let i = 0; i < 20; i++) m.caja(117, 14, 22 + i, 3, 1, 1, i % 5 === 4 ? 'tablasOscuras' : 'tablas');
    for (const z of [22, 29, 36]) for (const x of [116, 120]) m.caja(x, 2, z, 1, 14, 1, 'palma');
    m.caja(104, 13, 24, 4, 1, 9, 'tablasOscuras');
    for (const x of [103, 108]) m.caja(x, 14, 24, 1, 1, 9, 'tablas');
    m.caja(104, 14, 33, 4, 1, 1, 'tablas');
    m.caja(104, 14, 23, 4, 1, 1, 'tablas');
    m.flores(90, 40, 70, 50, 420, ['helecho', 'florRosa', 'helecho', 'helecho'], ['pasto']);
    m.despejar([84, 23, 0], 7, 26);
    return { mundo: m, muestras: 450, vista: { ojo: [84, 23, 0], mira: [108, 17, 62], lente: 54, sol: [-0.5, 0.62, -0.25], colorSol: [5.2, 4.5, 3.4], arriba: [0.05, 0.27, 0.8], abajo: [0.45, 0.76, 0.95], niebla: [0.4, 0.66, 0.86], densa: 0.0012, nube: [1.15, 1.14, 1.12], agua: [0.5, 0.11, 0.075], expone: 0.55 } };
  },

  aurora(): Escena {
    const m = new Mundo(200, 110, 230, 'aurora');
    const lago = (x: number, z: number): number => Math.hypot((x - 74) / 40, (z - 62) / 27) + (m.ruido(x, z, 13) - 0.5) * 0.3;
    const alto = (x: number, z: number): number => {
      const l = lago(x, z);
      return 14 + suave(0.95, 1.5, l) * (4 + m.monte(x, z, 34) * 11) + suave(120, 200, z) * (14 + m.monte(x, z, 52, 4) ** 1.5 * 96);
    };
    m.terreno(alto, (x, y, z, t) => (y === t && lago(x, z) < 1 ? 'hielo' : t > 44 && Math.abs(alto(x + 1, z) - alto(x - 1, z)) + Math.abs(alto(x, z + 1) - alto(x, z - 1)) > 4.4 ? 'piedra' : y === t ? 'nieve' : y > t - 3 ? 'tierra' : 'piedra'));
    for (let i = 0; i < 230; i++) {
      const [x, z] = [m.r() * 200, 20 + m.r() * 140];
      if (lago(x, z) < 1.25 || (x > 118 && x < 146 && z > 48 && z < 82) || (z < 44 && x > 60 && x < 130) || m.suelo(x, z) > 46) continue;
      m.pino(x, z, 11 + m.r() * 12, true);
    }
    m.casa(124, 62, 13, 12, 5, 'tablasOscuras', 'nieveLisa', 'abeto');
    m.caja(133, m.suelo(130, 60) + 1, 68, 2, 15, 2, 'adoquin');
    m.poste(119, 58);
    m.poste(104, 52);
    m.despejar([82, 28, 4], 7, 26);
    return { mundo: m, muestras: 900, vista: { ojo: [82, 28, 4], mira: [102, 32, 70], lente: 58, sol: [-0.55, 0.6, -0.4], colorSol: [0.34, 0.46, 0.72], arriba: [0.012, 0.03, 0.085], abajo: [0.05, 0.12, 0.2], niebla: [0.05, 0.1, 0.16], densa: 0.002, estrellas: 1.6, aurora: 0.85, luna: true, disco: 0.04, expone: 1.25 } };
  },

  cerezos(): Escena {
    const m = new Mundo(200, 90, 220, 'cerezos');
    const arroyo = (z: number): number => 84 + Math.sin(z / 19) * 11;
    const alto = (x: number, z: number): number => {
      const r = Math.abs(x - arroyo(z));
      return 12 + suave(2, 8, r) * 5 + suave(8, 70, r) * m.monte(x, z, 40) * 26 + suave(130, 210, z) * m.monte(x, z, 44, 5) * 52;
    };
    m.terreno(alto, (x, y, z, t) => (y === t ? (t < 15 ? 'arena' : m.ruido(x, z, 7, 3) > 0.62 ? 'petalos' : 'pastoRosa') : y > t - 4 ? 'tierra' : 'piedra'), 14);
    for (const [x, z, a, c] of [[112, 52, 12, 9], [56, 64, 12, 9], [132, 70, 14, 10], [108, 92, 12, 9], [44, 98, 13, 9], [150, 50, 11, 8], [70, 112, 12, 8], [140, 112, 13, 10], [172, 84, 13, 9], [24, 76, 12, 9], [98, 132, 12, 8], [60, 146, 12, 9], [126, 150, 12, 9], [164, 136, 12, 9], [22, 130, 12, 9], [180, 120, 12, 9]] as const) {
      if (Math.abs(x - arroyo(z)) > 7) m.arbolon(x, z, 'hojasCerezo', 'cerezo', a, c);
    }
    const puente = 60;
    const cx = Math.round(arroyo(puente));
    for (let i = -11; i <= 11; i++) {
      const y = 18 + Math.round(Math.cos((i / 11) * 1.57) * 4);
      m.caja(cx + i, y, puente, 1, 1, 5, 'tablasOscuras');
      for (const k of [0, 4]) m.caja(cx + i, y + 1, puente + k, 1, i % 3 === 0 ? 2 : 1, 1, 'lanaRoja');
    }
    m.casa(128, 88, 13, 11, 5, 'cal', 'tejasAzules', 'cerezo');
    for (const [x, z] of [[100, 48], [99, 70], [122, 82]] as const) m.poste(x, z, 'cerezo', 2, 7);
    m.flores(40, 10, 140, 120, 3600, ['helecho', 'florRosa', 'helecho', 'helecho'], ['pastoRosa', 'petalos']);
    m.despejar([76, 31, 6], 7, 26);
    return { mundo: m, muestras: 550, vista: { ojo: [76, 31, 6], mira: [97, 26, 66], lente: 56, sol: [0.5, 0.36, 0.5], colorSol: [5.2, 3.5, 2.7], arriba: [0.16, 0.3, 0.74], abajo: [0.92, 0.6, 0.66], niebla: [0.62, 0.44, 0.52], densa: 0.0022, rayos: 0.04, nube: [1.3, 1, 1.05], expone: 0.56 } };
  },

  aldea(): Escena {
    const m = new Mundo(200, 90, 220, 'aldea');
    const plano = (x: number, z: number): number => suave(0.75, 1.35, Math.hypot((x - 104) / 64, (z - 72) / 46));
    const alto = (x: number, z: number): number => 16 + plano(x, z) * m.monte(x, z, 40) * 20 + suave(130, 210, z) * m.monte(x, z, 46, 5) * 54;
    const calle = (x: number, z: number): boolean => Math.abs(x - 98 - Math.sin(z / 15) * 5) < 2.6 && z < 128 ? true : Math.abs(z - 70 - Math.sin(x / 13) * 3) < 2.2 && x > 48 && x < 166;
    m.terreno(alto, (x, y, z, t) => (y === t ? (calle(x, z) ? 'camino' : 'pasto') : y > t - 4 ? 'tierra' : 'piedra'));
    m.casa(108, 48, 12, 11, 5, 'cal', 'tejas', 'abeto');
    m.casa(74, 50, 11, 10, 5, 'tablas', 'tejasRojas', 'roble');
    m.casa(130, 54, 10, 12, 5, 'adoquin', 'tejas', 'abeto');
    m.casa(112, 80, 15, 13, 7, 'cal', 'tejasRojas', 'abeto');
    m.casa(70, 82, 12, 12, 5, 'cal', 'tejas', 'roble');
    m.casa(136, 88, 11, 11, 5, 'tablas', 'tejas', 'roble');
    const ty = m.suelo(92, 104) + 1;
    m.caja(84, ty - 2, 102, 9, 27, 9, 'ladrillo');
    for (let j = 0; j < 6; j++) m.caja(83 + j, ty + 25 + j * 2, 101 + j, 11 - j * 2, 2, 11 - j * 2, 'tejasAzules');
    m.farol(88, ty + 19, 102, 'ventana', 6);
    m.farol(88, ty + 11, 102, 'ventana', 4);
    for (let z = 34; z < 46; z++) for (let x = 126; x < 148; x++) {
      const y = m.suelo(x, z);
      m.pon(x, y, z, x % 7 === 3 ? 'agua' : 'tierra');
      if (x % 7 !== 3) m.pon(x, y + 1, z, 'trigo');
    }
    for (const [x, z] of [[93, 40], [103, 58], [92, 66], [105, 76], [124, 67], [70, 66], [94, 92], [146, 74]] as const) m.poste(x, z, 'abeto', 3, 13);
    for (let i = 0; i < 130; i++) {
      const [x, z] = [m.r() * 200, 30 + m.r() * 160];
      if (plano(x, z) < 0.25) continue;
      if (m.r() < 0.3) m.arbolon(x, z, 'hojas', 'roble', 9, 5);
      else m.arbol(x, z);
    }
    m.flores(50, 10, 110, 100, 1800, ['helecho', 'helecho', 'helecho', 'amapola', 'diente'], ['pasto']);
    m.despejar([82, 33, 6], 7, 26);
    return { mundo: m, muestras: 1000, vista: { ojo: [82, 33, 6], mira: [104, 26, 66], lente: 54, sol: [0.62, 0.3, 0.9], colorSol: [0.36, 0.48, 0.8], arriba: [0.008, 0.016, 0.055], abajo: [0.035, 0.05, 0.13], niebla: [0.024, 0.032, 0.075], densa: 0.0026, rayos: 0.03, estrellas: 1.5, luna: true, disco: 0.045, expone: 1.15 } };
  },

  desierto(): Escena {
    const m = new Mundo(210, 100, 230, 'desierto');
    const duna = (x: number, z: number): number => 14 + m.monte(x, z, 38) * 13 + Math.abs(Math.sin((x + z * 0.5) / 17 + m.ruido(x, z, 30) * 3)) * 3;
    const mesa = (x: number, z: number): number => (m.ruido(x, z, 34, 7) + suave(160, 225, z) * 0.34 - suave(150, 60, z) * 0.6 > 0.62 ? 30 + m.ruido(x, z, 16, 9) * 18 : 0);
    const capas: Nombre[] = ['barro', 'barro', 'barroNaranja', 'barroClaro', 'barro', 'barroNaranja', 'barroNaranja', 'barroClaro'];
    const llano = (x: number, z: number): number => suave(38, 52, Math.hypot(x - 132, z - 100));
    m.terreno((x, z) => 19 * (1 - llano(x, z)) + llano(x, z) * (duna(x, z) + mesa(x, z)), (x, y, z, t) => (mesa(x, z) && y > 24 && t > 34 ? capas[Math.floor(y / 2 + m.ruido(x, z, 25) * 2) % capas.length]! : y > t - 4 ? 'arena' : 'arenisca'));
    for (let i = 0; i < 27; i++) m.caja(105 + i, 19 + i, 73 + i, 54 - i * 2, 1, 54 - i * 2, i % 6 === 5 ? 'areniscaTallada' : 'arenisca');
    m.caja(126, 19, 71, 12, 11, 8, 'areniscaTallada');
    m.caja(124, 29, 70, 16, 2, 9, 'barroNaranja');
    m.caja(130, 20, 70, 4, 6, 8, null);
    m.farol(128, 24, 70, 'farol', 9);
    m.farol(135, 24, 70, 'farol', 9);
    for (const x of [112, 150]) {
      m.caja(x, 19, 62, 4, 15, 4, 'areniscaTallada');
      m.caja(x - 1, 34, 61, 6, 1, 6, 'barroNaranja');
      m.caja(x + 1, 35, 63, 2, 2, 2, 'areniscaTallada');
    }
    for (let i = 0; i < 90; i++) {
      const [x, z] = [m.r() * 210, 14 + m.r() * 150];
      const y = m.suelo(x, z);
      if (m.hay(x, y, z) !== 'arena' || y > 34 || (Math.abs(x - 132) < 32 && z > 55 && z < 130)) continue;
      const a = 2 + Math.floor(m.r() * 4);
      m.caja(x, y + 1, z, 1, a, 1, 'cactus');
      if (a > 3 && m.r() < 0.6) {
        m.pon(x + 1, y + 3, z, 'cactus');
        m.caja(x + 1, y + 3, z, 1, 2, 1, 'cactus');
      }
    }
    for (const [x, z] of [[62, 62], [66, 68]] as const) m.arbol(x, z, 'hojasPalma', 'palma', 8);
    m.despejar([84, 33, 2], 7, 26);
    return { mundo: m, muestras: 450, vista: { ojo: [84, 33, 2], mira: [114, 30, 72], lente: 55, sol: [-0.72, 0.3, -0.12], colorSol: [5.4, 2.7, 1.15], arriba: [0.08, 0.2, 0.52], abajo: [0.95, 0.5, 0.26], niebla: [0.5, 0.3, 0.2], densa: 0.0016, rayos: 0.02, expone: 0.52 } };
  },

  cueva(): Escena {
    const m = new Mundo(170, 90, 190, 'cueva');
    const orilla = (x: number, z: number): number => 78 + Math.sin(z / 14) * 12 - x;
    const piso = (x: number, z: number): number => 11 + suave(4, 20, Math.abs(orilla(x, z)) + m.ruido(x, z, 9) * 6) * (3 + m.monte(x, z, 26) * 9);
    const techo = (x: number, z: number): number => 62 - m.monte(x, z, 30, 6) * 22 - Math.max(0, m.ruido(x, z, 7, 9) - 0.72) * 50;
    const pozo = (x: number, z: number): boolean => Math.hypot((x - 106) / 17, (z - 84) / 17) + m.ruido(x, z, 6, 3) * 0.3 < 1;
    for (let z = 0; z < 190; z++) for (let x = 0; x < 170; x++) {
      const pared = suave(34, 6, Math.min(x, 169 - x)) * 34 + suave(40, 4, 189 - z) * 44;
      const [f, t] = [Math.round(piso(x, z) + pared), Math.round(techo(x, z) - pared * 0.6)];
      for (let y = 0; y < 90; y++) {
        if (y > f && y < t) {
          if (y <= 13) m.pon(x, y, z, 'agua');
          continue;
        }
        if (y >= t && pozo(x, z)) continue;
        if (y === f) m.pon(x, y, z, f < 13 ? 'arena' : 'musgo');
        else m.pon(x, y, z, y === t && m.ruido(x, z, 8, 2) > 0.4 ? 'musgo' : m.ruido(x + y, z - y, 9, 4) > 0.66 ? 'piedraOscura' : 'piedra');
      }
    }
    for (let i = 0; i < 260; i++) {
      const [x, z] = [20 + m.r() * 130, 22 + m.r() * 120];
      let y = 20;
      while (y < 88 && !m.hay(x, y, z)) y++;
      if (y > 84 || pozo(x, z) || m.hay(x, 19, z)) continue;
      const l = 3 + Math.floor(m.r() * (Math.abs(x - 92) < 16 ? 7 : 15));
      for (let j = 1; j <= l && y - j > 20; j++) {
        if (j % 4 === 2 && m.luces.length < 46 && i % 3 === 0) m.farol(x, y - j, z, 'baya', 13);
        else m.pon(x, y - j, z, 'liana');
      }
    }
    m.flores(20, 12, 130, 120, 3000, ['helecho', 'helecho', 'helecho', 'florRosa'], ['musgo'], 32);
    for (const [x, z] of [[113, 76], [97, 88], [117, 94]] as const) m.arbolon(x, z, 'hojasClaras', 'roble', 8, 5);
    for (let i = 0; i < 90; i++) {
      const [x, z] = [30 + m.r() * 100, 14 + m.r() * 120];
      if (m.hay(x, 13, z) === 'agua') m.pon(x, 14, z, 'lirio');
    }
    m.caja(62, 20, 4, 18, 18, 26, null);
    for (let z = 4; z < 30; z++) for (let x = 62; x < 80; x++) if (m.hay(x, 19, z)?.startsWith('piedra')) m.pon(x, 19, z, 'musgo');
    m.flores(62, 10, 24, 26, 90, ['helecho', 'helecho', 'florRosa'], ['musgo'], 32);
    m.despejar([70, 27, 8], 7, 26);
    return { mundo: m, muestras: 1100, vista: { ojo: [70, 27, 8], mira: [92, 24, 74], lente: 60, sol: [0.12, 0.95, 0.16], colorSol: [17, 14, 9], arriba: [1.2, 1.8, 2.4], abajo: [0.6, 0.8, 0.95], niebla: [0.01, 0.04, 0.045], densa: 0.006, rayos: 0.16, agua: [0.3, 0.06, 0.06], expone: 1.7 } };
  },

  nether(): Escena {
    const m = new Mundo(190, 100, 210, 'nether');
    const piso = (x: number, z: number): number => 6 + Math.max(0, m.monte(x, z, 36) - 0.42) * 66 + suave(46, 8, Math.min(x, 189 - x)) * 18 + suave(150, 208, z) * 34;
    const techo = (x: number, z: number): number => 86 - m.monte(x, z, 34, 6) * 26 - Math.max(0, m.ruido(x, z, 8, 9) - 0.68) * 60;
    for (let z = 0; z < 210; z++) for (let x = 0; x < 190; x++) {
      const [f, t] = [Math.round(piso(x, z)), Math.round(techo(x, z))];
      for (let y = 0; y < 100; y++) {
        if (y > f && y < t) {
          if (y <= 14) m.pon(x, y, z, 'lava');
        } else m.pon(x, y, z, y === f && m.ruido(x, z, 12, 3) > 0.62 ? 'infiernoRojo' : m.ruido(x + y * 0.7, z, 10, 4) > 0.74 ? 'arenaAlmas' : 'infierno');
      }
    }
    for (const [x, z, w] of [[62, 92, 3], [124, 128, 5], [150, 84, 3], [28, 128, 4]] as const) m.caja(x, 10, z, w, Math.round(techo(x, z)) - 8, 2, 'lava');
    for (const [x, z] of [[84, 54], [118, 70], [52, 66], [100, 100], [142, 104], [72, 118], [130, 46]] as const) {
      const y = Math.round(techo(x, z));
      m.bola(x, y - 2, z, 3.4, 3.6, 'piedraLuz', 0.6);
      m.luces.push({ p: [x + 0.5, y - 6.5, z + 0.5], c: [120, 68, 24] });
    }
    for (let x = 30; x < 190; x++) {
      m.caja(x, 37, 96, 1, 2, 8, 'ladrilloInfierno');
      for (const z of [96, 103]) m.caja(x, 39, z, 1, x % 4 === 0 ? 3 : 1, 1, 'ladrilloInfierno');
      const a = ((x - 30) % 26) - 13;
      const arco = Math.round(Math.sqrt(Math.max(0, 1 - (a * a) / 169)) * 12);
      m.caja(x, 37 - (12 - arco) - 1, 97, 1, 13 - arco, 6, 'ladrilloInfierno');
      if (Math.abs(a) > 10) m.caja(x, 4, 97, 1, 33, 6, 'ladrilloInfierno');
    }
    m.caja(104, 37, 90, 20, 20, 20, 'ladrilloInfierno');
    for (let i = 0; i < 20; i += 4) for (const z of [90, 109]) m.caja(104 + i, 57, z, 2, 3, 1, 'ladrilloInfierno');
    for (const x of [108, 113, 118]) {
      m.caja(x, 44, 90, 2, 6, 1, null);
      m.farol(x, 45, 91, 'piedraLuz', 5);
      m.farol(x + 1, 45, 91, 'piedraLuz', 5);
    }
    m.despejar([66, 42, 4], 7, 26);
    return { mundo: m, muestras: 1100, vista: { ojo: [66, 42, 4], mira: [92, 37, 80], lente: 60, sol: [0, 1, 0.1], colorSol: [0, 0, 0], arriba: [0.06, 0.01, 0.008], abajo: [0.12, 0.02, 0.01], niebla: [0.12, 0.022, 0.01], densa: 0.0055, expone: 1.1 } };
  },

  end(): Escena {
    const m = new Mundo(200, 120, 210, 'end');
    const isla = (cx: number, cy: number, cz: number, rx: number, hondo: number): void => {
      const borde = Math.ceil(rx * 1.3);
      for (let z = -borde; z <= borde; z++) for (let x = -borde; x <= borde; x++) {
        const d = Math.hypot(x, z) / rx + (m.ruido(cx + x, cz + z, 9) - 0.5) * 0.42;
        if (d >= 1) continue;
        const arriba = Math.round(m.monte(cx + x, cz + z, 22, 3) * 7 * (1 - d * 0.5));
        const abajo = Math.round((1 - d) ** 0.75 * hondo + m.ruido(cx + x, cz + z, 4, 6) * 7);
        for (let y = -abajo; y <= arriba; y++) m.pon(cx + x, cy + y, cz + z, 'finPiedra');
      }
    };
    isla(112, 42, 92, 62, 34);
    isla(26, 62, 128, 17, 13);
    isla(54, 84, 176, 15, 10);
    isla(176, 80, 176, 20, 14);
    isla(18, 34, 62, 10, 9);
    for (const [x, z, r, a] of [[104, 74, 3, 30], [128, 82, 4, 44], [146, 100, 3.4, 34], [90, 104, 3.6, 40], [116, 122, 4, 52], [152, 76, 3, 24], [74, 90, 3, 25]] as const) {
      const y = m.suelo(x, z);
      for (let k = -5; k <= 5; k++) for (let i = -5; i <= 5; i++) if (Math.hypot(i, k) < r) m.caja(x + i, y - 3, z + k, 1, a + 3, 1, 'obsidiana');
      m.caja(x - 1, y + a, z - 1, 3, 1, 3, 'obsidiana');
      m.farol(x, y + a + 2, z, 'cristal', 42);
      for (const [i, j, k] of [[1, 2, 0], [-1, 2, 0], [0, 3, 0], [0, 1, 0], [0, 2, 1], [0, 2, -1]] as const) m.pon(x + i, y + a + j, z + k, 'cristal');
    }
    const planta = (x: number, y: number, z: number, n: number): void => {
      const a = 2 + Math.floor(m.r() * 3);
      m.caja(x, y, z, 1, a, 1, 'coral');
      if (n <= 0) return m.pon(x, y + a, z, 'coralFlor');
      for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (m.r() < 0.62) {
        m.caja(x + Math.min(0, i * 2) + (i > 0 ? 1 : 0), y + a - 1, z + Math.min(0, k * 2) + (k > 0 ? 1 : 0), i ? 2 : 1, 1, k ? 2 : 1, 'coral');
        planta(x + i * 2, y + a, z + k * 2, n - 1);
      }
    };
    for (const [x, z] of [[92, 56], [122, 58], [136, 64], [80, 72], [108, 52], [66, 82]] as const) planta(x, m.suelo(x, z) + 1, z, 3);
    m.despejar([72, 60, 0], 7, 26);
    return { mundo: m, muestras: 900, vista: { ojo: [72, 60, 0], mira: [100, 53, 74], lente: 62, sol: [-0.5, 0.7, -0.35], colorSol: [0.72, 0.68, 0.84], arriba: [0.004, 0.003, 0.008], abajo: [0.014, 0.009, 0.022], niebla: [0.01, 0.006, 0.016], densa: 0.002, estrellas: 0.7, disco: 0.0001, expone: 1.35 } };
  },

  bosque(): Escena {
    const m = new Mundo(190, 90, 200, 'bosque');
    const senda = (z: number): number => 92 + Math.sin(z / 17) * 9;
    m.terreno((x, z) => 12 + m.monte(x, z, 34) * 13 * (0.4 + 0.6 * suave(2, 20, Math.abs(x - senda(z)))), (x, y, z, t) => (y === t ? (Math.abs(x - senda(z)) < 2.4 + m.ruido(x, z, 5) ? 'camino' : m.ruido(x, z, 9, 4) > 0.66 ? 'musgo' : 'pasto') : y > t - 4 ? 'tierra' : 'piedra'));
    for (let i = 0; i < 420; i++) {
      const [x, z] = [m.r() * 190, 14 + m.r() * 180];
      const libre = Math.abs(x - senda(z));
      if (libre < 6 || (z < 32 && libre < 15)) continue;
      const b = m.hay(x, m.suelo(x, z), z);
      if (b !== 'pasto' && b !== 'musgo') continue;
      if (m.r() < 0.5) m.arbolon(x, z, m.r() < 0.6 ? 'hojas' : 'hojasClaras', 'roble', 15 + m.r() * 9, 6 + m.r() * 2);
      else if (m.r() < 0.4) m.arbol(x, z, 'hojasClaras', 'roble', 7);
    }
    for (const [x, z] of [[112, 52], [70, 70]] as const) {
      const y = m.suelo(x, z);
      m.bola(x, y + 1, z, 4, 3.4, 'adoquin', 0.1);
      m.bola(x + 4, y, z + 2, 3, 2.4, 'musgo', 0.1);
    }
    m.flores(40, 4, 110, 150, 6000, ['helecho', 'helecho', 'helecho', 'helecho', 'helecho', 'amapola', 'diente'], ['pasto', 'musgo']);
    for (const [x, z] of [[99, 40], [86, 66]] as const) m.poste(x, z, 'roble', 2, 8);
    m.despejar([86, 25, 3], 7, 26);
    return { mundo: m, muestras: 800, vista: { ojo: [86, 25, 3], mira: [97, 25, 60], lente: 58, sol: [0.42, 0.62, 0.5], colorSol: [8.5, 6.6, 3.8], arriba: [0.4, 0.62, 0.86], abajo: [0.86, 0.92, 0.72], niebla: [0.1, 0.15, 0.07], densa: 0.006, rayos: 0.09, expone: 0.62 } };
  },
} satisfies Record<string, () => Escena>;
