/** Dibuja un mundo de bloques siguiendo la luz: sol, cielo, faroles, agua y niebla. Solo se usa al armar las fotos. */
import type { Mundo, Vista } from './mundo.ts';

const VERTICE = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

const TRAZO = `#version 300 es
precision highp float;precision highp int;precision highp usampler3D;
uniform usampler3D uM;uniform sampler2D uP,uAntes;
uniform ivec3 uT;uniform vec2 uR;uniform int uN,uLuces;
uniform vec3 uOjo,uMira,uSol,uColorSol,uArriba,uAbajo,uNiebla,uAgua,uNube;
uniform float uLente,uDensa,uDisco,uEstrellas,uAurora,uSuave,uLuna,uRayos;
uniform vec3 uL[48],uC[48];
out vec4 sale;
uint s;
float az(){s=s*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return float((w>>22u)^w)/4294967296.;}
uint mez(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;return x^(x>>16);}
float fijo(ivec3 c,ivec2 q){return float(mez(uint(c.x)*73856093u^uint(c.y)*19349663u^uint(c.z)*83492791u^uint(q.x)*2654435761u^uint(q.y)*1597334677u)&0xffffffu)/16777216.;}
struct Golpe{float t;vec3 n;int m;ivec3 c;ivec2 q;};
// Pasto y flores: dos láminas en cruz, recortadas punto por punto.
bool planta(vec3 o,vec3 d,ivec3 c,int m,float tipo,out Golpe g){
  vec3 l=o-vec3(c);g.t=1e9;
  for(int i=0;i<2;i++){
    float t=i==0?(l.z-l.x)/(d.x-d.z):(1.-l.x-l.z)/(d.x+d.z);
    vec3 h=l+d*t;
    if(t<1e-3||t>g.t||any(lessThan(h,vec3(0.)))||any(greaterThan(h,vec3(1.))))continue;
    ivec2 q=ivec2(min(h.xy*16.,15.));
    bool lleno=tipo==5.
      ?fijo(c,ivec2(q.x,40+i))<.72&&float(q.y)<4.+11.*fijo(c,ivec2(q.x,60+i))
      :(abs(float(q.x)-7.5)<1.&&q.y<9)||(abs(float(q.x)-7.5)<3.&&q.y>7&&q.y<13&&abs(float(q.x)-7.5)+abs(float(q.y)-10.)<4.6)||(q.y<4&&abs(float(q.x)-7.5)<3.&&fijo(c,q)>.45);
    if(lleno)g=Golpe(t,vec3(0.,1.,0.),m,c,q);
  }
  return g.t<1e8;
}
bool cruzar(vec3 o,vec3 d,float tope,bool agua,out Golpe g){
  vec3 T=vec3(uT),inv=1./d,a=-o*inv,b=(T-o)*inv,mi=min(a,b),ma=max(a,b);
  float e=max(max(mi.x,mi.y),mi.z),f=min(min(ma.x,ma.y),ma.z);
  if(f<max(e,0.))return false;
  float t=max(e,0.);
  vec3 p=o+d*(t+1e-4);
  ivec3 c=clamp(ivec3(floor(p)),ivec3(0),uT-1),paso=ivec3(sign(d));
  vec3 dt=abs(inv),sig=((vec3(c)+step(0.,d))-o)*inv,n=e>0.?-sign(d)*step(mi.yzx,mi.xyz)*step(mi.zxy,mi.xyz):vec3(0.,1.,0.);
  bool primero=e<=0.;
  for(int i=0;i<520;i++){
    int m=int(texelFetch(uM,c,0).r);
    if(m>0){
      float tipo=texelFetch(uP,ivec2(m,0),0).a;
      if(tipo>4.){if(planta(o,d,c,m,tipo,g))return g.t<tope;}
      else if(!primero&&(tipo!=2.||agua)){
        vec3 h=o+d*t-vec3(c);
        vec2 u=abs(n.x)>.5?h.zy:abs(n.y)>.5?h.xz:h.xy;
        ivec2 q=ivec2(clamp(floor(u*16.),0.,15.));
        bool hueco=tipo==1.&&fijo(c+ivec3(n)*7,q/2)>.68;
        if(!hueco){g=Golpe(t,n,m,c,q);return t<tope;}
      }
    }
    primero=false;
    if(sig.x<sig.y&&sig.x<sig.z){t=sig.x;sig.x+=dt.x;c.x+=paso.x;n=vec3(-paso.x,0,0);}
    else if(sig.y<sig.z){t=sig.y;sig.y+=dt.y;c.y+=paso.y;n=vec3(0,-paso.y,0);}
    else{t=sig.z;sig.z+=dt.z;c.z+=paso.z;n=vec3(0,0,-paso.z);}
    if(t>tope||any(lessThan(c,ivec3(0)))||any(greaterThanEqual(c,uT)))return false;
  }
  return false;
}
bool tapa(vec3 o,vec3 d,float tope){Golpe g;return cruzar(o,d,tope,false,g);}
mat3 base(vec3 n){vec3 a=abs(n.y)<.99?vec3(0,1,0):vec3(1,0,0),x=normalize(cross(a,n));return mat3(x,cross(n,x),n);}
float ruido(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(fijo(ivec3(i,3,1),ivec2(0)),fijo(ivec3(i+1.,3,1),ivec2(0)),f);}
vec3 cielo(vec3 d,bool directo){
  float y=max(d.y,0.);
  vec3 v=mix(uAbajo,uArriba,1.-exp(-y*4.2));
  float ds=max(0.,dot(d,uSol));
  v+=uColorSol*.035*pow(ds,7.)*(1.-uLuna);
  if(d.y>.015&&uNube.x>=0.){
    vec2 q=(uOjo.xz+d.xz*((150.-uOjo.y)/d.y))/15.;
    ivec2 k=ivec2(floor(q));
    float h=fijo(ivec3(k/2,5),ivec2(1))*.65+fijo(ivec3(k,9),ivec2(2))*.35;
    v=mix(v,uNube,.8*step(.68,h)*smoothstep(.03,.22,d.y));
  }
  if(!directo)return v;
  if(uAurora>0.&&d.y>.02){
    for(int i=0;i<2;i++){
      float x=atan(d.x,d.z)*5.+float(i)*4.,alto=.16+.15*float(i)+.03*sin(x*1.3)+.012*sin(x*5.3);
      float k=(d.y-alto)/.3;
      v+=uAurora*mix(vec3(.05,.95,.5),vec3(.08,.45,.8),clamp(k*1.3,0.,1.))*exp(-max(k,0.)*4.)*smoothstep(-.3,.05,k)*(.35+.65*ruido(x*16.));
    }
  }
  if(uEstrellas>0.&&d.y>0.){
    vec3 a=abs(d);vec2 u=a.y>a.x&&a.y>a.z?d.xz/d.y:a.x>a.z?d.yz/d.x:d.xy/d.z;
    ivec2 k=ivec2(floor(u*230.));float h=fijo(ivec3(k,1),ivec2(7));
    v+=uEstrellas*step(.9975,h)*(.3+fijo(ivec3(k,2),ivec2(3)))*smoothstep(0.,.2,d.y);
  }
  mat3 b=base(uSol);vec2 q=vec2(dot(d,b[0]),dot(d,b[1]))/uDisco;
  if(dot(d,uSol)>0.&&max(abs(q.x),abs(q.y))<1.){
    float mancha=uLuna*.28*step(.6,fijo(ivec3(floor((q+1.)*4.),4),ivec2(1)));
    v=mix(uColorSol*.9+.6,vec3(.86,.92,1.)*1.5*(1.-mancha),uLuna);
  }
  return v;
}
vec3 pinta(Golpe g){
  vec4 a=texelFetch(uP,ivec2(g.m,0),0),l=texelFetch(uP,ivec2(g.m,2),0);
  bool arriba=g.n.y>.5;
  vec3 c=arriba?a.rgb:l.rgb;
  ivec2 q=g.q;ivec3 k=g.c+ivec3(g.n)*3;
  float v=.86+.28*fijo(k,q);
  if(a.a>4.)return (a.a==6.&&g.q.y<9&&!(g.q.y>7&&abs(float(g.q.x)-7.5)>1.)?vec3(.09,.25,.05):a.rgb)*(.62+.045*float(g.q.y))*(.85+.3*fijo(g.c,g.q));
  // El pasto cae un poco por el costado, con borde desparejo.
  if(l.a==1.&&abs(g.n.y)<.5&&float(q.y)>12.-3.*fijo(k,ivec2(q.x,99)))c=a.rgb*.92;
  if(l.a==2.)v=(.9+.16*fijo(k,ivec2(q.x/3,q.y/4)))*(q.y%4==0?.66:1.)*((q.x+(q.y/4)*5)%16==0?.7:1.);
  if(l.a==3.)v=(.84+.2*fijo(k,q/2))*(q.y%4==0||(q.x+(q.y/4%2)*4)%8==0?.68:1.);
  if(l.a==4.)v=arriba||g.n.y<-.5?.95+.2*float((max(abs(q.x-8),abs(q.y-8))/2)%2):.72+.42*fijo(k,ivec2(q.x,q.y/6));
  if(l.a==5.)v=.9+.12*fijo(ivec3(0,g.c.y,0),ivec2(0,q.y/4))+.08*fijo(k,q);
  return c*v*(.94+.12*fijo(g.c,ivec2(50)));
}
vec3 farol(vec3 p,vec3 n,bool aire){
  if(uLuces==0)return vec3(0.);
  int i=min(uLuces-1,int(az()*float(uLuces)));
  vec3 b=uL[i]+(vec3(az(),az(),az())-.5)*.7-p;float r=length(b);b/=r;
  float k=aire?.08:max(0.,dot(n,b));
  if(k<=0.||r<.9||tapa(p,b,r-.88))return vec3(0.);
  return uC[i]*k*float(uLuces)/(r*r+1.5);
}
vec3 alSol(){mat3 b=base(uSol);float a=az()*6.2832,r=sqrt(az())*uSuave;return normalize(uSol+b[0]*cos(a)*r+b[1]*sin(a)*r);}
vec3 traza(vec3 o,vec3 d){
  vec3 L=vec3(0.),T=vec3(1.);bool agua=false,directo=true;
  for(int b=0;b<6;b++){
    Golpe g;bool h=cruzar(o,d,1e4,!agua,g);
    float lejos=h?g.t:360.;
    if(uDensa>0.&&!agua){
      float x=-log(1.-az())/uDensa;
      if(x<lejos){
        vec3 p=o+d*x,f=uNiebla;
        bool dentro=all(greaterThan(p,vec3(0.)))&&all(lessThan(p,vec3(uT)));
        vec3 a=alSol();float c=dot(d,uSol),fase=.35+.65*pow(max(0.,.5+.5*c),6.)*3.;
        if(uRayos>0.&&!(dentro&&tapa(p,a,400.)))f+=uColorSol*uRayos*fase;
        if(dentro)f+=farol(p,vec3(0.),true);
        L+=T*f;break;
      }
    }
    if(!h){L+=T*cielo(d,directo);break;}
    vec3 p=o+d*g.t;
    vec4 a=texelFetch(uP,ivec2(g.m,0),0);
    if(a.a==2.){
      vec3 n=g.n;
      if(n.y>.5){vec2 w=floor(p.xz*4.)/4.;n=normalize(vec3(.035*sin(w.x*1.9+w.y*1.1)+.025*(fijo(ivec3(floor(p.xz*4.),2),ivec2(1))-.5),1.,.035*cos(w.y*2.3-w.x*.7)+.025*(fijo(ivec3(floor(p.xz*4.),3),ivec2(1))-.5)));}
      float F=.03+.97*pow(1.-max(0.,-dot(d,n)),5.);
      if(az()<F){d=reflect(d,n);d.y=abs(d.y)+.001;d=normalize(d);o=p+g.n*.002;continue;}
      o=p+d*.002;agua=true;continue;
    }
    if(agua){T*=exp(-uAgua*min(g.t,24.));agua=false;}
    vec3 e=texelFetch(uP,ivec2(g.m,1),0).rgb;
    if(a.a==3.||a.a==4.){
      if(directo||a.a==4.)L+=T*e*(.75+.5*fijo(g.c+ivec3(g.n),g.q/(a.a==4.?2:3)));
      break;
    }
    T*=pinta(g);directo=false;
    vec3 q=p+g.n*.002,l=alSol();
    float k=dot(g.n,l);
    if(a.a==1.)k=max(k,-k*.55);
    if(k>0.&&!tapa(a.a==1.&&dot(g.n,l)<0.?p-g.n*.02:q,l,400.))L+=T*uColorSol*k;
    L+=T*farol(q,g.n,false);
    float u=az(),r=sqrt(az());
    d=normalize(base(g.n)*vec3(r*cos(6.2832*u),r*sin(6.2832*u),sqrt(1.-r*r)+1e-3));
    o=q;
  }
  return min(L,vec3(9.));
}
void main(){
  s=mez(uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*8192u)^mez(uint(uN)*7919u);
  vec2 u=(gl_FragCoord.xy+vec2(az(),az())-.5*uR)/uR.y*2.*uLente;
  vec3 f=normalize(uMira-uOjo),x=normalize(cross(vec3(0,1,0),f)),y=cross(f,x);
  vec3 c=traza(uOjo,normalize(f+x*u.x+y*u.y));
  if(any(isnan(c))||any(isinf(c)))c=vec3(0.);
  vec4 v=uN==0?vec4(0.):texelFetch(uAntes,ivec2(gl_FragCoord.xy),0);
  sale=vec4(mix(v.rgb,c,1./float(uN+1)),1.);
}`;

const REVELA = `#version 300 es
precision highp float;uniform sampler2D uAntes;uniform vec2 uR;uniform float uExpone;out vec4 sale;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec3 v=texelFetch(uAntes,p,0).rgb,halo=vec3(0.);float w=0.;
  for(int i=0;i<48;i++){
    float r=sqrt(float(i)+.5)*uR.y/150.,a=float(i)*2.39996,k=exp(-float(i)*.06);
    vec3 m=texelFetch(uAntes,clamp(p+ivec2(r*cos(a),r*sin(a)),ivec2(0),ivec2(uR)-1),0).rgb;
    halo+=max(vec3(0.),m-1.1)*k;w+=k;
  }
  v=(v+halo/w*.35)*uExpone;
  v=(v*(2.51*v+.03))/(v*(2.43*v+.59)+.14);
  sale=vec4(pow(clamp(v,0.,1.),vec3(1./2.2)),1.);
}`;

function armar(gl: WebGL2RenderingContext, fragmento: string): WebGLProgram {
  const p = gl.createProgram();
  for (const [tipo, texto] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, fragmento]] as const) {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, texto);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? '');
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, 'p');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? '');
  return p;
}

export async function revelar(m: Mundo, v: Vista, ancho: number, alto: number, muestras: number): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  [c.width, c.height] = [ancho, alto];
  const gl = c.getContext('webgl2', { preserveDrawingBuffer: true, powerPreference: 'high-performance' })!;
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('sin texturas de coma flotante');
  const [trazo, revela] = [armar(gl, TRAZO), armar(gl, REVELA)];
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const cerca = (t: number): void => {
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(t, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(t, k, gl.CLAMP_TO_EDGE);
  };
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
  cerca(gl.TEXTURE_3D);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8UI, m.w, m.h, m.d, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, m.datos);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  cerca(gl.TEXTURE_2D);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, 3, 0, gl.RGBA, gl.FLOAT, m.paleta());
  gl.activeTexture(gl.TEXTURE2);
  const hojas = [0, 1].map(() => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    cerca(gl.TEXTURE_2D);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ancho, alto, 0, gl.RGBA, gl.FLOAT, null);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f };
  });
  gl.viewport(0, 0, ancho, alto);
  gl.useProgram(trazo);
  const u = (n: string): WebGLUniformLocation | null => gl.getUniformLocation(trazo, n);
  const [sx, sy, sz] = v.sol;
  const largo = Math.hypot(sx, sy, sz);
  gl.uniform1i(u('uM'), 0);
  gl.uniform1i(u('uP'), 1);
  gl.uniform1i(u('uAntes'), 2);
  gl.uniform3i(u('uT'), m.w, m.h, m.d);
  gl.uniform2f(u('uR'), ancho, alto);
  for (const [n, x] of Object.entries({ uOjo: v.ojo, uMira: v.mira, uSol: [sx / largo, sy / largo, sz / largo], uColorSol: v.colorSol, uArriba: v.arriba, uAbajo: v.abajo, uNiebla: v.niebla, uAgua: v.agua ?? [0.5, 0.16, 0.12], uNube: v.nube ?? [-1, 0, 0] })) gl.uniform3fv(u(n), x);
  for (const [n, x] of Object.entries({ uLente: Math.tan(((v.lente ?? 50) * Math.PI) / 360), uDensa: v.densa, uDisco: v.disco ?? 0.05, uEstrellas: v.estrellas ?? 0, uAurora: v.aurora ?? 0, uSuave: v.suave ?? 0.03, uLuna: v.luna ? 1 : 0, uRayos: v.rayos ?? 0 })) gl.uniform1f(u(n), x);
  const luces = m.luces.slice(0, 48);
  gl.uniform1i(u('uLuces'), luces.length);
  if (luces.length) {
    gl.uniform3fv(u('uL'), luces.flatMap((l) => l.p));
    gl.uniform3fv(u('uC'), luces.flatMap((l) => l.c));
  }
  const turno = u('uN');
  const punto = new Float32Array(4);
  for (let i = 0; i < muestras; i++) {
    const [de, a] = [hojas[i % 2]!, hojas[(i + 1) % 2]!];
    gl.bindTexture(gl.TEXTURE_2D, de.t);
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.f);
    gl.uniform1i(turno, i);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Leer un punto espera a la placa: sin esto se le junta todo el trabajo y Windows la reinicia.
    if (i % 4 === 3) {
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, punto);
      await new Promise((r) => setTimeout(r));
    }
  }
  gl.useProgram(revela);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, hojas[muestras % 2]!.t);
  gl.uniform1i(gl.getUniformLocation(revela, 'uAntes'), 2);
  gl.uniform2f(gl.getUniformLocation(revela, 'uR'), ancho, alto);
  gl.uniform1f(gl.getUniformLocation(revela, 'uExpone'), v.expone ?? 1);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return c;
}
