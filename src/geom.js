/* GRBL-Plotter Web — geometry core.
 * Data model: a drawing is an array of paths.
 *   path = { pts:[[x,y],...], closed:bool, color:'#rrggbb', layer:string, width:mm, drill:bool }
 * Units: millimetres, Y axis points up (G-code convention).
 */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const G = (GP.geom = {});

  G.path = (pts, o = {}) =>
    Object.assign({ pts, closed: false, color: '#000000', layer: '0', width: 0, drill: false }, o);
  G.clonePath = (p) => ({ ...p, pts: p.pts.map((q) => q.slice()) });
  G.pushAll = (arr, items) => { for (const x of items) arr.push(x); return arr; }; // без spread – иначе >~65k элементов рвут стек
  G.clone = (ps) => ps.map(G.clonePath);

  G.bbox = (paths) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of paths)
      for (const q of p.pts) {
        if (q[0] < x0) x0 = q[0];
        if (q[0] > x1) x1 = q[0];
        if (q[1] < y0) y0 = q[1];
        if (q[1] > y1) y1 = q[1];
      }
    if (x0 === Infinity) return null;
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  };

  /* ---------- affine matrices [a,b,c,d,e,f]: x' = a x + c y + e ; y' = b x + d y + f ---------- */
  G.I = () => [1, 0, 0, 1, 0, 0];
  G.mul = (m, n) => [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
  G.apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  G.transform = (paths, m) =>
    paths.map((p) => ({ ...p, pts: p.pts.map((q) => G.apply(m, q[0], q[1])) }));
  G.translate = (paths, dx, dy) => G.transform(paths, [1, 0, 0, 1, dx, dy]);
  G.scale = (paths, sx, sy = sx, cx = 0, cy = 0) =>
    G.transform(paths, [sx, 0, 0, sy, cx - sx * cx, cy - sy * cy]);
  G.rotate = (paths, deg, cx = 0, cy = 0) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return G.transform(paths, [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]);
  };
  G.mirrorX = (paths, cx = 0) => G.scale(paths, -1, 1, cx, 0); // flip left-right
  G.mirrorY = (paths, cy = 0) => G.scale(paths, 1, -1, 0, cy); // flip up-down
  /** картинка под перо: вписать рисунок в поле maxW×maxH, левый нижний угол габарита → (0,0);
   * ширина картинки = maxW, если только она не окажется выше поля (тогда вписываем по высоте) */
  G.fitField = (paths, maxW, maxH) => {
    const bb = G.bbox(paths);
    if (!bb || !(bb.w > 0) || !(bb.h > 0)) return paths;
    return G.translate(G.fit(paths, maxW, maxH), -bb.x0, -bb.y0);
  };
  G.moveTo = (paths, x, y) => {
    const b = G.bbox(paths);
    return b ? G.translate(paths, x - b.x0, y - b.y0) : paths;
  };
  G.center = (paths, cx = 0, cy = 0) => {
    const b = G.bbox(paths);
    return b ? G.translate(paths, cx - (b.x0 + b.w / 2), cy - (b.y0 + b.h / 2)) : paths;
  };
  /** scale uniformly so the bbox fits w×h (either may be 0/null to fit by the other) */
  G.fit = (paths, w, h) => {
    const b = G.bbox(paths);
    if (!b || (b.w === 0 && b.h === 0)) return paths;
    const sx = w && b.w ? w / b.w : Infinity, sy = h && b.h ? h / b.h : Infinity;
    const s = Math.min(sx, sy);
    return isFinite(s) ? G.scale(paths, s, s, b.x0, b.y0) : paths;
  };

  /* ---------- curve flattening ---------- */
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  G.dist = dist;

  /** returns points AFTER p0 (p0 itself is not included) */
  G.cubic = (p0, p1, p2, p3, tol = 0.05) => {
    const L = dist(p0, p1) + dist(p1, p2) + dist(p2, p3);
    const n = Math.max(4, Math.min(300, Math.ceil(Math.sqrt(L / tol) * 0.8)));
    const out = [];
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
      out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
    }
    return out;
  };
  G.quad = (p0, p1, p2, tol = 0.05) => {
    const L = dist(p0, p1) + dist(p1, p2);
    const n = Math.max(3, Math.min(200, Math.ceil(Math.sqrt(L / tol) * 0.6)));
    const out = [];
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]);
    }
    return out;
  };
  /** Centre arc → points after the start. angles in radians, sweep may be negative. */
  G.arc = (cx, cy, rx, ry, a0, sweep, rot = 0, tol = 0.05) => {
    const r = Math.max(rx, ry, 1e-9);
    const maxStep = 2 * Math.acos(Math.max(0, 1 - tol / r)) || 0.1;
    const n = Math.min(3600, Math.max(2, Math.ceil(Math.abs(sweep) / Math.min(maxStep, Math.PI / 6))));
    const cr = Math.cos(rot), sr = Math.sin(rot), out = [];
    for (let i = 1; i <= n; i++) {
      const a = a0 + (sweep * i) / n;
      const x = rx * Math.cos(a), y = ry * Math.sin(a);
      out.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
    }
    return out;
  };
  /** SVG endpoint-parameterised arc → points after (x1,y1). */
  G.svgArc = (x1, y1, rx, ry, phiDeg, fA, fS, x2, y2, tol = 0.05) => {
    if ((x1 === x2 && y1 === y2) ) return [];
    rx = Math.abs(rx); ry = Math.abs(ry);
    if (!rx || !ry) return [[x2, y2]];
    const phi = (phiDeg * Math.PI) / 180, c = Math.cos(phi), s = Math.sin(phi);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const x1p = c * dx + s * dy, y1p = -s * dx + c * dy;
    const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lam > 1) { const k = Math.sqrt(lam); rx *= k; ry *= k; }
    const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
    const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
    let co = den === 0 ? 0 : Math.sqrt(Math.max(0, num / den));
    if (!!fA === !!fS) co = -co;
    const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
    const cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => {
      const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
      return a;
    };
    const th1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dth = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!fS && dth > 0) dth -= 2 * Math.PI;
    if (fS && dth < 0) dth += 2 * Math.PI;
    const pts = G.arc(cx, cy, rx, ry, th1, dth, phi, tol);
    pts[pts.length - 1] = [x2, y2];
    return pts;
  };

  /* ---------- simplification / cleanup ---------- */
  G.simplifyPts = (pts, tol) => {
    const n = pts.length;
    if (n < 3 || !(tol > 0)) return pts;
    const keep = new Uint8Array(n);
    keep[0] = keep[n - 1] = 1;
    const stack = [[0, n - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      let md = 0, mi = -1;
      const ax = pts[a][0], ay = pts[a][1], bx = pts[b][0], by = pts[b][1];
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      for (let i = a + 1; i < b; i++) {
        let d;
        if (l2 === 0) d = Math.hypot(pts[i][0] - ax, pts[i][1] - ay);
        else {
          let t = ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / l2;
          t = Math.max(0, Math.min(1, t));
          d = Math.hypot(pts[i][0] - (ax + t * dx), pts[i][1] - (ay + t * dy));
        }
        if (d > md) { md = d; mi = i; }
      }
      if (md > tol && mi > 0) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  };
  G.simplify = (paths, tol) =>
    paths.map((p) => {
      if (p.closed && p.pts.length > 3) {
        const q = p.pts.concat([p.pts[0]]);
        const s = G.simplifyPts(q, tol);
        s.pop();
        return { ...p, pts: s.length >= 3 ? s : p.pts };
      }
      return { ...p, pts: G.simplifyPts(p.pts, tol) };
    });
  G.dedupe = (paths, eps = 1e-6) =>
    paths
      .map((p) => {
        const o = [];
        for (const q of p.pts) if (!o.length || dist(o[o.length - 1], q) > eps) o.push(q);
        if (p.closed && o.length > 1 && dist(o[0], o[o.length - 1]) <= eps) o.pop();
        return { ...p, pts: o };
      })
      .filter((p) => p.pts.length > 1 || (p.drill && p.pts.length === 1));
  G.pathLength = (p) => {
    let l = 0;
    for (let i = 1; i < p.pts.length; i++) l += dist(p.pts[i - 1], p.pts[i]);
    if (p.closed && p.pts.length > 2) l += dist(p.pts[p.pts.length - 1], p.pts[0]);
    return l;
  };
  /** make every closed path explicit (last point == first) – used before generating */
  G.explicitClose = (p) => (p.closed && p.pts.length > 1 ? p.pts.concat([p.pts[0]]) : p.pts);

  /** split long segments so no segment is longer than maxLen */
  G.subdivide = (paths, maxLen) =>
    paths.map((p) => {
      const src = G.explicitClose(p), out = [src[0]];
      for (let i = 1; i < src.length; i++) {
        const a = src[i - 1], b = src[i], d = dist(a, b);
        const n = Math.max(1, Math.ceil(d / maxLen));
        for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
      }
      return { ...p, pts: p.closed ? out.slice(0, -1) : out };
    });

  /* ---------- joining & ordering ---------- */
  /** join open paths whose end points touch (same colour & layer) */
  G.join = (paths, tol = 0.01) => {
    const key = (q) => Math.round(q[0] / tol) + ',' + Math.round(q[1] / tol);
    const out = [];
    const groups = new Map();
    for (const p of paths) {
      const k = p.color + '|' + p.layer + '|' + p.width + '|' + p.drill + '|' + (p.seg ?? '');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(p);
    }
    for (const list of groups.values()) {
      const open = list.filter((p) => !p.closed && p.pts.length > 1 && !p.drill);
      G.pushAll(out, list.filter((p) => !(!p.closed && p.pts.length > 1 && !p.drill)));
      const used = new Uint8Array(open.length);
      const ends = new Map();
      const add = (k, i) => { if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); };
      open.forEach((p, i) => { add(key(p.pts[0]), i); add(key(p.pts[p.pts.length - 1]), i); });
      const take = (k) => {
        const l = ends.get(k);
        if (!l) return -1;
        while (l.length) { const i = l.pop(); if (!used[i]) return i; }
        return -1;
      };
      for (let i = 0; i < open.length; i++) {
        if (used[i]) continue;
        used[i] = 1;
        let pts = open[i].pts.slice();
        for (;;) {
          const j = take(key(pts[pts.length - 1]));
          if (j < 0) break;
          used[j] = 1;
          const q = open[j].pts;
          const fwd = key(q[0]) === key(pts[pts.length - 1]);
          pts = pts.concat((fwd ? q : q.slice().reverse()).slice(1));
        }
        for (;;) {
          const j = take(key(pts[0]));
          if (j < 0) break;
          used[j] = 1;
          const q = open[j].pts;
          const fwd = key(q[q.length - 1]) === key(pts[0]);
          pts = (fwd ? q : q.slice().reverse()).slice(0, -1).concat(pts);
        }
        const closed = pts.length > 2 && key(pts[0]) === key(pts[pts.length - 1]);
        if (closed) pts.pop();
        out.push({ ...open[i], pts, closed });
      }
    }
    return out;
  };

  /** Nearest-neighbour ordering to minimise pen-up travel. Keeps colour groups together
   *  when `byColor` is true. Closed paths may start at any vertex (rotated to the nearest one).
   *  Малые группы (≤ OPT_SMALL) перебираются точно; большие – жадный ближайший сосед
   *  по пространственной решётке (быстро для сотен тысяч контуров). */
  G.optimize = (paths, o = {}) => {
    const { start = [0, 0], byColor = true, reverse = true, rotateClosed = true } = o;
    const groups = [];
    if (byColor) {
      const m = new Map();
      for (const p of paths) { const gk = (p.seg ?? '') + '|' + p.color; if (!m.has(gk)) { m.set(gk, []); groups.push(m.get(gk)); } m.get(gk).push(p); }
    } else groups.push(paths.slice());
    const res = [];
    let cur = start.slice();

    const takeSmall = (g) => { // точный O(n²) перебор – маленьким группам (качество важнее скорости)
      const left = g.slice();
      while (left.length) {
        let bi = 0, bd = Infinity, brev = false, bk = 0;
        for (let i = 0; i < left.length; i++) {
          const p = left[i], pts = p.pts;
          let d = dist(cur, pts[0]);
          if (d < bd) { bd = d; bi = i; brev = false; bk = 0; }
          if (p.closed && rotateClosed && pts.length < 400) {
            for (let k = 1; k < pts.length; k++) {
              const dk = dist(cur, pts[k]);
              if (dk < bd) { bd = dk; bi = i; brev = false; bk = k; }
            }
          } else if (reverse && !p.closed && pts.length > 1) {
            d = dist(cur, pts[pts.length - 1]);
            if (d < bd) { bd = d; bi = i; brev = true; bk = 0; }
          }
        }
        let p = left.splice(bi, 1)[0];
        if (brev) p = { ...p, pts: p.pts.slice().reverse() };
        else if (bk) p = { ...p, pts: p.pts.slice(bk).concat(p.pts.slice(0, bk)) };
        res.push(p);
        cur = p.closed ? p.pts[0] : p.pts[p.pts.length - 1];
      }
    };

    const takeGrid = (g) => { // жадный NN по решётке – O(n·k), подходит для 10⁵–10⁶ контуров
      const n = g.length;
      // якоря: открытый контур – начало/конец (или только начало), замкнутый – точки через шаг
      const ax = [], ay = [], ap = [], ak = [];
      for (let i = 0; i < n; i++) {
        const p = g[i], pts = p.pts;
        if (!pts || !pts.length) { ax.push(0); ay.push(0); ap.push(i); ak.push(0); continue; }
        if (p.closed) {
          const step = Math.max(1, Math.floor(pts.length / 12));
          for (let k = 0; k < pts.length; k += step) { ax.push(pts[k][0]); ay.push(pts[k][1]); ap.push(i); ak.push(k); }
        } else if (reverse && pts.length > 1) {
          ax.push(pts[0][0]); ay.push(pts[0][1]); ap.push(i); ak.push(0);
          const l = pts.length - 1;
          ax.push(pts[l][0]); ay.push(pts[l][1]); ap.push(i); ak.push(1);
        } else {
          ax.push(pts[0][0]); ay.push(pts[0][1]); ap.push(i); ak.push(0);
        }
      }
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < ax.length; i++) { if (ax[i] < x0) x0 = ax[i]; if (ax[i] > x1) x1 = ax[i]; if (ay[i] < y0) y0 = ay[i]; if (ay[i] > y1) y1 = ay[i]; }
      const area = Math.max(1, (x1 - x0) * (y1 - y0));
      let cell = Math.sqrt(area / n) * 1.5; // ~1,5 средних шага между соседями
      cell = Math.min(25, Math.max(0.2, cell));
      const grid = new Map();
      for (let i = 0; i < ax.length; i++) {
        const key = Math.floor(ax[i] / cell) + ',' + Math.floor(ay[i] / cell);
        let l = grid.get(key);
        if (!l) grid.set(key, (l = []));
        l.push(i);
      }
      const consumed = new Uint8Array(n);
      let remaining = n;
      const RINGS = 12;
      const query = (q) => {
        const gx = Math.floor(q[0] / cell), gy = Math.floor(q[1] / cell);
        let bi = -1, bd = Infinity;
        for (let r = 0; r <= RINGS && bi < 0; r++) {
          for (let ix = gx - r; ix <= gx + r; ix++) {
            for (let iy = gy - r; iy <= gy + r; iy++) {
              if (Math.max(Math.abs(ix - gx), Math.abs(iy - gy)) !== r) continue;
              const l = grid.get(ix + ',' + iy);
              if (!l) continue;
              for (let t = 0; t < l.length; t++) {
                const ai = l[t];
                if (consumed[ap[ai]]) continue;
                const dx = ax[ai] - q[0], dy = ay[ai] - q[1], d = dx * dx + dy * dy;
                if (d < bd) { bd = d; bi = ai; }
              }
            }
          }
        }
        if (bi < 0) { // всё остальное далеко за пределами колец – редкий линейный проход
          for (let ai = 0; ai < ax.length; ai++) {
            if (consumed[ap[ai]]) continue;
            const dx = ax[ai] - q[0], dy = ay[ai] - q[1], d = dx * dx + dy * dy;
            if (d < bd) { bd = d; bi = ai; }
          }
        }
        return bi;
      };
      while (remaining > 0) {
        const ai = query(cur);
        if (ai < 0) break;
        const i = ap[ai], p = g[i], kind = ak[ai];
        consumed[i] = 1; remaining--;
        let np = p;
        if (!p.closed && kind === 1) np = { ...p, pts: p.pts.slice().reverse() };
        else if (p.closed && kind) np = { ...p, pts: p.pts.slice(kind).concat(p.pts.slice(0, kind)) };
        res.push(np);
        const e = np.closed ? np.pts[0] : np.pts[np.pts.length - 1];
        cur = [e[0], e[1]];
      }
    };

    const OPT_SMALL = 48;
    for (const g of groups) {
      if (!g.length) continue;
      if (g.length <= OPT_SMALL) takeSmall(g);
      else takeGrid(g);
    }
    return res;
  };

  /* ---------- hatch fill (even-odd, scan-line) ---------- */
  G.hatch = (paths, o = {}) => {
    const { spacing = 1, angle = 45, cross = false, zigzag = true } = o;
    const closed = paths.filter((p) => p.pts.length >= 3);
    if (!closed.length || !(spacing > 0)) return [];
    const out = [];
    const run = (ang) => {
      const a = (-ang * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      const polys = closed.map((p) => p.pts.map((q) => [q[0] * c - q[1] * s, q[0] * s + q[1] * c]));
      let ymin = Infinity, ymax = -Infinity;
      for (const poly of polys) for (const q of poly) { if (q[1] < ymin) ymin = q[1]; if (q[1] > ymax) ymax = q[1]; }
      const bc = Math.cos(-a), bs = Math.sin(-a);
      let flip = false;
      const join = o.join === true, maxJ = spacing * 2.6;
      const inside = (x, y) => { let c = 0; for (const poly of polys) { const n = poly.length; for (let i = 0, j = n - 1; i < n; j = i++) { const A = poly[i], B = poly[j]; if ((A[1] > y) !== (B[1] > y) && x < ((B[0] - A[0]) * (y - A[1])) / (B[1] - A[1]) + A[0]) c ^= 1; } } return c === 1; };
      let prevEnds = []; // paths that got a segment on the previous scan line: [{path, end:[x,y] (rotated)}]
      for (let y = ymin + spacing / 2; y < ymax; y += spacing) {
        const xs = [];
        for (const poly of polys) {
          const n = poly.length;
          for (let i = 0; i < n; i++) {
            const A = poly[i], B = poly[(i + 1) % n];
            if ((A[1] <= y && B[1] > y) || (B[1] <= y && A[1] > y)) xs.push(A[0] + ((y - A[1]) / (B[1] - A[1])) * (B[0] - A[0]));
          }
        }
        xs.sort((p, q) => p - q);
        const segs = [];
        for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1] - xs[k] > 1e-6) segs.push([xs[k], xs[k + 1]]);
        if (zigzag && flip) { segs.reverse(); segs.forEach((sg) => sg.reverse()); }
        flip = !flip;
        const ends = [];
        for (const sg of segs) {
          const world = sg.map((x) => [x * bc - y * bs, x * bs + y * bc]);
          let joined = null;
          if (join) for (const pe of prevEnds) {
            if (pe.used) continue;
            const dx = sg[0] - pe.end[0], dy = y - pe.end[1];
            if (Math.hypot(dx, dy) <= maxJ && inside((sg[0] + pe.end[0]) / 2 + Math.sign(sg[1] - sg[0]) * 1e-4, (y + pe.end[1]) / 2)) { joined = pe; break; }
          }
          if (joined) { joined.used = true; G.pushAll(joined.path.pts, world); ends.push({ path: joined.path, end: [sg[1], y] }); }
          else { const np = G.path(world, { color: o.color || closed[0].color, layer: 'hatch', width: o.width || 0 }); out.push(np); ends.push({ path: np, end: [sg[1], y] }); }
        }
        prevEnds = ends;
      }
    };
    run(angle);
    if (cross) run(angle + 90);
    return out;
  };

  /* ---------- offset (tool-radius / pen-width compensation, simple miter) ---------- */
  G.offsetPath = (p, d, miter = 2.5) => {
    const pts = G.dedupe([p])[0]?.pts;
    if (!pts || pts.length < 2 || d === 0) return p;
    const n = pts.length, closed = p.closed && n > 2, out = [];
    const nrm = (a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [-dy / l, dx / l];
    };
    for (let i = 0; i < n; i++) {
      const prev = closed ? pts[(i - 1 + n) % n] : i > 0 ? pts[i - 1] : null;
      const next = closed ? pts[(i + 1) % n] : i < n - 1 ? pts[i + 1] : null;
      const v = pts[i];
      if (!prev) { const nn = nrm(v, next); out.push([v[0] + nn[0] * d, v[1] + nn[1] * d]); continue; }
      if (!next) { const nn = nrm(prev, v); out.push([v[0] + nn[0] * d, v[1] + nn[1] * d]); continue; }
      const n1 = nrm(prev, v), n2 = nrm(v, next);
      const k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
      if (k < 1e-6) { out.push([v[0] + n1[0] * d, v[1] + n1[1] * d]); out.push([v[0] + n2[0] * d, v[1] + n2[1] * d]); continue; }
      let mx = (n1[0] + n2[0]) / k, my = (n1[1] + n2[1]) / k;
      const ml = Math.hypot(mx, my);
      if (ml > miter) { // bevel
        out.push([v[0] + n1[0] * d, v[1] + n1[1] * d]);
        out.push([v[0] + n2[0] * d, v[1] + n2[1] * d]);
      } else out.push([v[0] + mx * d, v[1] + my * d]);
    }
    return { ...p, pts: out };
  };

  /** polygon signed area (positive = counter-clockwise) */
  G.area = (pts) => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return a / 2;
  };

  /* ---------- polar conversion ---------- */
  /** Wrap the drawing around a centre: X → angle (over `sweep` degrees), Y → radius (offset r0). */
  G.polar = (paths, o = {}) => {
    const { cx = 0, cy = 0, r0 = 10, sweep = 360 } = o;
    const b = G.bbox(paths);
    if (!b || b.w === 0) return paths;
    const sub = G.subdivide(paths, Math.max(0.5, b.w / 720));
    return sub.map((p) => ({
      ...p,
      pts: p.pts.map((q) => {
        const th = (((q[0] - b.x0) / b.w) * sweep * Math.PI) / 180, r = r0 + (q[1] - b.y0);
        return [cx + r * Math.cos(th), cy + r * Math.sin(th)];
      }),
    }));
  };

  /* ---------- tiling ---------- */
  G.tile = (paths, nx, ny, gapX = 0, gapY = 0) => {
    const b = G.bbox(paths);
    if (!b) return paths;
    const out = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) G.pushAll(out, G.translate(paths, i * (b.w + gapX), j * (b.h + gapY)));
    return out;
  };

  /* ---------- colour helpers ---------- */
  G.colors = (paths) => [...new Set(paths.map((p) => p.color))];
  G.parseColor = (s) => {
    if (!s) return null;
    s = String(s).trim().toLowerCase();
    if (s === 'none' || s === 'transparent') return null;
    const named = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', cyan: '#00ffff', magenta: '#ff00ff', gray: '#808080', grey: '#808080', orange: '#ffa500', purple: '#800080', brown: '#a52a2a', pink: '#ffc0cb', lime: '#00ff00', navy: '#000080', teal: '#008080', maroon: '#800000', olive: '#808000', silver: '#c0c0c0', gold: '#ffd700' };
    if (named[s]) return named[s];
    let m = /^#([0-9a-f]{3})$/.exec(s);
    if (m) return '#' + [...m[1]].map((c) => c + c).join('');
    m = /^#([0-9a-f]{6})/.exec(s);
    if (m) return '#' + m[1];
    m = /^rgb\(\s*([\d.]+)(%?)\s*,\s*([\d.]+)(%?)\s*,\s*([\d.]+)(%?)\s*\)/.exec(s);
    if (m) {
      const f = (v, pct) => Math.max(0, Math.min(255, Math.round(pct ? (parseFloat(v) * 255) / 100 : parseFloat(v))));
      return '#' + [f(m[1], m[2]), f(m[3], m[4]), f(m[5], m[6])].map((x) => x.toString(16).padStart(2, '0')).join('');
    }
    return null;
  };

  /* обрезка путей прямоугольником (редактор картинок): всё вне прямоугольника отсекается,
     разрезанные штрихи разбиваются на куски; y вверх */
  G.clipRect = (paths, x0, y0, x1, y1) => {
    const eps = 1e-9, L = 1, R = 2, B = 4, T = 8;
    const code = (x, y) => (x < x0 - eps ? L : x > x1 + eps ? R : 0) | (y < y0 - eps ? B : y > y1 + eps ? T : 0);
    const clipSeg = (a, b) => {
      let ax = a[0], ay = a[1], bx = b[0], by = b[1];
      let c0 = code(ax, ay), c1 = code(bx, by);
      for (let g = 0; g < 8; g++) {
        if (!(c0 | c1)) return [[ax, ay], [bx, by]];
        if (c0 & c1) return null;
        const c = c0 || c1;
        let x, y;
        if (c & T) { if (Math.abs(by - ay) < eps) return null; x = ax + ((bx - ax) * (y1 - ay)) / (by - ay); y = y1; }
        else if (c & B) { if (Math.abs(by - ay) < eps) return null; x = ax + ((bx - ax) * (y0 - ay)) / (by - ay); y = y0; }
        else if (c & R) { if (Math.abs(bx - ax) < eps) return null; y = ay + ((by - ay) * (x1 - ax)) / (bx - ax); x = x1; }
        else { if (Math.abs(bx - ax) < eps) return null; y = ay + ((by - ay) * (x0 - ax)) / (bx - ax); x = x0; }
        if (c === c0) { ax = x; ay = y; c0 = code(x, y); } else { bx = x; by = y; c1 = code(x, y); }
      }
      return null;
    };
    const out = [];
    for (const p of paths || []) {
      const pts = p.pts; if (!pts || pts.length < 2) continue;
      if (p.closed && pts.every((q) => !code(q[0], q[1]))) { out.push(p); continue; } // целиком внутри – не трогаем
      let cur = null;
      const flush = () => { if (cur && cur.length > 1) out.push({ ...p, pts: cur, closed: false }); cur = null; };
      const segs = p.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < segs; i++) {
        const s = clipSeg(pts[i], pts[(i + 1) % pts.length]);
        if (!s) { flush(); continue; }
        if (!cur) cur = [s[0]];
        else if (Math.hypot(cur[cur.length - 1][0] - s[0][0], cur[cur.length - 1][1] - s[0][1]) > 1e-6) { flush(); cur = [s[0]]; }
        cur.push(s[1]);
      }
      flush();
    }
    return out;
  };
})();
