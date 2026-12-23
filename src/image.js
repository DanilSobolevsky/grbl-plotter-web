/* Raster image → plotter paths / laser G-code. Works on {width,height,data:RGBA} (browser ImageData or synthetic). */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const G = GP.geom;
  const I = (GP.image = {});

  /** darkness map: d[i] in 0..1 (1 = black). Rows top→bottom like the source. */
  I.toDark = (img, o = {}) => {
    const { contrast = 0, brightness = 0, invert = false, gamma = 1 } = o;
    const { width: w, height: h, data } = img;
    const d = new Float32Array(w * h);
    const cf = (259 * (contrast * 255 + 255)) / (255 * (259 - contrast * 255));
    for (let i = 0; i < w * h; i++) {
      const a = data[i * 4 + 3] / 255;
      let g = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
      g = g * a + (1 - a); // transparent → white
      g = Math.min(1, Math.max(0, (g - 0.5) * cf + 0.5 + brightness));
      if (gamma !== 1) g = Math.pow(g, gamma);
      d[i] = invert ? g : 1 - g;
    }
    return { w, h, d };
  };

  /** bilinear sample, u,v in pixel coordinates (0..w-1, 0..h-1) */
  I.sample = (m, u, v) => {
    if (u < 0 || v < 0 || u > m.w - 1 || v > m.h - 1) return 0;
    const x0 = Math.floor(u), y0 = Math.floor(v), x1 = Math.min(m.w - 1, x0 + 1), y1 = Math.min(m.h - 1, y0 + 1);
    const fx = u - x0, fy = v - y0, d = m.d, w = m.w;
    return (d[y0 * w + x0] * (1 - fx) + d[y0 * w + x1] * fx) * (1 - fy) + (d[y1 * w + x0] * (1 - fx) + d[y1 * w + x1] * fx) * fy;
  };

  /** scale helper: pixel size in mm so the image is `widthMm` wide */
  const geo = (m, widthMm) => {
    const px = widthMm / (m.w - 1 || 1);
    return { px, W: widthMm, H: px * (m.h - 1) };
  };
  /** darkness at mm position (x right, y up from bottom-left) */
  const at = (m, g, x, y) => I.sample(m, x / g.px, (g.H - y) / g.px);

  /** tonal (cross-)hatching: darker areas get more layers at different angles */
  I.hatch = (m, o = {}) => {
    const { widthMm = 100, spacing = 1, levels = 4, angles = [45, 135, 0, 90], step = 0.25, minLen = 0.3, curve = 1 } = o;
    const g = geo(m, widthMm), out = [];
    const cx = g.W / 2, cy = g.H / 2, R = Math.hypot(g.W, g.H) / 2 + spacing;
    for (let k = 0; k < levels; k++) {
      const thr = Math.pow((k + 0.5) / levels, curve) * 0.95;
      const a = ((angles[k % angles.length] + (k >= angles.length ? 7 * Math.floor(k / angles.length) : 0)) * Math.PI) / 180;
      const ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
      let flip = false;
      const sp = spacing * (1 + (k % 2) * 0.0);
      for (let off = -R + sp / 2; off < R; off += sp) {
        let run = null;
        const pts = [];
        const nSteps = Math.ceil((2 * R) / step);
        for (let s = 0; s <= nSteps; s++) {
          const t = -R + s * step;
          const x = cx + ux * t + nx * off, y = cy + uy * t + ny * off;
          const inside = x >= 0 && x <= g.W && y >= 0 && y <= g.H;
          const dark = inside && at(m, g, x, y) > thr;
          if (dark) { if (!run) run = [[x, y]]; else run[1] = [x, y]; }
          else if (run) { if (run.length > 1 && Math.hypot(run[1][0] - run[0][0], run[1][1] - run[0][1]) >= minLen) pts.push(run); run = null; }
        }
        if (run && run.length > 1) pts.push(run);
        if (flip) { pts.reverse(); pts.forEach((r) => r.reverse()); }
        flip = !flip;
        for (const r of pts) out.push(G.path(r, { layer: 'hatch' + k, color: o.color || '#000000' }));
      }
    }
    return out;
  };

  /** horizontal wavy lines, amplitude follows darkness */
  I.wiggle = (m, o = {}) => {
    const { widthMm = 100, spacing = 1.2, wavelength = 1.0, step = 0.15, amp = 0.95, angle = 0, minDark = 0.04 } = o;
    const g = geo(m, widthMm), out = [];
    const cx = g.W / 2, cy = g.H / 2, R = Math.hypot(g.W, g.H) / 2;
    const a = (angle * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
    let flip = false;
    for (let off = -R; off <= R; off += spacing) {
      let pts = [];
      const flush = () => { if (pts.length > 1) out.push(G.path(flip ? pts.slice().reverse() : pts, { layer: 'wiggle', color: o.color || '#000000' })); pts = []; };
      for (let t = -R; t <= R; t += step) {
        const x0 = cx + ux * t + nx * off, y0 = cy + uy * t + ny * off;
        if (x0 < 0 || x0 > g.W || y0 < 0 || y0 > g.H) { flush(); continue; }
        const dk = at(m, g, x0, y0);
        if (dk < minDark) { flush(); continue; } // don't waste ink on white
        const w = Math.sin((2 * Math.PI * t) / wavelength) * (spacing / 2) * amp * dk;
        pts.push([x0 + nx * w, y0 + ny * w]);
      }
      flush();
      flip = !flip;
    }
    return out;
  };

  /** circular halftone on a 45° grid; optional concentric rings so dark dots are really dark */
  I.halftone = (m, o = {}) => {
    const { widthMm = 100, spacing = 2, angle = 45, rings = 0, sides = 24, minR = 0.12 } = o;
    const g = geo(m, widthMm), out = [];
    const a = (angle * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
    const cx = g.W / 2, cy = g.H / 2, R = Math.hypot(g.W, g.H) / 2 + spacing;
    for (let i = -R; i <= R; i += spacing)
      for (let j = -R; j <= R; j += spacing) {
        const x = cx + ux * i + nx * j, y = cy + uy * i + ny * j;
        if (x < 0 || x > g.W || y < 0 || y > g.H) continue;
        const dk = at(m, g, x, y);
        const r = (spacing / 2) * Math.sqrt(dk) * 1.05;
        if (r < minR) continue;
        const ringStep = rings > 0 ? rings : Infinity;
        for (let rr = r; rr > 0.05; rr -= ringStep) {
          const pts = [];
          for (let k = 0; k < sides; k++) { const t = (2 * Math.PI * k) / sides; pts.push([x + rr * Math.cos(t), y + rr * Math.sin(t)]); }
          out.push(G.path(pts, { closed: true, layer: 'halftone', color: o.color || '#000000' }));
          if (ringStep === Infinity) break;
        }
      }
    return out;
  };

  /** marching squares at `threshold` (darkness) → closed/open outlines */
  I.trace = (m, o = {}) => {
    const { widthMm = 100, threshold = 0.5, simplify = 0.05, minLen = 1 } = o;
    const g = geo(m, widthMm);
    // pad with a 1px "white" border so contours always close
    const W = m.w + 2, H = m.h + 2, d = new Float32Array(W * H);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) d[(y + 1) * W + x + 1] = m.d[y * m.w + x];
    const segs = [];
    const P = (x, y) => [(x - 1) * g.px, g.H - (y - 1) * g.px]; // grid → mm (flip Y)
    const lerp = (x0, y0, v0, x1, y1, v1) => {
      const t = v1 === v0 ? 0.5 : (threshold - v0) / (v1 - v0);
      return P(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    };
    for (let y = 0; y < H - 1; y++)
      for (let x = 0; x < W - 1; x++) {
        const a = d[y * W + x], b = d[y * W + x + 1], c = d[(y + 1) * W + x + 1], dd = d[(y + 1) * W + x];
        const idx = (a > threshold ? 8 : 0) | (b > threshold ? 4 : 0) | (c > threshold ? 2 : 0) | (dd > threshold ? 1 : 0);
        if (idx === 0 || idx === 15) continue;
        const T = () => lerp(x, y, a, x + 1, y, b), R = () => lerp(x + 1, y, b, x + 1, y + 1, c), B = () => lerp(x, y + 1, dd, x + 1, y + 1, c), L = () => lerp(x, y, a, x, y + 1, dd);
        const add = (p, q) => segs.push(G.path([p, q]));
        switch (idx) {
          case 1: case 14: add(L(), B()); break;
          case 2: case 13: add(B(), R()); break;
          case 3: case 12: add(L(), R()); break;
          case 4: case 11: add(T(), R()); break;
          case 6: case 9: add(T(), B()); break;
          case 7: case 8: add(T(), L()); break;
          case 5: { const ctr = (a + b + c + dd) / 4 > threshold; if (ctr) { add(T(), L()); add(B(), R()); } else { add(T(), R()); add(L(), B()); } break; }
          case 10: { const ctr = (a + b + c + dd) / 4 > threshold; if (ctr) { add(T(), R()); add(L(), B()); } else { add(T(), L()); add(B(), R()); } break; }
        }
      }
    let paths = G.join(segs, g.px * 0.001);
    paths = G.simplify(paths, simplify).filter((p) => G.pathLength(p) >= minLen);
    return paths.map((p) => ({ ...p, layer: 'trace', color: o.color || '#000000' }));
  };

  /** laser raster engraving → G-code lines (bidirectional, S = power ∝ darkness) */
  I.laserGcode = (m, o = {}) => {
    const { widthMm = 50, lineStep = 0.1, feed = 1500, sMin = 0, sMax = 1000, levels = 32, overscan = 0, laserOn = 'M4', threshold = 0.02, offX = 0, offY = 0 } = o;
    const g = geo(m, widthMm);
    const lines = [`; GRBL-Plotter-Web mode=laser zUp=0 zDown=0`, `G21 G90`, `${laserOn} S0`, `G1 F${feed}`];
    const q = (dk) => (dk <= threshold ? 0 : Math.round(sMin + (sMax - sMin) * Math.min(1, dk) * 1) );
    let dir = 1, n = 0;
    const px = g.px, nCols = Math.max(2, Math.round(g.W / Math.min(lineStep, px)));
    const dx = g.W / (nCols - 1);
    for (let y = g.H; y >= 0; y -= lineStep) {
      const row = [];
      for (let i = 0; i < nCols; i++) row.push(q(at(m, g, i * dx, y)));
      const idx = dir > 0 ? [...row.keys()] : [...row.keys()].reverse();
      // run-length by quantised power
      let i = 0, started = false;
      const f = (v) => +v.toFixed(3);
      while (i < idx.length) {
        let j = i; const s = row[idx[i]];
        while (j + 1 < idx.length && Math.abs(row[idx[j + 1]] - s) <= (sMax - sMin) / levels) j++;
        const xe = idx[j] * dx + (dir > 0 ? dx : -dx) * 0;
        if (!started) { lines.push(`G0 X${f(idx[i] * dx + offX)} Y${f(y + offY)}`); started = true; }
        lines.push(`G1 X${f(xe + offX)} S${s}`);
        i = j + 1;
        n++;
      }
      dir = -dir;
    }
    lines.push('M5 S0', 'G0 X0 Y0', 'M2');
    return { lines, runs: n };
  };

  /** browser: decode a File/Blob/URL to ImageData, limited to maxDim px */
  I.decode = async (src, maxDim = 1600) => {
    const blob = src instanceof Blob ? src : await (await fetch(src)).blob();
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(bmp, 0, 0, w, h);
    return cx.getImageData(0, 0, w, h);
  };
})();
