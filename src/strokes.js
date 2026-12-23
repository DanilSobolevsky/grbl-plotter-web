/* Pen paths for one letter: centre-line pieces → as few continuous strokes as a hand would write
   (shared by the built-in handwriting fonts generator and «Мой почерк» – fonts from a scanned sheet). */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {}), G = GP.geom;
  /* Rebuild a glyph's skeleton strokes into as few continuous pen paths as possible:
     endpoints that touch become graph nodes, short edges between odd nodes are drawn twice (as a hand would retrace),
     loops touching a node are spliced in, then Euler trails (Hierholzer) give the paths. */
  function inkTest(polys) { // nonzero point-in-glyph test
    return (x, y) => { let w = 0; for (const pl of polys) for (let i = 0, n = pl.length; i < n; i++) { const a = pl[i], b = pl[(i + 1) % n]; if (a[1] <= y) { if (b[1] > y && (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]) > 0) w++; } else if (b[1] <= y && (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]) < 0) w--; } return w !== 0; };
  }
  /* close skeleton gaps (thinning loses bits at junctions): connect a free end to the nearest point of another stroke
     if the straight connection stays inside the ink of the original letter; drop tiny junction loops */
  function heal(strokes, polys, tol = 0.22) {
    const ink = inkTest(polys), len = (pts) => pts.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0);
    let list = strokes.filter((s) => !(s.closed && len(s.pts) < 0.14)).map((s) => ({ pts: s.pts.slice(), closed: s.closed }));
    // tiny stubs next to other strokes are thinning artefacts at junctions (isolated tiny ones are dots – keep)
    list = list.filter((s) => { if (s.closed || len(s.pts) >= 0.05) return true; const c = s.pts[0]; return !list.some((o) => o !== s && len(o.pts) >= 0.05 && o.pts.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 0.09)); });
    const bridges = [];
    const inside = (a, b) => { const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.01)); for (let i = 1; i < n; i++) { const t = i / n; if (!ink(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false; } return true; };
    for (let pass = 0; pass < 2; pass++) {
      const freeEnds = [];
      list.forEach((s, si) => { if (s.closed || s.pts.length < 2) return; freeEnds.push([si, 0], [si, s.pts.length - 1]); });
      for (const [si, pi] of freeEnds) {
        const s = list[si]; if (!s || s.closed) continue;
        const E = s.pts[pi === 0 ? 0 : s.pts.length - 1];
        // is this end already touching something?
        let touch = null;
        list.forEach((o, oi) => { if (oi === si || touch) return; o.pts.forEach((q, qi) => { if (!touch && Math.hypot(q[0] - E[0], q[1] - E[1]) < 0.03) touch = { oi, qi }; }); });
        if (touch) { // touching the middle of another stroke: split it there so the junction becomes a node
          const o = list[touch.oi];
          if (!o.closed && touch.qi > 0 && touch.qi < o.pts.length - 1) { list.push({ pts: o.pts.slice(touch.qi), closed: false }); o.pts = o.pts.slice(0, touch.qi + 1); }
          continue;
        }
        let best = null;
        list.forEach((o, oi) => { if (oi === si || o.pts.length < 2) return; o.pts.forEach((q, qi) => { const d = Math.hypot(q[0] - E[0], q[1] - E[1]); if (d < tol && (!best || d < best.d)) best = { d, oi, qi, q }; }); });
        if (!best || !inside(E, best.q)) continue;
        if (bridges.some(([a, b]) => (Math.hypot(a[0] - best.q[0], a[1] - best.q[1]) < 0.04 && Math.hypot(b[0] - E[0], b[1] - E[1]) < 0.04) || (Math.hypot(a[0] - E[0], a[1] - E[1]) < 0.04 && Math.hypot(b[0] - best.q[0], b[1] - best.q[1]) < 0.04))) continue;
        bridges.push([E, best.q]);
        const bridge = [E, best.q];
        // split the other stroke at the meeting point so it becomes a graph node
        const o = list[best.oi];
        if (!o.closed && best.qi > 0 && best.qi < o.pts.length - 1) { list.push({ pts: o.pts.slice(best.qi), closed: false }); o.pts = o.pts.slice(0, best.qi + 1); }
        list.push({ pts: bridge, closed: false });
      }
    }
    return list;
  }
  function chain(strokes, eps = 0.035, retrace = 0.9, xh = 0.5) {
    const len = (pts) => pts.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0);
    const nodes = [];
    const node = (p) => { for (let i = 0; i < nodes.length; i++) if (Math.hypot(nodes[i][0] - p[0], nodes[i][1] - p[1]) < eps) return i; nodes.push([p[0], p[1]]); return nodes.length - 1; };
    const edges = [], loose = [];
    for (const s of strokes) {
      if (s.pts.length < 2) { loose.push(s); continue; }
      if (s.closed) { loose.push(s); continue; }
      edges.push({ a: node(s.pts[0]), b: node(s.pts[s.pts.length - 1]), pts: s.pts, len: len(s.pts) });
    }
    // closed loops that pass a node: open them at that node → self-loop edge
    for (let i = loose.length - 1; i >= 0; i--) {
      const s = loose[i]; if (!s.closed) continue;
      let best = null;
      nodes.forEach((n, ni) => s.pts.forEach((q, qi) => { const d = Math.hypot(q[0] - n[0], q[1] - n[1]); if (d < eps * 1.5 && (!best || d < best.d)) best = { d, ni, qi }; }));
      if (!best) continue;
      const ring = s.pts.slice(best.qi).concat(s.pts.slice(0, best.qi + 1));
      edges.push({ a: best.ni, b: best.ni, pts: ring, len: len(ring) });
      loose.splice(i, 1);
    }
    if (!edges.length) return strokes;
    const deg = new Array(nodes.length).fill(0);
    for (const e of edges) { deg[e.a]++; deg[e.b]++; }
    // a hand goes back along a stroke rather than lifting the pen: pair up odd nodes along the shortest way through the
    // letter and draw that way twice (Chinese-postman style). The letter's natural entry (left) and exit (right, low)
    // stay the two ends of the trail.
    const oddList = () => deg.map((d, i) => (d % 2 ? i : -1)).filter((i) => i >= 0);
    const dijkstra = (src) => {
      const dist = nodes.map(() => Infinity), prev = nodes.map(() => -1); dist[src] = 0; const seen = new Set();
      for (;;) { let u = -1; for (let i = 0; i < nodes.length; i++) if (!seen.has(i) && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i; if (u < 0) break; seen.add(u);
        edges.forEach((e, k) => { if (e.a === e.b) return; const v = e.a === u ? e.b : e.b === u ? e.a : -1; if (v < 0) return; if (dist[u] + e.len < dist[v]) { dist[v] = dist[u] + e.len; prev[v] = k; } }); }
      return { dist, prev };
    };
    const odd = oddList(), protect = new Set(), virt = [];
    const xs = nodes.map((n) => n[0]), ys = nodes.map((n) => n[1]), minX = Math.min(...xs), maxX = Math.max(...xs), mid = (Math.min(...ys) + Math.max(...ys)) / 2;
    if (odd.length >= 2 && odd.length <= 14) {
      const D = new Map(); for (const i of odd) D.set(i, dijkstra(i));
      const LIFT = 100;
      const pc = (i, j) => { const d = D.get(i).dist[j]; return d < retrace ? d : LIFT; };
      // min-cost perfect matching of a set (bitmask over odd[]) – retraced length, a pen lift costs LIFT
      const memo = new Map(), n = odd.length;
      const match = (mask) => {
        if (!mask) return { c: 0, pairs: [] };
        if (memo.has(mask)) return memo.get(mask);
        let i = 0; while (!(mask & (1 << i))) i++;
        let best = null;
        for (let j = i + 1; j < n; j++) if (mask & (1 << j)) { const r = match(mask & ~(1 << i) & ~(1 << j)), c = r.c + pc(odd[i], odd[j]); if (!best || c < best.c) best = { c, pairs: [[odd[i], odd[j]], ...r.pairs] }; }
        memo.set(mask, best); return best;
      };
      let best = null;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        if (a === b) continue;
        const r = match(((1 << n) - 1) & ~(1 << a) & ~(1 << b));
        const A = nodes[odd[a]], B = nodes[odd[b]];
        // enter left, leave right & low – but never in a descender / ascender (slanted р, у, д reach furthest left down there)
        const out = (P) => (P[1] < -0.06 || P[1] > xh * 1.25 ? 1.2 : 0);
        const nat = (A[0] - minX) + (maxX - B[0]) + Math.max(0, B[1] - mid) + (A[0] > B[0] ? 0.5 : 0) + out(A) + out(B);
        const c = r.c + 0.6 * nat; if (!best || c < best.c) best = { c, a: odd[a], b: odd[b], pairs: r.pairs };
      }
      protect.add(best.a); protect.add(best.b);
      for (const [i, j] of best.pairs) {
        if (pc(i, j) >= LIFT) { virt.push({ a: i, b: j, virt: true }); continue; }
        const prev = D.get(i).prev;
        for (let v = j; v !== i; ) { const e = edges[prev[v]]; edges.push({ a: e.a, b: e.b, pts: e.pts, len: e.len, dup: true }); deg[e.a]++; deg[e.b]++; v = e.a === v ? e.b : e.a; }
      }
    } else if (odd.length > 14) { // too complex – pen lifts between nearest odd nodes
      const used = new Set(); odd.sort((i, j) => nodes[i][0] - nodes[j][0]);
      for (const i of odd) { if (used.has(i)) continue; let bj = -1, bd = Infinity; for (const j of odd) if (j !== i && !used.has(j)) { const d = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]); if (d < bd) { bd = d; bj = j; } } if (bj >= 0) { used.add(i); used.add(bj); virt.push({ a: i, b: bj, virt: true }); } }
    }
    const all = edges.concat(virt);
    const adj = nodes.map(() => []);
    all.forEach((e, k) => { adj[e.a].push(k); if (e.b !== e.a) adj[e.b].push(k); else adj[e.a].push(k); });
    const done = new Array(all.length).fill(false), out = [];
    const startOf = () => { // the letter's entry first, then any odd node, then the leftmost
      let st = -1; const free = (i) => adj[i].some((k) => !done[k]);
      for (const i of protect) if (free(i) && deg[i] % 2 && (st < 0 || nodes[i][0] < nodes[st][0])) st = i;
      if (st < 0) for (let i = 0; i < nodes.length; i++) if (free(i) && deg[i] % 2 && (st < 0 || nodes[i][0] < nodes[st][0])) st = i;
      if (st < 0) for (let i = 0; i < nodes.length; i++) if (free(i) && (st < 0 || nodes[i][0] < nodes[st][0])) st = i;
      return st; };
    for (let st = startOf(); st >= 0; st = startOf()) {
      // Hierholzer: circuit as a list of [edgeIndex, fromNode]
      const stack = [[st, -1]], circ = [];
      while (stack.length) {
        const [v, ein] = stack[stack.length - 1];
        const k = adj[v].find((kk) => !done[kk]);
        if (k === undefined) { circ.push(stack.pop()); continue; }
        done[k] = true; const e = all[k]; stack.push([e.a === v ? e.b : e.a, k]);
      }
      circ.reverse(); // [ [node0,-1], [node1,e1], ... ]
      let cur = null;
      for (let i = 1; i < circ.length; i++) {
        const [v, k] = circ[i], from = circ[i - 1][0], e = all[k];
        if (e.virt) { if (cur) out.push({ pts: cur, closed: false }); cur = null; continue; }
        let pts = e.pts; if (e.a !== from || (e.a === e.b && false)) pts = pts.slice().reverse();
        if (e.a === e.b) pts = e.pts;
        cur = cur ? cur.concat(pts.slice(1)) : pts.slice();
      }
      if (cur) out.push({ pts: cur, closed: false });
    }
    // trails of one circuit that meet end-to-end (the circuit started mid-way) → one path
    const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
    for (let changed = true; changed; ) {
      changed = false;
      for (let i = 0; i < out.length && !changed; i++) for (let j = 0; j < out.length && !changed; j++) {
        if (i === j) continue;
        const A = out[i].pts, B = out[j].pts;
        if (near(A[A.length - 1], B[0])) { out[i].pts = A.concat(B.slice(1)); out.splice(j, 1); changed = true; }
        else if (near(A[A.length - 1], B[B.length - 1])) { out[i].pts = A.concat(B.slice(0, -1).reverse()); out.splice(j, 1); changed = true; }
      }
    }
    return out.concat(loose);
  }
  GP.strokes = { chain, heal, inkTest };
})();
