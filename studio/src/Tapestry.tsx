import { useEffect, useRef } from 'react';
import { cssVar, useTheme } from './theme';
import { draft } from './Weave';

/* A cloth on the loom, hanging in the wind. Every finished stage weaves one more
   band of it, in a pattern made from your own words; the rest is still bare warp. */
export interface Band { text: string; color: string }

const GX = 44, GY = 40, N = GX * GY, ENDS = 100, ROWS = 112; // the net that moves, and the threads drawn on it
const VERT = `#version 300 es
in vec3 p; in vec3 n; in vec2 uv; uniform vec2 R; uniform vec3 off; out vec2 U; out vec3 Nn; out vec3 P;
void main(){ vec3 q=p+off; float w=1.-q.z*.00085; U=uv; Nn=n; P=p; vec2 c=(q.xy-R*.5)/w; gl_Position=vec4(c/(R*.5)*vec2(1.,-1.),-q.z*.0008,1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
in vec2 U; in vec3 Nn; in vec3 P; out vec4 o;
uniform sampler2D T; uniform float fell, lit, shadow, time, busy; uniform vec2 M; uniform vec3 warp, needle;
const float W=${ENDS}., H=${ROWS}.;
void main(){
  vec2 g=vec2(U.x*W,U.y*H), c=floor(g), q=fract(g)-.5; vec2 fw=max(fwidth(g),vec2(.001));
  float side=mod(floor(time*2.6),2.)<1.?fract(time*2.6):1.-fract(time*2.6);
  float line=fell-(busy<.5||U.x<side?0.:1.6); bool wove=c.y<line;
  // The bare warp: single strings with air between them.
  float gapless=smoothstep(.24+fw.x*.8,.24-fw.x*.8,abs(q.x));
  float hem=smoothstep(0.,1.2*fw.x,g.x)*smoothstep(0.,1.2*fw.x,W-g.x);
  float a=(wove?1.:gapless)*hem;
  float ship=busy>.5?length((U-vec2(side,(fell+1.4)/H))*vec2(W,H)/vec2(6.5,1.15)):9.;
  if(shadow>.5){ if(a<.05) discard; o=vec4(.012,.016,.07,a*(lit>.5?.018:.05)); return; }
  if(a<.02&&ship>1.) discard;
  vec4 t=texelFetch(T,ivec2(clamp(c,vec2(0.),vec2(W-1.,H-1.))),0); bool up=!wove||t.a>.5;
  float r=up?q.x*(wove?1.:1.4):q.y, l=up?q.y:q.x; float fine=smoothstep(1.1,.35,max(fw.x,fw.y));
  float bar=sqrt(max(0.,1.-r*r*3.3)), dip=wove?1.-l*l*1.15:1.;
  vec3 n=normalize(Nn); if(n.z<0.) n=-n; n=normalize(n+(up?vec3(r,l*.55,0.):vec3(l*.55,r,0.))*.85*fine);
  vec3 L=normalize(vec3(-.45,-.6,.72)), D=vec3(M-P.xy,190.); float near=exp(-dot(D.xy,D.xy)/90000.); D=normalize(D);
  vec3 base=up?(wove?warp:texelFetch(T,ivec2(int(clamp(c.x,0.,W-1.)),int(H)),0).rgb):t.rgb; float fleck=fract(sin(dot(c,vec2(12.99,78.23)))*43758.5); base*=.93+.12*fleck;
  float lamb=max(dot(n,L),0.)*.78+.32, fold=.72+.28*clamp(n.z,0.,1.);
  vec3 col=base*lamb*fold*mix(.9,mix(.5,1.08,bar)*mix(.62,1.03,dip),fine);
  col+=base*max(dot(n,D),0.)*near*.42; col+=vec3(1.,.97,.9)*pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),34.)*.16*(wove?1.:.6);
  if(!wove) col*=.9;
  if(ship<1.){ col=mix(needle*(.72+.4*(1.-ship)),needle,.4); a=max(a,smoothstep(1.,.86,ship)); }
  o=vec4(col,a);
}`;
const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

/** Colour and which thread is on top, for every crossing in the cloth. */
function weave(bands: Band[], share: number) {
  const px = new Uint8Array(ENDS * (ROWS + 1) * 4), high = Math.round(ROWS * share);
  const put = (x: number, y: number, c: number[], up: boolean) => { const i = (y * ENDS + x) * 4; px[i] = c[0] * 255; px[i + 1] = c[1] * 255; px[i + 2] = c[2] * 255; px[i + 3] = up ? 255 : 0; };
  const weld = rgb(cssVar('--weld')), ecru = rgb(cssVar('--ecru'));
  for (let y = 0; bands.length && y < ROWS; y++) {
    const b = Math.min(bands.length - 1, Math.floor(y / high)), band = bands[b], k = y - b * high, f = band && draft(band.text), dye = band ? rgb(cssVar(band.color)) : ecru, trim = k < 3 || k === 5;
    for (let x = 0; x < ENDS; x++) {
      const edge = x < 3 || x >= ENDS - 3;
      const up = trim || edge ? (x + y) % 2 === 0 : f!(x, k);
      put(x, y, edge ? weld : trim ? (k < 3 ? ecru : weld) : dye, up);
    }
  }
  // The strings still waiting are striped, like a warping plan: the colours to come.
  const plan = 'eeeeeeeeseeeeejjeeeeewweeeeemmeeeeeseeee', dye: Record<string, number[]> = { e: rgb(cssVar('--string')), s: rgb(cssVar('--sky')), j: rgb(cssVar('--jade')), w: weld, m: rgb(cssVar('--madder')) };
  for (let x = 0; x < ENDS; x++) put(x, ROWS, dye[plan[x % plan.length]], true);
  return px;
}

export function Tapestry({ bands, total }: { bands: Band[]; total: number }) {
  const ref = useRef<HTMLCanvasElement>(null), theme = useTheme(), now = useRef({ bands, total }), wake = useRef(() => {}), fell = useRef(0); now.current = { bands, total };
  const key = bands.map((b) => b.color + b.text).join('|');
  useEffect(() => { wake.current(); }, [key]);
  useEffect(() => {
    const el = ref.current!, gl = el.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: false, powerPreference: 'low-power' }); if (!gl) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const make = (t: number, src: string) => { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('Tapestry:', gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram()!; gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { el.style.display = 'none'; return; }
    gl.useProgram(prog); const U = (n: string) => gl.getUniformLocation(prog, n), u = { R: U('R'), off: U('off'), fell: U('fell'), lit: U('lit'), shadow: U('shadow'), time: U('time'), busy: U('busy'), M: U('M'), warp: U('warp'), needle: U('needle') };
    gl.uniform1f(u.lit, theme === 'light' ? 1 : 0); gl.uniform3fv(u.warp, rgb(cssVar('--warp'))); gl.uniform3fv(u.needle, rgb(cssVar('--needle')));
    const buf = (name: string, size: number, data: Float32Array, use: number) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); const at = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0); return b; };
    const p = new Float32Array(N * 3), q = new Float32Array(N * 3), nrm = new Float32Array(N * 3), uv = new Float32Array(N * 2), idx = new Uint16Array((GX - 1) * (GY - 1) * 6);
    for (let y = 0, k = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const i = y * GX + x; uv[i * 2] = x / (GX - 1); uv[i * 2 + 1] = y / (GY - 1); if (x < GX - 1 && y < GY - 1) { idx.set([i, i + 1, i + GX, i + 1, i + GX + 1, i + GX], k); k += 6; } }
    const pb = buf('p', 3, p, gl.DYNAMIC_DRAW), nb = buf('n', 3, nrm, gl.DYNAMIC_DRAW); buf('uv', 2, uv, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    let W = 0, H = 0, x0 = 0, y0 = 0, cw = 0, ch = 0, raf = 0, want = 0, seen = true, t0 = performance.now(), mx = -999, my = -999, vx = 0, vy = 0, held = -1, hx = 0, hy = 0;
    const paint = () => { const { bands, total } = now.current; want = (ROWS * bands.length) / total; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ENDS, ROWS + 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, weave(bands, 1 / total)); if (calm) fell.current = want; };
    const size = () => {
      const d = Math.min(2, devicePixelRatio || 1); W = el.clientWidth; H = el.clientHeight; if (!W) return; el.width = Math.round(W * d); el.height = Math.round(H * d); gl.viewport(0, 0, el.width, el.height);
      const narrow = W < 900; cw = narrow ? Math.min(W * 0.78, 420) : Math.min(560, W * 0.42); ch = narrow ? 270 : Math.min(cw * 0.86, H - 170); x0 = narrow ? (W - cw) / 2 : Math.min(W - cw - 46, W / 2 + 620 - cw); y0 = narrow ? (el.parentElement!.querySelector<HTMLElement>('.hero-in')?.offsetHeight || H - ch) + 34 : 78;
      for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const i = (y * GX + x) * 3; p[i] = q[i] = x0 + (x / (GX - 1)) * cw; p[i + 1] = q[i + 1] = y0 + (y / (GY - 1)) * ch; p[i + 2] = q[i + 2] = Math.sin(x * 0.34) * 9 * (y / GY); }
      gl.uniform2f(u.R, W, H); const beam = el.parentElement!.querySelector<HTMLElement>('.beam'); if (beam) { beam.style.left = `${x0 - 26}px`; beam.style.top = `${y0 - 15}px`; beam.style.width = `${cw + 52}px`; }
    };
    const pull = (a: number, b: number, rest: number, stiff: number) => {
      const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.hypot(dx, dy, dz) || 1, f = ((d - rest) / d) * stiff, pa = a < GX * 3, pb_ = b < GX * 3, wa = pa ? 0 : pb_ ? 1 : 0.5, wb = pb_ ? 0 : pa ? 1 : 0.5;
      p[a] += dx * f * wa; p[a + 1] += dy * f * wa; p[a + 2] += dz * f * wa; p[b] -= dx * f * wb; p[b + 1] -= dy * f * wb; p[b + 2] -= dz * f * wb;
    };
    const step = (t: number) => {
      const rx = cw / (GX - 1), ry = ch / (GY - 1), speed = Math.min(26, Math.hypot(vx, vy));
      for (let i = GX; i < N; i++) {
        const k = i * 3, x = (i % GX) / GX, y = Math.floor(i / GX) / GY, bare = y * ROWS > fell.current ? 0.55 : 1;
        const wind = (Math.sin(t * 1.15 + x * 4.2 + y * 1.3) + Math.sin(t * 0.63 - x * 2.4 + y * 3.1) * 0.8 + Math.sin(t * 2.7 + x * 9) * 0.22) * 0.05 * bare * y;
        let fx = Math.sin(t * 0.5) * 0.004 * y, fy = 0.1, fz = wind;
        const dx = p[k] - mx, dy = p[k + 1] - my, m2 = dx * dx + dy * dy; if (m2 < 12000 && held < 0) { const w = Math.exp(-m2 / 3600); fz -= w * (0.35 + speed * 0.12); fx += vx * w * 0.045; fy += vy * w * 0.03; }
        for (let a = 0; a < 3; a++) { const v = (p[k + a] - q[k + a]) * 0.982; q[k + a] = p[k + a]; p[k + a] += v + (a === 0 ? fx : a === 1 ? fy : fz); }
      }
      for (let n = 0; n < 7; n++) {
        for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const i = (y * GX + x) * 3; if (x < GX - 1) pull(i, i + 3, rx, 0.9); if (y < GY - 1) pull(i, i + GX * 3, ry, 0.95); }
        if (held >= 0) { const k = held * 3; p[k] = hx; p[k + 1] = hy; p[k + 2] = 46; }
      }
      vx *= 0.8; vy *= 0.8;
    };
    const normals = () => { for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const i = y * GX + x, l = (x ? i - 1 : i) * 3, r = (x < GX - 1 ? i + 1 : i) * 3, a = (y ? i - GX : i) * 3, b = (y < GY - 1 ? i + GX : i) * 3; const ux = p[r] - p[l], uy = p[r + 1] - p[l + 1], uz = p[r + 2] - p[l + 2], wx = p[b] - p[a], wy = p[b + 1] - p[a + 1], wz = p[b + 2] - p[a + 2]; const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, d = Math.hypot(nx, ny, nz) || 1; nrm[i * 3] = nx / d; nrm[i * 3 + 1] = ny / d; nrm[i * 3 + 2] = nz / d; } };
    const render = (t: number) => {
      normals(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, p); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, nrm);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(u.fell, fell.current); gl.uniform1f(u.time, t); gl.uniform1f(u.busy, fell.current < want ? 1 : 0); gl.uniform2f(u.M, mx, my);
      gl.uniform1f(u.shadow, 1); for (let i = 0; i < 14; i++) { gl.uniform3f(u.off, 12 + i * 2, 14 + i * 2.6, 0); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0); }
      gl.uniform1f(u.shadow, 0); gl.uniform3f(u.off, 0, 0, 0); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    };
    let then = 0, owed = 0;
    const loop = (ms: number) => {
      raf = seen && !document.hidden ? requestAnimationFrame(loop) : 0; if (!W) return;
      const t = (ms - t0) / 1000, dt = Math.min(0.05, then ? (ms - then) / 1000 : 0.016); then = ms;
      if (t > 0.5 && fell.current < want) { fell.current = Math.min(want, fell.current + dt * (16 + (want - fell.current) * 0.9)); }
      if (fell.current > want) fell.current = Math.max(want, fell.current - dt * 90);
      owed += dt; for (let n = 0; owed > 1 / 60 && n < 3; n++) { owed -= 1 / 60; step(t); } if (owed > 0.05) owed = 0;
      render(t);
    };
    const run = () => { if (!raf && seen && !calm) { then = 0; raf = requestAnimationFrame(loop); } };
    const flat = () => { for (let i = 0; i < 90; i++) step(i / 60); render(0); };
    wake.current = () => { paint(); if (calm) flat(); else run(); };
    const box = el.parentElement!, spot = (e: PointerEvent) => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const move = (e: PointerEvent) => { const [x, y] = spot(e); if (mx > -900) { vx = Math.max(-26, Math.min(26, x - mx)); vy = Math.max(-26, Math.min(26, y - my)); } mx = x; my = y; hx = x; hy = y; const over = x > x0 && x < x0 + cw && y > y0 && y < y0 + ch; box.style.cursor = held >= 0 ? 'grabbing' : over && !(e.target as HTMLElement).closest('.hero-in') ? 'grab' : ''; };
    const down = (e: PointerEvent) => { if (e.pointerType === 'touch' || (e.target as HTMLElement).closest('.hero-in')) return; const [x, y] = spot(e); let best = 900, at = -1; for (let i = GX; i < N; i++) { const d = (p[i * 3] - x) ** 2 + (p[i * 3 + 1] - y) ** 2; if (d < best) { best = d; at = i; } } if (at >= 0) { held = at; hx = x; hy = y; e.preventDefault(); } };
    const up = () => { held = -1; }, away = () => { mx = my = -999; };
    size(); paint(); if (calm) flat(); else run();
    const ro = new ResizeObserver(() => { size(); if (calm) flat(); }); ro.observe(el); const words = el.parentElement!.querySelector('.hero-in'); if (words) ro.observe(words);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }); io.observe(el);
    const shown = () => run(); document.addEventListener('visibilitychange', shown);
    if (!calm) { box.addEventListener('pointermove', move); box.addEventListener('pointerdown', down); addEventListener('pointerup', up); box.addEventListener('pointerleave', away); }
    return () => { cancelAnimationFrame(raf); wake.current = () => {}; ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', shown); box.removeEventListener('pointermove', move); box.removeEventListener('pointerdown', down); removeEventListener('pointerup', up); box.removeEventListener('pointerleave', away); gl.deleteProgram(prog); };
  }, [theme]);
  return <><canvas key={theme} ref={ref} className="tapestry" aria-hidden /><i className="beam" aria-hidden /></>;
}
