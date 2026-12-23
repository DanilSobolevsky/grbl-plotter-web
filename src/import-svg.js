/* SVG importer with its own small XML parser (works in browser and Node). */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const G = GP.geom;

  /* ---------------- minimal XML parser ---------------- */
  const decode = (s) =>
    s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (m, e) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e.toLowerCase()];
    });
  GP.xml = {
    parse(src) {
      const root = { name: '#root', attrs: {}, children: [], text: '' };
      const stack = [root];
      let i = 0;
      const n = src.length;
      while (i < n) {
        const lt = src.indexOf('<', i);
        if (lt < 0) { stack[stack.length - 1].text += decode(src.slice(i)); break; }
        if (lt > i) stack[stack.length - 1].text += decode(src.slice(i, lt));
        if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt + 4); i = e < 0 ? n : e + 3; continue; }
        if (src.startsWith('<![CDATA[', lt)) {
          const e = src.indexOf(']]>', lt);
          stack[stack.length - 1].text += src.slice(lt + 9, e < 0 ? n : e);
          i = e < 0 ? n : e + 3; continue;
        }
        if (src.startsWith('<?', lt)) { const e = src.indexOf('?>', lt); i = e < 0 ? n : e + 2; continue; }
        if (src.startsWith('<!', lt)) { // DOCTYPE, maybe with [ ... ]
          let depth = 0, j = lt + 2;
          for (; j < n; j++) { if (src[j] === '[') depth++; else if (src[j] === ']') depth--; else if (src[j] === '>' && depth <= 0) break; }
          i = j + 1; continue;
        }
        if (src[lt + 1] === '/') {
          const e = src.indexOf('>', lt);
          if (stack.length > 1) stack.pop();
          i = e < 0 ? n : e + 1; continue;
        }
        // start tag: find end honouring quotes
        let j = lt + 1, q = null;
        for (; j < n; j++) {
          const c = src[j];
          if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '>') break;
        }
        let inner = src.slice(lt + 1, j);
        const selfClose = inner.endsWith('/');
        if (selfClose) inner = inner.slice(0, -1);
        const m = /^([^\s/>]+)/.exec(inner);
        const node = { name: m ? m[1].replace(/^.*:/, '') : '?', attrs: {}, children: [], text: '' };
        const re = /([^\s=/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
        let a;
        while ((a = re.exec(inner))) node.attrs[a[1].replace(/^xlink:/, '')] = decode(a[2] !== undefined ? a[2] : a[3]);
        stack[stack.length - 1].children.push(node);
        if (!selfClose) stack.push(node);
        i = j + 1;
      }
      return root.children.find((c) => c.name === 'svg') || root.children[0] || null;
    },
  };

  /* ---------------- helpers ---------------- */
  const UNIT = { px: 1, pt: 96 / 72, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, '': 1 };
  const len = (v, def = 0, ref = 0) => {
    if (v === undefined || v === null) return def;
    const m = /^\s*([-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?)\s*([a-z%]*)/i.exec(String(v));
    if (!m) return def;
    if (m[2] === '%') return (parseFloat(m[1]) / 100) * ref;
    return parseFloat(m[1]) * (UNIT[m[2].toLowerCase()] ?? 1);
  };
  const parseStyle = (s) => {
    const o = {};
    if (!s) return o;
    for (const part of s.split(';')) {
      const k = part.indexOf(':');
      if (k > 0) o[part.slice(0, k).trim().toLowerCase()] = part.slice(k + 1).trim();
    }
    return o;
  };
  const parseTransform = (s) => {
    let m = G.I();
    if (!s) return m;
    const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
    let t;
    while ((t = re.exec(s))) {
      const a = t[2].split(/[\s,]+/).filter(Boolean).map(Number);
      let n = G.I();
      switch (t[1]) {
        case 'matrix': if (a.length === 6) n = a; break;
        case 'translate': n = [1, 0, 0, 1, a[0] || 0, a[1] || 0]; break;
        case 'scale': n = [a[0], 0, 0, a.length > 1 ? a[1] : a[0], 0, 0]; break;
        case 'rotate': {
          const r = ((a[0] || 0) * Math.PI) / 180, c = Math.cos(r), s2 = Math.sin(r), cx = a[1] || 0, cy = a[2] || 0;
          n = [c, s2, -s2, c, cx - c * cx + s2 * cy, cy - s2 * cx - c * cy];
          break;
        }
        case 'skewX': n = [1, 0, Math.tan(((a[0] || 0) * Math.PI) / 180), 1, 0, 0]; break;
        case 'skewY': n = [1, Math.tan(((a[0] || 0) * Math.PI) / 180), 0, 1, 0, 0]; break;
      }
      m = G.mul(m, n);
    }
    return m;
  };

  /* ---------------- path data ---------------- */
  GP.svgPathData = (d, tol = 0.05) => {
    const subs = [];
    let cur = null, x = 0, y = 0, sx = 0, sy = 0, lc = null, lq = null, cmd = '', i = 0;
    const s = d || '';
    const skip = () => { while (i < s.length && /[\s,]/.test(s[i])) i++; };
    const numRe = /[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/y;
    const num = () => {
      skip(); numRe.lastIndex = i;
      const m = numRe.exec(s);
      if (!m) throw new Error('bad path data near ' + i);
      i = numRe.lastIndex; return parseFloat(m[0]);
    };
    const flag = () => { skip(); return s[i++] === '1' ? 1 : 0; };
    const more = () => { skip(); return i < s.length && /[-+.\d]/.test(s[i]); };
    const start = (px, py) => { cur = { pts: [[px, py]], closed: false }; subs.push(cur); };
    const lineTo = (px, py) => { if (!cur) start(x, y); cur.pts.push([px, py]); x = px; y = py; };
    try {
      skip();
      while (i < s.length) {
        if (/[A-Za-z]/.test(s[i])) cmd = s[i++];
        else if (!cmd) break;
        const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
        if (C === 'Z') {
          if (cur) { cur.closed = true; x = sx; y = sy; cur = null; }
          lc = lq = null; skip(); continue;
        }
        do {
          const ox = rel ? x : 0, oy = rel ? y : 0;
          switch (C) {
            case 'M': { const nx = num() + ox, ny = num() + oy; x = sx = nx; y = sy = ny; start(x, y); cmd = rel ? 'l' : 'L'; lc = lq = null; break; }
            case 'L': { lineTo(num() + ox, num() + oy); lc = lq = null; break; }
            case 'H': { lineTo(num() + ox, y); lc = lq = null; break; }
            case 'V': { lineTo(x, num() + oy); lc = lq = null; break; }
            case 'C': {
              const x1 = num() + ox, y1 = num() + oy, x2 = num() + ox, y2 = num() + oy, nx = num() + ox, ny = num() + oy;
              if (!cur) start(x, y);
              cur.pts.push(...G.cubic([x, y], [x1, y1], [x2, y2], [nx, ny], tol));
              lc = [x2, y2]; lq = null; x = nx; y = ny; break;
            }
            case 'S': {
              const x2 = num() + ox, y2 = num() + oy, nx = num() + ox, ny = num() + oy;
              const x1 = lc ? 2 * x - lc[0] : x, y1 = lc ? 2 * y - lc[1] : y;
              if (!cur) start(x, y);
              cur.pts.push(...G.cubic([x, y], [x1, y1], [x2, y2], [nx, ny], tol));
              lc = [x2, y2]; lq = null; x = nx; y = ny; break;
            }
            case 'Q': {
              const x1 = num() + ox, y1 = num() + oy, nx = num() + ox, ny = num() + oy;
              if (!cur) start(x, y);
              cur.pts.push(...G.quad([x, y], [x1, y1], [nx, ny], tol));
              lq = [x1, y1]; lc = null; x = nx; y = ny; break;
            }
            case 'T': {
              const nx = num() + ox, ny = num() + oy;
              const x1 = lq ? 2 * x - lq[0] : x, y1 = lq ? 2 * y - lq[1] : y;
              if (!cur) start(x, y);
              cur.pts.push(...G.quad([x, y], [x1, y1], [nx, ny], tol));
              lq = [x1, y1]; lc = null; x = nx; y = ny; break;
            }
            case 'A': {
              const rx = num(), ry = num(), rot = num(), fa = flag(), fs = flag(), nx = num() + ox, ny = num() + oy;
              if (!cur) start(x, y);
              for (const q of G.svgArc(x, y, rx, ry, rot, fa, fs, nx, ny, tol)) cur.pts.push(q); // без spread – защита от переполнения стека на огромных дугах
              x = nx; y = ny; lc = lq = null; break;
            }
            default: throw new Error('unknown path command ' + cmd);
          }
        } while (more());
      }
    } catch (e) {
      GP.svgPathData.lastError = e.message;
    }
    return subs;
  };

  /* ---------------- CSS (very small subset) ---------------- */
  const parseCSS = (text) => {
    const rules = [];
    text = text.replace(/\/\*[\s\S]*?\*\//g, '');
    const re = /([^{}]+)\{([^}]*)\}/g;
    let m;
    while ((m = re.exec(text))) {
      const decl = parseStyle(m[2]);
      for (const sel of m[1].split(',')) rules.push({ sel: sel.trim(), decl });
    }
    return rules;
  };
  const matchSel = (sel, node) => {
    if (sel === '*') return 1;
    const m = /^([a-z0-9]*)(?:\.([\w-]+))?(?:#([\w-]+))?$/i.exec(sel);
    if (!m) return 0;
    if (m[1] && m[1] !== node.name) return 0;
    if (m[2] && !(node.attrs.class || '').split(/\s+/).includes(m[2])) return 0;
    if (m[3] && node.attrs.id !== m[3]) return 0;
    return 1 + (m[1] ? 1 : 0) + (m[2] ? 10 : 0) + (m[3] ? 100 : 0);
  };

  /* ---------------- main importer ---------------- */
  /** @returns {{paths, warnings, width, height}}  paths in mm, Y up */
  /* Приближение ширины глифа обычного браузерного sans (Arial/Helvetica), в долях em –
   * нужно, чтобы сжимать перьевой текст до ширины, на которую свёрстана диаграмма. */
  const REF_ADV = (() => {
    const m = {};
    const put = (s, v) => { for (const ch of s) m[ch] = v; };
    put('iljI.,:;\'"`!|()[]{}', 0.30);
    put('ft/', 0.33); put('r-', 0.36); put('s', 0.40); put('z', 0.44);
    put('c', 0.46); put('0123456789', 0.556);
    return m;
  })();
  const svgRefAdv = (ch) => {
    const t = REF_ADV[ch];
    if (t) return t;
    const c = ch.codePointAt(0);
    if (c >= 0x410 && c <= 0x44F) { // А..я
      if ('мМ'.includes(ch)) return 0.78;
      if ('шШщЩ'.includes(ch)) return 0.74;
      if ('юЮ'.includes(ch)) return 0.72;
      if ('жЖ'.includes(ch)) return 0.68;
      if ('нНиИйЙпПыЫ'.includes(ch)) return 0.56;
      if ('зЗсСтТ'.includes(ch)) return 0.46;
      return ch === ch.toUpperCase() ? 0.64 : 0.50;
    }
    if (c >= 0x400 && c <= 0x40F) return 0.64; // Ё..П
    if (ch === ch.toUpperCase() && /[A-ZА-Я]/.test(ch)) return 0.66;
    return 0.50;
  };

  /* ---------------- фигуры с текстом (общее для авто-роста и ручного) ---------------- */
  // точка внутри замкнутого контура (even-odd)
  const inPoly = (x, y, pts) => {
    let n = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) n++;
    }
    return (n & 1) === 1;
  };
  // замкнутые контуры с приписанными текстовыми блоками: { p, b, blocks, tb, texts }
  // (контейнеры – рамки системы и контуры с другими контурами внутри – не считаются фигурами)
  const collectTextFigs = (paths) => {
    const textFigs = [];
    const bbAll = G.bbox(paths);
    if (!bbAll) return textFigs;
    const maxDim = Math.max(bbAll.w, bbAll.h);
    const figs = [];
    for (const p of paths) {
      if (!p.closed || !p.pts || p.pts.length < 3 || p.layer === 'marker' || p.layer === 'text') continue;
      const b = G.bbox([p]);
      if (b) figs.push({ p, b, blocks: [] });
    }
    const containers = new Set();
    for (const f of figs) if (Math.max(f.b.w, f.b.h) > 0.85 * maxDim) containers.add(f.p);
    for (const f of figs) {
      if (containers.has(f.p)) continue;
      const cfx = (f.b.x0 + f.b.x1) / 2, cfy = (f.b.y0 + f.b.y1) / 2;
      for (const g of figs) {
        if (g === f || containers.has(g.p)) continue;
        if (g.b.x0 < f.b.x0 - 0.5 || g.b.x1 > f.b.x1 + 0.5 || g.b.y0 < f.b.y0 - 0.5 || g.b.y1 > f.b.y1 + 0.5) continue;
        const cgx = (g.b.x0 + g.b.x1) / 2, cgy = (g.b.y0 + g.b.y1) / 2;
        if (inPoly(cgx, cgy, f.p.pts) || inPoly(cfx, cfy, g.p.pts)) { containers.add(f.p); break; }
      }
    }
    const figList = figs.filter((f) => !containers.has(f.p));
    if (!figList.length) return textFigs;
    // текст приписывается фигуре целыми блоками (<text>-элементами) по центру блока
    const blocks = new Map();
    for (const tp of paths) {
      if (tp.layer !== 'text' || !tp.pts || tp.tb === undefined) continue;
      let a = blocks.get(tp.tb);
      if (!a) blocks.set(tp.tb, (a = []));
      a.push(tp);
    }
    for (const bp of blocks.values()) {
      const bb = G.bbox(bp);
      if (!bb) continue;
      const cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
      let best = null, ba = Infinity;
      for (const f of figList) {
        if (cx < f.b.x0 || cx > f.b.x1 || cy < f.b.y0 || cy > f.b.y1) continue;
        if (!inPoly(cx, cy, f.p.pts)) continue;
        const area = f.b.w * f.b.h;
        if (area < ba) { ba = area; best = f; }
      }
      if (best) best.blocks.push({ paths: bp, bb });
    }
    for (const f of figList) {
      if (!f.blocks.length) continue;
      f.tb = G.bbox(f.blocks.flatMap((bl) => bl.paths));
      f.texts = f.blocks.flatMap((bl) => bl.paths);
      textFigs.push(f);
    }
    return textFigs;
  };
  // ручное растягивание фигур под текст В ШИРИНУ по точкам (кнопка у фигуры в редакторе).
  // Точка внутри фигуры = растянуть её о центра, пока её текст не влезет (с полями), текст перецентрируется.
  // Пути не портит: координаты перезаписываются новыми массивами. Возвращает число растянутых фигур.
  const growTextAt = (paths, pts) => {
    if (!pts || !pts.length) return 0;
    const tfs = collectTextFigs(paths);
    let n = 0;
    for (const pt of pts) {
      let best = null, ba = Infinity;
      for (const f of tfs) {
        if (pt.x < f.b.x0 - 0.5 || pt.x > f.b.x1 + 0.5 || pt.y < f.b.y0 - 0.5 || pt.y > f.b.y1 + 0.5) continue;
        if (!inPoly(pt.x, pt.y, f.p.pts)) continue;
        const area = f.b.w * f.b.h;
        if (area < ba) { ba = area; best = f; }
      }
      if (!best) continue;
      const padX = Math.max(1.0, 0.5 * best.tb.h);
      const need = best.tb.w + 2 * padX;
      if (!(need > best.b.w + 0.05)) continue; // текст уже влезает – фигуру не трогаем
      const cx = (best.b.x0 + best.b.x1) / 2;
      const kx = need / best.b.w;
      best.p.pts = best.p.pts.map((q) => [cx + (q[0] - cx) * kx, q[1]]);
      best.b = G.bbox([best.p]);
      const dx = (best.b.x0 + best.b.x1) / 2 - (best.tb.x0 + best.tb.x1) / 2;
      for (const tp of best.texts) tp.pts = tp.pts.map((q) => [q[0] + dx, q[1]]);
      best.tb = G.bbox(best.texts);
      n++;
    }
    return n;
  };
  // точки растягивания из атрибута <svg grow="x,y;x,y"> (мм, в системе координат импортированного рисунка)
  const growPtsOf = (svgText) => {
    const m = /<svg[^>]*?\bgrow\s*=\s*["']([^"']+)["']?/i.exec(svgText || '');
    if (!m) return [];
    return m[1].split(';').map((s) => { const v = s.split(/[,\s]+/).filter(Boolean).map(Number); return v.length === 2 && v.every(isFinite) ? { x: v[0], y: v[1] } : null; }).filter(Boolean);
  };
  GP.growTextAt = growTextAt;
  GP.growPtsOf = growPtsOf;

  GP.importSVG = (text, opts = {}) => {
    const tol = opts.tol || 0.05;
    const warnings = [];
    const root = GP.xml.parse(text);
    if (!root || root.name !== 'svg') throw new Error('Not an SVG file');
    // collect CSS & ids
    const rules = [], ids = new Map();
    (function walk(n) {
      if (n.attrs.id) ids.set(n.attrs.id, n);
      if (n.name === 'style') rules.push(...parseCSS(n.text));
      n.children.forEach(walk);
    })(root);
    rules.forEach((r, k) => (r.order = k));

    // initial matrix: viewBox → mm, flip Y
    const vb = (root.attrs.viewBox || '').split(/[\s,]+/).map(Number);
    let sx = 25.4 / 96, sy = 25.4 / 96, vx = 0, vy = 0, vh = 0;
    const wpx = len(root.attrs.width, 0), hpx = len(root.attrs.height, 0);
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
      vx = vb[0]; vy = vb[1]; vh = vb[3];
      if (wpx && hpx && !/%/.test(root.attrs.width + root.attrs.height)) {
        sx = ((wpx * 25.4) / 96) / vb[2]; sy = ((hpx * 25.4) / 96) / vb[3];
        const s = Math.min(sx, sy); sx = sy = s;
      } else if (wpx && !/%/.test(root.attrs.width)) sx = sy = ((wpx * 25.4) / 96) / vb[2];
      else if (hpx && !/%/.test(root.attrs.height)) sx = sy = ((hpx * 25.4) / 96) / vb[3];
    }
    const base = [sx, 0, 0, -sy, -vx * sx, (vy + vh) * sy];
    if (!vh) base[5] = hpx ? (hpx * 25.4) / 96 : 0;

    const out = [];
    const ellAlign = []; // овалы/кружки для выравнивания краёв по общему центру
    const markerLinks = []; // наконечники: {paths, at} — пути стрелки и точка привязки (конец линии, мм)
    let tbSeq = 0; // номер текстового блока (<text>-элемента) для цельного приписывания фигуре
    const scOf = (m) => Math.hypot(m[0], m[1]) || 1; // масштаб: единиц SVG на мм
    const SKIP = new Set(['defs', 'clipPath', 'mask', 'symbol', 'pattern', 'marker', 'metadata', 'title', 'desc', 'style', 'script', 'linearGradient', 'radialGradient', 'filter', 'image', 'foreignObject']);

    const styleOf = (node, inh) => {
      const p = {};
      for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'display', 'visibility', 'fill-rule']) if (node.attrs[k] !== undefined) p[k] = node.attrs[k];
      const hits = [];
      for (const r of rules) { const sc = matchSel(r.sel, node); if (sc) hits.push([sc, r.order, r.decl]); }
      hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (const h of hits) Object.assign(p, h[2]);
      Object.assign(p, parseStyle(node.attrs.style));
      const res = { ...inh };
      for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'fill-rule']) if (p[k] !== undefined && p[k] !== 'inherit') res[k] = p[k];
      res.display = p.display === 'none' ? 'none' : 'inline';
      res.visibility = p.visibility || inh.visibility;
      return res;
    };

    // разрезка ломаной по штриховому шаблону (мм) → массив ломаных (штрихи без пропусков)
    const dashCut = (pts, pat) => {
      const res = [];
      let pi = 0, left = pat[0], cur = null;
      const flush = () => { if (cur && cur.length > 1) res.push(cur); cur = null; };
      for (let i = 0; i < pts.length - 1; i++) {
        let ax = pts[i][0], ay = pts[i][1];
        const bx = pts[i + 1][0], by = pts[i + 1][1];
        let d = Math.hypot(bx - ax, by - ay);
        if (d < 1e-12) continue;
        while (d > 1e-9) {
          const take = Math.min(d, left);
          const nx = ax + ((bx - ax) * take) / d, ny = ay + ((by - ay) * take) / d;
          if (pi % 2 === 0) { if (!cur) cur = [[ax, ay]]; cur.push([nx, ny]); } else flush();
          ax = nx; ay = ny; d -= take; left -= take;
          if (left <= 1e-9) { pi = (pi + 1) % pat.length; left = pat[pi]; }
        }
      }
      flush();
      // крошечный хвостовой штрих (остаток шаблона) сливаем с предыдущим – перо не царапает точки
      if (res.length > 1) {
        const last = res[res.length - 1];
        let l = 0;
        for (let i = 1; i < last.length; i++) l += Math.hypot(last[i][0] - last[i - 1][0], last[i][1] - last[i - 1][1]);
        if (l < 0.5) {
          res[res.length - 2].push(last[last.length - 1]);
          res.pop();
        }
      }
      return res;
    };

    const emit = (subs, M, st, node) => {
      const k = Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2]));
      const stroke = G.parseColor(st.stroke);
      const fill = st.fill === undefined ? '#000000' : G.parseColor(st.fill);
      if (!stroke && !fill) return;
      const sw = len(st['stroke-width'], 1) * k;
      // пунктир: перу нужны заметные штрихи – мелкий шаблон равномерно растягиваем
      let dash = null;
      if (st['stroke-dasharray'] && st['stroke-dasharray'] !== 'none' && stroke) {
        const raw = String(st['stroke-dasharray']).split(/[\s,]+/).filter(Boolean).map((v) => len(v, 0) * k).filter((v) => v > 1e-9);
        if (raw.length) {
          const pat = raw.length % 2 ? raw.concat(raw) : raw.slice();
          const dMin = Math.min(...pat.filter((_, i) => i % 2 === 0));
          const gMin = Math.min(...pat.filter((_, i) => i % 2 === 1));
          const f = Math.max(1, (+opts.minDash || 1.2) / dMin, (+opts.minGap || 0.9) / gMin);
          dash = pat.map((v) => v * f);
        }
      }
      for (const s of subs) {
        if (s.pts.length < 2 && !(s.pts.length === 1 && false)) continue;
        const mm = s.pts.map((q) => G.apply(M, q[0], q[1]));
        if (dash && !s.closed) {
          for (const seg of dashCut(mm, dash)) {
            out.push(G.path(seg, {
              closed: false, color: stroke, stroke, fill: null, width: sw,
              layer: node.attrs.id || node.name,
            }));
          }
          continue;
        }
        out.push(G.path(mm, {
          closed: s.closed, color: stroke || fill, stroke, fill, width: stroke ? sw : 0,
          layer: node.attrs.id || node.name, fillRule: st['fill-rule'] === 'evenodd' ? 'evenodd' : 'nonzero',
        }));
      }
    };

    /* ---------------- markers (стрелки) ---------------- */
    const markerRef = (v) => { const m = /^url\(\s*['"]?#([^)'"]+)['"]?\s*\)/.exec(v || ''); return m ? m[1] : null; };
    const markerSubs = (mk) => {
      const subs = [];
      const walkM = (n, M) => {
        if (n.attrs.display === 'none') return;
        const m2 = G.mul(M, parseTransform(n.attrs.transform));
        if (n.name === 'path') { for (const s of GP.svgPathData(n.attrs.d, tol)) subs.push({ pts: s.pts, closed: s.closed, m: m2, node: n }); return; }
        if (n.name === 'polygon' || n.name === 'polyline') {
          const v = (n.attrs.points || '').split(/[\s,]+/).filter(Boolean).map(Number), pts = [];
          for (let i = 0; i + 1 < v.length; i += 2) pts.push([v[i], v[i + 1]]);
          subs.push({ pts, closed: n.name === 'polygon', m: m2, node: n });
          return;
        }
        if (n.name === 'rect') {
          const x = len(n.attrs.x), y = len(n.attrs.y), w = len(n.attrs.width), h = len(n.attrs.height);
          if (w > 0 && h > 0) subs.push({ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true, m: m2, node: n });
          return;
        }
        if (n.name === 'circle' || n.name === 'ellipse') {
          const cx = len(n.attrs.cx), cy = len(n.attrs.cy);
          const rx = n.name === 'circle' ? len(n.attrs.r) : len(n.attrs.rx), ry = n.name === 'circle' ? rx : len(n.attrs.ry);
          if (rx > 0 && ry > 0) subs.push({ pts: G.arc(cx, cy, rx, ry, 0, 2 * Math.PI, 0, tol).concat([[cx + rx, cy]]), closed: true, m: m2, node: n });
          return;
        }
        for (const c of n.children) walkM(c, m2);
      };
      walkM(mk, G.I());
      return subs;
    };
    const drawMarker = (id, a, b, st, here, node) => {
      const mk = ids.get(id);
      if (!mk) return;
      const sw = parseFloat(st['stroke-width']) || 1;
      const s = mk.attrs.markerUnits === 'userSpaceOnUse' ? 1 : sw; // масштаб: в долях ширины линии
      const refX = len(mk.attrs.refX, 0), refY = len(mk.attrs.refY, 0);
      const orient = mk.attrs.orient;
      const ang = orient === undefined || orient === 'auto' ? Math.atan2(b[1] - a[1], b[0] - a[0]) : ((parseFloat(orient) || 0) * Math.PI) / 180;
      const cs = Math.cos(ang), sn = Math.sin(ang);
      const elStroke = G.parseColor(st.stroke) || '#000000';
      const before = out.length;
      for (const sub of markerSubs(mk)) {
        const childSt = styleOf(sub.node, { fill: st.stroke }); // по умолчанию наконечник – цветом линии
        let col;
        if (childSt.fill === 'context-stroke') col = elStroke;
        else if (childSt.fill === 'context-fill') col = G.parseColor(st.fill) || elStroke;
        else col = G.parseColor(childSt.fill) || elStroke;
        const pts = sub.pts.map((q0) => {
          const q = G.apply(sub.m, q0[0], q0[1]);
          const lx = q[0] - refX, ly = q[1] - refY;
          return G.apply(here, b[0] + s * (cs * lx - sn * ly), b[1] + s * (sn * lx + cs * ly));
        });
        out.push(G.path(pts, { closed: sub.closed, color: col, layer: node.attrs.id || 'marker' }));
      }
      if (out.length > before) markerLinks.push({ paths: out.slice(before), at: G.apply(here, b[0], b[1]) });
    };
    const emitMarkers = (subs, node, st, here) => {
      const eId = markerRef(node.attrs['marker-end']), sId = markerRef(node.attrs['marker-start']);
      if (!eId && !sId) return;
      for (const sub of subs) {
        const pts = sub.pts;
        if (!pts || pts.length < 2) continue;
        if (sId) drawMarker(sId, pts[1], pts[0], st, here, node);
        if (eId) drawMarker(eId, pts[pts.length - 2], pts[pts.length - 1], st, here, node);
      }
    };

    const visit = (node, M, inh, depth) => {
      if (depth > 40 || SKIP.has(node.name)) return;
      const st = styleOf(node, inh);
      if (st.display === 'none') return;
      const here = G.mul(M, parseTransform(node.attrs.transform));
      const k = Math.sqrt(Math.abs(here[0] * here[3] - here[1] * here[2])) || 1;
      const lt = tol / k;
      const a = node.attrs;
      const num = (v, d = 0) => len(v, d);
      switch (node.name) {
        case 'svg': case 'g': case 'a': case 'switch':
          for (const c of node.children) visit(c, here, st, depth + 1);
          return;
        case 'use': {
          const ref = ids.get((a.href || '').replace(/^#/, ''));
          if (ref) {
            const m2 = G.mul(here, [1, 0, 0, 1, num(a.x), num(a.y)]);
            if (ref.name === 'symbol' || ref.name === 'svg') for (const c of ref.children) visit(c, m2, st, depth + 1);
            else visit(ref, m2, st, depth + 1);
          }
          return;
        }
        case 'path': { const subs2 = GP.svgPathData(a.d, lt); emit(subs2, here, st, node); emitMarkers(subs2, node, st, here); return; }
        case 'line': { const subs2 = [{ pts: [[num(a.x1), num(a.y1)], [num(a.x2), num(a.y2)]], closed: false }]; emit(subs2, here, { ...st, fill: 'none' }, node); emitMarkers(subs2, node, st, here); return; }
        case 'polyline': case 'polygon': {
          const v = (a.points || '').split(/[\s,]+/).filter(Boolean).map(Number);
          const pts = [];
          for (let i = 0; i + 1 < v.length; i += 2) pts.push([v[i], v[i + 1]]);
          const subs2 = [{ pts, closed: node.name === 'polygon' }];
          emit(subs2, here, node.name === 'polyline' ? st : st, node);
          emitMarkers(subs2, node, st, here);
          return;
        }
        case 'rect': {
          const x = num(a.x), y = num(a.y), w = num(a.width), h = num(a.height);
          let rx = a.rx !== undefined ? num(a.rx) : a.ry !== undefined ? num(a.ry) : 0;
          let ry = a.ry !== undefined ? num(a.ry) : rx;
          rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
          if (!(w > 0 && h > 0)) return;
          let pts;
          if (rx > 0 && ry > 0) {
            pts = [[x + rx, y]];
            pts.push([x + w - rx, y], ...G.arc(x + w - rx, y + ry, rx, ry, -Math.PI / 2, Math.PI / 2, 0, lt));
            pts.push([x + w, y + h - ry], ...G.arc(x + w - rx, y + h - ry, rx, ry, 0, Math.PI / 2, 0, lt));
            pts.push([x + rx, y + h], ...G.arc(x + rx, y + h - ry, rx, ry, Math.PI / 2, Math.PI / 2, 0, lt));
            pts.push([x, y + ry], ...G.arc(x + rx, y + ry, rx, ry, Math.PI, Math.PI / 2, 0, lt));
            pts.pop();
          } else pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
          emit([{ pts, closed: true }], here, st, node);
          return;
        }
        case 'circle': case 'ellipse': {
          const cx = num(a.cx), cy = num(a.cy);
          const rx = node.name === 'circle' ? num(a.r) : num(a.rx), ry = node.name === 'circle' ? rx : num(a.ry);
          if (!(rx > 0 && ry > 0)) return;
          const pts = [[cx + rx, cy], ...G.arc(cx, cy, rx, ry, 0, 2 * Math.PI, 0, lt)];
          pts.pop();
          const before = out.length;
          emit([{ pts, closed: true }], here, st, node);
          // запоминаем для выравнивания: овалы/кружки с общим центром по X должны иметь ровные края по вертикали
          if (out.length > before) {
            const c = G.apply(here, cx, cy);
            ellAlign.push({ p: out[out.length - 1], cx: c[0], cy: c[1], rx: rx * scOf(here), circle: node.name === 'circle' });
          }
          return;
        }
        case 'text': {
          // надпись → штрихи шрифта (пером), опорная строка – y, якорь – text-anchor.
          // Глифы берём из opts.glyph, если передан – иначе из встроенного однолинейного шрифта.
          const fs = parseFloat(a['font-size']) || 16;
          if (!(fs > 0)) return;
          // glyph8: { w, strokes } в единицах «высота заглавной = 8» (как GP.font.glyph), либо null
          const glyph8 = typeof opts.glyph === 'function'
            ? opts.glyph
            : (GP.font && GP.font.glyph ? (ch) => GP.font.glyph(ch) : null);
          if (!glyph8) return;
          const tx = num(a.x, 0), ty = num(a.y, 0);
          const anchor = a['text-anchor'] || 'start';
          // вертикальная привязка: dominant-baseline/alignment-baseline = middle|central –
          // строка центрируется по y (так draw.io экспортирует подписи внутри овалов/блоков);
          // по умолчанию y – базовая линия, и подпись оказывается заметно выше центра фигуры
          const db = String(a['dominant-baseline'] || a['alignment-baseline'] || '').toLowerCase();
          const vcenter = db === 'middle' || db === 'central';
          // отступы в em/ex/% (draw.io: dy="0.6em"); по умолчанию – юниты SVG
          const emVal = (v, base) => {
            if (v === undefined) return 0;
            const s = String(v).trim(), n = parseFloat(s);
            if (!isFinite(n)) return 0;
            if (/em$/i.test(s)) return n * base;
            if (/ex$/i.test(s)) return n * base * 0.5;
            if (/%$/.test(s)) return (n * base) / 100;
            return n;
          };
          const col = G.parseColor(st.fill) || G.parseColor(st.stroke) || '#000000';
          const items = [];
          if (node.text && node.text.trim()) items.push({ s: node.text, x: tx, y: ty + emVal(a.dy, fs), dy: 0 });
          for (const c of node.children) {
            if (c.name !== 'tspan') continue;
            items.push({
              s: c.text,
              x: c.attrs.x !== undefined ? parseFloat(c.attrs.x) || 0 : undefined,
              y: c.attrs.y !== undefined ? parseFloat(c.attrs.y) || 0 : undefined,
              dy: c.attrs.dy !== undefined ? emVal(c.attrs.dy, fs) : 0,
            });
          }
          // Высота букв: при заданном opts.normTextH (мм) приводим к высоте текста конспекта –
          // доминирующий кегль normFS (юниты SVG) даёт высоту ровно normTextH, остальные пропорционально.
          const sc0 = Math.hypot(M[0], M[1]) || 1; // мм на единицу SVG с учётом viewBox/трансформаций
          const kNorm = (opts.normTextH > 0 && opts.normFS > 0) ? opts.normTextH / (opts.normFS * sc0) : 1;
          // межстрочный интервал многострочной надписи: множитель расстояний между базовыми линиями
          // (перьевой шрифт выше sans, под который свёрстаны строки, – строки налезают друг на друга)
          const lineSp = opts.lineSp > 0 ? Math.max(0.5, Math.min(3, opts.lineSp)) : 1;
          // Плотная вёрстка: перьевой шрифт шире обычного sans, под которым свёрстана диаграмма.
          // Оцениваем «браузерную» ширину строки и сжимаем по X так, чтобы надпись заняла тот же объём –
          // тогда текст попадает в рамки/овалы, рассчитанные автором диаграммы.
          const layText = (str) => {
            const k = (fs / 8) * kNorm, TR0 = 0.35;
            const K = 8 * k; // высота букв (cap) в единицах рисунка – масштаб для стыков, как k в notes.js
            // межбуквенный интервал: notes.js передаёт свои настройки почерка (spCyr/spLat – мм
            // при высоте заглавных spNoteCap) – тогда интервалы в надписях ровно как в конспекте
            // (латиница и пунктуация – по spLat, пробел – 0.6·cap + интервал, как в тексте).
            // Без них – прежний фиксированный трекинг.
            const isLat = (ch) => /\p{Script=Latin}/u.test(ch);
            const isPu = (ch) => /\p{P}/u.test(ch);
            const hasNoteSp = opts.spCyr !== undefined && opts.spCyr !== null;
            const spNoteCap = hasNoteSp ? opts.spNoteCap || K : 0;
            const spU = (ch) => (hasNoteSp ? ((isLat(ch) || isPu(ch) ? opts.spLat : opts.spCyr) * 8) / spNoteCap : TR0); // в единицах «cap = 8»
            const SPACE = hasNoteSp ? 0.6 * 8 + spU(' ') : 2.1; // ширина пробела – как в тексте конспекта (0.6·cap + интервал)
            const gs = []; let Wp = 0, Wr = 0;
            for (const ch of str) {
              if (ch === ' ') { gs.push(null); Wp += SPACE; Wr += 0.26 * 8; continue; }
              const g = glyph8(ch);
              gs.push(g);
              // интервал конспекта в оценку ширины не входит: эталон sans его не имеет,
              // иначе рост Wp сжимал бы буквы (kx) сильнее, чем интервал добавлял
              Wp += g ? g.w + (hasNoteSp ? 0 : TR0) : 3.5 + (hasNoteSp ? 0 : TR0);
              Wr += svgRefAdv(ch) * 8;
            }
            const kx = Math.min(1, Math.max(0.22, ((Wr * 0.93) / Wp))); // сжатие под эталонную ширину (0.93 – запас; 0.22 – чтобы любой широкий шрифт влез)
            const tr = (ch) => spU(ch) * kx, paths = [], missing = [];
            /* соединения «выход → вход» между буквами внутри слова – та же геометрия, что в тексте конспекта
               (notes.js joinSimple/tryJoin). На пробеле и после знаков препинания – разрыв (prevLetter = null).
               Включается только для картинок конспекта: notes.js передаёт opts.joinInfo по своим настройкам. */
            const JI = opts.joinInfo;
            const jOn = !!(JI && JI.on);
            const isLetter = (ch) => /\p{L}/u.test(ch);
            const isLatin = isLat;
            const plen = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; };
            const xhG = glyph8('x') || glyph8('х');
            let xh = 0;
            if (xhG) for (const s of xhG.strokes) for (const q of s.pts) xh = Math.max(xh, q[1] / 8);
            if (!(xh > 0.2)) xh = 0.55;
            // точки/барьеры (точка ё/й, перечёркивание ш) в стыках не участвуют – только главные штрихи
            const mainStrokes = (list) => list.filter((s) => {
              if (s.dead || s.closed || s.pts.length < 2 || plen(s.pts) <= 0.35 * K) return false;
              let lo = Infinity, hi = -Infinity;
              for (const q of s.pts) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); }
              return !(lo > 0.85 * xh * K || hi < 0.04 * K);
            });
            const ends = (list) => { const e = []; for (const s of mainStrokes(list)) e.push({ s, last: true, p: s.pts[s.pts.length - 1] }, { s, last: false, p: s.pts[0] }); return e; };
            const dirAt = (pts, fromEnd) => { const n = pts.length, a = fromEnd ? pts[n - 1] : pts[0], b = fromEnd ? pts[Math.max(0, n - 4)] : pts[Math.min(n - 1, 3)]; const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
            const bridge = (a, b, A, B, d) => {
              const out = [];
              if (d > 0.04 * K) {
                const ta = dirAt(a, true), tb = dirAt(b, false).map((v) => -v), L = d * 0.42;
                const P1 = [A[0] + ta[0] * L, A[1] + ta[1] * L], P2 = [B[0] - tb[0] * L, B[1] - tb[1] * L];
                for (let i = 1; i < 7; i++) { const t = i / 7, u = 1 - t; out.push([u * u * u * A[0] + 3 * u * u * t * P1[0] + 3 * u * t * t * P2[0] + t * t * t * B[0], u * u * u * A[1] + 3 * u * u * t * P1[1] + 3 * u * t * t * P2[1] + t * t * t * B[1]]); }
              }
              return out;
            };
            const joinSimple = (P, C) => {
              const pm = mainStrokes(P), cm = mainStrokes(C);
              if ((!pm.length && !P.jEx) || (!cm.length && !C.jEn)) return null;
              let ex = pm.length ? { s: pm[pm.length - 1], i: pm[pm.length - 1].pts.length - 1 } : null;
              let en = cm.length ? { s: cm[0], i: 0 } : null;
              const nearest = (list, point) => {
                let best = null, bd = Infinity;
                for (const s of list) if (!s.dead && s.pts.length > 1) s.pts.forEach((p, i) => { const d = Math.hypot(p[0] - point[0], p[1] - point[1]); if (d < bd) { bd = d; best = { s, i }; } });
                return best;
              };
              if (P.jEx) ex = nearest(P, P.jEx);
              if (C.jEn) en = nearest(C, C.jEn);
              if (!ex || !en || ex.s === en.s) return null;
              const a = ex.s.closed
                ? ex.s.pts.concat([ex.s.pts[0]], ex.s.pts.slice(1, ex.i + 1))
                : ex.s.pts.concat(ex.s.pts.slice(ex.i, -1).reverse());
              const b = en.s.closed
                ? en.s.pts.slice(en.i).concat(en.s.pts.slice(0, en.i + 1))
                : en.s.pts.slice(0, en.i + 1).reverse().concat(en.s.pts.slice(1));
              ex.s.dead = true; en.s.dead = true;
              // Один прямой отрезок между выбранными узлами, без промежуточных точек кривой.
              return { pts: a.concat(b), closed: false };
            };
            // прописные правила соединения (овалы и т.п.) – для не-своего почерка, как в notes.js tryJoin
            const OVAL = new Set([...'аодсфaocdgq']);
            const tryJoin = (P, C, ch) => {
              const pe = ends(P), ce = ends(C); if (!pe.length || !ce.length) return null;
              const d2 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
              const ex = P.jEx ? pe.reduce((m, e) => (d2(e.p, P.jEx) < d2(m.p, P.jEx) ? e : m)) : pe.reduce((m, e) => (e.p[0] > m.p[0] ? e : m));
              let en, mForce = -1;
              if (C.jEn) {
                let best = null;
                for (const e of ce) { const pts = e.s.pts; for (let i = 0; i < pts.length; i++) { const d = d2(pts[i], C.jEn); if (best === null || d < best) { best = d; en = { s: e.s, last: e.last, p: pts[i] }; mForce = i; } } }
              } else en = ce.reduce((m, e) => (e.p[0] < m.p[0] ? e : m));
              if (ex.s === en.s) return null;
              const a = ex.last ? ex.s.pts : ex.s.pts.slice().reverse();
              let b = en.last ? en.s.pts.slice().reverse() : en.s.pts;
              const A = a[a.length - 1];
              let m = 0;
              const H = (q) => q[1] / (xh * K); // высота в x-высотах от базовой линии
              const reach = (fn) => { let L = 0; for (let i = 1; i < b.length; i++) { L += Math.hypot(b[i][0] - b[i - 1][0], b[i][1] - b[i - 1][1]); if (L > 1.3 * K) break; if (fn(i)) return i; } return 0; };
              if (mForce >= 0) m = en.last ? b.length - 1 - mForce : mForce;
              else {
                if (H(A) > 1.3) return null; // предыдущая буква заканчивается высоко – отрыв
                if (H(A) > 0.62) {
                  const oval = OVAL.has(ch.toLowerCase());
                  if (oval) { // в верх овала (его левая половина) – никогда через овал к stems справа
                    let cx = 0; for (const q of b) cx += q[0]; cx /= b.length;
                    const i = b[0][0] < cx && H(b[0]) > 0.7 ? 0 : reach((i) => H(b[i]) > 0.8 && b[i][0] < cx && (i + 1 >= b.length || b[i + 1][1] <= b[i][1]));
                    if (i === 0 && !(b[0][0] < cx && H(b[0]) > 0.7)) return null;
                    m = i;
                  } else {
                    const i = reach((i) => H(b[i]) > 0.8 && (i + 1 >= b.length || b[i + 1][1] <= b[i][1]));
                    if (i && b[i][0] > A[0] - 0.05 * K) m = i;
                  }
                } else if (OVAL.has(ch.toLowerCase())) {
                  const i = reach((i) => H(b[i]) < 0.62 && H(b[i - 1]) >= 0.62 && b[i][0] < b[0][0]);
                  if (i) m = i;
                  else { const t = reach((i) => H(b[i]) > 0.8 && H(b[i]) < 1.2 && (i + 1 >= b.length || b[i + 1][1] <= b[i][1])); if (t && b[t][1] > b[0][1] + 0.08 * K) m = t; }
                }
              }
              const B = b[m], d = Math.hypot(B[0] - A[0], B[1] - A[1]);
              const up = B[1] > A[1] + 0.1 * K;
              if (d > (up ? 1.0 : 0.6) * K || B[0] < A[0] - 0.2 * K) return null;
              if (m > 0) b = b.slice(0, m + 1).reverse().concat(b.slice(1));
              ex.s.dead = true; en.s.dead = true;
              return { pts: a.concat(bridge(a, b, A, B, d), b), closed: false };
            };
            let x = 0, prev = null, prevLat = false;
            for (let i = 0; i < str.length; i++) {
              const g = gs[i];
              if (g === null) { x += SPACE * k; prev = null; continue; }
              if (!g) { if (str[i].trim()) missing.push(str[i]); x += 3.5 * k; prev = null; continue; }
              const ch = str[i], lat = isLatin(ch);
              // буква: штрихи сразу в координатах строки (мм, y вверх от базовой линии, x со сжатием kx)
              const letter = [];
              for (const st of g.strokes) letter.push({ pts: st.pts.map((p) => [x + p[0] * k * kx, p[1] * k]), closed: st.closed });
              if (g.j && (g.j.ex || g.j.en)) { // ручные точки стыка из редактора почерка
                if (g.j.ex) letter.jEx = [x + g.j.ex[0] * k * kx, g.j.ex[1] * k];
                if (g.j.en) letter.jEn = [x + g.j.en[0] * k * kx, g.j.en[1] * k];
              }
              if (jOn && isLetter(ch) && (lat ? JI.lat : JI.cyr)) {
                if (prev) {
                  const j = joinSimple(prev, letter);
                  if (j) paths.push(G.path(j.pts, { closed: false }));
                }
                prev = letter; prevLat = lat;
              } else prev = null;
              for (const s of letter) paths.push(G.path(s.pts, { closed: s.closed }));
              x += (g.w * kx + tr(ch)) * k;
            }
            return { paths, missing, w: x };
          };
          let cx = tx, cy2 = ty, prevY = ty, firstLn = true;
          let prevBot = null; // низ предыдущей строки (SVG-координаты, y вниз): строки не должны налезать
          const GAP = 0.15 * fs * kNorm; // минимальный зазор между строками, доля высоты заглавных
          const tbId = ++tbSeq; // весь элемент <text> – один блок
          for (const it of items) {
            if (it.x !== undefined) cx = it.x;
            const ny = it.y !== undefined ? it.y : cy2 + it.dy;
            cy2 = firstLn ? ny : prevY + (ny - prevY) * lineSp; // растягиваем/сжимаем шаг строк
            prevY = cy2; firstLn = false;
            const str = (it.s || '').trim();
            if (!str) continue;
            const r = layText(str);
            const rl = G.bbox(r.paths);
            const xo = anchor === 'middle' ? -r.w / 2 : anchor === 'end' ? -r.w : 0;
            // middle/central: сдвигаем строку так, чтобы визуальный центр её глифов
            // встал точно на y (центр овала/блока) – по габариту самой строки,
            // а не половине кегля (строчные буквы ниже заглавных)
            let yb = cy2;
            if (vcenter) { if (rl) yb = cy2 + (rl.y0 + rl.y1) / 2; }
            // перьевой почерк выше sans, под который свёрстаны строки: если строковых
            // интервалов автора схемы не хватает, опускаем строку – буквы не налезают
            if (prevBot !== null && rl) {
              const minTop = prevBot + GAP, top = yb - rl.y1;
              if (top < minTop) { const d = minTop - top; yb += d; cy2 = yb; prevY = cy2; }
            }
            for (const p of r.paths) out.push(G.path(p.pts.map((q) => G.apply(here, cx + xo + q[0], yb - q[1])), { closed: p.closed, color: col, layer: node.attrs.id || 'text', tb: tbId }));
            if (rl) prevBot = yb - rl.y0;
            if (r.missing.length) warnings.push('Нет начертания букв: ' + r.missing.join(' '));
          }
          return;
        }
        case 'tspan': return; // tspans обрабатывает родительский text
        default:
          for (const c of node.children) visit(c, here, st, depth + 1);
      }
    };
    visit(root, base, { fill: undefined, stroke: undefined, 'stroke-width': '1' }, 0);
    if (GP.svgPathData.lastError) { warnings.push('Path data error: ' + GP.svgPathData.lastError); GP.svgPathData.lastError = null; }
    // фигуры (замкнутые контуры с текстом внутри, не контейнеры) –
    // заполняется блоком роста фигур, читается блоком обрезки линий
    const textFigs = collectTextFigs(out);
    { // ---- фигуры растут под текст (в фигурах – только текст) ----
      // Строка текста приписывается наименьшему контуру, внутри которого её центр.
      // Одиночная фигура растёт о центра; соприкасающиеся ячейки (таблицы) растут
      // как сетка: общие границы остаются общими, правая/нижняя кромка сдвигается.
      if (textFigs.length && !opts.keepGeom) {
        // keepGeom: фигуры остаются как в файле – контуры не перекраиваем и не двигаем
        // сетка: кластеризуем общие вертикальные и горизонтальные границы (0.8 мм)
        const cluster = (vals) => {
          const lines = [];
          for (const x of [...vals].sort((a, b) => a - b)) {
            const last = lines[lines.length - 1];
            if (last && Math.abs(x - last.x / last.n) < 0.8) { last.x += x; last.n++; }
            else lines.push({ x, n: 1 });
          }
          return lines.map((l) => l.x / l.n);
        };
        const vLines = cluster(textFigs.flatMap((f) => [f.b.x0, f.b.x1]));
        const hLines = cluster(textFigs.flatMap((f) => [f.b.y0, f.b.y1]));
        const nearest = (lines, v) => {
          let bi = 0, bd = Infinity;
          for (let i = 0; i < lines.length; i++) { const d = Math.abs(lines[i] - v); if (d < bd) { bd = d; bi = i; } }
          return bi; // свои границы всегда в кластере (расстояние 0)
        };
        for (const f of textFigs) {
          f.c0 = nearest(vLines, f.b.x0); f.c1 = nearest(vLines, f.b.x1);
          f.r0 = nearest(hLines, f.b.y0); f.r1 = nearest(hLines, f.b.y1);
        }
        // требуемые ширины колонок и высоты строк по одноячейковым фигурам
        const colNeed = new Array(vLines.length - 1).fill(0);
        const rowNeed = new Array(hLines.length - 1).fill(0);
        const padFor = (f) => ({ padX: Math.max(1.0, 0.5 * f.tb.h), padY: Math.max(0.7, 0.4 * f.tb.h) });
        for (const f of textFigs) {
          const { padX, padY } = padFor(f);
          if (f.c1 - f.c0 === 1) colNeed[f.c0] = Math.max(colNeed[f.c0], f.tb.w + 2 * padX);
          if (f.r1 - f.r0 === 1) rowNeed[f.r0] = Math.max(rowNeed[f.r0], f.tb.h + 2 * padY);
        }
        // многоячейковые (объединённые) ячейки: недостающее отдаём последней колонке/строке
        for (const f of textFigs) {
          const { padX, padY } = padFor(f);
          if (f.c1 - f.c0 > 1) {
            let sum = 0;
            for (let i = f.c0; i < f.c1; i++) sum += Math.max(vLines[i + 1] - vLines[i], colNeed[i]);
            if (sum < f.tb.w + 2 * padX) colNeed[f.c1 - 1] += f.tb.w + 2 * padX - sum;
          }
          if (f.r1 - f.r0 > 1) {
            let sum = 0;
            for (let i = f.r0; i < f.r1; i++) sum += Math.max(hLines[i + 1] - hLines[i], rowNeed[i]);
            if (sum < f.tb.h + 2 * padY) rowNeed[f.r1 - 1] += f.tb.h + 2 * padY - sum;
          }
        }
        // новые линии сетки: каждая колонка/строка не уже требуемого, сдвиг вправо/вниз
        const newV = [vLines[0]];
        for (let i = 0; i < vLines.length - 1; i++) newV.push(newV[i] + Math.max(vLines[i + 1] - vLines[i], colNeed[i]));
        const newH = [hLines[0]];
        for (let i = 0; i < hLines.length - 1; i++) newH.push(newH[i] + Math.max(hLines[i + 1] - hLines[i], rowNeed[i]));
        // перекраиваем контуры и перецентрируем тексты
        for (const f of textFigs) {
          const oldW = vLines[f.c1] - vLines[f.c0], oldH = hLines[f.r1] - hLines[f.r0];
          if (!(oldW > 0.01) || !(oldH > 0.01)) continue; // вырожденная ячейка – не трогаем
          const L0 = newV[f.c0], H0 = newH[f.r0];
          const kx = (newV[f.c1] - L0) / oldW, ky = (newH[f.r1] - H0) / oldH;
          const moved = Math.abs(kx - 1) >= 1e-4 || Math.abs(ky - 1) >= 1e-4 ||
            Math.abs(L0 - vLines[f.c0]) >= 0.03 || Math.abs(H0 - hLines[f.r0]) >= 0.03;
          if (!moved) continue;
          const oldCx = (f.b.x0 + f.b.x1) / 2, oldCy = (f.b.y0 + f.b.y1) / 2;
          f.p.pts = f.p.pts.map((q) => [L0 + (q[0] - vLines[f.c0]) * kx, H0 + (q[1] - hLines[f.r0]) * ky]);
          f.b = G.bbox([f.p]);
          const dx = (f.b.x0 + f.b.x1) / 2 - oldCx, dy = (f.b.y0 + f.b.y1) / 2 - oldCy;
          for (const tp of f.texts) tp.pts = tp.pts.map((q) => [q[0] + dx, q[1] + dy]);
        }
      } else if (textFigs.length && opts.keepGeom) {
        // keepGeom: контуры не трогаем, но надпись внутри фигуры ставим ровно в её центр –
        // в файлах без dominant-baseline y надписи – базовая линия и текст сидит высоко в овале/блоке
        for (const f of textFigs) {
          const bb = f.tb; // общий габарит текстовых блоков фигуры
          if (!bb || !(bb.w > 0) || !(bb.h > 0)) continue;
          const fcx = (f.b.x0 + f.b.x1) / 2, fcy = (f.b.y0 + f.b.y1) / 2;
          const dx = fcx - (bb.x0 + bb.x1) / 2, dy = fcy - (bb.y0 + bb.y1) / 2;
          if (Math.abs(dx) > 0.6 * f.b.w || Math.abs(dy) > 0.6 * f.b.h) continue; // подпись лишь зацепила фигуру – не ярлык
          for (const tp of f.texts) tp.pts = tp.pts.map((q) => [q[0] + dx, q[1] + dy]);
        }
      }
    }
    // стыковка концов открытых линий (стрелок) к фигурам: конец продлевается
    // вдоль направления линии до ближайшей точки замкнутого контура –
    // в экспорте draw.io ребра часто не доходят до рамок блоков
    // выравнивание: кружки/овалы с центром на одной вертикали получают общую ширину –
    // левые и правые краи встают на одни вертикальные линии (как в блок-схемах)
    if (ellAlign.length >= 2 && !opts.keepGeom) { // keepGeom: овалы не растягиваем до общей ширины
      const bbE = G.bbox(out);
      const cxTol = Math.max(0.75, (bbE ? bbE.w : 100) * 0.01); // мм
      const groups = new Map();
      for (const e of ellAlign) {
        const k = Math.round(e.cx / cxTol);
        const g = groups.get(k) || [];
        g.push(e); groups.set(k, g);
      }
      for (const g of groups.values()) {
        if (g.length < 2) continue;
        const rxMax = Math.max(...g.map((e) => e.rx));
        for (const e of g) {
          if (!(rxMax > e.rx)) continue;
          if (e.circle) { // круг остаётся кругом: растём по обеим осям
            const k = rxMax / e.rx;
            e.p.pts = e.p.pts.map((q) => [e.cx + (q[0] - e.cx) * k, e.cy + (q[1] - e.cy) * k]);
          } else {
            const k = rxMax / e.rx;
            e.p.pts = e.p.pts.map((q) => [e.cx + (q[0] - e.cx) * k, q[1]]);
          }
          e.rx = rxMax;
        }
      }
    }
    if (out.length < 20000) {
      const bb0 = G.bbox(out);
      if (bb0) {
        // конец открытой линии продлевается вдоль её направления до пересечения
        // с ближайшим замкнутым контуром (как луч до одной из «точек стыковки»
        // силуэта фигуры). Линии внутри фигуры или покидающие её не трогаются.
        const maxDim = Math.max(bb0.w, bb0.h);
        const maxT = Math.min(20, Math.max(4, Math.hypot(bb0.w, bb0.h) * 0.08)); // мм – предел «дотягивания»
        // мишени – только крупные замкнутые контуры (рамки блоков, овалы, системные рамки);
        // головка «человечка», стрелки, подписи – нет
        const closed = [];
        for (const p of out) {
          if (!p.closed || !p.pts || p.pts.length < 3 || p.layer === 'marker' || p.layer === 'text') continue;
          const b = G.bbox([p]);
          if (!b || Math.max(b.w, b.h) <= Math.max(3, maxDim * 0.06)) continue;
          closed.push({ p, b, container: Math.max(b.w, b.h) > 0.7 * maxDim }); // контейнер (рамка системы) не блокирует линии внутри себя
        }
        if (closed.length) {
          // точка внутри контура (even-odd)
          const inside = (x, y, c) => {
            let n = 0;
            const pts = c.p.pts;
            for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
              const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
              if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) n++;
            }
            return (n & 1) === 1;
          };
          // ближайшее пересечение луча q+t·d, 0<t<=maxT, с контурами
          const hit = (q, d) => {
            let bt = maxT, best = null;
            // рамка области, которую луч может достичь: дальше maxT точек быть не может
            const fx = q[0] + maxT * d[0], fy = q[1] + maxT * d[1];
            const rx0 = Math.min(q[0], fx), rx1 = Math.max(q[0], fx);
            const ry0 = Math.min(q[1], fy), ry1 = Math.max(q[1], fy);
            for (const c of closed) {
              const cb = c.b;
              if (cb.x1 < rx0 || cb.x0 > rx1 || cb.y1 < ry0 || cb.y0 > ry1) continue; // контур дальше предела луча
              if (!c.container && inside(q[0], q[1], c)) return null; // внутри фигуры – не тянем
              const inCont = c.container && inside(q[0], q[1], c);
              const pts = c.p.pts;
              for (let i = 0; i < pts.length; i++) {
                const a = pts[i], b = pts[(i + 1) % pts.length];
                const ex = b[0] - a[0], ey = b[1] - a[1];
                const det = ex * d[1] - d[0] * ey;
                if (Math.abs(det) < 1e-12) continue; // луч параллелен сегменту
                const t = (ex * (a[1] - q[1]) - ey * (a[0] - q[0])) / det;
                const u = (d[0] * (a[1] - q[1]) - d[1] * (a[0] - q[0])) / det;
                if (t <= 0.15 || t > bt || u < -1e-9 || u > 1 + 1e-9) continue;
                if (inCont) continue; // стена своего контейнера – не мишень
                bt = t; best = [q[0] + t * d[0], q[1] + t * d[1]];
              }
            }
            return best;
          };
          const dirAt = (pts, last) => {
            const i = last ? pts.length - 1 : 0, j = last ? pts.length - 2 : 1;
            const dx = pts[i][0] - pts[j][0], dy = pts[i][1] - pts[j][1];
            const L = Math.hypot(dx, dy) || 1;
            return [dx / L, dy / L];
          };
          // наконечники, привязанные к этому концу линии, едут вместе с ним
          const carryMarkers = (from, to) => {
            if (!markerLinks.length) return;
            const dx = to[0] - from[0], dy = to[1] - from[1];
            for (const mk of markerLinks) {
              if (Math.hypot(mk.at[0] - from[0], mk.at[1] - from[1]) > 0.75) continue;
              for (const mp of mk.paths) mp.pts = mp.pts.map((pt) => [pt[0] + dx, pt[1] + dy]);
              mk.at = [to[0], to[1]];
            }
          };
          for (const p of out) {
            if (p.closed || !p.pts || p.pts.length < 2 || p.layer === 'marker' || p.layer === 'text') continue;
            const q0 = p.pts[0], q1 = p.pts[p.pts.length - 1];
            const n1 = hit(q0, dirAt(p.pts, false)); if (n1) { p.pts[0] = n1; carryMarkers(q0, n1); }
            const n2 = hit(q1, dirAt(p.pts, true)); if (n2) { p.pts[p.pts.length - 1] = n2; carryMarkers(q1, n2); }
          }
        }
      }
    }
    // ---- линии других элементов не проходят черезнутрь фигур с текстом ----
    // Отрезки открытых линий внутри фигур обрезаются по контуру; наконечники,
    // оказавшиеся внутри, убираются вместе с обрезанным хвостом линии.
    if (out.length < 20000 && textFigs.length) {
      const bd = 0.08; // мм – точки у самой границы не считаем «внутри»
      const inAny = (x, y) => {
        for (const f of textFigs) {
          if (x < f.b.x0 - bd || x > f.b.x1 + bd || y < f.b.y0 - bd || y > f.b.y1 + bd) continue;
          if (!inPoly(x, y, f.p.pts)) continue;
          // уточняем: не лежит ли точка прямо на контуре
          let dm = bd;
          const pts = f.p.pts;
          for (let i = 0; i < pts.length && dm > 0; i++) {
            const a = pts[i], b2 = pts[(i + 1) % pts.length];
            const ex = b2[0] - a[0], ey = b2[1] - a[1], L2 = ex * ex + ey * ey || 1e-12;
            let t = ((x - a[0]) * ex + (y - a[1]) * ey) / L2;
            t = Math.max(0, Math.min(1, t));
            dm = Math.min(dm, Math.hypot(x - (a[0] + t * ex), y - (a[1] + t * ey)));
          }
          if (dm > 0) return true;
        }
        return false;
      };
      // все точки пересечения отрезка a–b с контурами фигур: параметры t вдоль отрезка
      const crossings = (a, b) => {
        const ts = [];
        const dx = b[0] - a[0], dy = b[1] - a[1];
        for (const f of textFigs) {
          const pts = f.p.pts;
          for (let i = 0; i < pts.length; i++) {
            const c = pts[i], d2 = pts[(i + 1) % pts.length];
            const ex = d2[0] - c[0], ey = d2[1] - c[1];
            const det = ex * dy - dx * ey;
            if (Math.abs(det) < 1e-12) continue;
            const t = (ex * (c[1] - a[1]) - ey * (c[0] - a[0])) / det;
            const u = (dx * (c[1] - a[1]) - dy * (c[0] - a[0])) / det;
            if (t > 1e-9 && t < 1 - 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) ts.push(t);
          }
        }
        return ts.sort((x, y) => x - y);
      };
      const remove = new Set();
      for (const p of out.slice()) {
        if (p.closed || !p.pts || p.pts.length < 2 || p.layer === 'marker' || p.layer === 'text') continue;
        const pts = p.pts;
        const runs = [];
        let cur = null;
        const addPt = (q) => {
          if (!cur) cur = [q];
          else if (Math.hypot(q[0] - cur[cur.length - 1][0], q[1] - cur[cur.length - 1][1]) > 0.02) cur.push(q);
        };
        const flush = () => { if (cur && cur.length >= 2) runs.push(cur); cur = null; };
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          // точки пересечения с контурами делят отрезок на части; внутренние выбрасываем
          const marks = [0, ...crossings(a, b), 1];
          for (let k = 0; k < marks.length - 1; k++) {
            const t0 = marks[k], t1 = marks[k + 1];
            const tm = (t0 + t1) / 2;
            const mx = a[0] + (b[0] - a[0]) * tm, my = a[1] + (b[1] - a[1]) * tm;
            if (inAny(mx, my)) { // внутри фигуры: замыкаем внешний кусок на границе и обрываем
              if (cur) addPt([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]);
              flush(); cur = null;
            } else { // снаружи: кусок проходит – добавляем обе границы подынтервала
              addPt([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]);
              addPt([a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]);
            }
          }
        }
        flush();
        if (!runs.length) remove.add(p);
        else if (runs.length === 1) p.pts = runs[0];
        else {
          p.pts = runs[0];
          for (let i = 1; i < runs.length; i++) out.push(Object.assign(G.clonePath(p), { pts: runs[i] }));
        }
      }
      for (const mk of markerLinks) {
        if (inAny(mk.at[0], mk.at[1])) for (const mp of mk.paths) remove.add(mp);
      }
      if (remove.size) {
        for (let i = out.length - 1; i >= 0; i--) if (remove.has(out[i])) out.splice(i, 1);
      }
    }
    // поворот всего рисунка вокруг центра (координаты y вверх): opts.rotate = 90 | 180 | 270
    if (opts.rotate) {
      const rot = (((parseInt(opts.rotate, 10) % 360) + 360) % 360);
      if (rot) {
        const bb = G.bbox(out);
        if (bb) {
          const cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2, rd = rot * Math.PI / 180, cs = Math.cos(rd), sn = Math.sin(rd);
          for (const p of out) p.pts = p.pts.map((q) => { const dx = q[0] - cx, dy = q[1] - cy; return [cx + dx * cs - dy * sn, cy + dx * sn + dy * cs]; });
        }
      }
    }
    return { paths: G.dedupe(out), warnings };
  };
})();
