/* Shape generators + layer processing pipeline. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const G = GP.geom;
  const S = (GP.shapes = {});
  const P = (pts, o = {}) => G.path(pts, { layer: 'shape', ...o });

  S.rect = (w, h, r = 0) => {
    r = Math.min(r, w / 2, h / 2);
    if (r <= 0) return [P([[0, 0], [w, 0], [w, h], [0, h]], { closed: true })];
    const pts = [[r, 0], [w - r, 0], ...G.arc(w - r, r, r, r, -Math.PI / 2, Math.PI / 2, 0, 0.05), [w, h - r], ...G.arc(w - r, h - r, r, r, 0, Math.PI / 2, 0, 0.05), [r, h], ...G.arc(r, h - r, r, r, Math.PI / 2, Math.PI / 2, 0, 0.05), [0, r], ...G.arc(r, r, r, r, Math.PI, Math.PI / 2, 0, 0.05)];
    pts.pop();
    return [P(pts, { closed: true })];
  };
  S.ellipse = (rx, ry = rx) => {
    const pts = [[rx * 2, ry], ...G.arc(rx, ry, rx, ry, 0, 2 * Math.PI, 0, 0.05)];
    pts.pop();
    return [P(pts, { closed: true })];
  };
  S.polygon = (n, r, rot = 90) => {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = ((rot + (360 * i) / n) * Math.PI) / 180; pts.push([r + r * Math.cos(a), r + r * Math.sin(a)]); }
    return [P(pts, { closed: true })];
  };
  S.star = (n, r, ratio = 0.4, rot = 90) => {
    const pts = [];
    for (let i = 0; i < n * 2; i++) { const a = ((rot + (180 * i) / n) * Math.PI) / 180, rr = i % 2 ? r * ratio : r; pts.push([r + rr * Math.cos(a), r + rr * Math.sin(a)]); }
    return [P(pts, { closed: true })];
  };
  S.spiral = (rOuter, turns = 5, rInner = 0) => {
    const pts = [], n = Math.ceil(turns * 72);
    for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * 2 * Math.PI, r = rInner + (rOuter - rInner) * t; pts.push([rOuter + r * Math.cos(a), rOuter + r * Math.sin(a)]); }
    return [P(pts)];
  };
  S.grid = (w, h, stepX, stepY = stepX) => {
    const out = [];
    for (let x = 0; x <= w + 1e-9; x += stepX) out.push(P([[x, 0], [x, h]]));
    for (let y = 0; y <= h + 1e-9; y += stepY) out.push(P([[0, y], [w, y]]));
    return out;
  };
  /** machine test pattern: frame, diagonals, circle, ticks every 10mm – shows scale / squareness / backlash */
  S.calibration = (size = 50) => {
    const out = [...S.rect(size, size)];
    out.push(P([[0, 0], [size, size]]), P([[0, size], [size, 0]]));
    out.push(...S.ellipse(size / 2).map((p) => ({ ...p })));
    for (let t = 10; t < size; t += 10) { out.push(P([[t, 0], [t, 2]]), P([[0, t], [2, t]])); }
    return out;
  };
  S.cross = (size = 10) => [P([[0, size / 2], [size, size / 2]]), P([[size / 2, 0], [size / 2, size]])];

  /** Fill a set of closed paths with hatch lines (adds to outlines unless outline=false) */
  S.fill = (paths, o = {}) => {
    const h = G.hatch(paths, { spacing: o.spacing || 0.8, angle: o.angle ?? 45, cross: !!o.cross, zigzag: true, color: o.color });
    return o.outline === false ? h : paths.concat(h);
  };

  /* ---------------- layer processing ----------------
   * layer = { id, name, kind, paths, visible, x, y, scale, rotate, mirrorX, mirrorY,
   *           fill:{on, spacing, angle, cross}, simplify, offset, useFill:'outline'|'hatch'|'both', recolor }
   */
  GP.layerDefaults = () => ({
    visible: true, x: 0, y: 0, scale: 100, rotate: 0, mirrorX: false, mirrorY: false,
    tile: { nx: 1, ny: 1, gx: 2, gy: 2 }, polar: { on: false, r0: 20, sweep: 360 },
    fill: { on: false, spacing: 0.6, angle: 45, cross: false, outline: true, join: true },
    simplify: 0, offset: 0, width: 0, color: '', ignoreWhite: true,
  });

  GP.processLayer = (layer) => {
    let ps = G.clone(layer.paths);
    const mark = (st, fn) => { try { return fn(); } catch (e) { throw new Error(st + ': ' + (e && e.message || e)); } };
    if (layer.ignoreWhite) ps = ps.filter((p) => (p.color || '').toLowerCase() !== '#ffffff');
    if (layer.color) ps = ps.map((p) => ({ ...p, color: layer.color }));
    if (layer.simplify > 0) ps = G.simplify(ps, layer.simplify);
    const notes = layer.kind === 'notes' && layer.paper; // notes keep the paper as the frame of reference (not the ink bbox)
    const abs = layer.absPlaced; // график на замеренной странице: пути уже в координатах станка – bbox не нормировать
    const b = notes ? { x0: 0, y0: 0, w: layer.paper.w, h: layer.paper.h } : abs ? { x0: 0, y0: 0, w: 0, h: 0 } : G.bbox(ps);
    if (!b || !ps.length) return [];
    const cx = b.x0, cy = b.y0;
    // normalise to origin at bbox min, then scale / mirror / rotate around centre
    ps = mark('геометрия', () => G.translate(ps, -cx, -cy));
    const bw = b.w, bh = b.h;
    if (layer.mirrorX) ps = mark('геометрия', () => G.mirrorX(ps, bw / 2));
    if (layer.mirrorY) ps = mark('геометрия', () => G.mirrorY(ps, bh / 2));
    const k = (layer.scale || 100) / 100;
    if (k !== 1) ps = mark('геометрия', () => G.scale(ps, k, k, 0, 0));
    if (layer.rotate) ps = mark('геометрия', () => G.rotate(ps, layer.rotate, (bw * k) / 2, (bh * k) / 2));
    if (layer.tile && (layer.tile.nx > 1 || layer.tile.ny > 1)) ps = mark('тайлинг', () => G.tile(ps, layer.tile.nx | 0 || 1, layer.tile.ny | 0 || 1, +layer.tile.gx || 0, +layer.tile.gy || 0));
    if (layer.fill && layer.fill.on) {
      // only shapes that actually have a fill (SVG: fill != none); formats without fill info (DXF, generators) fill every closed contour
      const closed = ps.filter((p) => (p.closed || (p.pts.length > 2 && G.dist(p.pts[0], p.pts[p.pts.length - 1]) < 1e-6)) && p.fill !== null);
      const byColor = new Map();
      for (const p of closed) { const c = p.fill || p.color; if (!byColor.has(c)) byColor.set(c, []); byColor.get(c).push(p); }
      const fills = [];
      for (const [color, grp] of byColor) G.pushAll(fills, mark('заливка', () => G.hatch(grp, { ...layer.fill, join: layer.fill.join !== false, color })));
      ps = layer.fill.outline === false ? ps.filter((p) => !closed.includes(p)).concat(fills) : ps.concat(fills);
    }
    if (layer.offset) ps = ps.map((p) => (p.closed ? mark('смещение контура', () => G.offsetPath(p, layer.offset)) : p));
    if (layer.polar && layer.polar.on) ps = mark('поляр', () => G.polar(ps, { cx: 0, cy: 0, r0: layer.polar.r0, sweep: layer.polar.sweep }));
    return G.translate(ps, layer.x || 0, layer.y || 0);
  };

  GP.buildJob = (layers) => {
    const out = [];
    for (const l of layers) if (l.visible !== false) {
      try { G.pushAll(out, GP.processLayer(l)); }
      catch (e) { throw new Error('слой «' + (l.name || l.kind) + '»: ' + (e && e.message || e)); }
    }
    return out;
  };
})();
