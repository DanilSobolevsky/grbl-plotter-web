/* DXF, HPGL, Excellon, Gerber (rough), CSV, G-code importers. All return {paths, warnings}. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const G = GP.geom;

  /* ================= DXF ================= */
  const ACI = (() => {
    const base = ['#000000', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#000000', '#808080', '#c0c0c0'];
    const hsv = (h, s, v) => {
      const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
      return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
    };
    const sv = [[1, 1], [1, 0.5], [1, 0.65], [1, 0.33], [1, 0.4], [0.5, 1], [0.5, 0.5], [0.5, 0.65], [0.5, 0.33], [0.5, 0.4]];
    const t = base.slice();
    for (let i = 10; i < 250; i++) {
      const h = Math.floor((i - 10) / 10) * 15, k = (i - 10) % 10;
      const [s, v] = [[1, 1], [0.5, 1], [1, 0.65], [0.5, 0.65], [1, 0.5], [0.5, 0.5], [1, 0.4], [0.5, 0.4], [1, 0.25], [0.5, 0.25]][k];
      t[i] = hsv(h, s, v);
    }
    for (let i = 250; i < 256; i++) { const g = Math.round(51 + (i - 250) * 40.8); t[i] = '#' + g.toString(16).padStart(2, '0').repeat(3); }
    return t;
  })();
  GP.aci = ACI;

  const bulgeArc = (p1, p2, b, tol) => {
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1], c = Math.hypot(dx, dy);
    if (!c || !b) return [p2];
    const sweep = 4 * Math.atan(b);
    const r = Math.abs(c / (2 * Math.sin(sweep / 2)));
    const h = ((c / 2) * (1 - b * b)) / (2 * b);
    const cx = (p1[0] + p2[0]) / 2 + (-dy / c) * h, cy = (p1[1] + p2[1]) / 2 + (dx / c) * h;
    const pts = G.arc(cx, cy, r, r, Math.atan2(p1[1] - cy, p1[0] - cx), sweep, 0, tol);
    pts[pts.length - 1] = p2;
    return pts;
  };

  /** evaluate a B-spline (uniform/clamped knots, rational optional) */
  const bspline = (deg, knots, ctrl, weights, nSamples) => {
    const n = ctrl.length;
    if (n < deg + 1) return ctrl;
    const t0 = knots[deg], t1 = knots[n];
    const out = [];
    const basis = (i, k, t) => {
      if (k === 0) return (t >= knots[i] && t < knots[i + 1]) || (t === t1 && i === n - 1) ? 1 : 0;
      let v = 0;
      const d1 = knots[i + k] - knots[i], d2 = knots[i + k + 1] - knots[i + 1];
      if (d1 > 0) v += ((t - knots[i]) / d1) * basis(i, k - 1, t);
      if (d2 > 0) v += ((knots[i + k + 1] - t) / d2) * basis(i + 1, k - 1, t);
      return v;
    };
    for (let s = 0; s <= nSamples; s++) {
      const t = t0 + ((t1 - t0) * s) / nSamples;
      let x = 0, y = 0, w = 0;
      for (let i = 0; i < n; i++) {
        const b = basis(i, deg, t) * (weights ? weights[i] : 1);
        x += b * ctrl[i][0]; y += b * ctrl[i][1]; w += b;
      }
      if (w > 0) out.push([x / w, y / w]);
    }
    return out;
  };

  GP.importDXF = (text, opts = {}) => {
    const tol = opts.tol || 0.05, warnings = [];
    const L = text.split(/\r?\n/);
    const pairs = [];
    for (let i = 0; i + 1 < L.length; i += 2) pairs.push([parseInt(L[i].trim(), 10), L[i + 1].trim()]);
    // split into sections
    const sections = {};
    let sec = null, cur = null;
    for (let i = 0; i < pairs.length; i++) {
      const [c, v] = pairs[i];
      if (c === 0 && v === 'SECTION') { sec = pairs[i + 1] ? pairs[i + 1][1] : null; sections[sec] = []; i++; continue; }
      if (c === 0 && v === 'ENDSEC') { sec = null; continue; }
      if (sec) sections[sec].push([c, v]);
    }
    // header units
    let unit = 1;
    const hd = sections.HEADER || [];
    for (let i = 0; i < hd.length; i++) if (hd[i][1] === '$INSUNITS' && hd[i + 1]) unit = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 3: 1609344, 8: 0.0000254, 9: 0.0254, 10: 914.4 }[+hd[i + 1][1]] ?? 1;
    if (unit === 1 && opts.inchHint) unit = 25.4;
    // layers
    const layerColor = {};
    const tb = sections.TABLES || [];
    for (let i = 0; i < tb.length; i++) {
      if (tb[i][0] === 0 && tb[i][1] === 'LAYER') {
        let name = null, col = 7;
        for (let j = i + 1; j < tb.length && tb[j][0] !== 0; j++) { if (tb[j][0] === 2) name = tb[j][1]; if (tb[j][0] === 62) col = Math.abs(+tb[j][1]); }
        if (name !== null) layerColor[name] = ACI[col] || '#000000';
      }
    }
    const group = (list) => { // list of [code,val] → entities
      const ents = [];
      let e = null;
      for (const [c, v] of list) {
        if (c === 0) { e = { type: v, d: [] }; ents.push(e); } else if (e) e.d.push([c, v]);
      }
      return ents;
    };
    const blocks = {};
    const bl = sections.BLOCKS || [];
    {
      let cb = null;
      const raw = [];
      for (const pr of bl) {
        if (pr[0] === 0 && pr[1] === 'BLOCK') { cb = { name: null, list: [], bx: 0, by: 0 }; raw.push(cb); continue; }
        if (pr[0] === 0 && pr[1] === 'ENDBLK') { cb = null; continue; }
        if (cb) { if (pr[0] === 2 && cb.name === null && !cb.list.length) cb.name = pr[1]; else if (pr[0] === 10 && !cb.list.length) cb.bx = +pr[1]; else if (pr[0] === 20 && !cb.list.length) cb.by = +pr[1]; else cb.list.push(pr); }
      }
      // block list has "0 TYPE" markers inside; entities start at first code 0
      for (const b of raw) {
        const i = b.list.findIndex((p) => p[0] === 0);
        blocks[b.name] = { ents: i >= 0 ? group(b.list.slice(i)) : [], bx: b.bx, by: b.by };
      }
    }
    const get = (e, c, def) => { const f = e.d.find((p) => p[0] === c); return f ? +f[1] : def; };
    const gets = (e, c) => { const f = e.d.find((p) => p[0] === c); return f ? f[1] : null; };
    const all = (e, c) => e.d.filter((p) => p[0] === c).map((p) => +p[1]);
    const out = [];
    const colorOf = (e, layerName, inherit) => {
      const c = get(e, 62, null);
      if (c !== null && c > 0 && c < 256) return ACI[c];
      if (get(e, 420, null) !== null) { const t = get(e, 420, 0); return '#' + (t & 0xffffff).toString(16).padStart(6, '0'); }
      return layerColor[layerName] || inherit || '#000000';
    };
    const addPath = (pts, closed, e, M, inheritColor) => {
      if (!pts.length) return;
      const layer = gets(e, 8) || '0';
      out.push(G.path(pts.map((q) => G.apply(M, q[0], q[1])), { closed, color: colorOf(e, layer, inheritColor), layer }));
    };
    const doEntities = (ents, M, depth, inheritColor) => {
      for (let i = 0; i < ents.length; i++) {
        const e = ents[i];
        switch (e.type) {
          case 'LINE': addPath([[get(e, 10, 0), get(e, 20, 0)], [get(e, 11, 0), get(e, 21, 0)]], false, e, M, inheritColor); break;
          case 'LWPOLYLINE': {
            const verts = [];
            let curv = null;
            for (const [c, v] of e.d) {
              if (c === 10) { curv = { x: +v, y: 0, b: 0 }; verts.push(curv); } else if (c === 20 && curv) curv.y = +v; else if (c === 42 && curv) curv.b = +v;
            }
            const closed = (get(e, 70, 0) & 1) === 1;
            const pts = [];
            const n = verts.length;
            for (let k = 0; k < n; k++) {
              const a = verts[k], b = verts[(k + 1) % n];
              if (!pts.length) pts.push([a.x, a.y]);
              if (k === n - 1 && !closed) break;
              if (a.b) { const arc = bulgeArc([a.x, a.y], [b.x, b.y], a.b, tol); G.pushAll(pts, arc); } else pts.push([b.x, b.y]);
            }
            if (closed) pts.pop();
            addPath(pts, closed, e, M, inheritColor);
            break;
          }
          case 'POLYLINE': {
            const closed = (get(e, 70, 0) & 1) === 1;
            const verts = [];
            let j = i + 1;
            while (j < ents.length && ents[j].type === 'VERTEX') { verts.push({ x: get(ents[j], 10, 0), y: get(ents[j], 20, 0), b: get(ents[j], 42, 0), flag: get(ents[j], 70, 0) }); j++; }
            if (ents[j] && ents[j].type === 'SEQEND') j++;
            i = j - 1;
            if ((get(e, 70, 0) & 16) || (get(e, 70, 0) & 64)) break; // 3D meshes unsupported
            const pts = [];
            const n = verts.length;
            for (let k = 0; k < n; k++) {
              const a = verts[k], b = verts[(k + 1) % n];
              if (!pts.length) pts.push([a.x, a.y]);
              if (k === n - 1 && !closed) break;
              if (a.b) G.pushAll(pts, bulgeArc([a.x, a.y], [b.x, b.y], a.b, tol)); else pts.push([b.x, b.y]);
            }
            if (closed) pts.pop();
            addPath(pts, closed, e, M, inheritColor);
            break;
          }
          case 'CIRCLE': {
            const cx = get(e, 10, 0), cy = get(e, 20, 0), r = get(e, 40, 0);
            const pts = [[cx + r, cy], ...G.arc(cx, cy, r, r, 0, 2 * Math.PI, 0, tol)];
            pts.pop();
            addPath(pts, true, e, M, inheritColor);
            break;
          }
          case 'ARC': {
            const cx = get(e, 10, 0), cy = get(e, 20, 0), r = get(e, 40, 0);
            const a0 = (get(e, 50, 0) * Math.PI) / 180;
            let a1 = (get(e, 51, 360) * Math.PI) / 180;
            if (a1 <= a0) a1 += 2 * Math.PI;
            addPath([[cx + r * Math.cos(a0), cy + r * Math.sin(a0)], ...G.arc(cx, cy, r, r, a0, a1 - a0, 0, tol)], false, e, M, inheritColor);
            break;
          }
          case 'ELLIPSE': {
            const cx = get(e, 10, 0), cy = get(e, 20, 0), mx = get(e, 11, 1), my = get(e, 21, 0), ratio = get(e, 40, 1);
            const t0 = get(e, 41, 0), t1 = get(e, 42, 2 * Math.PI);
            const rx = Math.hypot(mx, my), ry = rx * ratio, rot = Math.atan2(my, mx);
            let sw = t1 - t0; if (sw <= 0) sw += 2 * Math.PI;
            const cr = Math.cos(rot), sr = Math.sin(rot);
            const p0 = [cx + rx * Math.cos(t0) * cr - ry * Math.sin(t0) * sr, cy + rx * Math.cos(t0) * sr + ry * Math.sin(t0) * cr];
            const pts = [p0, ...G.arc(cx, cy, rx, ry, t0, sw, rot, tol)];
            const full = Math.abs(sw - 2 * Math.PI) < 1e-6;
            if (full) pts.pop();
            addPath(pts, full, e, M, inheritColor);
            break;
          }
          case 'SPLINE': {
            const deg = get(e, 71, 3), knots = all(e, 40), w = all(e, 41);
            const xs = all(e, 10), ys = all(e, 20);
            const fx = [], fy = [];
            {
              let ph = null; const ctrl = []; // iterate in order to pair control (10/20) and fit (11/21) points
              for (const [c, v] of e.d) { if (c === 10) { ctrl.push([+v, 0]); } else if (c === 20 && ctrl.length) ctrl[ctrl.length - 1][1] = +v; }
              let pts;
              if (ctrl.length >= deg + 1 && knots.length >= ctrl.length + deg + 1) pts = bspline(deg, knots, ctrl, w.length === ctrl.length ? w : null, Math.max(20, ctrl.length * 12));
              else {
                const fit = []; for (const [c, v] of e.d) { if (c === 11) fit.push([+v, 0]); else if (c === 21 && fit.length) fit[fit.length - 1][1] = +v; }
                pts = fit.length ? fit : ctrl;
              }
              addPath(pts, (get(e, 70, 0) & 1) === 1, e, M, inheritColor);
            }
            break;
          }
          case 'POINT': addPath([[get(e, 10, 0), get(e, 20, 0)]], false, e, M, inheritColor); out[out.length - 1].drill = true; break;
          case 'SOLID': case 'TRACE': {
            const q = [[get(e, 10, 0), get(e, 20, 0)], [get(e, 11, 0), get(e, 21, 0)], [get(e, 13, 0), get(e, 23, 0)], [get(e, 12, 0), get(e, 22, 0)]];
            addPath(q, true, e, M, inheritColor); break;
          }
          case 'INSERT': {
            const b = blocks[gets(e, 2)];
            if (!b || depth > 8) break;
            const sx = get(e, 41, 1), sy = get(e, 42, 1), rot = (get(e, 50, 0) * Math.PI) / 180, ix = get(e, 10, 0), iy = get(e, 20, 0);
            const c = Math.cos(rot), s = Math.sin(rot);
            let m = G.mul(M, [sx * c, sx * s, -sy * s, sy * c, ix, iy]);
            m = G.mul(m, [1, 0, 0, 1, -b.bx, -b.by]);
            doEntities(b.ents, m, depth + 1, colorOf(e, gets(e, 8) || '0', inheritColor));
            break;
          }
          case 'TEXT': case 'MTEXT': if (!warnings.includes('DXF text is skipped')) warnings.push('DXF text is skipped'); break;
          case 'HATCH': case 'DIMENSION': case 'VIEWPORT': break;
          default: break;
        }
      }
    };
    doEntities(group(sections.ENTITIES || []), [unit, 0, 0, unit, 0, 0], 0, null);
    return { paths: G.dedupe(out), warnings };
  };

  /* ================= HPGL ================= */
  GP.importHPGL = (text, opts = {}) => {
    const unit = opts.unit || 0.025; // mm per plotter unit
    const pens = ['#000000', '#ff0000', '#0000ff', '#008000', '#ff8000', '#800080', '#00a0a0', '#808080'];
    const out = [], warnings = [];
    let pen = 1, down = false, abs = true, x = 0, y = 0, cur = null;
    const col = () => pens[(pen - 1) % pens.length] || '#000000';
    const move = (nx, ny) => {
      if (down) { if (!cur) { cur = G.path([[x * unit, y * unit]], { color: col(), layer: 'pen' + pen }); out.push(cur); } cur.pts.push([nx * unit, ny * unit]); } else cur = null;
      x = nx; y = ny;
    };
    const cmds = text.replace(/\r|\n/g, '').split(/[;]/);
    for (let c of cmds) {
      c = c.trim();
      if (c.length < 2) continue;
      const op = c.slice(0, 2).toUpperCase();
      const args = c.slice(2).split(/[\s,]+/).filter((s) => s !== '').map(Number);
      switch (op) {
        case 'IN': case 'DF': down = false; abs = true; cur = null; break;
        case 'SP': pen = args[0] || 0; cur = null; break;
        case 'PU': down = false; cur = null; for (let i = 0; i + 1 < args.length; i += 2) { x = abs ? args[i] : x + args[i]; y = abs ? args[i + 1] : y + args[i + 1]; } break;
        case 'PD': down = true; for (let i = 0; i + 1 < args.length; i += 2) move(abs ? args[i] : x + args[i], abs ? args[i + 1] : y + args[i + 1]); if (!args.length && !cur) { cur = G.path([[x * unit, y * unit]], { color: col() }); out.push(cur); } break;
        case 'PA': abs = true; for (let i = 0; i + 1 < args.length; i += 2) move(args[i], args[i + 1]); break;
        case 'PR': abs = false; for (let i = 0; i + 1 < args.length; i += 2) move(x + args[i], y + args[i + 1]); break;
        case 'CI': {
          const r = args[0] * unit, pts = [[x * unit + r, y * unit], ...G.arc(x * unit, y * unit, r, r, 0, 2 * Math.PI, 0, 0.05)];
          pts.pop();
          out.push(G.path(pts, { closed: true, color: col(), layer: 'pen' + pen }));
          break;
        }
        case 'AA': case 'AR': {
          const cx = op === 'AA' ? args[0] : x + args[0], cy = op === 'AA' ? args[1] : y + args[1], sw = ((args[2] || 0) * Math.PI) / 180;
          const r = Math.hypot(x - cx, y - cy) * unit, a0 = Math.atan2(y - cy, x - cx);
          const pts = G.arc(cx * unit, cy * unit, r, r, a0, sw, 0, 0.05);
          if (down) { if (!cur) { cur = G.path([[x * unit, y * unit]], { color: col() }); out.push(cur); } G.pushAll(cur.pts, pts); }
          const l = pts[pts.length - 1]; if (l) { x = l[0] / unit; y = l[1] / unit; }
          break;
        }
        case 'LB': if (!warnings.length) warnings.push('HPGL labels (LB) are skipped'); break;
        default: break;
      }
    }
    return { paths: G.dedupe(out), warnings };
  };

  /* ================= Excellon drill ================= */
  GP.importDrill = (text, opts = {}) => {
    const out = [], warnings = [];
    let inch = /INCH/i.test(text) && !/METRIC/i.test(text), tool = null;
    const tools = {};
    const colors = ['#ff0000', '#00a000', '#0000ff', '#ff8000', '#800080', '#008080'];
    const trailing = /,TZ/i.test(text);
    const dec = inch ? 4 : 3;
    const conv = (s) => {
      if (s === undefined) return undefined;
      let v;
      if (/\./.test(s)) v = parseFloat(s);
      else {
        const neg = s[0] === '-'; let d = s.replace(/^[-+]/, '');
        const total = 6;
        if (trailing) d = d.padEnd(total, '0'); else d = d.padStart(total, '0');
        v = parseInt(d, 10) / Math.pow(10, dec) * (neg ? -1 : 1);
      }
      return v * (inch ? 25.4 : 1);
    };
    let x = 0, y = 0, body = false;
    for (let line of text.split(/\r?\n/)) {
      line = line.trim();
      if (!line || line[0] === ';') continue;
      if (/^M48/.test(line)) { body = false; continue; }
      if (/^%$|^M95/.test(line)) { body = true; continue; }
      if (/^(METRIC|INCH)/i.test(line)) { inch = /^INCH/i.test(line); continue; }
      let m = /^T(\d+)C([\d.]+)/.exec(line);
      if (m) { tools[+m[1]] = parseFloat(m[2]) * (inch ? 25.4 : 1); continue; }
      m = /^T(\d+)$/.exec(line);
      if (m) { tool = +m[1]; continue; }
      m = /^X([-+\d.]+)?(?:Y([-+\d.]+))?(?:G85X([-+\d.]+)Y([-+\d.]+))?/.exec(line);
      if (m && (m[1] !== undefined || m[2] !== undefined)) {
        const nx = conv(m[1]), ny = conv(m[2]);
        if (nx !== undefined) x = nx;
        if (ny !== undefined) y = ny;
        const col = colors[((tool || 1) - 1) % colors.length];
        if (m[3] !== undefined) {
          out.push(G.path([[x, y], [conv(m[3]), conv(m[4])]], { color: col, layer: 'T' + tool, width: tools[tool] || 0 }));
        } else out.push(G.path([[x, y]], { color: col, layer: 'T' + tool, width: tools[tool] || 0, drill: true }));
        continue;
      }
      m = /^Y([-+\d.]+)/.exec(line);
      if (m) { y = conv(m[1]); out.push(G.path([[x, y]], { color: colors[((tool || 1) - 1) % colors.length], layer: 'T' + tool, drill: true, width: tools[tool] || 0 })); }
    }
    return { paths: out, warnings };
  };

  /* ================= Gerber (rough RS-274X: tracks, flashes, regions) ================= */
  GP.importGerber = (text, opts = {}) => {
    const out = [], warnings = ['Gerber import is rough: only lines, arcs, flashes and regions'];
    let xi = 2, xd = 4, yi = 2, yd = 4, unit = 1, ap = {}, curAp = null, x = 0, y = 0, mode = 1, region = null, cur = null, quad = false;
    let m = /%FSLAX(\d)(\d)Y(\d)(\d)\*%/.exec(text);
    if (m) { xi = +m[1]; xd = +m[2]; yi = +m[3]; yd = +m[4]; }
    if (/%MOIN\*%/.test(text)) unit = 25.4;
    const re = /%ADD(\d+)([A-Z]),([^*]*)\*%/g;
    while ((m = re.exec(text))) ap[+m[1]] = { t: m[2], p: m[3].split('X').map(Number) };
    const cv = (s, d) => (s === undefined ? undefined : (parseInt(s, 10) / Math.pow(10, d)) * unit);
    const body = text.replace(/%[^%]*%/g, (b) => (/^%(LP|SR|AM)/.test(b) ? '' : ' '));
    for (const blk of body.split('*')) {
      const s = blk.trim();
      if (!s) continue;
      if (/^G36/.test(s)) { region = []; continue; }
      if (/^G37/.test(s)) { if (region && region.length > 2) out.push(G.path(region, { closed: true, color: '#000000', layer: 'region' })); region = null; cur = null; continue; }
      if (/^G0?1/.test(s)) mode = 1; if (/^G0?2/.test(s)) mode = 2; if (/^G0?3/.test(s)) mode = 3;
      if (/^G74/.test(s)) quad = true;
      const dm = /^(?:G0?[123])?\s*(?:X(-?\d+))?(?:Y(-?\d+))?(?:I(-?\d+))?(?:J(-?\d+))?(?:D0?([123]))?$/.exec(s);
      const am = /^D(\d+)$/.exec(s);
      if (am && +am[1] >= 10) { curAp = ap[+am[1]]; continue; }
      if (!dm) continue;
      const nx = cv(dm[1], xd), ny = cv(dm[2], yd);
      const px = x, py = y;
      if (nx !== undefined) x = nx;
      if (ny !== undefined) y = ny;
      const d = dm[5] ? +dm[5] : null;
      if (d === 2) { cur = null; if (region) { if (region.length > 2) out.push(G.path(region, { closed: true, color: '#000000', layer: 'region' })); region = [[x, y]]; } }
      else if (d === 1 || (d === null && (nx !== undefined || ny !== undefined) && !dm[3] && mode === 1)) {
        let seg;
        if (mode === 1) seg = [[x, y]];
        else {
          const i = (cv(dm[3], xd) ?? 0) / (unit === 1 ? 1 : 1), j = cv(dm[4], yd) ?? 0;
          const cx = px + i, cy = py + j, r = Math.hypot(px - cx, py - cy);
          const a0 = Math.atan2(py - cy, px - cx);
          let sw = Math.atan2(y - cy, x - cx) - a0;
          if (mode === 2) { if (sw >= 0) sw -= 2 * Math.PI; } else if (sw <= 0) sw += 2 * Math.PI;
          seg = G.arc(cx, cy, r, r, a0, sw, 0, 0.05);
        }
        if (region) { if (!region.length) region.push([px, py]); G.pushAll(region, seg); }
        else {
          if (!cur) { cur = G.path([[px, py]], { color: '#000000', layer: 'track', width: curAp ? curAp.p[0] * unit : 0 }); out.push(cur); }
          G.pushAll(cur.pts, seg);
        }
      } else if (d === 3) {
        cur = null;
        if (curAp) {
          if (curAp.t === 'C') { const r = (curAp.p[0] * unit) / 2; const pts = [[x + r, y], ...G.arc(x, y, r, r, 0, 2 * Math.PI, 0, 0.05)]; pts.pop(); out.push(G.path(pts, { closed: true, color: '#0000ff', layer: 'pad' })); }
          else if (curAp.t === 'R') { const w = (curAp.p[0] * unit) / 2, h = ((curAp.p[1] || curAp.p[0]) * unit) / 2; out.push(G.path([[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]], { closed: true, color: '#0000ff', layer: 'pad' })); }
          else out.push(G.path([[x, y]], { color: '#0000ff', layer: 'pad', drill: true }));
        }
      }
    }
    return { paths: out, warnings };
  };

  /* ================= CSV (x,y per line; blank line = new path) ================= */
  GP.importCSV = (text) => {
    const out = [];
    let cur = [];
    const flush = () => { if (cur.length > 1) out.push(G.path(cur)); else if (cur.length === 1) out.push(G.path(cur, { drill: true })); cur = []; };
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (!t) { flush(); continue; }
      const v = t.split(/[,;\s\t]+/).map(Number);
      if (v.length >= 2 && isFinite(v[0]) && isFinite(v[1])) cur.push([v[0], v[1]]);
    }
    flush();
    return { paths: out, warnings: [] };
  };

  /* ================= G-code ================= */
  GP.importGcode = (text) => {
    const parsed = GP.gcode.parse(GP.gcode.expand(text.split(/\r?\n/)));
    return { paths: GP.gcode.toPaths(parsed), warnings: [] };
  };

  /** dispatch by file name / content */
  GP.importAuto = (name, text, opts = {}) => {
    const ext = (name.split('.').pop() || '').toLowerCase();
    if (ext === 'svg' || /<svg[\s>]/i.test(text.slice(0, 2000))) return GP.importSVG(text, opts);
    if (ext === 'dxf') return GP.importDXF(text, opts);
    if (['plt', 'hpgl', 'hpg'].includes(ext)) return GP.importHPGL(text, opts);
    if (['drl', 'xln', 'exc', 'drd'].includes(ext) || /^M48/m.test(text.slice(0, 200))) return GP.importDrill(text, opts);
    if (['gbr', 'ger', 'gtl', 'gbl', 'gto', 'gbo', 'gm1'].includes(ext) || /%FSLA/.test(text.slice(0, 500))) return GP.importGerber(text, opts);
    if (['csv', 'txt', 'xy'].includes(ext) && !/G0?[0-3]\b/.test(text.slice(0, 500))) return GP.importCSV(text, opts);
    if (['nc', 'gcode', 'gc', 'ngc', 'tap', 'cnc', 'txt'].includes(ext) || /^\s*G\d/m.test(text.slice(0, 500))) return GP.importGcode(text, opts);
    if (/^\s*0\s*\n\s*SECTION/m.test(text.slice(0, 200))) return GP.importDXF(text, opts);
    throw new Error('Unknown file type: ' + name);
  };
})();
