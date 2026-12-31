import { memo, useEffect, useRef } from 'react';
import { useTheme } from './theme';

/** A small, stable random source seeded by text. */
function rng(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

/** A weaving draft made from the text: same words, same cloth. */
export function draft(text: string) {
  const r = rng(text); for (let i = 0; i < 4; i++) r();
  const p = [4, 5, 6, 8][Math.floor(r() * 4)];
  const base = Array.from({ length: p }, () => r() < 0.5);
  if (base.every(Boolean) || !base.some(Boolean)) base[0] = !base[0];
  // Each row shifts the pattern a little: that walk is what gives a cloth its figure.
  const rows = 6 + Math.floor(r() * 6), walk = [0];
  for (let i = 1; i < rows; i++) walk.push(walk[i - 1] + (r() < 0.8 ? 1 : r() < 0.5 ? 0 : 2));
  const half = 5 + Math.floor(r() * 9), mirror = r() < 0.75;
  const tri = (i: number, n: number) => { const m = i % (n * 2 - 2); return m < n ? m : n * 2 - 2 - m; };
  return (x: number, y: number) => base[((mirror ? tri(x, half) : x) + walk[tri(y, rows)]) % p];
}

/**
 * Cloth. `fill` is how much of the budget is used: the rest shows as bare warp.
 * Past 1, the part over budget is woven in red.
 */
export const Weave = memo(function Weave({ text, color, fill = 1, height = 24, cell = 3 }: { text: string; color: string; fill?: number; height?: number; cell?: number }) {
  const ref = useRef<HTMLCanvasElement>(null), shown = useRef(fill), theme = useTheme();
  useEffect(() => {
    const el = ref.current!, c = el.getContext('2d')!;
    let raf = 0;
    const paint = (f: number) => {
      const w = el.clientWidth, dpr = Math.min(2, devicePixelRatio || 1);
      if (!w) return;
      if (el.width !== Math.round(w * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(height * dpr); }
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, height);
      const css = getComputedStyle(el), v = (n: string) => css.getPropertyValue(n).trim();
      const weft = v(color), warp = v('--warp'), over = v('--madder'), gap = v('--cloth-gap');
      const up = draft(text), cols = Math.ceil(w / cell), rows = Math.ceil(height / cell);
      const end = f > 1 ? cols : Math.round(cols * f), limit = f > 1 ? Math.round(cols / f) : cols;
      c.fillStyle = gap; c.fillRect(0, 0, w, height);
      for (let x = 0; x < cols; x++) {
        if (x >= end) { c.globalAlpha = 0.28; c.fillStyle = warp; c.fillRect(x * cell + cell * 0.3, 0, cell * 0.4, height); continue; }
        c.globalAlpha = 1;
        for (let y = 0; y < rows; y++) {
          const top = up(x, y);
          c.fillStyle = top ? warp : x >= limit ? over : weft;
          if (top) c.fillRect(x * cell + 0.4, y * cell, cell - 0.8, cell); else c.fillRect(x * cell, y * cell + 0.4, cell, cell - 0.8);
        }
      }
      c.globalAlpha = 1;
    };
    const from = shown.current, t0 = performance.now(), quick = matchMedia('(prefers-reduced-motion: reduce)').matches || Math.abs(from - fill) < 0.01;
    const tick = (now: number) => {
      const t = quick ? 1 : Math.min(1, (now - t0) / 700), f = from + (fill - from) * (1 - (1 - t) ** 3);
      shown.current = f; paint(f);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    tick(t0);
    const ro = new ResizeObserver(() => paint(shown.current)); ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [text, color, fill, height, cell, theme]);
  return <canvas ref={ref} className="weave" style={{ height }} aria-hidden />;
});
