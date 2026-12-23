/* Notes engine: text with light markup → pen paths on paper pages.
 * Markup:  # H1  ## H2  ### H3 · "- " / "* " bullets (indent 2 spaces per level) · "1. " numbered · "> " quote
 *          --- horizontal rule · ---page--- page break · | a | b | tables (|---|:-:|--:| = alignment)
 *          **bold** __underline__ ~~strike~~ ==frame== · x^2 x^{10} H_2O H_{2} · {{date}} · \* escapes
 * Coordinates: mm, origin = lower-left corner of the paper, y up. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const G = GP.geom;
  const N = (GP.notes = {});

  N.PAPERS = { A4: [210, 297], A5: [148, 210], A6: [105, 148], B5: [176, 250], B6: [125, 176], Letter: [216, 279], Notebook12: [165, 203] };

  N.defaults = () => ({
    text: '# Конспект\n\nПервая строка. **Жирный**, __подчёркнутый__, ==в рамке==, ~~зачёркнутый~~.\n\n- пункт списка\n- ещё один пункт\n  - вложенный\n\n1. первое\n2. второе\n\n> цитата или важное замечание\n\n| Термин | Значение |\n|:--|:-:|\n| x^2 | квадрат |\n| H_2O | вода |\n\n---\nДата: {{date}}',
    font: 'builtin', mode: 'skeleton', penW: 0.4,
    paper: 'A5', pw: 148, ph: 210, orient: 'portrait',
    ml: 15, mr: 8, mt: 12, mb: 12,
    size: 3.6, lineStep: 7, lineEvery: 0, snap: false, gridY: 0, // lineEvery: rows on every n-th notebook line (0 = own step)
    tableStep: 0, // межстрочный интервал внутри ячеек таблиц, мм (0 = как lineStep)
    letterSp: 0.15, wordSp: 1, slant: 0, align: 'left', indent: 0, paraSp: 0, keepBreaks: true,
    latinSep: false, latinSp: 0.3, // свой межбуквенный интервал для латиницы (по правилам прописи она пишется отрывно)
    h1: 1.6, h2: 1.25, h3: 1.1, h1Underline: true, h1Center: false, bold: 0.25,
    jitter: 0, baseJitter: 0, rotJitter: 0, sizeJitter: 0, drift: 0, seed: 1, human: 0.5,
    rule: 'none', ruleStep: 5, marginLine: false, ruleColor: '#7a8fa6', textColor: '#000000', mono: false, // mono: весь конспект одним цветом – не менять ручку
    pageNum: 'none', pageNumStart: 1, header: '', figs: {}, look: 'none', lookStep: 8,
    page: 0, pausePages: true, connect: true, connectCyr: true, connectLat: true, inOrder: true, sheet: 'none', hyphen: true, pauseEvery: 0, startLine: 0,
  });

  N.paperSize = (c) => {
    if (c.paper && N.PAPERS[c.paper]) {
      const [w, h] = N.PAPERS[c.paper];
      return c.orient === 'landscape' ? [Math.max(w, h), Math.min(w, h)] : [Math.min(w, h), Math.max(w, h)];
    }
    const w = +c.pw || 148, h = +c.ph || 210;
    return c.orient === 'landscape' ? [Math.max(w, h), Math.min(w, h)] : [w, h];
  };

  /* ------------------------------------------------------------------ inline markup */
  const SUPS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-', 'ⁿ': 'n' };
  const SUBS = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', '₊': '+', '₋': '-' };
  /** text with inline markup → tokens; mp(i) = position of str[i] in the source text (for the editor) */
  function inline(str, vars, mp) {
    const out = [];
    let b = false, u = false, s = false, x = false, at = 0;
    const push = (ch, o = {}) => out.push({ ch, b, u, s, x, sub: false, sup: false, si: mp ? mp(at) : undefined, ...o });
    for (let i = 0; i < str.length;) {
      const c = str[i], two = str.substr(i, 2);
      at = i;
      if (c === '\\' && i + 1 < str.length) { at = i + 1; push(str[i + 1]); i += 2; continue; }
      if (two === '**') { b = !b; i += 2; continue; }
      if (two === '__') { u = !u; i += 2; continue; }
      if (two === '~~') { s = !s; i += 2; continue; }
      if (two === '==') { x = !x; i += 2; continue; }
      if (c === '$') { // formula: $\frac{a}{b}$, $x^2 + 1/2$ …
        let j = i + 1; while (j < str.length && (str[j] !== '$' || str[j - 1] === '\\')) j++;
        if (j < str.length && j > i + 1) { push('⁡', { math: str.slice(i + 1, j), mathAt: mp ? mp(i + 1) : undefined }); i = j + 1; continue; }
      }
      if (two === '{{') {
        const m = /^\{\{(\w+)\}\}/.exec(str.slice(i));
        if (m) { for (const ch of String(vars[m[1]] ?? '')) push(ch); i += m[0].length; continue; }
      }
      if ((c === '^' || c === '_') && i > 0 && str[i - 1] !== ' ') {
        const m = /^[\^_](\{[^}]*\}|[+\-−]?\d+|[A-Za-zА-Яа-яЁёα-ωΑ-Ω])/.exec(str.slice(i));
        if (m) {
          const body = m[1][0] === '{' ? m[1].slice(1, -1) : m[1], o0 = m[1][0] === '{' ? 2 : 1;
          [...body].forEach((ch, k) => { at = i + o0 + k; push(ch, c === '^' ? { sup: true } : { sub: true }); });
          i += m[0].length; continue;
        }
      }
      if (SUPS[c]) { push(SUPS[c], { sup: true }); i++; continue; }
      if (SUBS[c]) { push(SUBS[c], { sub: true }); i++; continue; }
      push(c); i++;
    }
    return out;
  }

  /* ------------------------------------------------------------------ block parser */
  // every block remembers where its text starts in the source (src: [[index in block text, source offset]…])
  const srcAt = (b, i) => { let e = b.src[0]; for (const q of b.src) if (q[0] <= i) e = q; else break; return e[1] + (i - e[0]); };
  function parseBlocks(text, keepBreaks) {
    const lines = text.replace(/\r/g, '').replace(/^\uFEFF/, '').split('\n');
    const blocks = [];
    let off = 0;
    const offs = []; for (const ln of lines) { offs.push(off); off += ln.length + 1; }
    const SVG_RE = /<svg[\s>]/i, PROLOG_RE = /^\s*(<\?[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<!--[\s\S]*?-->)\s*$/i;
    let prolog = null;   // накопленные <?xml …?> / DOCTYPE / комментарии перед <svg
    const flushProlog = () => { if (prolog) { blocks.push({ t: 'p', text: prolog.text, src: [[0, prolog.at]], at: prolog.at }); prolog = null; } };
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i], o = offs[i];
      const tb = (t, text, extra = {}) => blocks.push({ t, text, src: [[0, o + ln.length - text.length]], at: o, ...extra });
      let m;
      if (PROLOG_RE.test(ln)) { prolog = prolog ? { text: prolog.text + '\n' + ln, at: prolog.at } : { text: ln, at: o }; continue; }
      if (SVG_RE.test(ln)) {          // встроенный SVG-код → рисунок пером
        const st = ln.search(SVG_RE);
        let pre = ln.slice(0, st), txt = ln.slice(st), j = i;
        if (prolog) { if (pre.trim()) txt = pre.trim() + '\n' + txt; txt = prolog.text + '\n' + txt; prolog = null; pre = ''; }
        while (!/<\/svg\s*>/i.test(txt) && j + 1 < lines.length) { j++; txt += '\n' + lines[j]; }
        const tailM = /<\/svg\s*>([\s\S]*)$/i.exec(lines[j]);
        if (pre.trim()) blocks.push({ t: 'p', text: pre.trim(), src: [[0, o + (ln.length - ln.trimStart().length)]], at: o + (ln.length - ln.trimStart().length) });
        blocks.push({ t: 'svg', text: txt, at: o + st });
        if (tailM && tailM[1].trim()) blocks.push({ t: 'p', text: tailM[1].trim(), src: [[0, offs[j] + lines[j].length - tailM[1].length + (tailM[1].length - tailM[1].trimStart().length)]], at: offs[j] + lines[j].indexOf(tailM[1]) + (tailM[1].length - tailM[1].trimStart().length) });
        i = j; continue;
      }
      flushProlog();
      if (/^\s*$/.test(ln)) { blocks.push({ t: 'blank', at: o }); continue; }
      if (/^\s*(---page---|\\newpage|<pagebreak>)\s*$/i.test(ln)) { blocks.push({ t: 'page', at: o }); continue; }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(ln)) { blocks.push({ t: 'rule', at: o }); continue; }
      if ((m = /^\s*!\[([^\]]*)\]\(\s*([\w\-.]+)\s*\)\s*$/.exec(ln))) { blocks.push({ t: 'fig', cap: m[1], id: m[2], at: o, capAt: o + ln.indexOf('[') + 1 }); continue; }
      if ((m = /^(#{1,3})\s+(.*)$/.exec(ln))) { tb('h', m[2], { level: m[1].length }); continue; }
      if (/^\s*\|.*\|\s*$/.test(ln)) {
        const rows = [], cellAt = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
          const L = lines[i], cells = [], ats = [];
          const bars = []; for (let k = 0; k < L.length; k++) if (L[k] === '|' && L[k - 1] !== '\\') bars.push(k);
          for (let k = 0; k + 1 < bars.length; k++) { const raw = L.slice(bars[k] + 1, bars[k + 1]), lead = raw.length - raw.trimStart().length; cells.push(raw.trim()); ats.push(offs[i] + bars[k] + 1 + lead); }
          rows.push(cells); cellAt.push(ats); i++;
        }
        i--;
        blocks.push({ t: 'table', rows, cellAt, at: o });
        continue;
      }
      if ((m = /^(\s*)([-*•])\s+(.*)$/.exec(ln))) { tb('li', m[3], { level: Math.floor(m[1].length / 2), bullet: true }); continue; }
      if ((m = /^(\s*)(\d+[.)])\s+(.*)$/.exec(ln))) { tb('li', m[3], { level: Math.floor(m[1].length / 2), num: m[2], numAt: o + m[1].length }); continue; }
      if ((m = /^>\s?(.*)$/.exec(ln))) { tb('quote', m[1]); continue; }
      tb('p', ln);
    }
    flushProlog();
    if (!keepBreaks) { // join consecutive plain lines into one paragraph
      const out = [];
      for (const b of blocks) {
        const p = out[out.length - 1];
        if (p && p.t === b.t && (b.t === 'p' || b.t === 'quote')) {
          const t = b.text.trim(), lead = b.text.length - b.text.trimStart().length;
          p.text += ' '; p.src = p.src.concat([[p.text.length, b.src[0][1] + lead]]); p.text += t;
        } else out.push({ ...b });
      }
      return out;
    }
    return blocks;
  }
  N.parseBlocks = parseBlocks;

  /* ------------------------------------------------------------------ layout */
  const hash = (seed, a, b, c) => {
    let h = (Math.imul(seed | 0, 374761393) + Math.imul(a | 0, 668265263) + Math.imul(b | 0, 2147483647) + Math.imul(c | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };

  /* ---------------------------------------------------------------- Russian (and simple Latin) hyphenation
     classic syllable rules: break after й/ь/ъ, between two vowels, V-C|C-V, CV|CV, VC|CCV, VCC|CCV;
     never leave a single letter, never start a line with й/ь/ъ */
  const HV = 'аеёиоуыэюяaeiouy', HC = 'бвгджзклмнпрстфхцчшщbcdfghjklmnpqrstvwxz', HX = 'йьъ';
  const cls = (ch) => (HV.includes(ch) ? 'V' : HC.includes(ch) ? 'C' : HX.includes(ch) ? 'X' : null);
  const RULES = [['X', 'LL'], ['V', 'VL'], ['VC', 'CV'], ['CV', 'CV'], ['VC', 'CCV'], ['VCC', 'CCV']];
  N.hyphenPoints = (word) => {
    const w = String(word).toLowerCase(), k = [...w].map(cls), out = new Set();
    const ok = (pat, at) => [...pat].every((p, j) => { const c = k[at + j]; return c && (p === 'L' || p === c); });
    for (let i = 2; i <= w.length - 2; i++) {
      if (!k[i - 1] || !k[i] || k[i] === 'X') continue;
      for (const [L, R] of RULES) if (i - L.length >= 0 && ok(L, i - L.length) && ok(R, i)) { out.add(i); break; }
    }
    return [...out].sort((a, b) => a - b);
  };

  N.layout = (cfgIn) => {
    const c = Object.assign(N.defaults(), cfgIn);
    const font = GP.fonts && c.font !== GP.fonts.BUILTIN ? GP.fonts.get(c.font) : null;
    const [PW, PH] = N.paperSize(c);
    const cap = Math.max(0.5, +c.size || 3.6);
    const hatchStep = Math.max(0.02, ((+c.penW || 0.4) * 0.9) / cap);
    const missing = new Set(), fallback = new Set();
    const gcache = new Map();
    const glyph = (ch) => {
      if (gcache.has(ch)) return gcache.get(ch);
      let g = GP.fonts.glyph(font, ch, c.mode, hatchStep);
      if (!g && font) { g = GP.fonts.glyph(null, ch); if (g) fallback.add(ch); }
      if (!g && ch.trim()) missing.add(ch);
      gcache.set(ch, g || null);
      return g || null;
    };
    // HarfBuzz selects contextual glyphs and ligatures. A missing glyph still uses the normal built-in fallback.
    const glyphFor = (tok) => {
      if (tok.gid === undefined) return glyph(tok.ch);
      let g = tok.gid > 0 ? GP.fonts.glyphId(font, tok.gid, c.mode, hatchStep) : null;
      if (!g) { g = GP.fonts.glyph(null, tok.ch); if (g) fallback.add(tok.ch); }
      if (!g && tok.ch.trim()) missing.add(tok.ch);
      return g || null;
    };
    const isLetter = (ch) => /\p{L}/u.test(ch);
    const isLatin = (ch) => /\p{Script=Latin}/u.test(ch); // латиница по правилам русской прописи пишется отрывно
    const isPunct = (ch) => /\p{P}/u.test(ch); // вся пунктуация идёт по латинскому интервалу
    const ls = +c.letterSp || 0;
    const lsLat = c.latinSep ? +c.latinSp || 0 : ls; // свой межбуквенный интервал для латиницы и пунктуации
    const spOf = (ch) => (isLatin(ch) || isPunct(ch) ? lsLat : ls);
    const tailSpace = (tok) => (tok.shaped && !tok.shapeTail ? 0 : spOf(tok.ch));
    const spaceAdv = (() => { const g = glyph(' '); return (g ? g.adv : 0.5) * (+c.wordSp || 1); })();
    const mathErrs = [];
    const mathOf = (tok) => tok._mb || (tok._mb = GP.math.layout(tok.math, (ch) => { const g = glyph(ch); return g ? g.adv : null; }));

    // Shape each same-style, non-space run once. Slices made by wrap() retain the shaped tokens.
    const prepare = (toks) => {
      if (!font || typeof font._shape !== 'function' || !toks.length) return toks;
      if (toks._hbCache && toks._hbCache.font === font) return toks._hbCache.result;
      const out = [];
      const remember = (result) => {
        Object.defineProperty(toks, '_hbCache', { value: { font, result }, configurable: true, writable: true });
        return result;
      };
      const sameStyle = (a, b) => ['b', 'u', 's', 'x', 'sub', 'sup'].every((k) => !!a[k] === !!b[k]);
      const eligible = (t) => !t.shaped && t.ch !== ' ' && !t.math && !t.hyph;
      const shapeRun = (a, b) => {
        const run = toks.slice(a, b);
        let shaped;
        try { shaped = font._shape(run.map((t) => t.ch).join('')); } catch (e) { out.push(...run); return; }
        const text = run.map((t) => t.ch).join('');
        if (font.direction === 'rtl' && /\p{Script=Arabic}/u.test(text)) shaped = shaped.slice().reverse(); // Arabic words: visual RTL → page left → right; pure numbers stay LTR
        out.push(...shaped.map((q, i) => {
          const src = run[Math.max(0, Math.min(run.length - 1, q.cl))];
          return { ...src, gid: q.g, shaped: true, shapeAdv: q.ax / font.cap, shapeDx: q.dx / font.cap, shapeDy: q.dy / font.cap, shapeTail: i === shaped.length - 1 };
        }));
      };
      let start = -1;
      for (let i = 0; i <= toks.length; i++) {
        const t = toks[i], ok = i < toks.length && eligible(t) && (start < 0 || sameStyle(toks[start], t));
        if (ok) { if (start < 0) start = i; continue; }
        if (start >= 0) { shapeRun(start, i); start = -1; }
        if (i < toks.length) {
          if (eligible(t)) start = i;
          else out.push(t);
        }
      }
      return remember(out);
    };
    const adv = (tok, sc) => {
      if (tok.ch === ' ') return spaceAdv * cap * sc + ls;
      if (tok.math) return mathOf(tok).w * cap * sc + ls;
      if (tok.hyph) return 0.62 * cap * sc + ls; // our own, clearly visible hyphen at a line break
      const g = glyphFor(tok), units = tok.shaped && tok.gid > 0 ? tok.shapeAdv : g ? g.adv : 0.6;
      return units * cap * sc * (tok.sub || tok.sup ? 0.65 : 1) + tailSpace(tok);
    };
    const tan = Math.tan(((+c.slant || 0) * Math.PI) / 180);
    const vars = { date: new Date().toLocaleDateString('ru-RU'), page: '', pages: '' };

    /* ----- rows (baselines) ----- */
    const lineStep = Math.max(0.5, +c.lineStep || 7);
    const topMax = PH - c.mt - cap, lowest = c.mb;
    const g0 = c.snap ? (((+c.gridY || 0) % lineStep) + lineStep) % lineStep : ((topMax % lineStep) + lineStep) % lineStep;
    const jmax = Math.floor((topMax - g0) / lineStep + 1e-9);
    const baselines = [];
    for (let j = jmax; ; j--) { const y = g0 + j * lineStep; if (y < lowest - 1e-9 || y < 0) break; baselines.push(y); if (baselines.length > 400) break; }
    if (!baselines.length) baselines.push(Math.max(lowest, PH / 2));
    const rowsPerPage = baselines.length;

    /* ----- pages ----- */
    const pages = [];
    let page = null, row = 0, lineNo = 0, wordCount = 0;
    const startLine = Math.max(0, +c.startLine || 0);
    const segMsgs = new Map();        // seg id -> pause message (M0) that precedes it
    const finish = (p, chunk) => {
      p.page = page.idx + 1; p.seg = page.idx * 10000 + chunk;
      if (page.lastSeg !== p.seg) {
        if (page.lastSeg === undefined) { if (page.idx > 0 && c.pausePages) segMsgs.set(p.seg, 'Смените лист - страница ' + (page.idx + 1)); }
        else if (chunk > (page.lastChunk || 0)) segMsgs.set(p.seg, 'Макните перо / проверьте чернила');
        page.lastSeg = p.seg; page.lastChunk = chunk;
      }
      page.paths.push(p);
    };
    const chunkNow = () => (c.pauseEvery > 0 ? Math.floor(Math.max(0, lineNo - 1) / c.pauseEvery) : 0);
    const keep = c.inOrder !== false; // write in reading order: line by line, top down
    let inkColor = null; // another pen for parts of pictures
    const oneColor = c.mono ? c.textColor || '#000000' : null; // одна ручка на весь конспект
    /* змейка: штрихи строки копятся в буфер и выводятся в конце строки. Если предыдущая
       строчка кончилась у своего правого конца, следующую пишем от конца к началу –
       перо не летит обратно через всю строку. */
    let lineBuf = null;
    let penPt = null; // где перо после последнего выведенного штриха текста
    const emit = (p, chunk) => { finish(p, chunk); const q = p.pts; penPt = p.closed ? q[0] : q[q.length - 1]; };
    const flushLine = () => {
      const buf = lineBuf; lineBuf = null;
      if (!buf || !buf.length) return;
      const endOf = (p) => (p.closed ? p.pts[0] : p.pts[p.pts.length - 1]);
      const s0 = buf[0].pts[0], eN = endOf(buf[buf.length - 1]);
      const back = penPt && Math.hypot(penPt[0] - eN[0], penPt[1] - eN[1]) < Math.hypot(penPt[0] - s0[0], penPt[1] - s0[1]);
      const seq = back ? buf.slice().reverse().map((p) => (p.closed || p.pts.length < 2 ? p : { ...p, pts: p.pts.slice().reverse() })) : buf;
      for (const p of seq) emit(p, chunkNow());
    };
    const add = (pts, o = {}) => {
      if (lineNo <= startLine) return;
      const p = G.path(pts, { color: oneColor || inkColor || c.textColor, layer: 'notes', ...(keep ? { keep: true } : {}), ...o });
      if (lineBuf) lineBuf.push(p); else emit(p, chunkNow());
    };
    const ruleLine = (pts) => finish(G.path(pts, { color: oneColor || c.ruleColor, layer: 'rule', ...(keep ? { keep: true } : {}) }), 0);
    const ruling = () => {
      if (startLine > 0) return;       // resuming after a failure: the sheet is already ruled
      const step = Math.max(1, +c.ruleStep || 5);
      if (c.rule === 'lines') for (const y of baselines) ruleLine([[0, y], [PW, y]]);
      else if (c.rule === 'grid') {
        const oy = ((g0 % step) + step) % step;
        for (let y = oy; y <= PH + 1e-9; y += step) ruleLine([[0, y], [PW, y]]);
        for (let x = 0; x <= PW + 1e-9; x += step) ruleLine([[x, 0], [x, PH]]);
      }
      if (c.marginLine) ruleLine([[c.ml - 2.5, 0], [c.ml - 2.5, PH]]);
    };
    const newPage = () => { page = { idx: pages.length, paths: [], lines: 0, marks: [] }; pages.push(page); row = 0; ruling(); };
    newPage();
    const takeRows = (n) => { if (row + n > rowsPerPage && row > 0) newPage(); const base = baselines[Math.min(rowsPerPage - 1, row + n - 1)]; row += n; return base; };

    /* ----- glyph drawing ----- */
    // «естественность»: a hand never draws a perfectly straight line – a slow smooth wobble of the stroke, the same
    // function of the position on the page, so joined letters stay joined
    const H = Math.max(0, Math.min(1, c.human === undefined ? 0 : +c.human));
    const wA = 0.03 * cap * H, wP = [1, 2, 3, 4].map((i) => hash(c.seed, 99, i, 5) * 6.28);
    const wobble = (X, Y) => (wA ? [X + wA * Math.sin(X * 0.83 + wP[0] + 0.8 * Math.sin(Y * 0.61 + wP[1])), Y + wA * Math.sin(Y * 0.77 + wP[2] + 0.8 * Math.sin(X * 0.57 + wP[3]))] : [X, Y]);
    const placed = (strokes, x, y, k, rot, shear) => {
      const cr = Math.cos(rot), sr = Math.sin(rot), out = [];
      for (const s of strokes) {
        if (!s.pts.length) continue;
        out.push({ pts: s.pts.map((p) => { const px = (p[0] + shear * p[1]) * k, py = p[1] * k; return wobble(x + px * cr - py * sr, y + px * sr + py * cr); }), closed: s.closed });
      }
      return out;
    };
    const place = (strokes, x, y, k, rot, shear) => { for (const s of placed(strokes, x, y, k, rot, shear)) add(s.pts, { closed: s.closed }); };
    /* joined handwriting: the right end of the previous letter flows into the left start of the next one (no pen lift) */
    // Соединение управляется настройкой конспекта, а не внутренним флагом шрифта:
    // у «Печатного от руки» font.connect=false, но без пробела стык всё равно нужен.
    const connectOn = !!(font && c.connect !== false);
    const joinCyr = connectOn && c.connectCyr !== false; // соединения можно отключать по алфавиту
    const joinLat = connectOn && c.connectLat !== false;
    const plen = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; };
    // only real strokes take part in links – not the dots of ё/й/i, not the bar of т or the line under ш
    const xh = (() => { const g = font && (GP.fonts.glyph(font, 'x', c.mode, hatchStep) || GP.fonts.glyph(font, 'х', c.mode, hatchStep)); if (!g) return 0.55; let m = 0; for (const s of g.strokes) for (const q of s.pts) m = Math.max(m, q[1]); return m > 0.2 ? m : 0.55; })();
    const accent = (s, base, k) => { let lo = Infinity, hi = -Infinity; for (const q of s.pts) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); } return lo - base > 0.85 * xh * k || hi - base < 0.04 * k; };
    const mainStrokes = (list, base, k) => list.filter((s) => !s.dead && !s.closed && s.pts.length > 1 && plen(s.pts) > 0.35 * k && !accent(s, base, k));
    const ends = (list, k, base) => { const e = []; for (const s of mainStrokes(list, base, k)) e.push({ s, last: true, p: s.pts[s.pts.length - 1] }, { s, last: false, p: s.pts[0] }); return e; };
    const dirAt = (pts, fromEnd) => { const n = pts.length, a = fromEnd ? pts[n - 1] : pts[0], b = fromEnd ? pts[Math.max(0, n - 4)] : pts[Math.min(n - 1, 3)]; const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
    // letters that begin with an oval: by the rules of cursive the link goes up to the top of the oval (верхнее соединение)
    const OVAL = new Set([...'аодсфaocdgq']);
    const tryJoin = (P, C, k, base, ch) => {
      const pe = ends(P, k, base), ce = ends(C, k, base); if (!pe.length || !ce.length) return;
      // ручные точки стыка из редактора почерка: jEx – где перо уходит из предыдущей буквы, jEn – куда входит в следующую
      const d2 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
      const ex = P.jEx ? pe.reduce((m, e) => (d2(e.p, P.jEx) < d2(m.p, P.jEx) ? e : m)) : pe.reduce((m, e) => (e.p[0] > m.p[0] ? e : m));
      let en, mForce = -1;
      if (C.jEn) { // вход: ближайшая к точке вершина главного штриха; пишем штрих от этой точки (обратно к началу – и дальше как обычно)
        let best = null;
        for (const e of ce) { const pts = e.s.pts; for (let i = 0; i < pts.length; i++) { const d = d2(pts[i], C.jEn); if (best === null || d < best) { best = d; en = { s: e.s, last: e.last, p: pts[i] }; mForce = i; } } }
      } else en = ce.reduce((m, e) => (e.p[0] < m.p[0] ? e : m));
      if (ex.s === en.s) return;
      const a = ex.last ? ex.s.pts : ex.s.pts.slice().reverse();
      let b = en.last ? en.s.pts.slice().reverse() : en.s.pts;
      const A = a[a.length - 1];
      // where the pen enters the next letter: its start, or the top of its oval (then back along the oval to the start –
      // the same line drawn twice, invisible – and the letter is written as usual)
      let m = 0;
      const H = (q) => (q[1] - base) / (xh * k); // height in x-heights
      const reach = (fn) => { let L = 0; for (let i = 1; i < b.length; i++) { L += Math.hypot(b[i][0] - b[i - 1][0], b[i][1] - b[i - 1][1]); if (L > 1.3 * k) break; if (fn(i)) return i; } return 0; };
      if (mForce >= 0) {
        m = en.last ? b.length - 1 - mForce : mForce; // точка входа задана вручную – эвристики не применяем
      } else {
      if (H(A) > 1.3) return; // б ends with its flag up high – the next letter starts anew (отрыв)
      if (H(A) > 0.62) {
        // the previous letter leaves at the top (о, в, б): the link goes across to the first top of the next letter
        const oval = OVAL.has(ch.toLowerCase());
        if (oval) { // into the top of the oval (its left half) – never across the oval to a stem on the right
          let cx = 0; for (const q of b) cx += q[0]; cx /= b.length;
          const i = b[0][0] < cx && H(b[0]) > 0.7 ? 0 : reach((i) => H(b[i]) > 0.8 && b[i][0] < cx && (i + 1 >= b.length || b[i + 1][1] <= b[i][1]));
          if (i === 0 && !(b[0][0] < cx && H(b[0]) > 0.7)) return;
          m = i;
        } else {
          const i = reach((i) => H(b[i]) > 0.8 && (i + 1 >= b.length || b[i + 1][1] <= b[i][1]));
          if (i && b[i][0] > A[0] - 0.05 * k) m = i;
        }
      } else if (OVAL.has(ch.toLowerCase())) {
        // a letter that begins with an oval: the link meets the oval on its left side (the oval is then traced from its start –
        // that bit is drawn twice, on the same line); if there is no such place – at the top of the oval
        const i = reach((i) => H(b[i]) < 0.62 && H(b[i - 1]) >= 0.62 && b[i][0] < b[0][0]);
        if (i) m = i;
        else { const t = reach((i) => H(b[i]) > 0.8 && H(b[i]) < 1.2 && (i + 1 >= b.length || b[i + 1][1] <= b[i][1])); if (t && b[t][1] > b[0][1] + 0.08 * k) m = t; }
      }
      }
      const B = b[m], d = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const up = B[1] > A[1] + 0.1 * k; // classic cursive link: from the bottom of one letter up into the next
      if (d > (up ? 1.0 : 0.6) * k || B[0] < A[0] - 0.2 * k) return;
      if (m > 0) b = b.slice(0, m + 1).reverse().concat(b.slice(1));
      const bridge = [];
      if (d > 0.04 * k) {
        const ta = dirAt(a, true), tb = dirAt(b, false).map((v) => -v), L = d * 0.42;
        const P1 = [A[0] + ta[0] * L, A[1] + ta[1] * L], P2 = [B[0] - tb[0] * L, B[1] - tb[1] * L];
        for (let i = 1; i < 7; i++) { const t = i / 7, u = 1 - t; bridge.push([u * u * u * A[0] + 3 * u * u * t * P1[0] + 3 * u * t * t * P2[0] + t * t * t * B[0], u * u * u * A[1] + 3 * u * u * t * P1[1] + 3 * u * t * t * P2[1] + t * t * t * B[1]]); }
      }
      ex.s.dead = true; en.s.dead = true;
      const j = { pts: a.concat(bridge, b), closed: false, dir: true }; // a joined word is written left to right
      C.push(j); word.push(j);
    };
    /* Прямой стык «фактический выход → фактический вход». Автоматически не ищем крайние
       точки и не разворачиваем буквы: выход – конец последнего главного штриха, вход – начало
       первого главного штриха. Ручные jEx/jEn по-прежнему позволяют задать другие точки. */
    const joinSimple = (P, C, k, base) => {
      const pm = mainStrokes(P, base, k), cm = mainStrokes(C, base, k);
      if ((!pm.length && !P.jEx) || (!cm.length && !C.jEn)) return;
      let ex = pm.length ? { s: pm[pm.length - 1], i: pm[pm.length - 1].pts.length - 1 } : null;
      let en = cm.length ? { s: cm[0], i: 0 } : null;
      const nearest = (list, point) => {
        let best = null, bd = Infinity;
        for (const s of list) if (!s.dead && s.pts.length > 1) s.pts.forEach((p, i) => { const d = Math.hypot(p[0] - point[0], p[1] - point[1]); if (d < bd) { bd = d; best = { s, i }; } });
        return best;
      };
      // Ручная точка может быть любым узлом, включая узел замкнутого овала.
      if (P.jEx) ex = nearest(P, P.jEx);
      if (C.jEn) en = nearest(C, C.jEn);
      if (!ex || !en || ex.s === en.s) return;
      // Букву рисуем целиком. Если выход в середине, после основного штриха перо возвращается
      // по уже нарисованной части к выбранному узлу; для входа используется зеркальный обход.
      const a = ex.s.closed
        ? ex.s.pts.concat([ex.s.pts[0]], ex.s.pts.slice(1, ex.i + 1))
        : ex.s.pts.concat(ex.s.pts.slice(ex.i, -1).reverse());
      const b = en.s.closed
        ? en.s.pts.slice(en.i).concat(en.s.pts.slice(0, en.i + 1))
        : en.s.pts.slice(0, en.i + 1).reverse().concat(en.s.pts.slice(1));
      ex.s.dead = true; en.s.dead = true;
      // Без промежуточных узлов кривой: один прямой отрезок от a[a.length-1] к b[0].
      const j = { pts: a.concat(b), closed: false, dir: true };
      C.push(j); word.push(j);
    };
    let word = [], prevLetter = null, prevLatin = false;
    const g0ok = (t) => connectOn && !t.shaped && isLetter(t.ch) && !t.sub && !t.sup;
    const flushWord = () => { for (const s of word) if (!s.dead) add(s.pts, s.dir ? { closed: s.closed, dir: true } : { closed: s.closed }); word = []; prevLetter = null; prevLatin = false; };
    /** one line of tokens at baseline `base`; returns {x0, x1} */
    const drawTokens = (toks, x0, base, sc, lineId, extraSp = 0, o = {}) => {
      toks = prepare(toks);
      let x = x0, cur = null, lastSp = ls; // интервал после последнего токена (у латиницы свой)
      const runs = [];
      const ph1 = hash(c.seed, lineId, 7, 1) * 6.28, ph2 = hash(c.seed, lineId, 7, 2) * 6.28;
      const rnd = (i, k) => hash(c.seed, lineId, i, k) * 2 - 1, slope = hash(c.seed, lineId, 7, 3) * 2 - 1;
      toks.forEach((t, i) => {
        const w = adv(t, sc) + (t.ch === ' ' ? extraSp : 0);
        lastSp = tailSpace(t);
        const style = (t.u ? 1 : 0) | (t.s ? 2 : 0) | (t.x ? 4 : 0);
        if (style) { if (cur && cur.style === style) cur.x1 = x + w - lastSp; else { cur = { style, x0: x, x1: x + w - lastSp }; runs.push(cur); } } else cur = null;
        if (t.si !== undefined && lineNo > startLine) page.marks.push({ x, w, b: base, h: cap * sc, si: t.si, n: t.math ? t.math.length + 2 : 1 });
        if (t.math) {
          flushWord();
          const mb = mathOf(t), cs = cap * sc;
          if (t.mathAt !== undefined && !t._errDone) { t._errDone = true; for (const e of mb.errs) mathErrs.push({ at: t.mathAt + e.at, msg: e.msg }); }
          for (const op of mb.ops) {
            if (op.l) { add(op.l.map((q) => wobble(x + q[0] * cs + tan * q[1] * cs, base + q[1] * cs))); continue; }
            const g = glyph(op.g); if (g) place(g.strokes, x + op.x * cs + tan * op.y * cs, base + op.y * cs, op.k * cs, 0, tan);
            if (g && (t.b || o.bold)) place(g.strokes, x + op.x * cs + tan * op.y * cs + (+c.bold || 0.25), base + op.y * cs, op.k * cs, 0, tan);
          }
          x += w; return;
        }
        if (t.hyph) { flushWord(); const cs = cap * sc, y = base + 0.42 * cs; add([[x + 0.2 * cs, y], [x + 0.56 * cs, y + 0.02 * cs]].map((q) => wobble(q[0], q[1]))); x += w; return; }
        if (t.ch !== ' ') {
          const nv = !t.shaped && font && font.variants ? font.variants(t.ch) : 1; // own handwriting: one of the written samples of the letter
          const g = t.shaped ? glyphFor(t) : nv > 1 ? GP.fonts.glyph(font, t.ch, c.mode, hatchStep, Math.floor(hash(c.seed, lineId, i, 11) * nv) % nv) || glyph(t.ch) : glyph(t.ch);
          if (g) {
            const cs = cap * sc; // natural variation of every letter (size, height, position, turn, slant) + a drifting, slightly sloped line
            const k = cs * (t.sub || t.sup ? 0.65 : 1) * (1 + ((+c.sizeJitter || 0) / 100 + 0.06 * H) * rnd(i, 3));
            const wob = ((+c.drift || 0) + 0.16 * cs * H) * (0.5 * Math.sin((x - c.ml) * 0.11 + ph1) + 0.5 * Math.sin((x - c.ml) * 0.037 + ph2)) + 0.004 * H * slope * (x - x0);
            const sh = (t.sup ? 0.55 * cs : t.sub ? -0.2 * cs : 0) + ((+c.baseJitter || 0) + 0.05 * cs * H) * rnd(i, 2) + wob + (t.shapeDy || 0) * cs;
            const dx = ((+c.jitter || 0) + 0.035 * cs * H) * rnd(i, 1) + (t.shapeDx || 0) * cs, rot = ((((+c.rotJitter || 0) + 2.5 * H) * rnd(i, 4)) * Math.PI) / 180;
            const tanL = tan + 0.06 * H * rnd(i, 5);
            const lat = isLatin(t.ch);
            if (!t.shaped && connectOn && isLetter(t.ch) && !t.sub && !t.sup && (lat ? joinLat : joinCyr)) {
              const list = placed(g.strokes, x + dx, base + sh, k, rot, tanL);
              if (g.j && (g.j.en || g.j.ex)) { // ручные точки стыка → в координаты страницы
                const tr = (p) => { const px = (p[0] + tanL * p[1]) * k, py = p[1] * k, cr = Math.cos(rot), sr = Math.sin(rot); return [x + dx + px * cr - py * sr, base + sh + px * sr + py * cr]; };
                if (g.j.ex) list.jEx = tr(g.j.ex);
                if (g.j.en) list.jEn = tr(g.j.en);
              }
              G.pushAll(word, list);
              if (prevLetter) joinSimple(prevLetter, list, k, base + sh);
              prevLetter = list; prevLatin = lat;
            } else { flushWord(); place(g.strokes, x + dx, base + sh, k, rot, tanL); }
            if (t.b || o.bold) place(g.strokes, x + dx + (+c.bold || 0.25), base + sh, k, rot, tanL);
          }
        }
        if (t.ch === ' ' || !g0ok(t)) flushWord();
        x += w;
      });
      flushWord();
      for (const r of runs) {
        if (r.style & 1) add([[r.x0, base - 0.22 * cap * sc], [r.x1, base - 0.22 * cap * sc]]);
        if (r.style & 2) add([[r.x0, base + 0.34 * cap * sc], [r.x1, base + 0.34 * cap * sc]]);
        if (r.style & 4) { const a = r.x0 - 0.7, b = r.x1 + 0.7, y0 = base - 0.4 * cap * sc, y1 = base + 1.2 * cap * sc; add([[a, y0], [b, y0], [b, y1], [a, y1]], { closed: true }); }
      }
      return { x0, x1: x - lastSp };
    };
    const widthOf = (toks, sc) => {
      toks = prepare(toks);
      return Math.max(0, toks.reduce((a, t) => a + adv(t, sc), 0) - (toks.length ? tailSpace(toks[toks.length - 1]) : 0));
    };

    /** greedy wrap → array of token arrays; the first line may be narrower (indent) */
    const wrap = (toks, availFirst, availRest, sc) => {
      toks = prepare(toks);
      const lines = []; let cur = [], w = 0;
      const lim = () => (lines.length ? availRest : availFirst);
      const trim = (a) => { while (a.length && a[a.length - 1].ch === ' ') a.pop(); return a; };
      const tailSp = (a) => (a.length ? tailSpace(a[a.length - 1]) : ls); // интервал после последнего токена
      for (const t of toks) {
        if (t.ch === ' ' && lines.length && cur.length === 0) continue; // no leading spaces on wrapped lines
        cur.push(t); w += adv(t, sc);
        while (w - tailSp(cur) > lim() + 1e-6 && cur.length > 1) {
          let sp = -1; for (let k = cur.length - 1; k > 0; k--) if (cur[k].ch === ' ') { sp = k; break; }
          // the last word does not fit: carry over only its tail, split by syllables with a hyphen
          if (c.hyphen !== false && t.ch !== ' ') {
            const ws = sp >= 0 ? sp + 1 : 0, word = cur.slice(ws);
            const lettersEnd = (() => { let e = word.length; while (e > 0 && !/\p{L}/u.test(word[e - 1].ch)) e--; return e; })();
            const pts = word.some((q) => q.shaped) ? [] : N.hyphenPoints(word.slice(0, lettersEnd).map((q) => q.ch).join('')); // не разрываем лигатуры и кластеры HarfBuzz
            let cut = -1;
            for (let j = pts.length - 1; j >= 0; j--) {
              const head = cur.slice(0, ws + pts[j]), hy = { ...head[head.length - 1], ch: '-' };
              if (head.concat([hy]).reduce((a, q) => a + adv(q, sc), 0) - tailSp(head.concat([hy])) <= lim() + 1e-6) { cut = pts[j]; break; }
            }
            if (cut > 0) {
              const rest = cur.splice(ws + cut);
              cur.push({ ...cur[cur.length - 1], ch: '-', hyph: true });
              lines.push(trim(cur));
              cur = rest; w = cur.reduce((a, q) => a + adv(q, sc), 0);
              continue;
            }
          }
          const rest = sp > 0 ? cur.splice(sp + 1) : [cur.pop()];
          lines.push(trim(cur));
          while (rest.length && rest[0].ch === ' ') rest.shift();
          cur = rest; w = cur.reduce((a, q) => a + adv(q, sc), 0);
        }
      }
      if (cur.length) lines.push(trim(cur));
      return lines.length ? lines : [[]];
    };

    const blocks = parseBlocks(c.text, c.keepBreaks);
    let prevBlank = true;

    /** o: {sc, indent, first, align, quote, marker, underline, bold} */
    const textLines = (toks, o) => {
      const full = PW - c.mr - (c.ml + o.indent), first = o.first || 0;
      const lines = wrap(toks, full - first, full, o.sc);
      const rows0 = Math.max(1, Math.ceil((o.sc * cap * 1.25) / lineStep - 1e-9));
      lines.forEach((lt, li) => {
        // tall formulas (fractions, systems) take as many notebook rows as they need
        let mA = 1, mD = 0.3, hasM = false; for (const t of lt) if (t.math) { const mb = mathOf(t); hasM = true; mA = Math.max(mA, mb.a); mD = Math.max(mD, mb.d); }
        const cs = cap * o.sc, rows = hasM ? Math.max(rows0, Math.ceil((mA * cs + 0.4 * cs) / lineStep - 1e-9)) : rows0;
        const below = hasM && mD > 0.4 ? Math.max(0, Math.ceil((mD * cs + 0.15 * cs - Math.max(0, lineStep - 1.05 * cs)) / lineStep - 1e-9)) : 0;
        const base = takeRows(rows);
        lineNo++; page.lines++;
        if (keep) lineBuf = [];
        const last = li === lines.length - 1, lead = li === 0 ? first : 0, aW = full - lead;
        let x0 = c.ml + o.indent + lead, extra = 0;
        const w = widthOf(lt, o.sc), al = o.align || c.align;
        if (al === 'center') x0 += (aW - w) / 2; else if (al === 'right') x0 += aW - w;
        else if (al === 'justify' && !last) { const ns = lt.filter((t) => t.ch === ' ').length; if (ns) extra = Math.min(6, (aW - w) / ns); }
        if (li === 0 && o.marker) o.marker(base, lineNo);
        if (o.quote) { const lo = base - 0.35 * cap; add([[c.ml + 1.2, lo], [c.ml + 1.2, lo + lineStep * rows]]); }
        const r = drawTokens(lt, x0, base, o.sc, lineNo, extra, { bold: o.bold });
        if (o.underline && lt.length) add([[r.x0, base - 0.3 * cap * o.sc], [r.x1, base - 0.3 * cap * o.sc]]);
        flushLine();
        if (below) row = Math.min(rowsPerPage, row + below);
        wordCount += lt.filter((t, k) => t.ch !== ' ' && (k === 0 || lt[k - 1].ch === ' ')).length;
      });
      if (+c.paraSp > 0) row += Math.round(c.paraSp);
    };

    /* ----- pictures and schemes: ![подпись](id) → c.figs[id] = {w, h, items: [{pts, closed} | {text, x, y, size}]} (mm, y up) */
    const badFigs = [];
    const figure = (b) => {
      const f = c.figs && c.figs[b.id];
      if (!f || !(f.w > 0) || !(f.h > 0)) { badFigs.push({ at: b.at, id: b.id }); takeRows(1); lineNo++; page.lines++; return; }
      const avail = PW - c.ml - c.mr, maxH = Math.max(lineStep, (rowsPerPage - 1) * lineStep + 1.35 * cap - (b.cap ? lineStep : 0));
      const k = Math.min(1, avail / f.w, maxH / f.h), fw = f.w * k, fh = f.h * k;
      const n = Math.max(1, Math.ceil((fh - 1.35 * cap) / lineStep - 1e-9) + 1);
      const last = takeRows(n); lineNo++; page.lines++;
      const top = last + (n - 1) * lineStep + cap, y0 = top - fh;
      const x0 = f.align === 'left' ? c.ml : c.ml + (avail - fw) / 2;
      for (const it of f.items || []) {
        inkColor = /^#[0-9a-f]{6}$/i.test(it.color || '') ? it.color.toLowerCase() : null;
        if (it.pts && it.pts.length > 1) add(it.pts.map((q) => wobble(x0 + q[0] * k, y0 + q[1] * k)), { closed: !!it.closed });
        else if (it.text) {
          // подпись не должна уходить за правое поле листа: при нехватке места чуть уменьшаем, затем сдвигаем влево
          const toks = inline(it.text, vars);
          let sc = Math.max(0.3, ((+it.size || cap) * k) / cap);
          let xT = x0 + it.x * k;
          const right = PW - c.mr;
          let w = widthOf(toks, sc);
          if (xT + w > right && w > 0) { sc = Math.max(0.2, sc * ((right - xT) / w)); w = widthOf(toks, sc); }
          if (xT + w > right) xT = Math.max(c.ml, right - w);
          drawTokens(toks, xT, y0 + it.y * k, sc, 700000 + lineNo * 13 + (f.items.indexOf(it) % 13));
        }
        inkColor = null;
      }
      page.marks.push({ x: x0, w: fw, b: y0, h: fh, si: b.at, n: 0, fig: b.id });
      if (b.cap) {
        const toks = inline(b.cap, vars, (i) => b.capAt + i);
        let sc = 0.85, w = widthOf(toks, sc);
        if (w > avail && w > 0) { sc = sc * (avail / w); w = widthOf(toks, sc); } // длинная подпись – чуть меньше, но в поле
        const base = takeRows(1); lineNo++; page.lines++;
        drawTokens(toks, c.ml + Math.max(0, (avail - w) / 2), base, sc, lineNo);
      }
    };

    /* ----- встроенный SVG: <svg>…</svg> в тексте конспекта → рисунок пером ----- */
    // SVG-текст рисуем тем шрифтом, который выбран в настройках конспекта
    const svgGlyph = (ch) => {
      const g = glyph(ch); // учитывает выбранный шрифт, режим (skeleton/hatch) и кэш
      if (!g) return null;
      // переводим в единицы «высота заглавной = 8», как у встроенного GP.font.glyph
      const r = { w: g.adv * 8, strokes: g.strokes.map((s) => ({ pts: s.pts.map((p) => [p[0] * 8, p[1] * 8]), closed: s.closed })) };
      if (g.j && (g.j.ex || g.j.en)) { // ручные точки стыка из редактора почерка – для соединений букв в надписях
        r.j = {};
        if (g.j.ex) r.j.ex = [g.j.ex[0] * 8, g.j.ex[1] * 8];
        if (g.j.en) r.j.en = [g.j.en[0] * 8, g.j.en[1] * 8];
      }
      return r;
    };
    // импорт SVG-картинки + вписывание в поле + обрезка + ручное растягивание фигур (атрибут grow).
    // Без постановки на страницу: возвращает { ps, f, k, fw, fh } или { err }.
    const svgFit = (b) => {
      // поворот рисунка: <svg rotate="90|180|270" …>
      let rot = 0;
      { const m = /<svg[^>]*?\brotate\s*=\s*["']?(-?\d+)/i.exec(b.text); if (m) rot = parseInt(m[1], 10); }
      // масштаб от вписанного: <svg svgScale="0.8"> – доля ширины поля (100% = вписано в поле)
      let scale = 1;
      { const m = /<svg[^>]*?\bsvgScale\s*=\s*["']?([\d.]+)/i.exec(b.text); if (m) scale = Math.max(0.05, Math.min(4, parseFloat(m[1]) || 1)); }
      // положение на строке: <svg svgAlign="left|center|right"> (по умолчанию по центру)
      let align = 'center';
      { const m = /<svg[^>]*?\bsvgAlign\s*=\s*["']?(left|right|center)/i.exec(b.text); if (m) align = m[1].toLowerCase(); }
      // межстрочный интервал многострочных надписей внутри картинки: <svg svgLineSp="1.4"> (1 = как в файле)
      let lineSp = 1;
      { const m = /<svg[^>]*?\bsvgLineSp\s*=\s*["']?([\d.]+)/i.exec(b.text); if (m) lineSp = Math.max(0.5, Math.min(3, parseFloat(m[1]) || 1)); }
      // высота заглавных букв надписей внутри картинки, мм: <svg svgCap="2.5"> (по умолчанию – как в конспекте)
      let svgCap = 0;
      { const m = /<svg[^>]*?\bsvgCap\s*=\s*["']?([\d.]+)/i.exec(b.text); if (m) svgCap = Math.max(0.5, Math.min(15, parseFloat(m[1]) || 0)); }
      // обрезка рамкой из редактора: <svg crop="x0 y0 x1 y1"> (мм, в системе координат импортированного рисунка)
      let crop = null;
      { const m = /<svg[^>]*?\bcrop\s*=\s*["']([^"']+)["']?/i.exec(b.text); if (m) { const v = m[1].split(/[,\s]+/).filter(Boolean).map(Number); if (v.length === 4 && v.every(isFinite)) crop = v; } }
      // ручное растягивание фигур под текст в ширину: <svg grow="x,y;x,y"> (точки внутри фигур, мм, как crop)
      const growPts = GP.growPtsOf(b.text);
      // По умолчанию высоту текста конспекта получает ОСНОВНОЙ текст схемы — самый частый
      // кегль, а не редкий крупный заголовок. При явном svgCap сохраняем прежнюю логику:
      // заданная высота относится к максимальному кеглю.
      let domFS = 0, maxFS = 0;
      const fsCount = new Map();
      for (const mm of b.text.matchAll(/font-size\s*[=:]\s*["']?([\d.]+)/gi)) {
        const fs = parseFloat(mm[1]) || 0;
        if (!(fs > 0)) continue;
        maxFS = Math.max(maxFS, fs);
        fsCount.set(fs, (fsCount.get(fs) || 0) + 1);
      }
      if (svgCap > 0) domFS = maxFS;
      else {
        let best = 0;
        for (const [fs, n] of fsCount) if (n > best || (n === best && (!domFS || fs < domFS))) { domFS = fs; best = n; }
      }
      let ps = [], f = null;
      const doImport = (normH) => {
        const r = GP.importSVG(b.text, { glyph: svgGlyph, normTextH: normH, normFS: domFS, rotate: rot, lineSp, keepGeom: true, // keepGeom: фигуры картинки остаются как в файле
          joinInfo: { on: connectOn, cyr: joinCyr, lat: joinLat, mine: !!(font && font.mine) }, // соединения букв в надписях – как в тексте конспекта
          spCyr: ls, spLat: lsLat, spNoteCap: cap }); // межбуквенный интервал надписей – ровно как в тексте конспекта
        ps = r.paths || [];
        if (r.warnings && r.warnings.length) badFigs.push({ at: b.at, id: 'svg: ' + r.warnings.join('; ') });
        f = G.bbox(ps);
      };
      const avail = PW - c.ml - c.mr, maxH = Math.max(lineStep, (rowsPerPage - 1) * lineStep + 1.35 * cap);
      let k;
      if (domFS > 0) {
        // неподвижная точка: пересчёт текста (normTextH = cap/k) меняет габарит рисунка,
        // поэтому импорт повторяем, пока масштаб не перестанет меняться – иначе картинка вылезала за поля
        k = 1;
        for (let it = 0; it < 5; it++) {
          try { doImport((svgCap || cap) / k); } catch (e) { return { err: e && e.message ? e.message : String(e) }; }
          if (!f || !(f.w > 0) || !(f.h > 0)) return { err: 'пустой рисунок' };
          const k2 = Math.min(avail / f.w, maxH / f.h, 10);
          if (Math.abs(k2 - k) < 1e-3 || it === 4) { k = k2; break; }
          k = k2;
        }
      } else {
        try { doImport(svgCap || cap); } catch (e) { return { err: e && e.message ? e.message : String(e) }; }
        if (!f || !(f.w > 0) || !(f.h > 0)) return { err: 'пустой рисунок' };
        k = Math.min(avail / f.w, maxH / f.h, 10);
      }
      // пользовательский масштаб: вписываем в поле и по высоте страницы – чтобы не сломать вёрстку
      if (Math.abs(scale - 1) > 1e-3) k = Math.min(k * scale, maxH / f.h);
      if (crop) {
        ps = G.clipRect(ps, Math.min(crop[0], crop[2]), Math.min(crop[1], crop[3]), Math.max(crop[0], crop[2]), Math.max(crop[1], crop[3]));
        f = ps.length ? G.bbox(ps) : null;
        if (!f || !(f.w > 0) || !(f.h > 0)) return { err: 'после обрезки рисунок пуст' };
      }
      if (growPts.length && GP.growTextAt) { GP.growTextAt(ps, growPts); f = G.bbox(ps); } // фигуры растянуты под текст в ширину
      const total = ps.reduce((a, p) => a + p.pts.length, 0);
      if (total > 150000) return { err: 'слишком детальный рисунок (' + total + ' точек > 150000) – упростите SVG' };
      return { ps, f, k, fw: f.w * k, fh: f.h * k };
    };
    const svgFigure = (b) => {
      const fail = (msg) => { badFigs.push({ at: b.at, id: 'svg: ' + msg }); takeRows(1); lineNo++; page.lines++; };
      const r = svgFit(b);
      if (r.err) { fail(r.err); return; }
      const { ps, f, k, fw, fh } = r;
      const alignM = /<svg[^>]*?\bsvgAlign\s*=\s*["']?(left|right|center)/i.exec(b.text);
      const align = alignM ? alignM[1].toLowerCase() : 'center';
      const avail = PW - c.ml - c.mr;
      const n = Math.max(1, Math.ceil((fh - 1.35 * cap) / lineStep - 1e-9) + 1);
      const last = takeRows(n); lineNo++; page.lines++;
      const top = last + (n - 1) * lineStep + cap, y0 = top - fh;
      const x0 = align === 'left' ? c.ml : align === 'right' ? c.ml + avail - fw : c.ml + (avail - fw) / 2;
      for (const p of ps) {
        if (!p.pts || p.pts.length < 2) continue;
        inkColor = /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color.toLowerCase() : null;
        add(p.pts.map((q) => wobble(x0 + (q[0] - f.x0) * k, y0 + (q[1] - f.y0) * k)), { closed: !!p.closed, layer: p.layer || 'svg' });
        inkColor = null;
      }
      page.marks.push({ x: x0, w: fw, b: y0, h: fh, si: b.at, n: 0, fig: 'svg' });
    };

    for (const b of blocks) {
      if (b.t === 'blank') { if (row > 0) { page.marks.push({ x: c.ml, w: 0, b: baselines[Math.min(row, rowsPerPage - 1)], h: cap, si: b.at, n: 0 }); row++; lineNo++; } prevBlank = true; continue; }
      if (b.t === 'fig') { figure(b); prevBlank = false; continue; }
      if (b.t === 'svg') { svgFigure(b); prevBlank = false; continue; }
      if (b.t === 'page') { if (page.lines || row) newPage(); prevBlank = true; continue; }
      if (b.t === 'rule') {
        const base = takeRows(1); lineNo++; page.lines++;
        const y = base + 0.4 * cap; add([[c.ml, y], [PW - c.mr, y]]); page.marks.push({ x: c.ml, w: PW - c.mr - c.ml, b: base, h: cap, si: b.at, n: 3 }); prevBlank = false; continue;
      }
      if (b.t === 'h') {
        const sc = b.level === 1 ? c.h1 : b.level === 2 ? c.h2 : c.h3;
        textLines(inline(b.text, vars, (i) => srcAt(b, i)), { sc, indent: 0, align: b.level === 1 && c.h1Center ? 'center' : 'left', underline: b.level === 1 && c.h1Underline, bold: b.level >= 2 && (!font || font.kind === 'stroke') });
        prevBlank = false; continue;
      }
      if (b.t === 'li') {
        const lvl = b.level, step = 6, ind = (lvl + 1) * step;
        textLines(inline(b.text, vars, (i) => srcAt(b, i)), {
          sc: 1, indent: ind,
          marker: (base, lid) => {
            if (b.bullet) {
              const cx = c.ml + lvl * step + 1.6, cy = base + 0.35 * cap, r = 0.28 * cap * (lvl % 2 ? 0.7 : 1), pts = [];
              for (let k = 0; k < 12; k++) pts.push([cx + r * Math.cos((k / 12) * 6.2832), cy + r * Math.sin((k / 12) * 6.2832)]);
              add(pts, { closed: true });
            } else drawTokens(inline(b.num, vars, (i) => b.numAt + i), c.ml + lvl * step, base, 1, lid);
          },
        });
        prevBlank = false; continue;
      }
      if (b.t === 'quote') { textLines(inline(b.text, vars, (i) => srcAt(b, i)), { sc: 1, indent: 5, quote: true }); prevBlank = false; continue; }
      if (b.t === 'table') {
        const isSep = (r) => r.every((x) => /^:?-+:?$/.test(x));
        const sepRow = b.rows.find(isSep), rowIdx = b.rows.map((r, k) => k).filter((k) => !isSep(b.rows[k])), rows = rowIdx.map((k) => b.rows[k]);
        const hasHeader = !!sepRow && b.rows.indexOf(sepRow) === 1;
        const nc = Math.max(...rows.map((r) => r.length));
        const al = Array.from({ length: nc }, (_, i) => { const s = sepRow ? sepRow[i] || '' : ''; return s.startsWith(':') && s.endsWith(':') ? 'center' : s.endsWith(':') ? 'right' : 'left'; });
        const cells = rows.map((r, ri) => Array.from({ length: nc }, (_, i) => { const ats = b.cellAt[rowIdx[ri]] || [], t = inline(r[i] || '', vars, ats[i] !== undefined ? (q) => ats[i] + q : undefined); if (hasHeader && ri === 0) t.forEach((q) => (q.b = true)); return t; }));
        const pad = 1.6, avail = PW - c.ml - c.mr;
        const nat = Array.from({ length: nc }, (_, i) => Math.max(6, ...cells.map((r) => widthOf(r[i], 1))));
        // Текст таблицы всегда полного размера (как остальной конспект).
        // Влезает – как раньше, одна строка в ячейке; не влезает – колонки сжимаются
        // пропорционально, а слова переносятся внутри ячеек (перекрытия нет: слишком
        // длинное единственное слово чуть ужимается по ширине, как подписи рисунков).
        let colW, cellLines = null;
        if (nat.reduce((a, v) => a + v, 0) + nc * 2 * pad <= avail) {
          colW = nat.map((v) => v + 2 * pad);
        } else {
          // колонки уже «честной» доли поля остаются натуральной ширины (без переноса),
          // оставшееся место делится между широкими пропорционально их естественной ширине
          const fair = avail / nc;
          let rest = avail; const wide = [];
          colW = nat.map((v, i) => { const w = v + 2 * pad; if (w <= fair) { rest -= w; return w; } wide.push(i); return 0; });
          const natWide = wide.reduce((a, i) => a + (nat[i] + 2 * pad), 0);
          for (const i of wide) colW[i] = (rest * (nat[i] + 2 * pad)) / natWide;
          cellLines = cells.map((r) => r.map((toks, i) => wrap(toks, Math.max(4, colW[i] - 2 * pad), Math.max(4, colW[i] - 2 * pad), 1)));
        }
        const tw = colW.reduce((a, v) => a + v, 0), x0 = c.ml;
        const tStep = +c.tableStep >= 0.5 ? +c.tableStep : lineStep;  // свой интервал внутри таблиц (0/мало = как у строк)
        for (let ri = 0; ri < cells.length; ri++) {
          const r = cells[ri];
          const lns = cellLines ? cellLines[ri] : r.map((t) => [t]); // строки внутри каждой ячейки
          const n = Math.max(1, ...lns.map((a) => a.length));         // высота строки таблицы (в строках)
          const topPad = Math.max(0.62 * tStep, 1.05 * cap), bottomPad = 0.38 * tStep;
          // Резервируем реальную высоту: маленький tableStep действительно уплотняет таблицу,
          // большой – раздвигает её. Буквы не пересекаются с верхней границей даже при шаге < cap.
          const gridN = Math.max(1, Math.ceil(((n - 1) * tStep + topPad + bottomPad) / lineStep - 1e-9));
          const base = takeRows(gridN); lineNo++; page.lines++;
          if (keep) lineBuf = [];
          // takeRows(n) возвращает базовую линию НИЖНЕЙ строки: первая строка ячейки
          // должна быть выше неё на (n - 1) шагов, а не ниже. Границы охватывают весь
          // многострочный текст и не сдвигаются вниз на следующий абзац.
          const bottom = base - bottomPad, top = base + (n - 1) * tStep + topPad;
          if (row === gridN) add([[x0, top], [x0 + tw, top]]); // первая строка таблицы на этой странице
          add([[x0, bottom], [x0 + tw, bottom]]);
          let xx = x0;
          for (let i = 0; i < nc; i++) {
            add([[xx, bottom], [xx, top]]);
            const inner = colW[i] - 2 * pad;
            for (let li = 0; li < lns[i].length; li++) { // ячейки выравнены по верху строки
              const lt = lns[i][li];
              if (!lt.length) continue;
              let sc = 1, w = widthOf(lt, 1);
              if (w > inner && w > 0) { sc = Math.max(0.3, inner / w); w *= sc; }
              const tx = xx + pad + (al[i] === 'center' ? (inner - w) / 2 : al[i] === 'right' ? inner - w : 0);
              drawTokens(lt, tx, base + (n - 1 - li) * tStep, sc, lineNo * 31 + i + li * 7);
            }
            xx += colW[i];
          }
          add([[xx, bottom], [xx, top]]);
          flushLine();
        }
        prevBlank = false; continue;
      }
      textLines(inline(b.text, vars, (i) => srcAt(b, i)), { sc: 1, indent: 0, first: prevBlank || c.keepBreaks === false ? +c.indent || 0 : 0 });
      prevBlank = false;
    }

    /* ----- headers / page numbers ----- */
    const total = pages.length, savedLine = lineNo;
    for (const p of pages) {
      page = p; lineNo = 1e9;        // decorations ignore "start from line"
      const dec = (str, y, align) => {
        vars.page = String(c.pageNumStart + p.idx); vars.pages = String(c.pageNumStart + total - 1);
        const toks = inline(str, vars), sc = 0.8, w = widthOf(toks, sc);
        const xx = align === 'center' ? (PW - w) / 2 : align === 'right' ? PW - c.mr - w : c.ml;
        const st = p.paths.length;
        drawTokens(toks, xx, y, sc, 900000 + p.idx);
        for (let i = st; i < p.paths.length; i++) p.paths[i].seg = p.idx * 10000 + 9999;
      };
      if (c.pageNum !== 'none') {
        const y = c.pageNum.startsWith('top') ? PH - Math.max(2, c.mt / 2) - cap * 0.3 : Math.max(1.5, c.mb / 2 - cap * 0.3);
        dec('{{page}}', y, c.pageNum.endsWith('right') ? 'right' : 'center');
      }
      if (c.header) dec(c.header, PH - Math.max(2, c.mt / 2) - cap * 0.3, 'left');
    }
    lineNo = savedLine;
    for (const p of pages) for (const q of p.paths) { const m = segMsgs.get(q.seg); if (m) q.segPause = m; }

    // «ластик» правки листа: стёртые штрихи убираются из путей, но помнятся в gone – в редакторе их видно и их можно вернуть
    const goneSet = c.erased && c.erased.length ? new Set(c.erased) : null;
    const res = {
      pages: pages.map((p) => {
        let gone = [];
        if (goneSet) { const keep = []; for (const q of p.paths) (goneSet.has(N.pathHash(q)) ? gone : keep).push(q); p.paths = keep; }
        return { paths: p.paths, lines: p.lines, marks: p.marks, gone };
      }), nPages: pages.length, PW, PH,
      missing: [...missing], fallback: [...fallback], mathErrs, badFigs, rowsPerPage, baselines, lineCount: lineNo, wordCount,
    };
    // ручное растягивание фигуры под текст (кнопка в редакторе): точка на странице (мм) ->
    // новое значение атрибута grow (тогл: повторный клик по фигуре снимает растягивание).
    // Проверяет, что под точкой есть фигура с не влезающим текстом; иначе null.
    res.svgGrowAt = (si, px, py) => {
      const b = blocks.find((q) => q.t === 'svg' && q.at === si);
      let m = null;
      for (const p of pages) { m = (p.marks || []).find((q) => q.fig === 'svg' && q.si === si); if (m) break; }
      if (!b || !m) return null;
      const r = svgFit(b);
      if (r.err || !r.f) return null;
      const qx = r.f.x0 + (px - m.x) / r.k, qy = r.f.y0 + (py - m.b) / r.k; // страница -> импортированные мм
      const pts = GP.growPtsOf(b.text);
      const hit = pts.findIndex((p) => Math.hypot(p.x - qx, p.y - qy) < 2.5);
      if (hit >= 0) { pts.splice(hit, 1); return { val: pts.length ? pts.map((p) => p.x + ',' + p.y).join(';') : null, removed: true }; }
      if (!GP.growTextAt(r.ps, [{ x: qx, y: qy }])) return null; // нет фигуры с не влезающим текстом
      pts.push({ x: +qx.toFixed(2), y: +qy.toFixed(2) });
      return { val: pts.map((p) => p.x + ',' + p.y).join(';'), removed: false };
    };
    return res;
  };

  /** отпечаток штриха для «ластика»: устойчив к дрожанию руки, но различает разные штрихи на странице */
  N.pathHash = (p) => {
    const pts = p.pts;
    if (!pts || !pts.length) return 'e';
    const r = (v) => Math.round(v * 2) / 2; // 0.5 мм
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let h = 0;
    const mix = (s) => { for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; };
    mix(pts.length); mix(p.closed ? 1 : 0); mix(p.color || '');
    mix(r(pts[0][0]) + ',' + r(pts[0][1])); mix(r(pts[pts.length - 1][0]) + ',' + r(pts[pts.length - 1][1]));
    mix(Math.round(len));
    return 'h' + (h >>> 0).toString(36);
  };

  /** layout → paths of the selected page (cfg.page: 0 = all pages) */
  N.pathsFor = (cfg) => {
    const r = N.layout(cfg);
    const sel = +cfg.page || 0;
    const pages = sel > 0 ? [r.pages[Math.min(sel, r.nPages) - 1]] : r.pages;
    return { paths: pages.flatMap((p) => p.paths), info: r };
  };
})();
