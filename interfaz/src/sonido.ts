export type Tecla = 'seca' | 'suave' | 'grave';

interface Timbre {
  chasquido: number;
  cuerpo: number;
  dura: number;
  brillo: number;
}

const TIMBRES: Record<Tecla, Timbre> = {
  seca: { chasquido: 3400, cuerpo: 330, dura: 0.02, brillo: 0.6 },
  suave: { chasquido: 1900, cuerpo: 240, dura: 0.026, brillo: 0.28 },
  grave: { chasquido: 1200, cuerpo: 135, dura: 0.042, brillo: 0.22 },
};

/** Clic de tecla mecánica hecho con ruido filtrado: sin notas ni melodías. */
export class Sonido {
  tecla: Tecla = 'suave';
  volumen = 0.5;
  donde: 'todo' | 'jugar' | 'nada' = 'todo';
  private ctx: AudioContext | undefined;
  private ruido: AudioBuffer | undefined;

  private static hacerRuido(c: BaseAudioContext): AudioBuffer {
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * 0.12), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  /** Programa un golpe de tecla; separado del contexto para poder medirlo sin parlantes. */
  static tocar(c: BaseAudioContext, ruido: AudioBuffer, t: number, timbre: Timbre, fuerza: number): void {
    // Dos teclas reales nunca suenan idénticas.
    const varia = 0.94 + Math.random() * 0.12;
    const capa = (frecuencia: number, q: number, dura: number, nivel: number): void => {
      const f = c.createBufferSource();
      f.buffer = ruido;
      const filtro = c.createBiquadFilter();
      filtro.type = 'bandpass';
      filtro.frequency.value = frecuencia * varia;
      filtro.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(nivel * fuerza, t + 0.0012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
      f.connect(filtro).connect(g).connect(c.destination);
      f.start(t, Math.random() * 0.03);
      f.stop(t + dura + 0.01);
    };
    capa(timbre.chasquido, 1.1, timbre.dura * 0.55, timbre.brillo);
    capa(timbre.cuerpo, 2.6, timbre.dura * 2.4, 1.5);
  }

  private golpe(fuerza: number, atraso = 0): void {
    if (this.donde === 'nada' || !this.volumen) return;
    this.ctx ??= new AudioContext({ latencyHint: 'interactive' });
    void this.ctx.resume();
    this.ruido ??= Sonido.hacerRuido(this.ctx);
    Sonido.tocar(this.ctx, this.ruido, this.ctx.currentTime + atraso, TIMBRES[this.tecla], fuerza * this.volumen);
  }

  bajar(principal = false): void {
    if (principal || this.donde === 'todo') this.golpe(principal ? 0.9 : 0.42);
  }

  /** Al soltar, la tecla vuelve con un clic más liviano. */
  subir(principal = false): void {
    if (principal || this.donde === 'todo') this.golpe(principal ? 0.4 : 0.16);
  }

  /** Nivel máximo de un golpe a volumen pleno, para comprobar que nunca aturde. */
  static async medir(tecla: Tecla): Promise<number> {
    const c = new OfflineAudioContext(1, 9600, 48000);
    Sonido.tocar(c, Sonido.hacerRuido(c), 0, TIMBRES[tecla], 0.9);
    const d = (await c.startRendering()).getChannelData(0);
    return d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  }
}
