/** La figura de Minecraft en 3D. Solo dibuja mientras está a la vista. */
const VERTICE = `#version 300 es
in vec3 p;in vec2 u;in vec3 n;in float q;
uniform mat4 uV;uniform mat4 uP[8];
centroid out vec2 vU;out float vL;flat out float vQ;
void main(){
  int i=int(q)%10;
  gl_Position=uV*uP[i]*vec4(p,1.);
  vec3 m=normalize(mat3(uP[i])*n);
  vL=.58+.3*max(0.,dot(m,normalize(vec3(-.35,.5,.8))))+.16*max(0.,m.y);
  vU=u;vQ=q;
}`;
const FRAGMENTO = `#version 300 es
precision highp float;
uniform sampler2D uS,uC;
centroid in vec2 vU;in float vL;flat in float vQ;
out vec4 color;
void main(){
  if(vQ>6.5&&vQ<7.5){
    // La sombra va por bloques, como en el juego.
    float d=length((floor(vU*16.)+.5)/16.-.5)*2.;
    color=vec4(0.,0.,0.,.34*step(d,1.)*(1.-.55*step(.6,d)));
    return;
  }
  vec4 c=vQ==6.?texture(uC,vU):texture(uS,vU);
  if(vQ>9.){if(c.a<.1)discard;}else if(vQ!=6.)c.a=1.;
  else if(c.a<.1)discard;
  color=vec4(c.rgb*vL*c.a,c.a);
}`;

type Medida = [ancho: number, alto: number, hondo: number];
type Punto = [number, number, number];
/** Cabeza, cuerpo, brazo derecho, brazo izquierdo, pierna derecha, pierna izquierda, capa, sombra. */
const EJES: Punto[] = [[0, 24, 0], [0, 24, 0], [-5, 22, 0], [5, 22, 0], [-2, 12, 0], [2, 12, 0], [0, 24, -2], [0, 0, 0]];

function caja(a: number[], parte: number, [x, y, z]: Punto, [w, h, d]: Medida, [u, v]: [number, number], infla: number, hoja: [number, number]): void {
  const [x0, x1, y0, y1, z0, z1] = [x - infla, x + w + infla, y - infla, y + h + infla, z - infla, z + d + infla];
  const cara = (e: Punto[], n: Punto, [cu, cv, cw, ch]: [number, number, number, number]): void => {
    // Apenas para adentro: justo en el borde tomaba el píxel de al lado y dejaba un contorno oscuro.
    const m = 0.02;
    const uv: [number, number][] = [[cu + m, cv + m], [cu + cw - m, cv + m], [cu + cw - m, cv + ch - m], [cu + m, cv + ch - m]];
    for (const i of [0, 3, 2, 0, 2, 1]) a.push(...e[i]!, uv[i]![0] / hoja[0], uv[i]![1] / hoja[1], ...n, parte);
  };
  cara([[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]], [0, 0, 1], [u + d, v + d, w, h]);
  cara([[x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0]], [0, 0, -1], [u + 2 * d + w, v + d, w, h]);
  cara([[x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0]], [-1, 0, 0], [u, v + d, d, h]);
  cara([[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1]], [1, 0, 0], [u + d + w, v + d, d, h]);
  cara([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], [u + d, v, w, d]);
  cara([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], [u + d + w, v, w, d]);
}

/** Cada parte se arma alrededor de su eje, para poder girarla. */
function armar(fina: boolean): { datos: Float32Array; capa: number; piel: number; ropa: number; sombra: number } {
  const b = fina ? 3 : 4;
  const partes: [parte: number, Punto, Medida, piel: [number, number], ropa: [number, number], infla: number][] = [
    [0, [-4, 0, -4], [8, 8, 8], [0, 0], [32, 0], 0.5],
    [1, [-4, -12, -2], [8, 12, 4], [16, 16], [16, 32], 0.25],
    [2, [1 - b, -10, -2], [b, 12, 4], [40, 16], [40, 32], 0.25],
    [3, [-1, -10, -2], [b, 12, 4], [32, 48], [48, 48], 0.25],
    [4, [-2, -12, -2], [4, 12, 4], [0, 16], [0, 32], 0.25],
    [5, [-2, -12, -2], [4, 12, 4], [16, 48], [0, 48], 0.25],
  ];
  const a: number[] = [];
  const van = (): number => a.length / 9;
  for (const [q, p, m, uv] of partes) caja(a, q, p, m, uv, 0, [64, 64]);
  const piel = van();
  caja(a, 6, [-5, -16, 0], [10, 16, 1], [0, 0], 0, [64, 32]);
  const capa = van();
  for (const [q, p, m, , uv, infla] of partes) caja(a, q + 10, p, m, uv, infla, [64, 64]);
  const ropa = van();
  for (const [x, z] of [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]] as const) a.push(x * 11, 0, z * 11, (x + 1) / 2, (z + 1) / 2, 0, 1, 0, 7);
  return { datos: new Float32Array(a), piel, capa, ropa, sombra: van() };
}

type Matriz = Float32Array;
function por(a: ArrayLike<number>, b: ArrayLike<number>): Matriz {
  const r = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let f = 0; f < 4; f++) for (let k = 0; k < 4; k++) r[c * 4 + f]! += a[k * 4 + f]! * b[c * 4 + k]!;
  return r;
}
const mover = (x: number, y: number, z: number): number[] => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const girarX = (r: number): number[] => [1, 0, 0, 0, 0, Math.cos(r), Math.sin(r), 0, 0, -Math.sin(r), Math.cos(r), 0, 0, 0, 0, 1];
const girarY = (r: number): number[] => [Math.cos(r), 0, -Math.sin(r), 0, 0, 1, 0, 0, Math.sin(r), 0, Math.cos(r), 0, 0, 0, 0, 1];
const girarZ = (r: number): number[] => [Math.cos(r), Math.sin(r), 0, 0, -Math.sin(r), Math.cos(r), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function cargar(src: string): Promise<HTMLImageElement> {
  const i = new Image();
  i.crossOrigin = 'anonymous';
  i.src = src;
  return i.decode().then(() => i);
}

/** Las skins de antes de 2014 traen un solo brazo y una sola pierna: el otro es el mismo, espejado. */
export function completa(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  if (img.naturalHeight > 32) return c;
  const pieza = (x: number, y: number, a: number, b: number, w: number, h: number): void => {
    g.save();
    g.translate(a + w, b);
    g.scale(-1, 1);
    g.drawImage(img, x, y, w, h, 0, 0, w, h);
    g.restore();
  };
  for (const [x, a] of [[0, 16], [40, 32]] as const) {
    pieza(x + 4, 16, a + 4, 48, 4, 4);
    pieza(x + 8, 16, a + 8, 48, 4, 4);
    pieza(x, 20, a + 8, 52, 4, 12);
    pieza(x + 4, 20, a + 4, 52, 4, 12);
    pieza(x + 8, 20, a, 52, 4, 12);
    pieza(x + 12, 20, a + 12, 52, 4, 12);
  }
  // Muchas de esas tienen el casco pintado de un color liso, y el juego no lo muestra.
  const casco = g.getImageData(32, 0, 32, 16);
  if (casco.data.every((v, i) => i % 4 !== 3 || v > 127)) g.clearRect(32, 0, 32, 16);
  return c;
}

/** Los amarillos que usa herramientas/skin.py, con lo que se le mezcla al color elegido para llegar a cada uno. */
const AMARILLOS: [rgb: [number, number, number], con: number, cuanto: number][] = [[[255, 214, 10], 0, 0], [[255, 228, 92], 255, 0.3], [[166, 138, 16], 14, 0.38], [[125, 104, 13], 14, 0.55]];

/** Viste a la skin de Knokim con otro color. */
export function tenir(img: HTMLImageElement, color: string): string {
  const c = document.createElement('canvas');
  [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  const datos = g.getImageData(0, 0, c.width, c.height);
  const nuevo = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  for (let i = 0; i < datos.data.length; i += 4) {
    const tono = AMARILLOS.find(([rgb]) => rgb.every((v, k) => v === datos.data[i + k]));
    if (tono) nuevo.forEach((v, k) => (datos.data[i + k] = v + (tono[1] - v) * tono[2]));
  }
  g.putImageData(datos, 0, 0);
  return c.toDataURL();
}

/** De frente y plana, para las listas. */
export function retrato(img: HTMLImageElement, fina: boolean, a: HTMLCanvasElement): void {
  const s = completa(img);
  const b = fina ? 3 : 4;
  [a.width, a.height] = [16, 32];
  const g = a.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const partes: [number, number, number, number, number, number][] = [
    [8, 8, 8, 8, 4, 0], [20, 20, 8, 12, 4, 8], [44, 20, b, 12, 4 - b, 8], [36, 52, b, 12, 12, 8], [4, 20, 4, 12, 4, 20], [20, 52, 4, 12, 8, 20],
    [40, 8, 8, 8, 4, 0], [20, 36, 8, 12, 4, 8], [44, 36, b, 12, 4 - b, 8], [52, 52, b, 12, 12, 8], [4, 36, 4, 12, 4, 20], [4, 52, 4, 12, 8, 20],
  ];
  for (const [x, y, w, h, dx, dy] of partes) g.drawImage(s, x, y, w, h, dx, dy, w, h);
}

export type Pose = 'parado' | 'saluda' | 'camina' | 'sentado';

const INICIO = { giro: -0.45, alto: 0.12 };

export class Figura {
  readonly lienzo = document.createElement('canvas');
  private readonly gl: WebGL2RenderingContext;
  private readonly programa: WebGLProgram;
  private readonly piel: WebGLTexture;
  private readonly capa: WebGLTexture;
  private modelo = armar(false);
  private fina = false;
  private conCapa = false;
  private lista = false;
  private giro = INICIO.giro;
  private alto = INICIO.alto;
  private impulso = 0;
  private vuelta = 0;
  private saludo = -9;
  private antes = 0;
  private pedido = 0;
  private turno = 0;
  private mira: { a: [number, number]; va: [number, number] } | undefined;
  private seVe = true;
  private pose: Pose = 'parado';

  constructor(private readonly quieto: () => boolean) {
    const gl = this.lienzo.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
    if (!gl) throw new Error('sin WebGL 2');
    this.gl = gl;
    this.programa = gl.createProgram();
    for (const [tipo, texto] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, FRAGMENTO]] as const) {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, texto);
      gl.compileShader(s);
      gl.attachShader(this.programa, s);
    }
    gl.linkProgram(this.programa);
    if (!gl.getProgramParameter(this.programa, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.programa) ?? '');
    gl.useProgram(this.programa);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    let van = 0;
    for (const [nombre, n] of [['p', 3], ['u', 2], ['n', 3], ['q', 1]] as const) {
      const l = gl.getAttribLocation(this.programa, nombre);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, n, gl.FLOAT, false, 36, van);
      van += n * 4;
    }
    this.subirModelo();
    [this.piel, this.capa] = [this.textura(0), this.textura(1)];
    gl.uniform1i(gl.getUniformLocation(this.programa, 'uS'), 0);
    gl.uniform1i(gl.getUniformLocation(this.programa, 'uC'), 1);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.escuchar();
    new ResizeObserver(() => this.medir()).observe(this.lienzo);
  }

  private textura(lugar: number): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + lugar);
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  }

  private subirModelo(): void {
    this.gl.bufferData(this.gl.ARRAY_BUFFER, this.modelo.datos, this.gl.STATIC_DRAW);
  }

  private escuchar(): void {
    const c = this.lienzo;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.impulso = this.vuelta = 0;
    });
    c.addEventListener('pointermove', (e) => {
      if (!c.hasPointerCapture(e.pointerId)) return;
      this.girar(e.movementX * 0.011, e.movementY * 0.007);
      this.impulso = e.movementX * 0.011;
    });
    c.addEventListener('dblclick', () => {
      Object.assign(this, INICIO, { impulso: 0 });
      this.pintar();
    });
    c.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
      if (!d) return;
      e.preventDefault();
      e.stopPropagation();
      this.girar(d[0]!, d[1]!);
    });
  }

  private girar(x: number, y: number): void {
    this.giro += x;
    this.alto = Math.max(-0.7, Math.min(0.9, this.alto + y));
    this.pintar();
  }

  async poner(src: string, fina: boolean, gira = true): Promise<void> {
    const mio = ++this.turno;
    const s = completa(await cargar(src));
    if (mio !== this.turno) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.piel);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s);
    if (fina !== this.fina) {
      this.fina = fina;
      this.modelo = armar(fina);
      this.subirModelo();
    }
    if (gira && this.lista && !this.quieto()) this.vuelta = Math.PI * 2;
    this.lista = true;
    this.pintar();
  }

  async ponerCapa(src: string): Promise<void> {
    const i = src ? await cargar(src) : undefined;
    const gl = this.gl;
    if (i) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.capa);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i);
    }
    this.conCapa = !!i;
    this.pintar();
  }

  /** Se da vuelta para que se vea la capa que se está eligiendo. */
  espalda(si: boolean): void {
    this.giro = si ? Math.PI - 0.5 : INICIO.giro;
    this.pintar();
  }

  /** Gira la cabeza hacia un punto, de -1 a 1 en cada eje. Sin punto, mira a su alrededor. */
  mirar(x: number, y: number): void {
    this.mira = { a: [x * 1.05, y * 0.6], va: this.mira?.va ?? [0, 0] };
    this.pintar();
  }

  posarComo(p: Pose): void {
    this.pose = p;
    this.pintar();
  }

  set visible(si: boolean) {
    this.seVe = si;
    if (si) this.pintar();
  }

  saludar(): void {
    if (this.quieto()) return;
    this.giro = INICIO.giro;
    this.saludo = performance.now() / 1000;
    this.pintar();
  }

  private medir(): void {
    const e = Math.min(2, devicePixelRatio);
    const [w, h] = [Math.round(this.lienzo.clientWidth * e), Math.round(this.lienzo.clientHeight * e)];
    if (!w || !h) return;
    [this.lienzo.width, this.lienzo.height] = [w, h];
    this.pintar();
  }

  pintar(): void {
    if (!this.pedido) this.pedido = requestAnimationFrame((t) => this.cuadro(t / 1000));
  }

  private cuadro(t: number): void {
    this.pedido = 0;
    const paso = Math.min(0.05, t - this.antes);
    // En un monitor de 180 Hz alcanza con un tercio de los cuadros.
    if (paso < 0.013) return this.pintar();
    this.antes = t;
    if (!this.lista || !this.seVe || !this.lienzo.isConnected || document.hidden) return;
    const arrastra = this.lienzo.matches(':active');
    if (!arrastra) {
      this.giro += this.impulso;
      this.impulso *= Math.exp(-paso * 5);
      this.vuelta *= Math.exp(-paso * 6);
    }
    if (this.mira) {
      const { a, va } = this.mira;
      const k = this.quieto() ? 1 : 1 - Math.exp(-paso * 9);
      va[0] += (a[0] - va[0]) * k;
      va[1] += (a[1] - va[1]) * k;
    }
    this.dibujar(t);
    if (!this.quieto() || Math.abs(this.impulso) > 0.0005) this.pintar();
  }

  private posar(t: number): Matriz[] {
    const q = this.quieto() ? 0 : 1;
    const aire = Math.sin(t * 1.7) * q;
    const s = t - this.saludo;
    const sube = this.pose === 'saluda' ? 1 : s < 1.8 ? Math.min(1, s * 5) * Math.min(1, (1.8 - s) * 5) : 0;
    const sentado = this.pose === 'sentado';
    const paso = this.pose === 'camina' ? (q ? Math.sin(t * 5.2) : 0.8) * 0.62 : 0;
    const salto = s < 0.45 && !sentado ? Math.sin((s / 0.45) * Math.PI) * 4 : 0;
    // El cuello no da para mirar atrás: lo que gira el cuerpo se descuenta hasta donde llega.
    const cabeza = this.mira ? Math.max(-1.2, Math.min(1.2, this.mira.va[0] - Math.atan2(Math.sin(this.giro), Math.cos(this.giro)))) : Math.sin(t * 0.6) * 0.14 * q * (1 - sube);
    const g: [x: number, y: number, z: number][] = [
      [aire * 0.03 - sube * 0.08 + (this.mira?.va[1] ?? 0), cabeza, sube * 0.1],
      [0, 0, 0],
      [(paso - aire * 0.07 - (sentado ? 0.35 : 0)) * (1 - sube), 0, -0.07 - aire * 0.02 - sube * (2.5 + Math.sin((this.pose === 'saluda' ? t * 0.55 * q : s) * 15) * 0.28)],
      [aire * 0.07 - paso - (sentado ? 0.35 : 0), 0, 0.07 + aire * 0.02],
      sentado ? [-1.42, 0.16, 0] : [0.02 - paso, 0, -0.01],
      sentado ? [-1.42, -0.16, 0] : [-0.02 + paso, 0, 0.01],
      [-0.16 - aire * 0.04 - salto * 0.09, Math.PI, 0],
      [0, 0, 0],
    ];
    return g.map(([x, y, z], i) => {
      const [ex, ey, ez] = EJES[i]!;
      const eje = mover(ex, ey + (i === 7 ? 0 : sentado ? -9.5 : salto), ez);
      // La capa se da vuelta antes de inclinarse: lo de afuera mira para atrás.
      return i === 6 ? por(por(eje, girarX(-x)), girarY(y)) : por(por(por(eje, girarY(y)), girarZ(z)), girarX(x));
    });
  }

  private dibujar(t: number): void {
    const { gl, lienzo: c, modelo: m } = this;
    gl.viewport(0, 0, c.width, c.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const aspecto = c.width / c.height;
    // En una caja angosta se aleja, así los brazos no se cortan.
    const lejos = Math.max(77, 51 / aspecto);
    const f = 1 / Math.tan(0.3);
    const [cerca, fin] = [10, 300];
    const lente = [f / aspecto, 0, 0, 0, 0, f, 0, 0, 0, 0, (fin + cerca) / (cerca - fin), -1, 0, 0, (2 * fin * cerca) / (cerca - fin), 0];
    const vista = por(por(por(por(lente, mover(0, 0, -lejos)), girarX(this.alto)), girarY(this.giro + this.vuelta)), mover(0, -17.2, 0));
    gl.uniformMatrix4fv(gl.getUniformLocation(this.programa, 'uV'), false, vista);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.programa, 'uP'), false, this.posar(t).reduce((a, x, i) => (a.set(x, i * 16), a), new Float32Array(128)));
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, m.ropa, m.sombra - m.ropa);
    gl.depthMask(true);
    gl.drawArrays(gl.TRIANGLES, 0, this.conCapa ? m.capa : m.piel);
    gl.drawArrays(gl.TRIANGLES, m.capa, m.ropa - m.capa);
  }
}
