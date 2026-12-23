/* Height-map (auto-levelling): probe grid + bilinear Z compensation of G-code. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});

  class HeightMap {
    constructor(o = {}) {
      this.x0 = o.x0 ?? 0; this.y0 = o.y0 ?? 0; this.x1 = o.x1 ?? 100; this.y1 = o.y1 ?? 100;
      this.nx = Math.max(2, o.nx || 5); this.ny = Math.max(2, o.ny || 5);
      this.z = Array.from({ length: this.ny }, () => new Array(this.nx).fill(null));
    }
    point(i, j) { return [this.x0 + ((this.x1 - this.x0) * i) / (this.nx - 1), this.y0 + ((this.y1 - this.y0) * j) / (this.ny - 1)]; }
    /** probing order: serpentine */
    order() { const o = []; for (let j = 0; j < this.ny; j++) for (let k = 0; k < this.nx; k++) o.push([j % 2 ? this.nx - 1 - k : k, j]); return o; }
    set(i, j, z) { this.z[j][i] = z; }
    complete() { return this.z.every((r) => r.every((v) => v !== null)); }
    count() { return this.z.reduce((a, r) => a + r.filter((v) => v !== null).length, 0); }
    /** relative to the first probed point? No: absolute deviation from mean of all points, so the work Z zero is kept */
    zAt(x, y) {
      const fx = Math.max(0, Math.min(this.nx - 1, ((x - this.x0) / (this.x1 - this.x0 || 1)) * (this.nx - 1)));
      const fy = Math.max(0, Math.min(this.ny - 1, ((y - this.y0) / (this.y1 - this.y0 || 1)) * (this.ny - 1)));
      const i = Math.min(this.nx - 2, Math.floor(fx)), j = Math.min(this.ny - 2, Math.floor(fy));
      const tx = fx - i, ty = fy - j, Z = this.z;
      const v = (a, b) => (Z[b][a] === null ? 0 : Z[b][a]);
      return (v(i, j) * (1 - tx) + v(i + 1, j) * tx) * (1 - ty) + (v(i, j + 1) * (1 - tx) + v(i + 1, j + 1) * tx) * ty;
    }
    toJSON() { return { x0: this.x0, y0: this.y0, x1: this.x1, y1: this.y1, nx: this.nx, ny: this.ny, z: this.z }; }
    static from(o) { const h = new HeightMap(o); if (o.z) h.z = o.z; return h; }
    range() { const f = this.z.flat().filter((v) => v !== null); return f.length ? [Math.min(...f), Math.max(...f)] : [0, 0]; }
  }

  /** Rewrite Z of every move to include the height-map offset; XY moves are split into ≤ maxSeg pieces. */
  const apply = (lines, hm, o = {}) => {
    const maxSeg = o.maxSeg || 2, dec = o.decimals ?? 3;
    const f = (n) => GP.gcode.fmt(n, dec);
    const out = [];
    let abs = true, x = 0, y = 0, zp = 0, zl = null, mode = 0, feed = null;
    for (const raw of lines) {
      const w = GP.gcode.tokenize(raw);
      if (!w.length) { out.push(raw); continue; }
      const gs = w.filter((t) => t[0] === 'G').map((t) => t[1]);
      if (gs.includes(90)) abs = true;
      if (gs.includes(91)) abs = false;
      for (const g of gs) if (g === 0 || g === 1) mode = g;
      const has = (k) => w.find((t) => t[0] === k);
      const isMove = (gs.some((g) => g <= 1) || (!gs.length && (mode === 0 || mode === 1))) && (has('X') || has('Y') || has('Z')) && !gs.some((g) => g >= 2 && g !== 90 && g !== 91 && g !== 21 && g !== 17 && g !== 94);
      if (has('F')) feed = has('F')[1];
      if (!isMove || !abs) { out.push(raw); continue; }
      const nx = has('X') ? has('X')[1] : x, ny = has('Y') ? has('Y')[1] : y;
      if (has('Z')) zp = has('Z')[1];
      const g = mode === 0 ? 'G0' : 'G1';
      const dist = Math.hypot(nx - x, ny - y);
      const n = Math.max(1, Math.ceil(dist / maxSeg));
      for (let i = 1; i <= n; i++) {
        const px = x + ((nx - x) * i) / n, py = y + ((ny - y) * i) / n;
        const z = zp + hm.zAt(px, py);
        let s = (i === 1 ? g + ' ' : '') + `X${f(px)} Y${f(py)} Z${f(z)}`;
        if (i === 1 && has('F')) s += ` F${f(feed)}`;
        out.push(s);
      }
      x = nx; y = ny;
    }
    return out;
  };
  GP.HeightMap = HeightMap;
  GP.heightmap = { apply };
})();
