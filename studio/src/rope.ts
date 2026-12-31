// Threads are ropes: a chain of points with gravity, pinned at both ends.
// They hang slack while you design and pull tight once a run has used them.
export type Look = 'yarn' | 'chalk' | 'sewing' | 'taut';
export interface Rope {
  id: string; ax: number; ay: number; bx: number; by: number; back: boolean; look: Look; color: string; width: number;
  gutter?: number | null; lane: number; key: number; born: number; selected: boolean; dim: boolean; label?: HTMLElement | null;
  p: Float64Array; q: Float64Array; still: number; h: number; intro?: number;
}
const N = 20, M = 44, STEPS = 10;
export const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const sag = (r: Rope, span: number) => {
  const h = r.back ? 128 + span * 0.07 + r.lane * 20 : Math.min(12, span * 0.2) + span * 0.07;
  if (r.look === 'yarn' || r.look === 'chalk') return h;
  return r.back ? h * 0.82 : 0;
};
const span = (r: Rope) => Math.max(r.back ? 110 : 8, Math.hypot(r.bx - r.ax, r.by - r.ay));

/** A thread that returns to a lower row goes around two pegs, through the gap. */
function pegs(r: Rope): Float64Array {
  const g = r.gutter!, d = Math.min(34, Math.abs(g - r.ay) / 2, Math.abs(r.by - g) / 2 + 12), x1 = r.ax + 36, x2 = r.bx - 36;
  const raw: number[] = [];
  const cubic = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number, n: number) => {
    for (let i = 0; i < n; i++) { const t = i / n, u = 1 - t; raw.push(u * u * u * ax + 3 * u * u * t * bx + 3 * u * t * t * cx + t * t * t * dx, u * u * u * ay + 3 * u * u * t * by + 3 * u * t * t * cy + t * t * t * dy); }
  };
  cubic(r.ax, r.ay, x1 + 14, r.ay, x1 + 14, g, x1 - d, g, 24);
  cubic(x1 - d, g, x1 - d - 60, g + (r.look === 'yarn' ? 9 : 0), x2 + d + 60, g + (r.look === 'yarn' ? 9 : 0), x2 + d, g, 40);
  cubic(x2 + d, g, x2 - 14, g, x2 - 14, r.by, r.bx, r.by, 24);
  raw.push(r.bx, r.by);
  // Resample evenly.
  const m = raw.length / 2, at = new Float64Array(m); for (let i = 1; i < m; i++) at[i] = at[i - 1] + Math.hypot(raw[i * 2] - raw[i * 2 - 2], raw[i * 2 + 1] - raw[i * 2 - 1]);
  const out = new Float64Array(M * 2); let k = 0;
  for (let i = 0; i < M; i++) { const want = (at[m - 1] * i) / (M - 1); while (k < m - 2 && at[k + 1] < want) k++; const f = (want - at[k]) / (at[k + 1] - at[k] || 1); out[i * 2] = raw[k * 2] + (raw[k * 2 + 2] - raw[k * 2]) * f; out[i * 2 + 1] = raw[k * 2 + 1] + (raw[k * 2 + 3] - raw[k * 2 + 1]) * f; }
  return out;
}

export class Ropes {
  all = new Map<string, Rope>();
  awake = true;

  put(id: string, v: Partial<Rope> & Pick<Rope, 'ax' | 'ay' | 'bx' | 'by'>) {
    let r = this.all.get(id);
    if (!r) {
      r = { id, back: false, lane: 0, look: 'yarn', color: '#fff', width: 5, key: 0, born: 0, selected: false, dim: false, p: new Float64Array(N * 2), q: new Float64Array(N * 2), still: 0, h: 0, ...v } as Rope;
      this.all.set(id, r); this.rest(r);
    } else {
      const moved = r.ax !== v.ax || r.ay !== v.ay || r.bx !== v.bx || r.by !== v.by;
      const was = r.look, key = r.key, g = r.gutter;
      Object.assign(r, v);
      if (r.look === 'sewing' && (was !== 'sewing' || key !== r.key)) r.born = performance.now();
      if (moved || was !== r.look) r.still = 0;
      if (still || (g == null) !== (r.gutter == null)) this.rest(r);
      else if (g !== r.gutter) r.still = 0;
    }
    this.awake = true;
  }
  drop(id: string) { this.all.delete(id); this.awake = true; }

  /** Lay the rope straight into its resting curve. */
  rest(r: Rope) {
    if (r.gutter != null) { r.p = pegs(r); r.q = r.p.slice(); r.still = 99; return; }
    if (r.p.length !== N * 2) { r.p = new Float64Array(N * 2); r.q = new Float64Array(N * 2); }
    const h = sag(r, span(r));
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      r.p[i * 2] = r.q[i * 2] = r.ax + (r.bx - r.ax) * t;
      r.p[i * 2 + 1] = r.q[i * 2 + 1] = r.ay + (r.by - r.ay) * t + 4 * h * t * (1 - t);
    }
    r.h = h; r.still = 99;
  }
  /** Have a thread sew itself in, `wait` ms from now. */
  intro(id: string, wait: number) { const r = this.all.get(id); if (r && !still) { r.intro = performance.now() + wait; this.awake = true; } }
  /** A small kick, for a thread that has just been pulled tight. */
  pluck(r: Rope, by = 9) { const n = r.p.length / 2; for (let i = 1; i < n - 1; i++) r.p[i * 2 + 1] += Math.sin((i / (n - 1)) * Math.PI) * by; r.still = 0; this.awake = true; }

  step() {
    let busy = false;
    for (const r of this.all.values()) {
      if (r.still > 40) continue;
      busy = true;
      if (r.gutter != null) {
        const goal = pegs(r); let move = 0;
        for (let k = 0; k < goal.length; k++) { const v = (r.p[k] - r.q[k]) * 0.82; r.q[k] = r.p[k]; r.p[k] += v + (goal[k] - r.p[k]) * 0.13; move = Math.max(move, Math.abs(r.p[k] - r.q[k])); }
        for (const k of [0, 1, goal.length - 2, goal.length - 1]) r.p[k] = goal[k];
        r.still = move < 0.05 ? r.still + 1 : 0;
        continue;
      }
      const { p, q } = r, D = span(r), want = sag(r, D);
      r.h += (want - r.h) * 0.14;
      const seg = (D + (8 * r.h * r.h) / (3 * D)) / (N - 1), tight = want === 0;
      let move = 0;
      for (let i = 1; i < N - 1; i++) for (let a = 0; a < 2; a++) {
        const k = i * 2 + a, v = (p[k] - q[k]) * (tight ? 0.9 : 0.94);
        q[k] = p[k]; p[k] += v + (a ? (tight ? 0 : 0.42) : 0);
        move = Math.max(move, Math.abs(v));
      }
      p[0] = r.ax; p[1] = r.ay; p[N * 2 - 2] = r.bx; p[N * 2 - 1] = r.by;
      for (let s = 0; s < STEPS; s++) for (let i = 0; i < N - 1; i++) {
        const a = i * 2, b = a + 2, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], d = Math.hypot(dx, dy) || 1;
        const wa = i === 0 ? 0 : i === N - 2 ? 1 : 0.5, wb = i === N - 2 ? 0 : i === 0 ? 1 : 0.5, f = (d - seg) / d;
        p[a] += dx * f * wa; p[a + 1] += dy * f * wa; p[b] -= dx * f * wb; p[b + 1] -= dy * f * wb;
      }
      r.still = move < 0.06 && Math.abs(want - r.h) < 0.5 ? r.still + 1 : 0;
    }
    return busy;
  }
}

/** Points along the curve, evenly spaced: x, y, and the unit tangent. */
function trace(r: Rope, gap: number) {
  const P = r.p, N = P.length / 2, out: number[] = [];
  let carry = 0;
  for (let i = 0; i < N - 1; i++) {
    const g = (k: number, a: number) => P[Math.min(N - 1, Math.max(0, k)) * 2 + a];
    let lx = g(i, 0), ly = g(i, 1);
    for (let s = 1; s <= 6; s++) {
      const t = s / 6, t2 = t * t, t3 = t2 * t;
      const c = (a: number) => 0.5 * (2 * g(i, a) + (g(i + 1, a) - g(i - 1, a)) * t + (2 * g(i - 1, a) - 5 * g(i, a) + 4 * g(i + 1, a) - g(i + 2, a)) * t2 + (3 * g(i, a) - g(i - 1, a) - 3 * g(i + 1, a) + g(i + 2, a)) * t3);
      const x = c(0), y = c(1), d = Math.hypot(x - lx, y - ly) || 1e-6;
      while (carry <= d) { const f = carry / d; out.push(lx + (x - lx) * f, ly + (y - ly) * f, (x - lx) / d, (y - ly) / d); carry += gap; }
      carry -= d; lx = x; ly = y;
    }
  }
  return out;
}

export interface Ink { shade: string; light: string; chalk: string; needle: string }
export const SEW = 700;

export function draw(c: CanvasRenderingContext2D, ropes: Ropes, view: { x: number; y: number; zoom: number }, ink: Ink, now: number) {
  let busy = false;
  c.save(); c.translate(view.x, view.y); c.scale(view.zoom, view.zoom);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const fine = view.zoom > 0.42;
  const list = [...ropes.all.values()].sort((a, b) => +(a.look !== 'chalk') - +(b.look !== 'chalk'));
  for (const r of list) {
    const gap = Math.max(4.6, r.width * 1.05), pts = trace(r, gap), n = pts.length / 4;
    if (r.label) {
      const m = Math.floor(r.back ? n * (0.5 + (r.lane - 1) * 0.09) : Math.min(n * 0.46, 54 / gap)) * 4;
      r.label.style.transform = `translate(-50%,-50%) translate(${pts[m]}px,${pts[m + 1]}px)`;
    }
    let upto = n, needle = r.look === 'sewing';
    if (r.intro) {
      const f = (now - r.intro) / SEW;
      if (r.label) r.label.style.opacity = f < 1 ? '0' : '';
      busy = true;
      if (f < 0) continue;
      if (f < 1) { upto = Math.max(2, Math.round(n * (1 - (1 - f) ** 2))); needle = true; } else { r.intro = 0; ropes.pluck(r, 7); }
    }
    if (r.look === 'sewing') {
      const f = still ? 1 : Math.min(1, (now - r.born) / SEW), ease = f < 0.5 ? 2 * f * f : 1 - (1 - f) ** 2 * 2;
      upto = Math.max(2, Math.round(n * ease));
      if (f < 1) busy = true;
      else { r.look = 'taut'; r.still = 0; if (!still) ropes.pluck(r, r.back ? 6 : 11); }
    }
    const line = (to: number, dy = 0) => { c.beginPath(); c.moveTo(pts[0], pts[1] + dy); for (let i = 1; i < to; i++) c.lineTo(pts[i * 4], pts[i * 4 + 1] + dy); };
    c.globalAlpha = r.dim ? 0.3 : 1;
    if (r.look === 'chalk' || r.look === 'sewing') {
      line(n); c.setLineDash([2, 9]); c.strokeStyle = ink.chalk; c.lineWidth = 2; c.stroke(); c.setLineDash([]);
      if (r.look === 'chalk') { c.globalAlpha = 1; continue; }
    }
    const w = r.width;
    line(upto, w * 0.8); c.strokeStyle = ink.shade; c.lineWidth = w; c.stroke();
    if (r.selected) { line(upto); c.strokeStyle = ink.light; c.lineWidth = w + 5; c.stroke(); }
    line(upto); c.strokeStyle = r.color; c.lineWidth = w; c.stroke();
    if (fine) {
      // Two passes of short diagonals read as plied yarn.
      const ply = (shift: number, style: string, lw: number) => {
        c.beginPath();
        for (let i = 0; i < upto; i++) {
          const x = pts[i * 4], y = pts[i * 4 + 1], tx = pts[i * 4 + 2], ty = pts[i * 4 + 3], a = w * 0.42, b = gap * 0.42;
          const cx = x + tx * shift, cy = y + ty * shift;
          c.moveTo(cx - ty * a - tx * b, cy + tx * a - ty * b); c.lineTo(cx + ty * a + tx * b, cy - tx * a + ty * b);
        }
        c.strokeStyle = style; c.lineWidth = lw; c.stroke();
      };
      c.lineCap = 'butt';
      ply(gap / 2, ink.shade, 1.2); ply(0, 'rgba(255,255,255,.34)', 1.3);
      c.lineCap = 'round';
    }
    if (needle && upto < n) {
      const i = (upto - 1) * 4, x = pts[i], y = pts[i + 1], tx = pts[i + 2], ty = pts[i + 3];
      c.save(); c.translate(x, y); c.rotate(Math.atan2(ty, tx));
      c.fillStyle = ink.needle; c.beginPath(); c.moveTo(38, 0); c.quadraticCurveTo(8, -3.4, -4, -2.6); c.quadraticCurveTo(-7, 0, -4, 2.6); c.quadraticCurveTo(8, 3.4, 38, 0); c.fill();
      c.fillStyle = r.color; c.beginPath(); c.ellipse(1, 0, 3.4, 1.1, 0, 0, 7); c.fill();
      c.restore();
    }
    c.globalAlpha = 1;
  }
  c.restore();
  return busy;
}
