// Left-to-right layered layout. Loops are ignored when ranking, so a retry
// thread hangs back under the row instead of stretching it.
export const SIZE = { start: [112, 112], step: [248, 148], check: [232, 104], gate: [232, 112], end: [112, 112] };

export function layout(flow, across = 4) {
  const { nodes, edges } = flow;
  const start = nodes.find((n) => n.kind === 'start') || nodes[0];
  if (!start) return flow;
  const back = new Set(), state = {};
  const primary = { fail: 1, changes: 1 };
  const next = (id) => edges.filter((e) => e.from === id).sort((a, b) => (primary[a.out] || 0) - (primary[b.out] || 0));
  const order = [];
  const visit = (id) => {
    state[id] = 1;
    for (const e of next(id)) {
      if (state[e.to] === 1) back.add(e.id);
      else if (!state[e.to]) visit(e.to);
    }
    state[id] = 2; order.unshift(id);
  };
  visit(start.id);
  for (const n of nodes) if (!state[n.id]) visit(n.id);

  const rank = Object.fromEntries(nodes.map((n) => [n.id, 0]));
  for (const id of order) for (const e of edges) if (e.from === id && !back.has(e.id)) rank[e.to] = Math.max(rank[e.to], rank[id] + 1);

  const cols = [];
  for (const id of order) (cols[rank[id]] ||= []).push(id);
  const row = {};
  cols.forEach((col, c) => {
    const want = (id) => {
      const p = edges.filter((e) => e.to === id && !back.has(e.id) && row[e.from] !== undefined);
      if (!p.length) return 0;
      const shift = (e) => { const k = next(e.from).filter((x) => !back.has(x.id)); return k.findIndex((x) => x.id === e.id) - (k.length - 1) / 2; };
      return p.reduce((a, e) => a + row[e.from] + shift(e), 0) / p.length;
    };
    const ys = col.map((id) => [id, c ? want(id) : 0]).sort((a, b) => a[1] - b[1]);
    ys.forEach(([id, y], i) => { row[id] = i ? Math.max(y, row[ys[i - 1][0]] + 1) : y; });
    if (ys.length > 1) {
      const drift = ys.reduce((a, [id, y]) => a + row[id] - y, 0) / ys.length;
      ys.forEach(([id]) => { row[id] -= drift; });
    }
  });

  // Long flows fold into rows, cut where the fewest threads cross.
  const crossing = (k) => edges.filter((e) => (rank[e.from] < k) !== (rank[e.to] < k)).length;
  const cuts = [0];
  const rows = Math.ceil(cols.length / across);
  for (let r = 1; r < rows; r++) {
    const ideal = (cols.length * r) / rows;
    const near = [0, -1, 1].map((d) => Math.round(ideal) + d).filter((k) => k > cuts.at(-1) + 1 && k < cols.length - 1);
    cuts.push(near.sort((a, b) => crossing(a) - crossing(b) || Math.abs(a - ideal) - Math.abs(b - ideal))[0] ?? Math.round(ideal));
  }
  const kind = Object.fromEntries(nodes.map((n) => [n.id, n.kind])), at = {};
  let top = 0;
  cuts.forEach((from, r) => {
    const part = cols.slice(from, cuts[r + 1]), ids = part.flat();
    const ys = ids.map((id) => row[id] * 208), low = Math.min(...ids.map((id, i) => ys[i] - SIZE[kind[id]][1] / 2));
    let x = 0, bottom = 0;
    for (const col of part) {
      const w = Math.max(...col.map((id) => SIZE[kind[id]][0]));
      for (const id of col) {
        const [nw, nh] = SIZE[kind[id]], y = top + row[id] * 208 - nh / 2 - low;
        at[id] = [Math.round(x + (w - nw) / 2), Math.round(y)];
        bottom = Math.max(bottom, y + nh);
      }
      x += w + 84;
    }
    top = bottom + 128;
  });
  return { ...flow, nodes: nodes.map((n) => ({ ...n, x: at[n.id][0], y: at[n.id][1] })) };
}

/** True when the thread loops back to earlier work, rather than down to the next row. */
export const isBack = (flow, e) => {
  const a = flow.nodes.find((n) => n.id === e.from), b = flow.nodes.find((n) => n.id === e.to);
  return !!a && !!b && b.x <= a.x + 40 && b.y < a.y + 190;
};

/** True when the thread returns to the start of a lower row. It runs in the gap between rows. */
export const isReturn = (flow, e) => {
  const a = flow.nodes.find((n) => n.id === e.from), b = flow.nodes.find((n) => n.id === e.to);
  return !!a && !!b && b.x <= a.x + SIZE[a.kind][0] + 20 && b.y >= a.y + 190;
};
