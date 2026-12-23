/* Work-area limits: safe rectangle, polyline clipping, G-code bounds check, manual-move clamping. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const EPS = 1e-6;

  /** rectangle in work coordinates from view settings (sheet + origin offset).
   *  hard=true  → the physical field (used to block jobs and manual moves)
   *  hard=false → field minus the drawing margin (used to clip / place drawings) */
  function area(v, hard) {
    const m = hard ? 0 : Math.max(0, +v.margin || 0), ox = +v.workX0 || 0, oy = +v.workY0 || 0;
    const w = Math.max(0, (+v.workW || 0) - 2 * m), h = Math.max(0, (+v.workH || 0) - 2 * m);
    return { x0: ox + m, y0: oy + m, x1: ox + m + w, y1: oy + m + h };
  }

  // Liang–Barsky: returns [t0,t1] of the part of segment a→b inside r, or null
  function clipSeg(a, b, r) {
    let t0 = 0, t1 = 1;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const P = [-dx, dx, -dy, dy], Q = [a[0] - r.x0, r.x1 - a[0], a[1] - r.y0, r.y1 - a[1]];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(P[i]) < 1e-12) { if (Q[i] < -EPS) return null; continue; }
      const t = Q[i] / P[i];
      if (P[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
      else { if (t < t0) return null; if (t < t1) t1 = t; }
    }
    return t0 > t1 ? null : [t0, t1];
  }
  const inside = (p, r) => p[0] >= r.x0 - EPS && p[0] <= r.x1 + EPS && p[1] >= r.y0 - EPS && p[1] <= r.y1 + EPS;
  const clampPt = (p, r) => [Math.min(r.x1, Math.max(r.x0, p[0])), Math.min(r.y1, Math.max(r.y0, p[1]))];

  /** clip paths to rect r. Returns { paths, clipped (paths cut), removed (paths fully outside) } */
  function clipPaths(paths, r) {
    const out = []; let clipped = 0, removed = 0;
    for (const p of paths) {
      const pts = p.pts;
      if (pts.every((q) => inside(q, r))) { out.push(p); continue; }
      if (pts.length < 2) { removed++; continue; }
      const seq = p.closed ? [...pts, pts[0]] : pts;
      const pieces = []; let cur = null;
      for (let i = 0; i < seq.length - 1; i++) {
        const a = seq[i], b = seq[i + 1], c = clipSeg(a, b, r);
        if (!c) { cur = null; continue; }
        const A = [a[0] + (b[0] - a[0]) * c[0], a[1] + (b[1] - a[1]) * c[0]];
        const B = [a[0] + (b[0] - a[0]) * c[1], a[1] + (b[1] - a[1]) * c[1]];
        if (!cur || c[0] > 1e-9) { cur = [A]; pieces.push(cur); }
        cur.push(B);
        if (c[1] < 1 - 1e-9) cur = null;
      }
      const good = pieces.filter((q) => q.length >= 2 && q.some((z, k) => k && (z[0] !== q[0][0] || z[1] !== q[0][1])));
      if (!good.length) { removed++; continue; }
      clipped++;
      for (const q of good) out.push({ ...p, pts: q.map((z) => clampPt(z, r)), closed: false });
    }
    return { paths: out, clipped, removed };
  }

  /** check parsed G-code (GP.gcode.parse result): all motion endpoints inside r?
   *  returns { ok, count, line, bbox } – line = first offending source line (0-based) */
  function checkParsed(p, r, tol = 0.01) {
    let count = 0, line = -1, b = null;
    if (!p) return { ok: true, count: 0, line: -1, bbox: null };
    const out = (x, y) => x < r.x0 - tol || x > r.x1 + tol || y < r.y0 - tol || y > r.y1 + tol;
    let known = false; // until the first XY move the start point is wherever the pen stands – not 0,0
    for (let i = 0; i < p.n; i++) {
      let x0 = p.xy[i * 4], y0 = p.xy[i * 4 + 1]; const x1 = p.xy[i * 4 + 2], y1 = p.xy[i * 4 + 3];
      if (!known) { if (x0 === x1 && y0 === y1) continue; known = true; x0 = x1; y0 = y1; }
      if (!b) b = { x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) };
      else { b.x0 = Math.min(b.x0, x0, x1); b.y0 = Math.min(b.y0, y0, y1); b.x1 = Math.max(b.x1, x0, x1); b.y1 = Math.max(b.y1, y0, y1); }
      if (out(x1, y1) || out(x0, y0)) { count++; if (line < 0) line = p.line ? p.line[i] : i; }
    }
    return { ok: count === 0, count, line, bbox: b };
  }

  /** clamp a jog/goto target. cur = current pos; a point already outside may only move back inward */
  function clampMove(cur, target, r) {
    const f = (c, t, lo, hi) => Math.min(Math.max(hi, c), Math.max(Math.min(lo, c), t));
    return [f(cur[0], target[0], r.x0, r.x1), f(cur[1], target[1], r.y0, r.y1)];
  }

  GP.limits = { area, clipPaths, clipSeg, checkParsed, clampMove, inside };
})();
