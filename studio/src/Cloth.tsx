import { useEffect, useRef } from 'react';
import { cssVar, useTheme } from './theme';

/** Things that disturb the cloth: a landing node, a click, an install. In cloth coordinates. */
const drops: { x: number; y: number; t: number; a: number }[] = [];
export const ripple = (x: number, y: number, a = 1) => { drops.push({ x, y, t: performance.now(), a }); if (drops.length > 6) drops.shift(); };

const VERT = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `#version 300 es
precision highp float;
uniform vec2 R; uniform vec3 V; uniform vec2 M; uniform float dpr, lit;
uniform vec4 B[40]; uniform int nb; uniform vec4 D[6];
uniform vec3 base, hi; out vec4 o;
float box(vec2 p, vec4 b){ vec2 q=abs(p-b.xy)-b.zw+14.; return length(max(q,0.))+min(max(q.x,q.y),0.)-14.; }
float height(vec2 p){
  float h = sin(p.x*.0031+sin(p.y*.0022)*1.7)*11. + sin(p.y*.0043-p.x*.0017+1.3)*8. + sin((p.x+p.y)*.0085)*2.2;
  for(int i=0;i<nb;i++){ float d=box(p,B[i]); if(d<150.) h -= (lit>.5?5.:15.)*exp(-max(d,0.)/30.); }
  for(int i=0;i<6;i++){ float t=D[i].z; if(t<=0.||t>2.4) continue; float d=length(p-D[i].xy), k=d-t*520.; h += D[i].w*15.*exp(-t*1.9)*exp(-k*k/5200.)*cos(k*.045); }
  return h;
}
void main(){
  vec2 px=vec2(gl_FragCoord.x, R.y-gl_FragCoord.y)/dpr, p=(px-V.xy)/V.z;
  float e=2.5, h=height(p);
  vec2 g=vec2(height(p+vec2(e,0.))-h, height(p+vec2(0.,e))-h)/e;
  // 2/2 twill: each thread is a little round bar, over two and under two.
  float s=3.4, f=smoothstep(.34,.95,V.z)*(lit>.5?.42:1.); vec2 u=p/s, c=floor(u), q=fract(u)-.5;
  bool over=mod(c.x+c.y,4.)<2.; float r=over?q.x:q.y, along=over?q.y:q.x;
  float round_=sqrt(max(0.,1.-r*r*3.4)); vec2 tn=(over?vec2(r,0.):vec2(0.,r))*1.5*f;
  vec3 n=normalize(vec3(-g*1.15-tn*.55,1.));
  vec2 m=(M-px)/max(R.x,R.y)*dpr; float reach=exp(-dot(m,m)*5.5);
  vec3 L=normalize(vec3(-.42,-.62,.85)), P=normalize(vec3(m*2.2,.5));
  float lamb=dot(n,L)*.62+.42, spot=max(dot(n,P),0.)*reach;
  vec3 col=base*(lamb*(lit>.5?1.12:1.08));
  col=mix(col,col*(over?1.13:.9)*mix(.8,1.05,round_),f*.75);
  col+=hi*pow(max(dot(n,normalize(P+vec3(0.,0.,1.))),0.),22.)*reach*(lit>.5?.1:.17)+hi*spot*(lit>.5?.03:.075);
  float sh=0.; for(int i=0;i<nb;i++){ float d=box(p-vec2(5.,15.),B[i]); if(d<60.) sh=max(sh,exp(-max(d,0.)/17.)); }
  col*=1.-sh*(lit>.5?.13:.5);
  vec2 v=px*dpr/R-.5; col*=1.-dot(v,v)*(lit>.5?.14:.62);
  o=vec4(col,1.);
}`;

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

/**
 * The table everything lies on: woven cloth, lit from where you point. It dips
 * under nodes and ripples when something lands. Drawn only when it changes.
 */
export function Cloth({ view, boxes }: { view: () => { x: number; y: number; zoom: number }; boxes: () => number[][] }) {
  const ref = useRef<HTMLCanvasElement>(null), theme = useTheme(), get = useRef({ view, boxes });
  get.current = { view, boxes };
  useEffect(() => {
    const el = ref.current!, gl = el.getContext('webgl2', { antialias: false, powerPreference: 'low-power' });
    if (!gl) return; // the plain woven background underneath still shows
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const make = (t: number, src: string) => { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram()!; gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('Cloth:', gl.getProgramInfoLog(prog)); el.style.display = 'none'; return; }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
    const U = (n: string) => gl.getUniformLocation(prog, n), u = { R: U('R'), V: U('V'), M: U('M'), dpr: U('dpr'), lit: U('lit'), B: U('B'), nb: U('nb'), D: U('D'), base: U('base'), hi: U('hi') };
    gl.uniform3fv(u.base, rgb(cssVar('--cloth-lit'))); gl.uniform3fv(u.hi, rgb(cssVar('--cloth-shine'))); gl.uniform1f(u.lit, theme === 'light' ? 1 : 0);
    let raf = 0, was = '', mx = innerWidth * 0.42, my = innerHeight * 0.3, tx = mx, ty = my;
    const move = (e: PointerEvent) => { const b = el.getBoundingClientRect(); tx = e.clientX - b.left; ty = e.clientY - b.top; };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const v = get.current.view(), b = get.current.boxes().slice(0, 40), w = el.clientWidth, h = el.clientHeight, dpr = Math.min(1.5, devicePixelRatio || 1);
      if (!w) return;
      mx += (tx - mx) * (calm ? 1 : 0.12); my += (ty - my) * (calm ? 1 : 0.12);
      const live = !calm && drops.some((d) => now - d.t < 2400), key = [v.x, v.y, v.zoom, w, h, Math.round(mx), Math.round(my), ...b.flat().map(Math.round)].join();
      if (!live && key === was) return;
      was = live ? '' : key;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); gl.viewport(0, 0, el.width, el.height); }
      gl.uniform2f(u.R, el.width, el.height); gl.uniform3f(u.V, v.x, v.y, v.zoom); gl.uniform2f(u.M, mx, my); gl.uniform1f(u.dpr, dpr);
      gl.uniform1i(u.nb, b.length); if (b.length) gl.uniform4fv(u.B, new Float32Array(b.flat()));
      const d = new Float32Array(24); if (!calm) drops.forEach((r, i) => d.set([r.x, r.y, (now - r.t) / 1000, r.a], i * 4)); gl.uniform4fv(u.D, d);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    addEventListener('pointermove', move); raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', move); gl.deleteProgram(prog); };
  }, [theme]);
  return <canvas key={theme} ref={ref} className="cloth" aria-hidden />;
}
