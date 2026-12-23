/* User fonts: TTF / OTF (glyf + CFF), WOFF, single-stroke SVG fonts, Hershey .jhf.
 * Everything is normalised to "cap height = 1" units (y up, baseline y = 0) by GP.fonts.glyph().
 * Outline fonts can be drawn as outline, hatch-filled, or reduced to a centre line ("skeleton"). */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const G = GP.geom;
  const F = (GP.fonts = { registry: new Map(), BUILTIN: 'builtin' });

  /* ------------------------------------------------------------------ flattening helpers */
  const quad = (p0, p1, p2, tol, out) => {
    const dd = Math.hypot(p0[0] - 2 * p1[0] + p2[0], p0[1] - 2 * p1[1] + p2[1]);
    const n = Math.max(1, Math.min(40, Math.ceil(Math.sqrt(dd / (4 * tol)))));
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]);
    }
  };
  const cubic = (p0, p1, p2, p3, tol, out) => {
    const dd = Math.max(Math.hypot(p0[0] - 2 * p1[0] + p2[0], p0[1] - 2 * p1[1] + p2[1]), Math.hypot(p1[0] - 2 * p2[0] + p3[0], p1[1] - 2 * p2[1] + p3[1]));
    const n = Math.max(1, Math.min(48, Math.ceil(Math.sqrt((0.75 * dd) / tol))));
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
      out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
    }
  };

  /** TrueType contour (points with .on) → polyline */
  function flattenTT(c, tol) {
    const n = c.length;
    if (n < 2) return [];
    let s = c.findIndex((p) => p.on), pts = c;
    let start;
    if (s < 0) { // all off-curve: start at midpoint of the first two
      start = { x: (c[0].x + c[1].x) / 2, y: (c[0].y + c[1].y) / 2, on: true };
      pts = [start].concat(c.slice(1), [c[0]]);
      s = 0;
    } else pts = c.slice(s).concat(c.slice(0, s));
    const out = [[pts[0].x, pts[0].y]];
    let cur = [pts[0].x, pts[0].y];
    const m = pts.length;
    for (let i = 1; i <= m; i++) {
      const p = pts[i % m];
      if (p.on) { cur = [p.x, p.y]; out.push(cur); continue; }
      const nx = pts[(i + 1) % m];
      let end;
      if (nx.on) { end = [nx.x, nx.y]; i++; } else end = [(p.x + nx.x) / 2, (p.y + nx.y) / 2];
      quad(cur, [p.x, p.y], end, tol, out);
      cur = end;
    }
    // closing point equals the start → drop duplicate
    const a = out[0], b = out[out.length - 1];
    if (out.length > 1 && Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) out.pop();
    return out;
  }

  /* ------------------------------------------------------------------ sfnt (TTF / OTF) */
  function parseSfnt(buf) {
    const u8 = buf instanceof Uint8Array ? buf : buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let off = 0;
    if (dv.getUint32(0) === 0x74746366) off = dv.getUint32(12); // ttcf: first font
    const sig = dv.getUint32(off);
    if (sig !== 0x00010000 && sig !== 0x4f54544f && sig !== 0x74727565) throw new Error('Не TTF/OTF файл');
    const nt = dv.getUint16(off + 4), T = {};
    for (let i = 0; i < nt; i++) {
      const o = off + 12 + i * 16;
      T[String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3))] = { off: dv.getUint32(o + 8), len: dv.getUint32(o + 12) };
    }
    if (!T.head || !T.cmap) throw new Error('В шрифте нет таблиц head/cmap');
    const upem = dv.getUint16(T.head.off + 18) || 1000;
    const locFmt = dv.getInt16(T.head.off + 50);
    const numGlyphs = T.maxp ? dv.getUint16(T.maxp.off + 4) : 0;
    const numHM = T.hhea ? dv.getUint16(T.hhea.off + 34) : 0;
    const ascent = T.hhea ? dv.getInt16(T.hhea.off + 4) : upem * 0.8;
    const descent = T.hhea ? dv.getInt16(T.hhea.off + 6) : -upem * 0.2;
    const isCFF = !!T['CFF '] && !T.glyf;
    if (!isCFF && !(T.glyf && T.loca)) throw new Error('Неподдерживаемый формат контуров (нужен glyf или CFF)');

    /* name */
    let family = '';
    if (T.name) {
      const so = T.name.off + dv.getUint16(T.name.off + 4), cnt = dv.getUint16(T.name.off + 2);
      for (let i = 0; i < cnt; i++) {
        const r = T.name.off + 6 + i * 12, pid = dv.getUint16(r), id = dv.getUint16(r + 6), len = dv.getUint16(r + 8), o2 = dv.getUint16(r + 10);
        if (id !== 4 && id !== 1) continue;
        let s = '';
        if (pid === 3 || pid === 0) for (let k = 0; k < len; k += 2) s += String.fromCharCode(dv.getUint16(so + o2 + k));
        else if (pid === 1) for (let k = 0; k < len; k++) s += String.fromCharCode(dv.getUint8(so + o2 + k));
        if (s && (!family || id === 4)) family = s;
      }
    }

    /* cmap */
    let sub = null;
    {
      const base = T.cmap.off, n = dv.getUint16(base + 2), cands = [];
      for (let i = 0; i < n; i++) cands.push({ pid: dv.getUint16(base + 4 + i * 8), eid: dv.getUint16(base + 6 + i * 8), off: base + dv.getUint32(base + 8 + i * 8) });
      const rank = (c) => ((c.pid === 3 && c.eid === 10) || (c.pid === 0 && c.eid >= 4) ? 0 : (c.pid === 3 && c.eid === 1) || c.pid === 0 ? 1 : 9);
      cands.sort((a, b) => rank(a) - rank(b));
      sub = cands.find((c) => rank(c) < 9 && [4, 12, 6, 0].includes(dv.getUint16(c.off)));
      if (!sub) throw new Error('В шрифте нет Unicode-таблицы cmap');
    }
    const fmt = dv.getUint16(sub.off);
    const cmapGid = (cp) => {
      if (fmt === 4) {
        const segX2 = dv.getUint16(sub.off + 6), n = segX2 / 2, endO = sub.off + 14, startO = endO + segX2 + 2, deltaO = startO + segX2, rangeO = deltaO + segX2;
        let lo = 0, hi = n - 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (dv.getUint16(endO + mid * 2) < cp) lo = mid + 1; else hi = mid; }
        if (dv.getUint16(endO + lo * 2) < cp) return 0;
        const st = dv.getUint16(startO + lo * 2); if (st > cp) return 0;
        const delta = dv.getInt16(deltaO + lo * 2), ro = dv.getUint16(rangeO + lo * 2);
        if (ro === 0) return (cp + delta) & 0xffff;
        const g = dv.getUint16(rangeO + lo * 2 + ro + (cp - st) * 2);
        return g ? (g + delta) & 0xffff : 0;
      }
      if (fmt === 12) {
        const n = dv.getUint32(sub.off + 12);
        let lo = 0, hi = n - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1, o = sub.off + 16 + mid * 12, s = dv.getUint32(o), e = dv.getUint32(o + 4);
          if (cp < s) hi = mid - 1; else if (cp > e) lo = mid + 1; else return dv.getUint32(o + 8) + (cp - s);
        }
        return 0;
      }
      if (fmt === 6) { const first = dv.getUint16(sub.off + 6), cnt = dv.getUint16(sub.off + 8); return cp >= first && cp < first + cnt ? dv.getUint16(sub.off + 10 + (cp - first) * 2) : 0; }
      if (fmt === 0) return cp < 256 ? dv.getUint8(sub.off + 6 + cp) : 0;
      return 0;
    };
    const advance = (gid) => {
      if (!T.hmtx || !numHM) return upem * 0.5;
      const i = Math.min(gid, numHM - 1);
      return dv.getUint16(T.hmtx.off + i * 4);
    };

    const tol = upem * 0.003;
    /* ---- glyf outlines ---- */
    const glyfRaw = (gid, depth = 0) => {
      if (depth > 6 || gid >= numGlyphs) return [];
      const lo = T.loca.off;
      const a = locFmt ? dv.getUint32(lo + gid * 4) : dv.getUint16(lo + gid * 2) * 2;
      const b = locFmt ? dv.getUint32(lo + gid * 4 + 4) : dv.getUint16(lo + gid * 2 + 2) * 2;
      if (b <= a) return [];
      const g = T.glyf.off + a;
      const nc = dv.getInt16(g);
      if (nc >= 0) {
        const ends = []; for (let i = 0; i < nc; i++) ends.push(dv.getUint16(g + 10 + i * 2));
        const np = nc ? ends[nc - 1] + 1 : 0;
        let p = g + 10 + nc * 2; p += 2 + dv.getUint16(p);
        const flags = [];
        while (flags.length < np) {
          const f = dv.getUint8(p++); flags.push(f);
          if (f & 8) { let r = dv.getUint8(p++); while (r-- > 0 && flags.length < np) flags.push(f); }
        }
        const xs = [], ys = []; let v = 0;
        for (let i = 0; i < np; i++) { const f = flags[i]; if (f & 2) { const d = dv.getUint8(p++); v += f & 16 ? d : -d; } else if (!(f & 16)) { v += dv.getInt16(p); p += 2; } xs.push(v); }
        v = 0;
        for (let i = 0; i < np; i++) { const f = flags[i]; if (f & 4) { const d = dv.getUint8(p++); v += f & 32 ? d : -d; } else if (!(f & 32)) { v += dv.getInt16(p); p += 2; } ys.push(v); }
        const cs = []; let s = 0;
        for (const e of ends) { const c = []; for (let i = s; i <= e; i++) c.push({ x: xs[i], y: ys[i], on: !!(flags[i] & 1) }); cs.push(c); s = e + 1; }
        return cs;
      }
      // composite
      let p = g + 10, out = [], more = true;
      while (more) {
        const fl = dv.getUint16(p), gi = dv.getUint16(p + 2); p += 4;
        let dx, dy;
        if (fl & 1) { dx = dv.getInt16(p); dy = dv.getInt16(p + 2); p += 4; } else { dx = dv.getInt8(p); dy = dv.getInt8(p + 1); p += 2; }
        if (!(fl & 2)) { dx = 0; dy = 0; }
        let a = 1, b2 = 0, c = 0, d = 1;
        if (fl & 8) { a = d = dv.getInt16(p) / 16384; p += 2; }
        else if (fl & 0x40) { a = dv.getInt16(p) / 16384; d = dv.getInt16(p + 2) / 16384; p += 4; }
        else if (fl & 0x80) { a = dv.getInt16(p) / 16384; b2 = dv.getInt16(p + 2) / 16384; c = dv.getInt16(p + 4) / 16384; d = dv.getInt16(p + 6) / 16384; p += 8; }
        for (const cc of glyfRaw(gi, depth + 1)) out.push(cc.map((q) => ({ x: a * q.x + c * q.y + dx, y: b2 * q.x + d * q.y + dy, on: q.on })));
        more = !!(fl & 0x20);
      }
      return out;
    };
    const glyfPolys = (gid) => glyfRaw(gid).map((c) => flattenTT(c, tol)).filter((pl) => pl.length > 2);

    /* ---- CFF outlines ---- */
    let cffPolys = null;
    if (isCFF) cffPolys = makeCFF(u8, T['CFF '].off, T['CFF '].len, tol);

    const polysOf = (gid) => (isCFF ? cffPolys(gid) : glyfPolys(gid));
    const rawGid = (gid) => {
      if (!(gid > 0) || gid >= numGlyphs) return null;
      return { adv: advance(gid), polys: polysOf(gid) };
    };
    const font = {
      kind: 'outline', name: family || 'Шрифт', upem, ascent, descent, format: isCFF ? 'OpenType (CFF)' : 'TrueType', numGlyphs,
      gid: (ch) => cmapGid(ch.codePointAt(0)),
      has: (ch) => cmapGid(ch.codePointAt(0)) > 0 || ch === ' ',
      /** Native-unit glyphs by Unicode or by a shaped HarfBuzz glyph ID. */
      rawGid,
      raw(ch) { const gid = cmapGid(ch.codePointAt(0)); if (!gid && ch !== ' ') return null; return ch === ' ' && !gid ? { adv: advance(0), polys: [] } : rawGid(gid); },
    };
    // cap height: OS/2 sCapHeight, else measured from "H"
    let cap = 0;
    if (T['OS/2'] && T['OS/2'].len >= 90 && dv.getUint16(T['OS/2'].off) >= 2) cap = dv.getInt16(T['OS/2'].off + 88);
    if (!(cap > 0)) {
      for (const ch of ['H', 'I', 'Н', 'E', 'x']) { const r = font.raw(ch); if (r && r.polys.length) { cap = Math.max(...r.polys.flat().map((p) => p[1])); break; } }
    }
    font.cap = cap > 0 ? cap : upem * 0.7;
    return font;
  }

  /* ------------------------------------------------------------------ CFF (Type 2 charstrings) */
  function makeCFF(u8, base, len, tol) {
    const dv = new DataView(u8.buffer, u8.byteOffset + base, len);
    const hdr = dv.getUint8(2);
    const readIndex = (pos) => {
      const count = dv.getUint16(pos);
      if (!count) return { count: 0, end: pos + 2, get: () => new Uint8Array(0) };
      const os = dv.getUint8(pos + 2), offs = [];
      const rd = (p) => { let v = 0; for (let i = 0; i < os; i++) v = v * 256 + dv.getUint8(p + i); return v; };
      for (let i = 0; i <= count; i++) offs.push(rd(pos + 3 + i * os));
      const ds = pos + 3 + (count + 1) * os - 1;
      return { count, end: ds + offs[count], get: (i) => new Uint8Array(u8.buffer, u8.byteOffset + base + ds + offs[i], offs[i + 1] - offs[i]) };
    };
    const parseDict = (bytes) => {
      const d = {}, st = []; let i = 0;
      while (i < bytes.length) {
        const b = bytes[i++];
        if (b <= 21) { let op = b; if (b === 12) op = 1200 + bytes[i++]; d[op] = st.slice(); st.length = 0; }
        else if (b === 28) { st.push(((bytes[i] << 8) | bytes[i + 1]) << 16 >> 16); i += 2; }
        else if (b === 29) { st.push((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]); i += 4; }
        else if (b === 30) { let s = ''; for (;;) { const v = bytes[i++]; const n1 = v >> 4, n2 = v & 15; const ch = (n) => (n < 10 ? String(n) : n === 10 ? '.' : n === 11 ? 'E' : n === 12 ? 'E-' : n === 14 ? '-' : ''); if (n1 === 15) break; s += ch(n1); if (n2 === 15) break; s += ch(n2); } st.push(parseFloat(s) || 0); }
        else if (b >= 32 && b <= 246) st.push(b - 139);
        else if (b >= 247 && b <= 250) st.push((b - 247) * 256 + bytes[i++] + 108);
        else if (b >= 251 && b <= 254) st.push(-(b - 251) * 256 - bytes[i++] - 108);
      }
      return d;
    };
    const nameIdx = readIndex(hdr), topIdx = readIndex(nameIdx.end), strIdx = readIndex(topIdx.end), gsubrIdx = readIndex(strIdx.end);
    const top = parseDict(topIdx.get(0));
    if (!top[17]) throw new Error('CFF: нет CharStrings');
    const charstrings = readIndex(top[17][0]);
    const priv = (d) => {
      const p = d[18]; if (!p) return { subrs: null, dw: 0, nw: 0 };
      const pd = parseDict(new Uint8Array(u8.buffer, u8.byteOffset + base + p[1], p[0]));
      return { subrs: pd[19] ? readIndex(p[1] + pd[19][0]) : null, dw: pd[20] ? pd[20][0] : 0, nw: pd[21] ? pd[21][0] : 0 };
    };
    let privs = [priv(top)], fdsel = null;
    if (top[1230] && top[1236]) { // CID-keyed
      const fda = readIndex(top[1236][0]); privs = [];
      for (let i = 0; i < fda.count; i++) privs.push(priv(parseDict(fda.get(i))));
      if (top[1237]) {
        const o = top[1237][0], f = dv.getUint8(o), n = charstrings.count; fdsel = new Uint8Array(n);
        if (f === 0) for (let i = 0; i < n; i++) fdsel[i] = dv.getUint8(o + 1 + i);
        else if (f === 3) { const nr = dv.getUint16(o + 1); for (let r = 0; r < nr; r++) { const first = dv.getUint16(o + 3 + r * 3), fd = dv.getUint8(o + 5 + r * 3), nx = dv.getUint16(o + 6 + r * 3); for (let g = first; g < nx && g < n; g++) fdsel[g] = fd; } }
      }
    }
    const bias = (n) => (n < 1240 ? 107 : n < 33900 ? 1131 : 32768);
    const gb = bias(gsubrIdx.count);

    return (gid) => {
      if (gid >= charstrings.count) return [];
      const pv = privs[fdsel ? fdsel[gid] : 0] || privs[0];
      const sb = pv.subrs ? bias(pv.subrs.count) : 0;
      const st = { stack: [], x: 0, y: 0, nStems: 0, haveW: false, done: false, polys: [], cur: null };
      const close = () => { if (st.cur && st.cur.length > 2) st.polys.push(st.cur); st.cur = null; };
      const mv = (dx, dy) => { close(); st.x += dx; st.y += dy; st.cur = [[st.x, st.y]]; };
      const ln = (dx, dy) => { if (!st.cur) st.cur = [[st.x, st.y]]; st.x += dx; st.y += dy; st.cur.push([st.x, st.y]); };
      const cv = (a, b, c, d, e, f) => {
        if (!st.cur) st.cur = [[st.x, st.y]];
        const p0 = [st.x, st.y], p1 = [st.x + a, st.y + b], p2 = [p1[0] + c, p1[1] + d], p3 = [p2[0] + e, p2[1] + f];
        cubic(p0, p1, p2, p3, tol, st.cur); st.x = p3[0]; st.y = p3[1];
      };
      const S = st.stack;
      const width = (expectEven, min) => { if (!st.haveW) { st.haveW = true; if (expectEven ? S.length % 2 === 1 : S.length > min) S.shift(); } };
      const run = (data, depth) => {
        if (depth > 10) return;
        let i = 0;
        while (i < data.length && !st.done) {
          const b = data[i++];
          if (b >= 32 || b === 28) {
            if (b === 28) { S.push((((data[i] << 8) | data[i + 1]) << 16) >> 16); i += 2; }
            else if (b <= 246) S.push(b - 139);
            else if (b <= 250) S.push((b - 247) * 256 + data[i++] + 108);
            else if (b <= 254) S.push(-(b - 251) * 256 - data[i++] - 108);
            else { S.push((((data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3]) | 0) / 65536); i += 4; }
            continue;
          }
          switch (b) {
            case 1: case 3: case 18: case 23: width(true); st.nStems += S.length >> 1; S.length = 0; break;
            case 19: case 20: width(true); st.nStems += S.length >> 1; S.length = 0; i += (st.nStems + 7) >> 3; break;
            case 21: width(false, 2); mv(S[S.length - 2] || 0, S[S.length - 1] || 0); S.length = 0; break;
            case 22: width(false, 1); mv(S[S.length - 1] || 0, 0); S.length = 0; break;
            case 4: width(false, 1); mv(0, S[S.length - 1] || 0); S.length = 0; break;
            case 5: for (let k = 0; k + 1 < S.length; k += 2) ln(S[k], S[k + 1]); S.length = 0; break;
            case 6: case 7: { let h = b === 6; for (const v of S) { if (h) ln(v, 0); else ln(0, v); h = !h; } S.length = 0; break; }
            case 8: for (let k = 0; k + 5 < S.length; k += 6) cv(S[k], S[k + 1], S[k + 2], S[k + 3], S[k + 4], S[k + 5]); S.length = 0; break;
            case 24: { let k = 0; for (; k + 7 < S.length; k += 6) cv(S[k], S[k + 1], S[k + 2], S[k + 3], S[k + 4], S[k + 5]); ln(S[k], S[k + 1]); S.length = 0; break; }
            case 25: { let k = 0; for (; k + 7 < S.length; k += 2) ln(S[k], S[k + 1]); cv(S[k], S[k + 1], S[k + 2], S[k + 3], S[k + 4], S[k + 5]); S.length = 0; break; }
            case 26: { let k = 0, dx1 = 0; if (S.length % 2) dx1 = S[k++]; for (; k + 3 < S.length; k += 4) { cv(dx1, S[k], S[k + 1], S[k + 2], 0, S[k + 3]); dx1 = 0; } S.length = 0; break; }
            case 27: { let k = 0, dy1 = 0; if (S.length % 2) dy1 = S[k++]; for (; k + 3 < S.length; k += 4) { cv(S[k], dy1, S[k + 1], S[k + 2], S[k + 3], 0); dy1 = 0; } S.length = 0; break; }
            case 30: case 31: {
              let h = b === 31, k = 0;
              while (k + 3 < S.length) {
                const last = S.length - k === 5 ? S[k + 4] : 0;
                if (h) cv(S[k], 0, S[k + 1], S[k + 2], last, S[k + 3]); else cv(0, S[k], S[k + 1], S[k + 2], S[k + 3], last);
                h = !h; k += 4;
              }
              S.length = 0; break;
            }
            case 10: { const sr = pv.subrs; const n = S.pop() + sb; if (sr && n >= 0 && n < sr.count) run(sr.get(n), depth + 1); break; }
            case 29: { const n = S.pop() + gb; if (n >= 0 && n < gsubrIdx.count) run(gsubrIdx.get(n), depth + 1); break; }
            case 11: return;
            case 14: width(false, 0); if (S.length >= 4) { /* seac accents not supported */ } close(); st.done = true; return;
            case 12: {
              const b1 = data[i++];
              if (b1 === 34) { const [a, b2, c, d, e, f, g] = S; cv(a, 0, b2, c, d, 0); cv(e, 0, f, -c, g, 0); }
              else if (b1 === 35) { cv(S[0], S[1], S[2], S[3], S[4], S[5]); cv(S[6], S[7], S[8], S[9], S[10], S[11]); }
              else if (b1 === 36) { const [a, b2, c, d, e, f, g, h2, k] = S; cv(a, b2, c, d, e, 0); cv(f, 0, g, h2, k, -(b2 + d + h2)); }
              else if (b1 === 37) {
                const dxs = S[0] + S[2] + S[4] + S[6] + S[8], dys = S[1] + S[3] + S[5] + S[7] + S[9];
                cv(S[0], S[1], S[2], S[3], S[4], S[5]);
                if (Math.abs(dxs) > Math.abs(dys)) cv(S[6], S[7], S[8], S[9], S[10], -dys); else cv(S[6], S[7], S[8], S[9], -dxs, S[10]);
              }
              S.length = 0; break;
            }
            default: S.length = 0;
          }
        }
      };
      try { run(charstrings.get(gid), 0); } catch (e) { /* damaged glyph */ }
      close();
      return st.polys;
    };
  }

  /* ------------------------------------------------------------------ WOFF → sfnt */
  async function wofToSfnt(buf) {
    const dv = new DataView(buf), n = dv.getUint16(12), flavor = dv.getUint32(4);
    const dir = [];
    for (let i = 0; i < n; i++) { const o = 44 + i * 20; dir.push({ tag: dv.getUint32(o), off: dv.getUint32(o + 4), comp: dv.getUint32(o + 8), orig: dv.getUint32(o + 12), sum: dv.getUint32(o + 16) }); }
    dir.sort((a, b) => a.tag - b.tag);
    const datas = [];
    for (const t of dir) {
      const raw = new Uint8Array(buf, t.off, t.comp);
      if (t.comp < t.orig) {
        if (typeof DecompressionStream === 'undefined') throw new Error('Браузер не умеет распаковывать WOFF – используйте TTF/OTF');
        const ds = new DecompressionStream('deflate'), w = ds.writable.getWriter();
        w.write(raw); w.close();
        datas.push(new Uint8Array(await new Response(ds.readable).arrayBuffer()));
      } else datas.push(raw);
    }
    const head = 12 + 16 * n; let size = head;
    for (const d of datas) size += (d.length + 3) & ~3;
    const out = new Uint8Array(size), o = new DataView(out.buffer);
    o.setUint32(0, flavor); o.setUint16(4, n);
    let pow = 1, lg = 0; while (pow * 2 <= n) { pow *= 2; lg++; }
    o.setUint16(6, pow * 16); o.setUint16(8, lg); o.setUint16(10, n * 16 - pow * 16);
    let pos = head;
    dir.forEach((t, i) => {
      const e = 12 + i * 16;
      o.setUint32(e, t.tag); o.setUint32(e + 4, t.sum); o.setUint32(e + 8, pos); o.setUint32(e + 12, t.orig);
      out.set(datas[i], pos); pos += (datas[i].length + 3) & ~3;
    });
    return out;
  }

  /* ------------------------------------------------------------------ SVG path data (for SVG fonts) */
  function pathD(d, tol) {
    const toks = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
    const out = []; let cur = null, i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, lc = null, lq = null;
    const num = () => parseFloat(toks[i++]);
    const flag = () => { const t = toks[i]; if (t.length > 1 && /^[01]/.test(t) && !t.includes('.')) { toks[i] = t.slice(1); return +t[0]; } i++; return +t; };
    const start = (px, py) => { cur = [[px, py]]; out.push({ pts: cur, closed: false }); };
    while (i < toks.length) {
      if (/[A-Za-z]/.test(toks[i])) cmd = toks[i++]; else if (!cmd) break;
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      if (C === 'Z') { if (cur) { out[out.length - 1].closed = true; x = sx; y = sy; cur = null; } continue; }
      if (C === 'M') { const nx = num() + (rel ? x : 0), ny = num() + (rel ? y : 0); x = sx = nx; y = sy = ny; start(x, y); cmd = rel ? 'l' : 'L'; lc = lq = null; continue; }
      if (!cur) start(x, y);
      if (C === 'L') { x = num() + (rel ? x : 0); y = num() + (rel ? y : 0); cur.push([x, y]); lc = lq = null; }
      else if (C === 'H') { x = num() + (rel ? x : 0); cur.push([x, y]); lc = lq = null; }
      else if (C === 'V') { y = num() + (rel ? y : 0); cur.push([x, y]); lc = lq = null; }
      else if (C === 'C') { const a = [num() + (rel ? x : 0), num() + (rel ? y : 0)], b = [num() + (rel ? x : 0), num() + (rel ? y : 0)], e = [num() + (rel ? x : 0), num() + (rel ? y : 0)]; cubic([x, y], a, b, e, tol, cur); x = e[0]; y = e[1]; lc = b; lq = null; }
      else if (C === 'S') { const a = lc ? [2 * x - lc[0], 2 * y - lc[1]] : [x, y], b = [num() + (rel ? x : 0), num() + (rel ? y : 0)], e = [num() + (rel ? x : 0), num() + (rel ? y : 0)]; cubic([x, y], a, b, e, tol, cur); x = e[0]; y = e[1]; lc = b; lq = null; }
      else if (C === 'Q') { const a = [num() + (rel ? x : 0), num() + (rel ? y : 0)], e = [num() + (rel ? x : 0), num() + (rel ? y : 0)]; quad([x, y], a, e, tol, cur); x = e[0]; y = e[1]; lq = a; lc = null; }
      else if (C === 'T') { const a = lq ? [2 * x - lq[0], 2 * y - lq[1]] : [x, y], e = [num() + (rel ? x : 0), num() + (rel ? y : 0)]; quad([x, y], a, e, tol, cur); x = e[0]; y = e[1]; lq = a; lc = null; }
      else if (C === 'A') { const rx = num(), ry = num(), rot = num(), la = flag(), sw = flag(), ex = num() + (rel ? x : 0), ey = num() + (rel ? y : 0); const pts = G.svgArc(x, y, rx, ry, rot, la, sw, ex, ey, tol); for (const p of pts) cur.push(p); x = ex; y = ey; lc = lq = null; }
      else break;
    }
    return out;
  }

  /* ------------------------------------------------------------------ SVG fonts / Hershey (single stroke) */
  const xmlDec = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const attr = (tag, name) => { const m = new RegExp('(?:^|[\\s])' + name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')', 'i').exec(tag); return m ? (m[2] ?? m[3]) : null; };

  function strokeFont(name, glyphs, upem, capHint) {
    // glyphs: Map ch -> { adv, strokes:[{pts, closed}] } in native units, y up
    let cap = capHint;
    if (!(cap > 0)) for (const ch of ['H', 'I', 'Н', 'E']) { const g = glyphs.get(ch); if (g && g.strokes.length) { cap = Math.max(...g.strokes.flatMap((s) => s.pts.map((p) => p[1]))); break; } }
    if (!(cap > 0)) cap = upem * 0.7;
    return { kind: 'stroke', name, upem, cap, numGlyphs: glyphs.size, format: 'одноштриховый', has: (ch) => glyphs.has(ch), raw: (ch) => glyphs.get(ch) || null };
  }

  function parseSvgFont(text) {
    if (!/<font[\s>]/i.test(text) || !/<glyph[\s]/i.test(text)) throw new Error('В SVG нет шрифта (<font>/<glyph>)');
    const face = (/<font-face[^>]*>/i.exec(text) || [''])[0], fontTag = (/<font[\s][^>]*>/i.exec(text) || [''])[0];
    const upem = parseFloat(attr(face, 'units-per-em')) || 1000, defAdv = parseFloat(attr(fontTag, 'horiz-adv-x')) || upem * 0.6;
    const name = xmlDec(attr(face, 'font-family') || attr(fontTag, 'id') || 'SVG-шрифт');
    const cap = parseFloat(attr(face, 'cap-height')) || 0;
    const glyphs = new Map(), tol = upem * 0.004;
    const re = /<glyph\b[^>]*>/gi; let m;
    while ((m = re.exec(text))) {
      const tag = m[0], u = attr(tag, 'unicode'), d = attr(tag, 'd');
      if (u === null) continue;
      const ch = xmlDec(u); if ([...ch].length !== 1) continue;
      const adv = parseFloat(attr(tag, 'horiz-adv-x')) || defAdv;
      glyphs.set(ch, { adv, strokes: d ? pathD(d, tol).filter((s) => s.pts.length > 1 || d) : [] });
    }
    if (!glyphs.size) throw new Error('В SVG-шрифте не нашёл ни одного глифа');
    return strokeFont(name, glyphs, upem, cap);
  }

  function parseHershey(text, firstChar = 32) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length);
    const recs = [];
    for (let i = 0; i < lines.length; i++) {
      const head = /^([ \d]{5})([ \d]{3})/.exec(lines[i]);
      if (!head || isNaN(parseInt(head[2]))) continue;
      const n = parseInt(head[2]); let data = lines[i].slice(8);
      while (data.length < n * 2 && i + 1 < lines.length && !/^[ \d]{5}[ \d]{3}[^\d]/.test(lines[i + 1] + ' ') ) { data += lines[++i]; if (data.length >= n * 2) break; }
      recs.push({ n, data });
    }
    if (recs.length < 10) throw new Error('Не похоже на файл Hershey (.jhf)');
    const raw = recs.map((r) => {
      const L = r.data.charCodeAt(0) - 82, R = r.data.charCodeAt(1) - 82, strokes = []; let cur = null;
      for (let k = 2; k + 1 < r.data.length; k += 2) {
        const a = r.data[k], b = r.data[k + 1];
        if (a === ' ' && b === 'R') { cur = null; continue; }
        const p = [a.charCodeAt(0) - 82 - L, -(b.charCodeAt(0) - 82)]; // y flipped (up)
        if (!cur) { cur = []; strokes.push({ pts: cur, closed: false }); }
        cur.push(p);
      }
      return { adv: R - L, strokes };
    });
    const glyphs = new Map();
    raw.forEach((g, i) => glyphs.set(String.fromCharCode(firstChar + i), g));
    // baseline = lowest point of "H" (Hershey y grows downwards → after the flip: min y)
    const h = glyphs.get('H') || glyphs.get('I');
    let base = 0;
    if (h && h.strokes.length) base = Math.min(...h.strokes.flatMap((s) => s.pts.map((p) => p[1])));
    for (const g of glyphs.values()) for (const s of g.strokes) for (const p of s.pts) p[1] -= base;
    return strokeFont('Hershey', glyphs, 21, 0);
  }

  /* ------------------------------------------------------------------ loading */
  /** detect the type and build a font; returns font object (not registered) */
  F.parse = async (arrayBuffer, filename = '') => {
    const u8 = new Uint8Array(arrayBuffer);
    const head = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
    let font;
    if (head === 'wOF2') throw new Error('WOFF2 не поддерживается – возьмите TTF, OTF или WOFF');
    if (head === 'wOFF') font = parseSfnt(await wofToSfnt(arrayBuffer));
    else if (head === '\x00\x01\x00\x00' || head === 'OTTO' || head === 'true' || head === 'ttcf') font = parseSfnt(u8);
    else {
      const text = new TextDecoder('utf-8').decode(u8);
      if (/<font[\s>]/i.test(text)) font = parseSvgFont(text);
      else if (/\.jhf$/i.test(filename) || /^[ \d]{5}[ \d]{3}/.test(text)) font = parseHershey(text);
      else throw new Error('Неизвестный формат шрифта (нужны TTF, OTF, WOFF, SVG-шрифт или Hershey .jhf)');
    }
    if (!font.name || font.name === 'Шрифт' || font.name === 'Hershey') font.name = (filename.replace(/\.[^.]+$/, '') || font.name);
    return font;
  };
  F.add = (id, font) => { font.id = id; F.registry.set(id, font); F.rev = (F.rev || 0) + 1; return font; };
  F.remove = (id) => { F.registry.delete(id); F.rev = (F.rev || 0) + 1; };
  F.get = (id) => F.registry.get(id) || null;
  F.list = () => [{ id: F.BUILTIN, name: 'Встроенный (одноштриховый)', kind: 'stroke', builtin: true }].concat([...F.registry.values()].sort((a, b) => (b.builtin ? 1 : 0) - (a.builtin ? 1 : 0)).map((f) => ({ id: f.id, name: f.name, kind: f.kind, format: f.format, numGlyphs: f.numGlyphs, builtin: !!f.builtin, hand: !!(f.builtin || f.hand), mine: !!f.mine, connect: !!f.connect })));

  /* ------------------------------------------------------------------ built-in adapter */
  const builtinGlyph = (ch) => {
    const g = GP.font && GP.font.glyph(ch);
    if (!g) return null;
    return { adv: g.w / 8 + 0.25, strokes: g.strokes.map((s) => ({ pts: s.pts.map((p) => [p[0] / 8, p[1] / 8]), closed: !!s.closed })), stroke: true };
  };

  /* ------------------------------------------------------------------ skeleton (centre line) */
  const NB = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]; // P2..P9 clockwise from top

  function rasterize(polys, x0, y1, R, pad, W, H) {
    const img = new Uint8Array(W * H);
    const edges = [];
    for (const pl of polys) for (let i = 0; i < pl.length; i++) {
      const a = pl[i], b = pl[(i + 1) % pl.length];
      const ax = (a[0] - x0) * R + pad, ay = (y1 - a[1]) * R + pad, bx = (b[0] - x0) * R + pad, by = (y1 - b[1]) * R + pad;
      if (ay !== by) edges.push(ay < by ? [ax, ay, bx, by, 1] : [bx, by, ax, ay, -1]);
    }
    for (let r = 0; r < H; r++) {
      const yc = r + 0.5, xs = [];
      for (const e of edges) if (e[1] <= yc && yc < e[3]) xs.push([e[0] + ((yc - e[1]) * (e[2] - e[0])) / (e[3] - e[1]), e[4]]);
      xs.sort((a, b) => a[0] - b[0]);
      let w = 0;
      for (let k = 0; k < xs.length - 1; k++) {
        w += xs[k][1];
        if (w !== 0) { const c0 = Math.max(0, Math.ceil(xs[k][0] - 0.5)), c1 = Math.min(W, Math.ceil(xs[k + 1][0] - 0.5)); for (let c = c0; c < c1; c++) img[r * W + c] = 1; }
      }
    }
    return img;
  }

  function thin(img, W, H) { // Zhang–Suen
    let changed = true, guard = 0;
    const del = [];
    while (changed && guard++ < 200) {
      changed = false;
      for (let pass = 0; pass < 2; pass++) {
        del.length = 0;
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
          const i = y * W + x; if (!img[i]) continue;
          const p2 = img[i - W], p3 = img[i - W + 1], p4 = img[i + 1], p5 = img[i + W + 1], p6 = img[i + W], p7 = img[i + W - 1], p8 = img[i - 1], p9 = img[i - W - 1];
          const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (B < 2 || B > 6) continue;
          const A = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
          if (A !== 1) continue;
          if (pass === 0 ? p2 * p4 * p6 || p4 * p6 * p8 : p2 * p4 * p8 || p2 * p6 * p8) continue;
          del.push(i);
        }
        if (del.length) { changed = true; for (const i of del) img[i] = 0; }
      }
    }
  }

  function traceSkeleton(img, W, H, spur) {
    const idx = (x, y) => y * W + x;
    const nbrs = (i) => { const x = i % W, y = (i / W) | 0, o = []; for (const [dx, dy] of NB) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && img[idx(nx, ny)]) o.push(idx(nx, ny)); } return o; };
    const adj = (a, b) => Math.abs((a % W) - (b % W)) <= 1 && Math.abs(((a / W) | 0) - ((b / W) | 0)) <= 1;
    // topological class: number of separate branches (0→1 transitions around the pixel)
    const A = new Int8Array(W * H), pix = [];
    for (let i = 0; i < W * H; i++) if (img[i]) {
      pix.push(i);
      const x = i % W, y = (i / W) | 0; let a = 0, prev = img[idx(x - 1, y - 1)];
      for (const [dx, dy] of NB) { const v = img[idx(x + dx, y + dy)]; if (v && !prev) a++; prev = v; }
      A[i] = a;
    }
    const seen = new Set(), paths = [];
    const walk = (s, first) => {
      const path = [s]; let prev = s, cur = first;
      for (;;) {
        path.push(cur);
        for (const n of nbrs(cur)) if (n !== prev && adj(n, prev)) seen.add(n); // redundant staircase pixels
        if (A[cur] !== 2) break;
        seen.add(cur);
        const cand = nbrs(cur).filter((n) => n !== prev && !seen.has(n));
        if (!cand.length) break;
        const next = cand.find((n) => !adj(n, prev)) ?? cand[0];
        prev = cur; cur = next;
        if (cur === s) { path.push(cur); break; }
      }
      return path;
    };
    for (const s of pix) if (A[s] !== 2) {
      for (const n of nbrs(s)) { if (seen.has(n)) continue; paths.push(walk(s, n)); }
    }
    for (const s of pix) if (A[s] === 2 && !seen.has(s)) { // closed loops
      const n = nbrs(s).find((q) => !seen.has(q)); if (n === undefined) continue;
      seen.add(s); paths.push(walk(s, n));
    }
    const xy = (i) => [(i % W) + 0.5, ((i / W) | 0) + 0.5];
    const res = [];
    for (const p of paths) {
      const pts = p.map(xy);
      let len = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      const e0 = A[p[0]], e1 = A[p[p.length - 1]];
      const end = (e) => e === 1, junc = (e) => e >= 3;
      if (len < spur && ((end(e0) && junc(e1)) || (end(e1) && junc(e0)))) continue;     // spur
      if (len < 2.5 && junc(e0) && junc(e1)) continue;                                     // link inside a junction
      res.push({ pts, closed: p.length > 3 && p[0] === p[p.length - 1], len, dot: len < 4 && end(e0) && end(e1) }); // short isolated bit = a dot
    }
    for (const i of pix) if (A[i] === 0 && !nbrs(i).length) res.push({ pts: [xy(i), [xy(i)[0] + 0.5, xy(i)[1]]], closed: false, len: 0.5, dot: true }); // dots
    return res;
  }


  /** glue stroke ends that meet: 2 ends → one stroke; at a junction join the straightest continuation */
  function mergeStrokes(list, D = 2.7, maxTurn = 38) {
    let paths = list.map((p) => ({ pts: p.pts.slice(), closed: p.closed, dot: !!p.dot }));
    const plen = (q) => q.reduce((a, p, i) => a + (i ? Math.hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) : 0), 0);
    const dirOut = (pts, atEnd) => {
      const n = pts.length, a = atEnd ? pts[n - 1] : pts[0];
      let k = atEnd ? n - 2 : 1, b = pts[Math.max(0, Math.min(n - 1, k))];
      for (let t = 0; t < n && Math.hypot(a[0] - b[0], a[1] - b[1]) < 4; t++) { k += atEnd ? -1 : 1; if (k < 0 || k >= n) break; b = pts[k]; }
      const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1;
      return [dx / l, dy / l];
    };
    for (let guard = 0; guard < 400; guard++) {
      const ends = [];
      paths.forEach((p, i) => { if (!p.closed && p.pts.length > 1) { ends.push({ i, e: 0, p: p.pts[0] }); ends.push({ i, e: 1, p: p.pts[p.pts.length - 1] }); } });
      const par = ends.map((_, k) => k), find = (k) => (par[k] === k ? k : (par[k] = find(par[k])));
      for (let a = 0; a < ends.length; a++) for (let b = a + 1; b < ends.length; b++) if (Math.hypot(ends[a].p[0] - ends[b].p[0], ends[a].p[1] - ends[b].p[1]) <= D) par[find(a)] = find(b);
      const cl = new Map(); ends.forEach((_, k) => { const r = find(k); if (!cl.has(r)) cl.set(r, []); cl.get(r).push(k); });
      let best = null;
      for (const g of cl.values()) {
        if (g.length < 2) continue;
        for (let x = 0; x < g.length; x++) for (let y = x + 1; y < g.length; y++) {
          const A = ends[g[x]], B = ends[g[y]];
          const da = dirOut(paths[A.i].pts, A.e === 1), db = dirOut(paths[B.i].pts, B.e === 1);
          const turn = (Math.acos(Math.max(-1, Math.min(1, -(da[0] * db[0] + da[1] * db[1])))) * 180) / Math.PI;
          if (g.length > 2 && turn > maxTurn) continue;
          if (!best || turn < best.turn) best = { A, B, turn };
        }
      }
      if (!best) break;
      const { A, B } = best;
      if (A.i === B.i) {
        const q = paths[A.i].pts;
        if (plen(q) < 12) { paths = paths.filter((_, k) => k !== A.i); continue; } // tiny stub inside a junction
        paths[A.i].closed = true;
        if (q.length > 2 && Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) < 1e-9) q.pop();
        continue;
      }
      const a = A.e === 1 ? paths[A.i].pts : paths[A.i].pts.slice().reverse();
      const b = B.e === 0 ? paths[B.i].pts : paths[B.i].pts.slice().reverse();
      const merged = { pts: a.concat(b), closed: false };
      paths = paths.filter((_, k) => k !== A.i && k !== B.i).concat([merged]);
    }
    return paths.filter((p) => p.dot || plen(p.pts) >= 2.5);
  }

  const smooth = (pts, closed, passes = 2) => {
    let p = pts.slice();
    if (closed) p = p.slice(0, -1);
    for (let k = 0; k < passes; k++) {
      if (p.length < 5) break;
      const q = p.map((a, i) => {
        if (!closed && (i === 0 || i === p.length - 1)) return a;
        const n = p.length, A = p[(i - 1 + n) % n], B = p[(i + 1 + n) % n];
        return [(A[0] + 2 * a[0] + B[0]) / 4, (A[1] + 2 * a[1] + B[1]) / 4];
      });
      p = q;
    }
    return closed ? p.concat([p[0]]) : p;
  };

  /** polys in cap units (y up) → centre-line strokes in the same units */
  function skeleton(polys, R = 110) {
    const all = polys.flat();
    if (!all.length) return [];
    const x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]));
    const pad = 4, W = Math.ceil((x1 - x0) * R) + 2 * pad + 1, H = Math.ceil((y1 - y0) * R) + 2 * pad + 1;
    if (W > 600 || H > 600) return [];
    const img = rasterize(polys, x0, y1, R, pad, W, H);
    // small blobs (dots of i, j, :, ., …) would vanish when thinned → keep them as dots
    const dots = [], lab = new Int32Array(W * H);
    for (let i0 = 0; i0 < W * H; i0++) {
      if (!img[i0] || lab[i0]) continue;
      const q = [i0]; lab[i0] = 1; let sx = 0, sy = 0, n = 0, mnx = W, mxx = 0, mny = H, mxy = 0;
      while (q.length) {
        const i = q.pop(), x = i % W, y = (i / W) | 0; sx += x; sy += y; n++;
        if (x < mnx) mnx = x; if (x > mxx) mxx = x; if (y < mny) mny = y; if (y > mxy) mxy = y;
        for (const [dx, dy] of NB) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && img[ny * W + nx] && !lab[ny * W + nx]) { lab[ny * W + nx] = 1; q.push(ny * W + nx); } }
      }
      if (mxx - mnx < 0.26 * R && mxy - mny < 0.26 * R) {
        dots.push([sx / n + 0.5, sy / n + 0.5]);
        for (let y = mny; y <= mxy; y++) for (let x = mnx; x <= mxx; x++) img[y * W + x] = 0; // (blob is compact – bbox clear is safe)
      }
    }
    thin(img, W, H);
    const tr = mergeStrokes(traceSkeleton(img, W, H, 0.085 * R));
    const out = [];
    for (const t of tr) {
      // a loop whose ends nearly meet (thinning left a tiny gap, e.g. 'o', '0') is a closed loop
      if (!t.closed && t.pts.length > 8) {
        const a = t.pts[0], b = t.pts[t.pts.length - 1];
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.11 * R) { t.pts = t.pts.concat([[a[0], a[1]]]); t.closed = true; }
      }
      let pts = smooth(t.pts, t.closed);
      pts = G.simplify([{ pts, closed: false }], 0.9)[0].pts;
      const conv = pts.map((p) => [(p[0] - 0.5 - pad + 0.5) / R + x0, y1 - (p[1] - 0.5 - pad + 0.5) / R]);
      if (t.closed) conv.pop();
      out.push({ pts: conv, closed: t.closed });
    }
    for (const d of dots) { const cx = (d[0] - 0.5 - pad + 0.5) / R + x0, cy = y1 - (d[1] - 0.5 - pad + 0.5) / R; out.push({ pts: [[cx - 0.02, cy], [cx + 0.02, cy]], closed: false }); }
    return out;
  }
  F._skeleton = skeleton;

  /* ------------------------------------------------------------------ normalised glyph access */
  const cacheOf = (font) => font._cache || (font._cache = new Map());

  const normalise = (font, raw, mode, hatch) => {
    if (!raw) return null;
    const k = 1 / font.cap;
    if (font.kind === 'stroke') {
      const res = { adv: raw.adv * k, strokes: raw.strokes.map((s) => ({ pts: s.pts.map((p) => [p[0] * k, p[1] * k]), closed: s.closed })), stroke: true };
      if (raw.j) res.j = raw.j; // ручные точки стыка из редактора почерка (в cap-единицах, не масштабируются)
      return res;
    }
    const polys = raw.polys.map((pl) => pl.map((p) => [p[0] * k, p[1] * k]));
    let strokes;
    if (mode === 'skeleton') strokes = skeleton(polys);
    else {
      strokes = polys.map((pl) => ({ pts: pl, closed: true }));
      if (mode === 'hatch' && polys.length) {
        const lines = G.hatch(polys.map((pl) => G.path(pl, { closed: true })), { spacing: Math.max(0.01, hatch), angle: 45, cross: false, zigzag: true });
        strokes = strokes.concat(lines.map((l) => ({ pts: l.pts, closed: false })));
      }
    }
    return { adv: raw.adv * k, strokes, stroke: mode === 'skeleton' };
  };

  /** returns { adv, strokes:[{pts,closed}] } in cap-height units, or null.
   *  mode: 'outline' | 'hatch' | 'skeleton' (only matters for outline fonts); hatch: step in cap units */
  F.glyph = (font, ch, mode = 'outline', hatch = 0.08, variant = 0) => {
    if (!font || font.id === F.BUILTIN) return builtinGlyph(ch);
    const key = mode + '|' + (mode === 'hatch' ? hatch.toFixed(3) : '') + '|' + ch + (variant ? '|' + variant : '');
    const cache = cacheOf(font);
    if (cache.has(key)) return cache.get(key);
    const res = normalise(font, font.raw(ch, variant), mode, hatch); // handwriting samples can keep variants
    cache.set(key, res);
    return res;
  };
  /** A glyph selected and positioned by HarfBuzz, including ligatures without a Unicode codepoint. */
  F.glyphId = (font, gid, mode = 'outline', hatch = 0.08) => {
    if (!font || font.id === F.BUILTIN || !font.rawGid || !(gid > 0)) return null;
    const key = mode + '|' + (mode === 'hatch' ? hatch.toFixed(3) : '') + '|#' + gid;
    const cache = cacheOf(font);
    if (cache.has(key)) return cache.get(key);
    const res = normalise(font, font.rawGid(gid), mode, hatch);
    cache.set(key, res);
    return res;
  };
  F.hasGlyph = (font, ch) => (!font || font.id === F.BUILTIN ? !!builtinGlyph(ch) : font.has(ch));
  F._parseSfnt = parseSfnt; F._parseHershey = parseHershey; F._parseSvgFont = parseSvgFont; F._pathD = pathD;
})();
