/** Tapa de la portada: una captura que aparece, cambia y carga por bloques. */
const VERTICE = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

const FRAGMENTO = `#version 300 es
precision highp float;
uniform sampler2D tA,tB;
uniform vec2 uM,uO,uS,uTa,uTb,uDesde,uMira,uPunta;
uniform float uCerca;
uniform float uL,uCambio,uApaga,uCarga,uSale,uT;
uniform vec3 uG[4],uFondo;
out vec4 color;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec2 encajar(vec2 f,vec2 t){
  vec2 u=(f-uO)/uS-.5;float am=uS.x/uS.y,at=t.x/t.y;
  if(am>at)u.y*=at/am;else u.x*=am/at;
  u*=.965-.3*uSale*uSale;
  u+=uMira*vec2(.012,-.01);
  return vec2(u.x+.5,.5-u.y);
}
// Cada paso parte el bloque en cuatro, hasta llegar a la imagen completa.
vec3 leer(sampler2D s,vec2 t,vec2 f,float k){
  if(k>=1.)return texture(s,encajar(f,t)).rgb;
  float l=uL*exp2(-floor(k*5.));
  vec2 c=(floor(f/l)+.5)*l;
  float escala=max(t.y/uS.y,t.x/uS.x);
  return textureLod(s,encajar(c,t),max(0.,log2(l*min(escala,t.x/uS.x*1.2)))).rgb;
}
void main(){
  vec2 f=gl_FragCoord.xy,b=floor(f/uL),c=(b+.5)*uL;
  float r=h(b),brillo=0.;
  for(int i=0;i<4;i++){
    float e=uT-uG[i].z,d=distance(c,uG[i].xy)/uM.y-e*1.5;
    float o=exp(-d*d*130.)*exp(-e*2.6)*step(0.,e);
    f=c+(f-c)*(1.-o*.3);brillo+=o*.32;
  }
  // Los bloques cercanos al cursor se levantan apenas.
  float cerca=exp(-pow(distance(c,uPunta)/(uM.y*.2),2.))*uCerca;
  vec2 borde=abs(f-c)/uL;
  float marco=smoothstep(.485,.5,max(borde.x,borde.y));
  f=c+(f-c)*(1.-cerca*.12);brillo+=cerca*(.1+.16*marco);
  float ancho=length(uM)/uM.y;
  float k=clamp((uCambio*(ancho+.9)-distance(c,uDesde)/uM.y-r*.3)/.55,0.,1.);
  vec3 v=k>0.?leer(tB,uTb,f,k):leer(tA,uTa,f,1.);
  if(r<uApaga){
    float q=clamp((uCarga*(ancho*.5+.42)-distance(c,uM*.5)/uM.y-r*.16)/.2,0.,1.);
    if(q<1.){
      vec3 g=leer(tB,uTb,f,q*.8);
      float gris=dot(g,vec3(.3,.6,.1));
      v=mix(vec3(gris)*.3,g,q);
    }
    brillo+=(q>0.&&q<1.)?.12*(1.-q):0.;
  }
  v+=brillo*(.35+v);
  float cierra=step(r*.7+.3*(1.-distance(c,uM*.5)/uM.x),uSale*1.05);
  color=vec4(mix(v,uFondo,cierra*step(.001,uSale)),1.);
}`;

interface Imagen {
  textura: WebGLTexture;
  ancho: number;
  alto: number;
}

const VACIA = -99;

/** Una foto de 64 px no alcanza para una tapa: solo se usan sus colores, en bloques grandes. */
function enBloques(img: HTMLImageElement): HTMLCanvasElement {
  const lado = 16;
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, lado, lado);
  // Se oscurece para que el título se lea arriba de cualquier color.
  g.fillStyle = 'rgb(15 15 15 / .38)';
  g.fillRect(0, 0, lado, lado);
  return c;
}

export interface Portada {
  readonly lienzo: HTMLCanvasElement;
  quieto: boolean;
  relieve: number;
  /** Segundos que tarda una foto en pasar a la otra. */
  tarda: number;
  preparar(src: string): void;
  mostrar(src: string, x?: number, y?: number, golpe?: boolean): Promise<void>;
  /** Sin ola: para la foto que la página ya estaba mostrando. */
  empezar(src: string): Promise<void>;
  golpear(x: number, y: number): void;
  mirar(x: number, y: number): void;
  tocar(x?: number, y?: number): void;
  cargarA(v: number | undefined): void;
  salir(antes?: DOMRect, fondo?: [number, number, number]): void;
  volver(): void;
  medir(): void;
}

class Tapa implements Portada {
  private readonly gl: WebGL2RenderingContext;
  private readonly donde = new Map<string, WebGLUniformLocation | null>();
  private readonly programa: WebGLProgram;
  private readonly imagenes = new Map<string, Promise<Imagen>>();
  private vieja: Imagen;
  private nueva: Imagen;
  private pedida = '';
  private readonly golpes = Array.from({ length: 4 }, () => [0, 0, VACIA]);
  private turno = 0;
  private t = 0;
  private antes = 0;
  private pendiente = 0;
  private cambio = 1;
  /** Llegó otra con la ola a medio camino: la ola se apura y recién ahí entra, sin saltos. */
  private sigue: { imagen: Imagen; desde: [number, number]; golpe: boolean } | undefined;
  private desde: [number, number] = [0, 0];
  private apaga = 0;
  private sale = 0;
  private saliendo = false;
  /** Dónde estaba la foto al empezar a salir, en píxeles del lienzo ya agrandado. */
  private caja: [x: number, y: number, ancho: number, alto: number] | undefined;
  private fondo: [number, number, number] = [0.078, 0.078, 0.078];
  private lado = 12;
  private mira = { x: 0, y: 0 };
  private destino = { x: 0, y: 0 };
  private carga = 0;
  private punta = { x: 0.5, y: 0.5 };
  private cerca = 0;
  private cercaDe = 0;
  /** Cuánto se levantan los bloques bajo el cursor: 0 lo apaga. */
  relieve = 1;
  tarda = 0.95;
  /** Progreso de carga entre 0 y 1, o nada cuando no está cargando. */
  avance: number | undefined;
  cuadros = 0;

  constructor(readonly lienzo: HTMLCanvasElement, public quieto: boolean) {
    // Con el 3D hecho por el procesador iría a los saltos: esas PC usan la versión simple.
    const gl = lienzo.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
    if (!gl) throw new Error('Esta PC no tiene WebGL 2');
    this.gl = gl;
    this.programa = gl.createProgram()!;
    for (const [tipo, fuente] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, FRAGMENTO]] as const) {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, fuente);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'No compiló');
      gl.attachShader(this.programa, s);
    }
    gl.bindAttribLocation(this.programa, 0, 'p');
    gl.linkProgram(this.programa);
    gl.useProgram(this.programa);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const negra = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, negra);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 20, 20, 255]));
    gl.generateMipmap(gl.TEXTURE_2D);
    this.vieja = this.nueva = { textura: negra, ancho: 1, alto: 1 };
  }

  private cargar(src: string): Promise<Imagen> {
    let p = this.imagenes.get(src);
    if (!p) {
      p = (async () => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = src;
        await img.decode();
        const { gl } = this;
        const textura = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, textura);
        const chica = img.naturalWidth <= 64;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, chica ? enBloques(img) : img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, chica ? gl.NEAREST : gl.LINEAR);
        // Al crecer a toda la ventana se ve un instante más allá de la foto: en espejo no se nota.
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
        return { textura, ancho: img.naturalWidth, alto: img.naturalHeight };
      })();
      this.imagenes.set(src, p);
      p.catch(() => this.imagenes.delete(src));
      this.aligerar(src);
    }
    return p;
  }

  /** Una foto en la placa pesa 10 MB: se guardan las últimas y nada más. */
  private aligerar(reciente: string): void {
    for (const [src, p] of this.imagenes) {
      if (this.imagenes.size <= 6) return;
      if (src === reciente || src === this.pedida) continue;
      this.imagenes.delete(src);
      void p.then((i) => i !== this.vieja && i !== this.nueva && i !== this.sigue?.imagen && this.gl.deleteTexture(i.textura), () => undefined);
    }
  }

  /** Deja lista la que sigue, para que al tocar entre en el momento. */
  preparar(src: string): void {
    this.cargar(src).catch(() => undefined);
  }

  /** Cambia la imagen; la ola de bloques sale del punto dado, en fracciones de la tapa. El golpe espera a la foto: los dos juntos. */
  async mostrar(src: string, x = 0, y = 0.5, golpe = false): Promise<void> {
    this.pedida = src;
    const imagen = await this.cargar(src);
    if (this.pedida !== src) return;
    if (this.cambio < 1 && !this.quieto) {
      this.sigue = { imagen, desde: [x, 1 - y], golpe };
      return;
    }
    this.entrar(imagen, [x, 1 - y], golpe);
  }

  async empezar(src: string): Promise<void> {
    this.pedida = src;
    const imagen = await this.cargar(src);
    if (this.pedida !== src) return;
    this.vieja = this.nueva = imagen;
    this.cambio = 1;
    this.dibujar();
  }

  private entrar(imagen: Imagen, desde: [number, number], golpe: boolean): void {
    this.sigue = undefined;
    this.vieja = this.nueva;
    this.nueva = imagen;
    this.desde = desde;
    this.cambio = this.quieto ? 1 : 0;
    if (golpe) this.golpear(desde[0], 1 - desde[1]);
    this.pedirCuadro();
  }

  golpear(x: number, y: number): void {
    if (this.quieto) return;
    this.golpes[this.turno++ % 4] = [x * this.lienzo.width, (1 - y) * this.lienzo.height, this.t];
    this.pedirCuadro();
  }

  mirar(x: number, y: number): void {
    if (this.quieto) return;
    this.destino = { x, y };
    this.pedirCuadro();
  }

  /** Posición del cursor sobre la foto, o nada cuando sale. */
  tocar(x?: number, y?: number): void {
    if (this.quieto) return;
    this.cercaDe = x === undefined ? 0 : this.relieve;
    if (x !== undefined && y !== undefined) this.punta = { x, y };
    this.pedirCuadro();
  }

  cargarA(v: number | undefined): void {
    this.avance = v;
    if (v !== undefined) this.carga = v;
    this.pedirCuadro();
  }

  /** La foto se deshace sobre el fondo. Si el lienzo acaba de crecer, `antes` es dónde estaba y crece desde ahí. */
  salir(antes?: DOMRect, fondo?: [number, number, number]): void {
    this.saliendo = true;
    if (fondo) this.fondo = fondo;
    for (const g of this.golpes) g[2] = VACIA;
    this.medir();
    const r = this.lienzo.getBoundingClientRect();
    const e = this.lienzo.width / (r.width || 1);
    if (antes) this.caja = [(antes.left - r.left) * e, (r.bottom - antes.bottom) * e, antes.width * e, antes.height * e];
    this.pedirCuadro();
  }

  volver(): void {
    this.saliendo = false;
    this.sale = this.apaga = 0;
    this.caja = undefined;
    this.medir();
    this.avance = undefined;
    this.vieja = this.nueva;
    this.desde = [0.2, 0.2];
    this.cambio = this.quieto ? 1 : 0;
    this.pedirCuadro();
  }

  medir(): void {
    const e = Math.min(devicePixelRatio, 1.5);
    const [w, h] = [Math.round(this.lienzo.clientWidth * e), Math.round(this.lienzo.clientHeight * e)];
    if (!w || (this.lienzo.width === w && this.lienzo.height === h)) return;
    [this.lienzo.width, this.lienzo.height] = [w, h];
    if (!this.saliendo) this.lado = Math.max(12, Math.round(h / 28 / 4) * 4);
    this.gl.viewport(0, 0, w, h);
    this.dibujar();
  }

  /** Solo se dibuja cuando algo se mueve: en reposo no gasta nada. */
  private pedirCuadro(): void {
    if (this.pendiente) return;
    this.antes = performance.now();
    this.pendiente = requestAnimationFrame((a) => this.cuadro(a));
  }

  private cuadro(ahora: number): void {
    const dt = Math.min(0.05, Math.max(0, (ahora - this.antes) / 1000));
    this.antes = ahora;
    this.t += dt;
    this.cambio = Math.min(1, this.cambio + dt / (this.sigue ? Math.min(0.25, this.tarda) : this.tarda));
    if (this.cambio === 1 && this.sigue) this.entrar(this.sigue.imagen, this.sigue.desde, this.sigue.golpe);
    const cargando = this.avance !== undefined || this.saliendo;
    this.apaga = this.quieto ? 0 : Math.max(0, Math.min(1, this.apaga + (cargando ? dt / 0.28 : -dt / 0.35)));
    this.sale = this.saliendo ? Math.min(1, this.sale + dt / (this.quieto ? 0.01 : 0.85)) : 0;
    const k = 1 - Math.exp(-dt * 6);
    this.mira.x += (this.destino.x - this.mira.x) * k;
    this.mira.y += (this.destino.y - this.mira.y) * k;
    this.cerca += (this.cercaDe - this.cerca) * k;
    if (Math.abs(this.cercaDe - this.cerca) < 0.004) this.cerca = this.cercaDe;
    this.dibujar();
    this.cuadros++;
    const quieta = Math.abs(this.destino.x - this.mira.x) + Math.abs(this.destino.y - this.mira.y) < 0.002;
    const sigue =
      this.cambio < 1 || !quieta || this.cerca !== this.cercaDe || this.avance !== undefined || (this.saliendo ? this.sale < 1 : this.apaga > 0) || this.golpes.some((g) => this.t - g[2]! < 2);
    this.pendiente = sigue ? requestAnimationFrame((a) => this.cuadro(a)) : 0;
  }

  private u(n: string): WebGLUniformLocation | null {
    if (!this.donde.has(n)) this.donde.set(n, this.gl.getUniformLocation(this.programa, n));
    return this.donde.get(n)!;
  }

  private dibujar(): void {
    const { gl, vieja, nueva } = this;
    const { width: w, height: h } = this.lienzo;
    [vieja, nueva].forEach((img, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, img.textura);
      gl.uniform1i(this.u(i ? 'tB' : 'tA'), i);
      gl.uniform2f(this.u(i ? 'uTb' : 'uTa'), img.ancho, img.alto);
    });
    gl.uniform2f(this.u('uM'), w, h);
    const [x, y, ancho, alto] = this.caja ?? [0, 0, w, h];
    const falta = (1 - this.sale) ** 3;
    gl.uniform2f(this.u('uO'), x * falta, y * falta);
    gl.uniform2f(this.u('uS'), w + (ancho - w) * falta, h + (alto - h) * falta);
    gl.uniform3fv(this.u('uFondo'), this.fondo);
    gl.uniform2f(this.u('uDesde'), this.desde[0] * w, this.desde[1] * h);
    gl.uniform2f(this.u('uPunta'), this.punta.x * w, (1 - this.punta.y) * h);
    gl.uniform1f(this.u('uCerca'), this.cerca);
    gl.uniform2f(this.u('uMira'), this.mira.x, this.mira.y);
    const valores = { uL: this.lado, uCambio: this.cambio, uApaga: this.apaga, uCarga: this.carga, uSale: this.sale, uT: this.t };
    for (const [n, v] of Object.entries(valores)) gl.uniform1f(this.u(n), v);
    gl.uniform3fv(this.u('uG'), this.golpes.flat());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

/** Lo mismo sin 3D: la foto entra de a poco y nada más se mueve. */
class TapaSimple implements Portada {
  private readonly g: CanvasRenderingContext2D;
  private readonly fotos = new Map<string, Promise<HTMLImageElement>>();
  private foto: HTMLImageElement | undefined;
  private vieja: HTMLImageElement | undefined;
  private pedida = '';
  private entra = 1;
  private sale = 0;
  private saliendo = false;
  private fondo = '#141414';
  private pendiente = 0;
  private antes = 0;
  relieve = 0;
  tarda = 0.95;

  constructor(readonly lienzo: HTMLCanvasElement, public quieto: boolean) {
    this.g = lienzo.getContext('2d', { alpha: false })!;
  }

  preparar(src: string): void {
    this.cargar(src).catch(() => undefined);
  }

  private cargar(src: string): Promise<HTMLImageElement> {
    const ya = this.fotos.get(src);
    if (ya) return ya;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = src;
    const p = img.decode().then(() => img);
    this.fotos.set(src, p);
    p.catch(() => this.fotos.delete(src));
    for (const k of this.fotos.keys()) if (this.fotos.size > 4 && k !== src) this.fotos.delete(k);
    return p;
  }

  empezar(src: string): Promise<void> {
    return this.mostrar(src);
  }

  async mostrar(src: string): Promise<void> {
    this.pedida = src;
    const foto = await this.cargar(src);
    if (this.pedida !== src) return;
    [this.vieja, this.foto, this.entra] = [this.foto, foto, this.quieto || !this.foto ? 1 : 0];
    this.pedirCuadro();
  }

  golpear(): void {}
  mirar(): void {}
  tocar(): void {}
  cargarA(): void {}

  salir(_antes?: DOMRect, fondo?: [number, number, number]): void {
    this.saliendo = true;
    if (fondo) this.fondo = `rgb(${fondo.map((v) => Math.round(v * 255)).join(' ')})`;
    this.medir();
    this.pedirCuadro();
  }

  volver(): void {
    [this.saliendo, this.sale] = [false, 0];
    this.medir();
    this.pedirCuadro();
  }

  medir(): void {
    const { lienzo: c } = this;
    if (!c.clientWidth || (c.width === c.clientWidth && c.height === c.clientHeight)) return;
    [c.width, c.height] = [c.clientWidth, c.clientHeight];
    this.dibujar();
  }

  private pedirCuadro(): void {
    if (this.pendiente) return;
    this.antes = performance.now();
    this.pendiente = requestAnimationFrame((a) => this.cuadro(a));
  }

  private cuadro(ahora: number): void {
    const dt = Math.max(0, ahora - this.antes) / 1000;
    this.antes = ahora;
    this.entra = Math.min(1, this.entra + dt / (this.tarda * 0.37));
    if (this.saliendo) this.sale = this.quieto ? 1 : Math.min(1, this.sale + dt / 0.6);
    this.dibujar();
    this.pendiente = this.entra < 1 || (this.saliendo && this.sale < 1) ? requestAnimationFrame((a) => this.cuadro(a)) : 0;
  }

  private dibujar(): void {
    const { g, lienzo: { width: w, height: h } } = this;
    g.globalAlpha = 1;
    g.fillStyle = this.fondo;
    g.fillRect(0, 0, w, h);
    for (const [img, alfa] of [[this.vieja, 1], [this.foto, this.entra]] as const) {
      if (!img || (img === this.vieja && this.entra === 1 && img !== this.foto)) continue;
      const e = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const [a, b] = [img.naturalWidth * e, img.naturalHeight * e];
      g.globalAlpha = alfa * (1 - this.sale);
      g.drawImage(img, (w - a) / 2, (h - b) / 2, a, b);
    }
  }
}

/** Con 3D si la PC lo mueve bien, y si no la simple. */
export function armarTapa(lienzo: HTMLCanvasElement, quieto: boolean): Portada {
  try {
    return new Tapa(lienzo, quieto);
  } catch (e) {
    console.info('portada sin 3D', String(e));
    return new TapaSimple(lienzo, quieto);
  }
}
