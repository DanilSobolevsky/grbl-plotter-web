/* «Мой почерк»: a handwriting font made from a photo or scan of a sheet written by hand.
   1. Template – A4 with a cell for every letter (print it, or let the plotter draw it).
   2. Photo – the 4 round marks in the corners are found, the sheet is straightened, every cell is cut out.
   3. The ink of each letter is thinned to its centre line and turned into pen strokes in the order a hand writes them.
   Every new scan of the same page adds one more sample of each letter: the font writes a different one each time,
   so the text looks written, not printed («дообучение» – the more samples, the more natural). */
(function () {
  const GP = globalThis.GP, { $, esc } = GP.ui || {};
  const A = GP.app || {}, S = A.S, FN = GP.fonts, toast = GP.toast || ((m, bad) => console[bad ? 'error' : 'log'](m));
  const M = (GP.myFont = {});

  /* ================================================================== template geometry (mm, y down) */
  const T = {
    W: 210, H: 297,
    marks: [[14, 14], [196, 14], [14, 283], [196, 283]], markR: 4,
    idSq: [[94, 10], [102, 10], [110, 10]], idS: 4.5,
    // Pages after the original three carry a six-bit page number on a second row.
    idBin: [[94, 18], [102, 18], [110, 18], [118, 18], [126, 18], [134, 18]],
    x0: 20, y0: 30, cols: 7, rows: 9, cw: 24.3, ch: 27.9,
    lab: 5.5, // label band above the writing box
    cap: 11, base: 15, // in the writing box: baseline 15 mm below its top, capital letters 11 mm high
  };
  const DEFAULT_PAGES = [
    { name: 'Строчные', chars: [...'абвгдеёжзийклмнопрстуфхцчшщъыьэюя0123456789.,:;!?-()«»"№%+=/*<>'] },
    { name: 'Заглавные', chars: [...'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯABCDEFGHIJKLMNOPQRSTUVWXYZ[]@&'] },
    { name: 'Латиница', chars: [...'abcdefghijklmnopqrstuvwxyz'] },
  ];
  const LATIN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  M.LANGUAGES = [
    { code: 'ru', name: 'Русский', chars: 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя' },
    { code: 'en', name: 'English', chars: LATIN },
    { code: 'zh', name: '中文', chars: '的一是不了人我在有他這中大來上國個到說們為子和你地出道也時年得就那要下以生會自著去之過家學對可她里後小麼心多天而能好都然沒日於起還發成事只作當想看文無開手十用主行方又如前所本見經頭面公同三已老從動兩長知民樣現分將外但身些與高意進法此月正兒世點全少明四因回門女五官愛畫' },
    { code: 'zh-Hans', name: '中文（简体）', chars: '的一是不了人我在有他这中大来上国个到说们为子和你地出道也时年得就那要下以生会自着去之过家学对可她里后小么心多天而能好都然没日于起还发成事只作当想看文无开手十用主行方又如前所本见经头面公同三已老从动两长知民样现分将外但身些与高意进法此月正儿世点全少明四因回门女五官爱画' },
    { code: 'hi', name: 'हिन्दी', chars: 'अआइईउऊऋएऐओऔकखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहक्षत्रज्ञ०१२३४५६७८९' },
    { code: 'es', name: 'Español', chars: LATIN + 'ÁÉÍÓÚÜÑáéíóúüñ¿¡' },
    { code: 'ar', name: 'العربية', chars: 'ابتثجحخدذرزسشصضطظعغفقكلمنهويءأإآؤئلا٠١٢٣٤٥٦٧٨٩' },
    { code: 'fr', name: 'Français', chars: LATIN + 'ÀÂÄÇÉÈÊËÎÏÔŒÙÛÜŸàâäçéèêëîïôœùûüÿ' },
    { code: 'bn', name: 'বাংলা', chars: 'অআইঈউঊঋএঐওঔকখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহড়ঢ়য়০১২৩৪৫৬৭৮৯' },
    { code: 'pt', name: 'Português', chars: LATIN + 'ÁÀÂÃÉÊÍÓÔÕÚÜÇáàâãéêíóôõúüç' },
    { code: 'id', name: 'Bahasa Indonesia', chars: LATIN },
  ];
  const COMMON = '0123456789.,:;!?-()«»"№%+=/*<>[]@&';
  const CAPACITY = T.cols * T.rows;
  const characters = (text) => {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(String(text || ''))].map((s) => s.segment);
    return Array.from(String(text || ''));
  };
  const unique = (chars) => [...new Set(chars.filter((ch) => ch && !/^\s+$/.test(ch)))];
  const paginate = (name, chars) => {
    const out = [];
    for (let i = 0; i < chars.length; i += CAPACITY) out.push({ name: name + (chars.length > CAPACITY ? ' · ' + (i / CAPACITY + 1) : ''), chars: chars.slice(i, i + CAPACITY) });
    return out;
  };
  M.templateLanguages = ['ru', 'en']; M.extraChars = '';
  M.PAGES = DEFAULT_PAGES.map((p) => ({ ...p, chars: p.chars.slice() }));
  /** Select alphabets for the handwriting sheets; custom characters are supported too. */
  M.setTemplate = (codes, extra = '') => {
    const selected = [...new Set((codes || []).filter((code) => M.LANGUAGES.some((l) => l.code === code)))];
    if (!selected.length) return false;
    const extras = unique(characters(extra));
    let pages;
    if (selected.length === 2 && selected.includes('ru') && selected.includes('en')) pages = DEFAULT_PAGES.map((p) => ({ ...p, chars: p.chars.slice() }));
    else {
      pages = [];
      selected.forEach((code, li) => {
        const lang = M.LANGUAGES.find((l) => l.code === code);
        const chars = unique(characters(lang.chars + (li === 0 ? COMMON : '')));
        pages.push(...paginate(lang.name, chars));
      });
    }
    if (extras.length) pages.push(...paginate('Дополнительные символы', extras));
    M.templateLanguages = selected; M.extraChars = extras.join(''); M.PAGES = pages;
    try { localStorage.setItem('gpw-myfont-template', JSON.stringify({ languages: selected, extra: M.extraChars })); } catch (e) {}
    return true;
  };
  try {
    const saved = JSON.parse(localStorage.getItem('gpw-myfont-template') || 'null');
    if (saved) M.setTemplate(saved.languages, saved.extra);
  } catch (e) {}
  const cell = (i) => { const c = i % T.cols, r = Math.floor(i / T.cols); const x = T.x0 + c * T.cw, y = T.y0 + r * T.ch; return { x, y, bx: x + 0.8, by: y + T.lab, bw: T.cw - 1.6, bh: T.ch - T.lab - 0.5 }; };
  M.cell = cell; M.T = T;

  /** template drawing as primitives: lines/polylines, filled circles, filled squares, little texts */
  function templateItems(p) {
    const P = M.PAGES[p], it = [];
    for (const m of T.marks) it.push({ disc: m, r: T.markR });
    T.idSq.forEach((q, k) => it.push({ sq: q, s: T.idS, fill: p < 3 && k === p }));
    if (p >= 3) { const code = p + 1; T.idBin.forEach((q, k) => it.push({ sq: q, s: T.idS, fill: !!(code & (1 << k)) })); }
    it.push({ text: `Мой почерк · ${P.name} (лист ${p + 1})`, x: 24, y: 13.5, size: 3.2 });
    it.push({ text: 'Каждый знак – в своей клетке, на точечной линии; не заезжайте на рамку.', x: 24, y: 24.5, size: 2.4 });
    P.chars.forEach((chr, i) => {
      const c = cell(i);
      it.push({ text: chr, x: c.x + 1.2, y: c.y + 4.2, size: 3.2, label: true });
      it.push({ rect: [c.bx, c.by, c.bw, c.bh] });
      const yb = c.by + T.base, yx = c.by + T.base - T.cap / 2, yc = c.by + T.base - T.cap;
      it.push({ line: [[c.bx, yb], [c.bx + 2.2, yb]] }, { line: [[c.bx + c.bw - 2.2, yb], [c.bx + c.bw, yb]] });
      it.push({ dots: [c.bx + 3, c.bx + c.bw - 3, yb], step: 1.6 }, { dots: [c.bx + 3, c.bx + c.bw - 3, yx], step: 3.2 }, { dots: [c.bx + 3, c.bx + c.bw - 3, yc], step: 4.8 });
    });
    return it;
  }
  /** printable SVG page */
  function templateSVG(p) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297"><rect width="210" height="297" fill="#fff"/>`;
    for (const t of templateItems(p)) {
      if (t.disc) s += `<circle cx="${t.disc[0]}" cy="${t.disc[1]}" r="${t.r}" fill="#000"/>`;
      else if (t.sq) s += `<rect x="${t.sq[0]}" y="${t.sq[1]}" width="${t.s}" height="${t.s}" fill="${t.fill ? '#000' : 'none'}" stroke="#000" stroke-width="0.35"/>`;
      else if (t.text) s += `<text x="${t.x}" y="${t.y}" font-family="Arial, sans-serif" font-size="${t.size}" fill="${t.label ? '#555' : '#222'}">${esc(t.text)}</text>`;
      else if (t.rect) s += `<rect x="${t.rect[0]}" y="${t.rect[1]}" width="${t.rect[2]}" height="${t.rect[3]}" fill="none" stroke="#888" stroke-width="0.3"/>`;
      else if (t.line) s += `<line x1="${t.line[0][0]}" y1="${t.line[0][1]}" x2="${t.line[1][0]}" y2="${t.line[1][1]}" stroke="#888" stroke-width="0.35"/>`;
      else if (t.dots) { for (let x = t.dots[0]; x <= t.dots[1]; x += t.step) s += `<circle cx="${x.toFixed(2)}" cy="${t.dots[2]}" r="0.18" fill="#aaa"/>`; }
    }
    return s + '</svg>';
  }
  M.templateSVG = templateSVG;
  /** the same page as pen paths for the plotter (y up, origin at the lower left corner of the sheet) */
  function templatePaths(p) {
    const out = [], Y = (y) => T.H - y, add = (pts, closed) => out.push(GP.geom.path(pts.map((q) => [q[0], Y(q[1])]), { closed: !!closed }));
    for (const t of templateItems(p)) {
      if (t.disc) for (let r = t.r; r > 0.2; r -= 0.45) { const pts = []; for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; pts.push([t.disc[0] + r * Math.cos(a), t.disc[1] + r * Math.sin(a)]); } add(pts, true); }
      else if (t.sq) { const [x, y] = t.sq, s = t.s; add([[x, y], [x + s, y], [x + s, y + s], [x, y + s]], true); if (t.fill) for (let k = 0.45; k < s; k += 0.45) add([[x + k, y], [x + k, y + s]]); }
      else if (t.text) { let x = t.x; const k = t.size; for (const ch of t.text) { const g = FN.glyph(null, ch); if (g) { for (const st of g.strokes) add(st.pts.map((q) => [x + q[0] * k, t.y - q[1] * k]), st.closed); x += g.adv * k; } else x += 0.5 * k; } }
      else if (t.rect) { const [x, y, w, h] = t.rect; add([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true); }
      else if (t.line) add(t.line);
      else if (t.dots) for (let x = t.dots[0]; x <= t.dots[1]; x += t.step) add([[x, t.dots[2]], [x + 0.15, t.dots[2]]]);
    }
    return out;
  }
  M.templatePaths = templatePaths;

  /* ================================================================== image processing */
  async function loadImage(src) {
    const blob = src instanceof Blob ? src : await (await fetch(src)).blob();
    const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(() => null);
    let img = bmp;
    if (!img) { img = new Image(); img.src = URL.createObjectURL(blob); await img.decode(); }
    const w0 = img.width, h0 = img.height, k = Math.min(1, 2600 / Math.max(w0, h0));
    const W = Math.round(w0 * k), H = Math.round(h0 * k);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data, gray = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) gray[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
    return { W, H, gray, canvas: c };
  }
  M.loadImage = loadImage;
  const otsu = (g) => {
    const h = new Float64Array(256); for (const v of g) h[Math.max(0, Math.min(255, v | 0))]++;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * h[i];
    let sB = 0, wB = 0, best = 0, th = 128; const n = g.length;
    for (let t = 0; t < 256; t++) { wB += h[t]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += t * h[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = t; } }
    return th;
  };
  /** the four round marks → their centres (image px), ordered TL, TR, BL, BR; null if not found */
  function findMarks(im) {
    const k = Math.min(1, 1000 / Math.max(im.W, im.H)), W = Math.round(im.W * k), H = Math.round(im.H * k), g = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = im.gray[Math.min(im.H - 1, Math.round(y / k)) * im.W + Math.min(im.W - 1, Math.round(x / k))];
    const th = otsu(g), dark = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) dark[i] = g[i] < th ? 1 : 0;
    const lab = new Int32Array(W * H), comps = []; let id = 0; const st = [];
    for (let i = 0; i < W * H; i++) {
      if (!dark[i] || lab[i]) continue;
      id++; lab[i] = id; st.push(i); let n = 0, sx = 0, sy = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
      while (st.length) { const j = st.pop(), x = j % W, y = (j / W) | 0; n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const q of [j - 1, j + 1, j - W, j + W]) if (q >= 0 && q < W * H && dark[q] && !lab[q] && Math.abs((q % W) - x) <= 1) { lab[q] = id; st.push(q); } }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1, fill = n / (bw * bh);
      if (n > 25 && bw / bh > 0.55 && bw / bh < 1.8 && fill > 0.55 && fill < 0.95 && bw < W * 0.12) comps.push({ x: sx / n / k, y: sy / n / k, r: (bw + bh) / 4 / k, n });
    }
    if (comps.length < 4) return null;
    // the four that span the biggest quadrilateral, of similar size
    const cand = comps.sort((a, b) => b.n - a.n).slice(0, 14);
    let best = null;
    const area = (q) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };
    for (let a = 0; a < cand.length; a++) for (let b = a + 1; b < cand.length; b++) for (let c = b + 1; c < cand.length; c++) for (let d = c + 1; d < cand.length; d++) {
      const q = [cand[a], cand[b], cand[c], cand[d]], rs = q.map((p) => p.r), rr = Math.max(...rs) / Math.min(...rs);
      if (rr > 1.8) continue;
      const cx = q.reduce((s, p) => s + p.x, 0) / 4, cy = q.reduce((s, p) => s + p.y, 0) / 4;
      const o = q.slice().sort((p1, p2) => Math.atan2(p1.y - cy, p1.x - cx) - Math.atan2(p2.y - cy, p2.x - cx));
      const ar = area(o); if (!best || ar > best.ar) best = { ar, q };
    }
    if (!best) return null;
    const q = best.q, byS = q.slice().sort((p1, p2) => p1.x + p1.y - (p2.x + p2.y)), TL = byS[0], BR = byS[3];
    const rest = q.filter((p) => p !== TL && p !== BR), TR = rest[0].x - rest[0].y > rest[1].x - rest[1].y ? rest[0] : rest[1], BL = rest[0] === TR ? rest[1] : rest[0];
    // the sheet may lie sideways: keep the order of the sheet, not of the photo (the page marks decide later)
    return [TL, TR, BL, BR].map((p) => [p.x, p.y]);
  }
  M.findMarks = findMarks;
  /** homography: maps sheet mm → image px from 4 point pairs */
  function homography(src, dst) {
    const Am = [], b = [];
    for (let i = 0; i < 4; i++) { const [x, y] = src[i], [u, v] = dst[i]; Am.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); Am.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }
    for (let c = 0; c < 8; c++) { // gauss
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(Am[r][c]) > Math.abs(Am[p][c])) p = r;
      [Am[c], Am[p]] = [Am[p], Am[c]]; [b[c], b[p]] = [b[p], b[c]];
      for (let r = 0; r < 8; r++) if (r !== c) { const f = Am[r][c] / Am[c][c]; for (let k = c; k < 8; k++) Am[r][k] -= f * Am[c][k]; b[r] -= f * b[c]; }
    }
    const h = b.map((v, i) => v / Am[i][i]);
    return (x, y) => { const w = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
  }
  M.homography = homography;
  const sampler = (im) => (x, y) => {
    if (x < 0 || y < 0 || x >= im.W - 1 || y >= im.H - 1) return 255;
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * im.W + x0, g = im.gray;
    return g[i] * (1 - fx) * (1 - fy) + g[i + 1] * fx * (1 - fy) + g[i + im.W] * (1 - fx) * fy + g[i + im.W + 1] * fx * fy;
  };
  /** Which template page: original one-hot marks, or binary marks for additional language pages. */
  function pageOf(im, H) {
    const s = sampler(im);
    const read = (squares) => squares.map(([x, y]) => { let a = 0, n = 0; for (let u = 0.25; u < 0.8; u += 0.1) for (let w = 0.25; w < 0.8; w += 0.1) { const p = H(x + u * T.idS, y + w * T.idS); a += s(p[0], p[1]); n++; } return a / n; });
    const bits = read(T.idBin), lo = Math.min(...bits), hi = Math.max(...bits);
    if (hi - lo > 35) {
      const threshold = (lo + hi) / 2;
      const code = bits.reduce((n, v, k) => n + (v < threshold ? 1 << k : 0), 0);
      if (code >= 4 && code <= M.PAGES.length) return code - 1;
    }
    const v = read(T.idSq), mn = Math.min(...v), i = v.indexOf(mn), others = v.filter((_, k) => k !== i);
    return Math.min(...others) - mn > 35 ? i : -1;
  }
  M.pageOf = pageOf;

  /* ----- one cell: ink → centre line → strokes (cap units, y up, baseline 0) */
  const PX = 10; // pixels per mm when cutting out a cell
  function cellInk(im, H, c) {
    const s = sampler(im), inset = 1.0, w = Math.round((c.bw - 2 * inset) * PX), h = Math.round((c.bh - 2 * inset) * PX);
    const g = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = H(c.bx + inset + x / PX, c.by + inset + y / PX); g[y * w + x] = s(p[0], p[1]); }
    const sorted = Float32Array.from(g).sort(), bg = sorted[Math.floor(sorted.length * 0.8)], dk = sorted[Math.min(sorted.length - 1, 6)];
    const th = Math.min(bg * 0.7, bg - 0.45 * (bg - dk));
    let ink = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) ink[i] = g[i] < th && bg - dk > 40 ? 1 : 0;
    // the printed baseline ticks at both sides of the box are not part of the letter
    const yb = (T.base - inset) * PX, tk = (2.6 - inset) * PX;
    for (let y = Math.max(0, Math.round(yb - 0.8 * PX)); y < Math.min(h, Math.round(yb + 0.8 * PX)); y++) for (let x = 0; x < w; x++) if (x < tk || x >= w - tk) ink[y * w + x] = 0;
    // drop specks (the printed dotted lines, dust) – components smaller than ~0.35 mm²
    const lab = new Int32Array(w * h); let id = 0;
    for (let i = 0; i < w * h; i++) {
      if (!ink[i] || lab[i]) continue;
      id++; const st = [i], list = []; lab[i] = id;
      while (st.length) { const j = st.pop(); list.push(j); const x = j % w; for (const q of [j - 1, j + 1, j - w, j + w, j - w - 1, j - w + 1, j + w - 1, j + w + 1]) if (q >= 0 && q < w * h && ink[q] && !lab[q] && Math.abs((q % w) - x) <= 1) { lab[q] = id; st.push(q); } }
      if (list.length < 0.14 * PX * PX) for (const j of list) ink[j] = 0;
    }
    // close tiny gaps of the pen line
    const morph = (src, grow) => { const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = grow ? 0 : 1; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; const b = X >= 0 && Y >= 0 && X < w && Y < h ? src[Y * w + X] : 0; if (grow ? b : !b) { v = grow ? 1 : 0; } } o[y * w + x] = v; } return o; };
    ink = morph(morph(ink, true), false);
    return { w, h, ink, gray: g, bg, inset };
  }
  /** Zhang–Suen thinning */
  function thin(img, w, h) {
    const a = img.slice(); let changed = true;
    const P = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? a[y * w + x] : 0);
    while (changed) {
      changed = false;
      for (let pass = 0; pass < 2; pass++) {
        const del = [];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (!a[y * w + x]) continue;
          const p = [P(x, y - 1), P(x + 1, y - 1), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1), P(x - 1, y + 1), P(x - 1, y), P(x - 1, y - 1)];
          const B = p.reduce((s, v) => s + v, 0); if (B < 2 || B > 6) continue;
          let Acount = 0; for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) Acount++;
          if (Acount !== 1) continue;
          if (pass === 0 ? p[0] * p[2] * p[4] || p[2] * p[4] * p[6] : p[0] * p[2] * p[6] || p[0] * p[4] * p[6]) continue;
          del.push(y * w + x);
        }
        if (del.length) { changed = true; for (const i of del) a[i] = 0; }
      }
    }
    return a;
  }
  /** skeleton pixels → polylines between end/junction points */
  function trace(sk, w, h) {
    const nb = (i) => { const x = i % w, y = (i / w) | 0, r = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && sk[Y * w + X]) r.push(Y * w + X); } return r; };
    const deg = new Map(); for (let i = 0; i < w * h; i++) if (sk[i]) deg.set(i, nb(i).length);
    const isNode = (i) => deg.get(i) !== 2;
    // junction pixels that touch each other form one node
    const nodeOf = new Map(), nodes = [];
    for (const [i] of deg) {
      if (!isNode(i) || nodeOf.has(i)) continue;
      const st = [i], list = []; nodeOf.set(i, nodes.length);
      while (st.length) { const j = st.pop(); list.push(j); for (const q of nb(j)) if (isNode(q) && deg.get(q) > 2 && deg.get(j) > 2 && !nodeOf.has(q)) { nodeOf.set(q, nodes.length); st.push(q); } }
      let sx = 0, sy = 0; for (const j of list) { sx += j % w; sy += (j / w) | 0; } nodes.push([sx / list.length, sy / list.length]);
    }
    const used = new Set(), out = [];
    const key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
    for (const [i] of deg) {
      if (!isNode(i)) continue;
      for (const n0 of nb(i)) {
        if (used.has(key(i, n0)) || (nodeOf.has(n0) && nodeOf.get(n0) === nodeOf.get(i))) continue;
        const pts = [nodes[nodeOf.get(i)]]; let prev = i, cur = n0; used.add(key(i, n0));
        for (let guard = 0; guard < w * h; guard++) {
          if (isNode(cur)) { pts.push(nodes[nodeOf.get(cur)]); break; }
          pts.push([cur % w, (cur / w) | 0]);
          const nx = nb(cur).filter((q) => q !== prev && !used.has(key(cur, q)));
          if (!nx.length) break;
          const q = nx.find((z) => isNode(z)) ?? nx[0]; used.add(key(cur, q)); prev = cur; cur = q;
        }
        if (pts.length > 1) out.push({ pts, a: nodeOf.get(i), b: isNode(cur) ? nodeOf.get(cur) : -1 });
      }
    }
    // closed loops without any node (о, 0 written in one go)
    for (const [i] of deg) {
      if (isNode(i) || [...nb(i)].every((q) => used.has(key(i, q)))) continue;
      const pts = [], start = i; let prev = -1, cur = i;
      for (let guard = 0; guard < w * h; guard++) {
        pts.push([cur % w, (cur / w) | 0]);
        const nx = nb(cur).filter((q) => q !== prev && !used.has(key(cur, q)));
        if (!nx.length) break; used.add(key(cur, nx[0])); prev = cur; cur = nx[0]; if (cur === start) { pts.push(pts[0]); break; }
      }
      if (pts.length > 3) out.push({ pts, loop: true });
    }
    // single isolated pixels (dots)
    for (const [i, d] of deg) if (d === 0) out.push({ pts: [[i % w, (i / w) | 0], [i % w + 0.6, (i / w) | 0]], dot: true });
    return out;
  }
  /** отбраковка обломков печатного шаблона, прошедших порог чернил: «усики» у базовой линии по краям клетки,
      фрагменты пунктирных линий (под базой и на верхе заглавных), и возврат буквы к её началу.
      Вход/выход – штрихи в cap-единицах (baseline 0, вверх), x может быть сдвинут – чистый результат сам сдвинут так, что x0 буквы ≈ 0.05. */
  M.cleanGlyph = (strokes) => {
    if (!strokes || !strokes.length) return strokes || [];
    const sp = (s) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of s.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } return { x0, x1, y0, y1 }; };
    const slen = (s) => { let L = 0; for (let i = 1; i < s.pts.length; i++) L += Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]); return L; };
    const flat = (b) => b.y1 - b.y0 <= 0.07;
    const isGuide = (s) => {
      const b = sp(s); if (!flat(b)) return false; const ym = (b.y0 + b.y1) / 2, L = slen(s);
      if (ym >= -0.62 && ym <= -0.42 && L >= 0.25) return true; // фрагмент пунктира в нижней зоне (под базой)
      if (ym >= -0.12 && ym <= 0.12 && L <= 0.62 && L >= 0.15 && ((b.x1 <= 0.30 && b.x1 - b.x0 >= 0.05) || (b.x0 >= 1.55 && b.x1 - b.x0 >= 0.04))) return true; // «усы» у базы по краям клетки
      if (ym >= 1.05 && ym <= 1.35 && b.x0 >= 1.0 && L >= 0.12 && L <= 0.62) return true; // фрагмент линии верха заглавных справа
      return false;
    };
    let out = strokes.filter((s) => !isGuide(s));
    if (!out.length) out = strokes.slice(); // не нашлось буквы – оставить как есть, пусть пользователь снимет галочку
    // опора – самый длинный штрих; буква начинается с его левого края
    const main = out.reduce((a, b) => (slen(b) > slen(a) ? b : a));
    const mb = sp(main), dx = mb.x0 - 0.05;
    out = out.map((s) => ({ pts: s.pts.map((p) => [p[0] - dx, p[1]]), closed: !!s.closed }));
    // всё, что осталось левее буквы, – мусор (клочок линии, случайная точка)
    out = out.filter((s) => sp(s).x1 >= -0.03);
    // кластер вокруг главного штриха: растём от его рамки; оторвавшиеся кусочки в нижней зоне – мусор
    let cl = { ...mb };
    const tol = 0.25;
    for (let grow = true; grow;) {
      grow = false;
      for (const s of out) {
        const b = sp(s); if (b.x1 < cl.x0 - tol || b.x0 > cl.x1 + tol || b.y1 < cl.y0 - tol || b.y0 > cl.y1 + tol) continue;
        const n = { x0: Math.min(cl.x0, b.x0), x1: Math.max(cl.x1, b.x1), y0: Math.min(cl.y0, b.y0), y1: Math.max(cl.y1, b.y1) };
        if (n.x0 !== cl.x0 || n.x1 !== cl.x1 || n.y0 !== cl.y0 || n.y1 !== cl.y1) { cl = n; grow = true; }
      }
    }
    out = out.filter((s) => { const b = sp(s); if (b.x1 < cl.x0 - tol || b.x0 > cl.x1 + tol || b.y1 < cl.y0 - tol || b.y0 > cl.y1 + tol) return !(b.y0 >= -0.65 && b.y1 <= 0.18); return true; });
    return out;
  };
  const smooth = (pts) => { if (pts.length < 4) return pts; const o = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) o.push([(pts[i - 1][0] + 2 * pts[i][0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * pts[i][1] + pts[i + 1][1]) / 4]); o.push(pts[pts.length - 1]); return o; };
  const plen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
  /** one cell → glyph {adv, strokes} in cap units, or null when the cell is empty */
  function cellGlyph(im, H, c) {
    const ci = cellInk(im, H, c), { w, h, ink, inset } = ci;
    let n = 0; for (const v of ink) n += v; if (n < 0.14 * PX * PX) return { empty: true, ci };
    const sk = thin(ink, w, h);
    let segs = trace(sk, w, h);
    // prune short spurs (thinning artefacts), keep dots
    const cnt = new Map(); for (const s of segs) for (const e of [s.a, s.b]) if (e !== undefined && e >= 0) cnt.set(e, (cnt.get(e) || 0) + 1);
    segs = segs.filter((s) => s.dot || s.loop || !(plen(s.pts) < 1.2 * PX && ((cnt.get(s.a) || 0) > 2 || (cnt.get(s.b) || 0) > 2) && ((cnt.get(s.a) || 0) === 1 || (cnt.get(s.b) || 0) === 1 || s.b < 0)));
    const capPx = T.cap * PX, baseY = (T.base - inset) * PX;
    const toCap = (p) => [p[0] / capPx, (baseY - p[1]) / capPx];
    let strokes = segs.map((s) => ({ pts: GP.geom.simplifyPts(smooth(smooth(s.pts)).map(toCap), 0.012), closed: false })).filter((s) => s.pts.length > 1);
    strokes = GP.strokes.chain(strokes, 0.06, 0.9, 0.5).map((s) => ({ pts: s.closed ? s.pts.concat([s.pts[0]]) : s.pts, closed: false }));
    strokes = M.cleanGlyph(strokes);
    let x0 = Infinity, x1 = -Infinity; for (const s of strokes) for (const p of s.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
    if (!isFinite(x0)) return { empty: true, ci };
    const lb = 0.05; strokes = strokes.map((s) => ({ pts: s.pts.map((p) => [+(p[0] - x0 + lb).toFixed(4), +p[1].toFixed(4)]), closed: false }));
    return { adv: +(x1 - x0 + 2 * lb + 0.06).toFixed(3), strokes, ci, x0: x0 - lb };
  }
  M.cellGlyph = cellGlyph;
  /** whole sheet → {page, glyphs: [{ch, g}]} */
  M.readSheet = (im, corners, page) => {
    const H = homography(T.marks, corners);
    if (page === undefined || page < 0) page = pageOf(im, H);
    if (page < 0) page = 0;
    const res = M.PAGES[page].chars.map((ch, i) => ({ ch, ...cellGlyph(im, H, cell(i)) }));
    return { page, cells: res, H };
  };

  /* ================================================================== fonts: storage and registration */
  const KEY = 'gpw-myfonts', Q = 500;
  const enc = (pts) => { const a = []; let px = 0, py = 0; for (const p of pts) { const x = Math.round(p[0] * Q), y = Math.round(p[1] * Q); if (a.length && x === px && y === py) continue; a.push(x - px, y - py); px = x; py = y; } return a.join(','); };
  const dec = (s) => { const a = s.split(',').map(Number), pts = []; let x = 0, y = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; y += a[i + 1]; pts.push([x / Q, y / Q]); } return { pts, closed: false }; };
  M.list = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  const saveAll = (arr) => { try { localStorage.setItem(KEY, JSON.stringify(arr)); return true; } catch (e) { toast('Не удалось сохранить шрифт: ' + e.message, true); return false; } };
  function register(f) {
    const cache = new Map(), G = f.glyphs;
    const font = {
      kind: 'stroke', name: f.name, upem: 1, cap: 1, connect: f.connect !== false, hand: true, mine: true, format: 'мой почерк', numGlyphs: Object.keys(G).length,
      has: (ch) => ch === ' ' || !!G[ch],
      variants: (ch) => (G[ch] ? G[ch].length : 0),
      raw(ch, v = 0) {
        if (ch === ' ') return { adv: 0.36, strokes: [] };
        const L = G[ch]; if (!L || !L.length) return null;
        const k = ch + '|' + (v % L.length); if (cache.has(k)) return cache.get(k);
        const adv = L.reduce((s, q) => s + q.a, 0) / L.length, q = L[v % L.length];
        const r = { adv, strokes: q.s.map(dec), ...(q.j ? { j: q.j } : {}) }; cache.set(k, r); return r;
      },
    };
    FN.add('my:' + f.id, font);
    return font;
  }
  for (const f of M.list()) register(f);
  /** save recognised cells as a new font or as more samples of an existing one */
  M.save = (cells, { id, name, connect, replace }) => {
    const all = M.list();
    let f = id && all.find((x) => x.id === id);
    if (!f) { f = { id: Date.now().toString(36), name: name || 'Мой почерк', connect: connect !== false, created: Date.now(), glyphs: {} }; all.push(f); }
    if (name) f.name = name; f.connect = connect !== false;
    let n = 0;
    for (const c of cells) if (c.strokes && !c.skip) { if (replace) f.glyphs[c.ch] = []; (f.glyphs[c.ch] = f.glyphs[c.ch] || []).push({ a: c.adv, s: c.strokes.map((s) => enc(s.pts)), ...(c.j ? { j: c.j } : {}) }); if (f.glyphs[c.ch].length > 8) f.glyphs[c.ch].shift(); n++; }
    f.upd = Date.now();
    if (!saveAll(all)) return null;
    const fo = register(f);
    FN.get('my:' + f.id)._cache = null; // new samples → forget cached glyphs
    return { f, n, font: fo };
  };
  M.remove = (id) => { saveAll(M.list().filter((x) => x.id !== id)); FN.remove('my:' + id); };
  /** точка стыка с листа правки: part = {en:[x,y]} или {ex:[x,y]}; значение null – убрать точку. Пишется во все образцы буквы. */
  M.setJoin = (id, ch, part) => {
    const all = M.list(), f = all.find((x) => x.id === id);
    if (!f || !f.glyphs[ch] || !f.glyphs[ch].length) return false;
    const k = part.en ? 'en' : 'ex';
    for (const q of f.glyphs[ch]) { q.j = q.j || {}; if (part[k] == null) delete q.j[k]; else q.j[k] = [+part[k][0].toFixed(3), +part[k][1].toFixed(3)]; if (!q.j.en && !q.j.ex) delete q.j; }
    f.upd = Date.now();
    if (!saveAll(all)) return false;
    register(f); FN.get('my:' + id)._cache = null;
    return true;
  };
  /** клетка-образец из сохранённого набора – для редактора из других мест (например, «Правка листа») */
  M.sampleCell = (id, ch, variant = 0) => { const f = M.list().find((x) => x.id === id); const q = f && f.glyphs[ch] && f.glyphs[ch][variant]; return q ? { ch, strokes: q.s.map(dec), adv: q.a, j: q.j, fontId: id, variant } : null; };
  /** запись правленого образца обратно в сохранённый набор (редактор почерка) */
  M.editGlyph = (id, ch, variant, data) => {
    const all = M.list(), f = all.find((x) => x.id === id);
    if (!f || !f.glyphs[ch] || !f.glyphs[ch][variant]) return false;
    const q = f.glyphs[ch][variant];
    q.a = data.adv; q.s = data.strokes.map((s) => enc(s.pts));
    if (data.j) q.j = data.j; else delete q.j;
    f.upd = Date.now();
    if (!saveAll(all)) return false;
    register(f); FN.get('my:' + id)._cache = null;
    return true;
  };
  /** временный шрифт из набора клеток (для предпросмотра «как в тексте») */
  M.previewFont = (cells, connect) => {
    const G2 = {};
    for (const c of cells) if (c.strokes && !c.skip) (G2[c.ch] = G2[c.ch] || []).push({ a: c.adv, s: c.strokes.map((s) => enc(s.pts)), ...(c.j ? { j: c.j } : {}) });
    const font = { kind: 'stroke', name: 'предпросмотр', cap: 1, connect: connect !== false, hand: true, mine: true, _pv: G2,
      has: (ch) => ch === ' ' || !!G2[ch], variants: (ch) => (G2[ch] ? G2[ch].length : 0),
      raw(ch, v = 0) { if (ch === ' ') return { adv: 0.36, strokes: [] }; const L = G2[ch]; if (!L || !L.length) return null; const q = L[v % L.length]; return { adv: q.a, strokes: q.s.map(dec), ...(q.j ? { j: q.j } : {}) }; } };
    FN.add('my:preview', font);
    return font;
  };
  M.rename = (id, name) => { const all = M.list(), f = all.find((x) => x.id === id); if (!f) return; f.name = name; saveAll(all); register(f); };

  /* ================================================================== dialog (browser only) */
  if (typeof document !== 'undefined') {
  const root = document.createElement('div');
  root.id = 'mfDlg';
  const css = document.createElement('style');
  css.textContent = `
#mfDlg{position:fixed;inset:0;z-index:46;background:var(--bg);display:none;grid-template-rows:46px 1fr;color:var(--txt)}
#mfDlg.on{display:grid}
.mf-top{display:flex;align-items:center;gap:10px;padding:0 12px;border-bottom:1px solid var(--line);background:var(--panel)}
.mf-top .sp{flex:1}
.mf-steps{display:inline-flex;border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.mf-steps button{border:0;border-radius:0;background:transparent;height:30px;padding:0 14px;color:var(--lab)}
.mf-steps button+button{border-left:1px solid var(--line)}
.mf-steps button.on{background:var(--acc);color:var(--on-acc)}
.mf-body{display:grid;grid-template-columns:1fr 300px;min-height:0}
.mf-main{position:relative;min-height:0;overflow:auto;background:var(--stage)}
.mf-side{border-left:1px solid var(--line);background:var(--panel);padding:12px;overflow:auto;display:flex;flex-direction:column;gap:10px}
.mf-side h4{margin:4px 0 0;font-size:13px}
.mf-side .btns{display:flex;flex-wrap:wrap;gap:6px}
.mf-pan{display:none;min-height:100%}
.mf-pan.on{display:block}
.mf-langs{display:flex;gap:8px 14px;flex-wrap:wrap;align-items:center;padding:14px 20px;background:var(--panel);border-bottom:1px solid var(--line)}
.mf-langs label{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.mf-langs .mf-extra{margin-left:auto;min-width:230px}
.mf-langs .mf-extra input{width:150px}
.mf-tpl{display:flex;gap:18px;flex-wrap:wrap;padding:20px;justify-content:center}
.mf-tpl figure{margin:0;text-align:center;color:var(--lab)}
.mf-tpl img{width:250px;background:#fff;box-shadow:var(--shadow);border-radius:3px;display:block;margin-bottom:6px}
.mf-scan{position:absolute;inset:0}
.mf-scan canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
.mf-drop{position:absolute;inset:24px;border:2px dashed var(--line);border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:var(--lab);text-align:center}
.mf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;padding:16px}
.mf-cell{background:#fdfcf6;border-radius:6px;position:relative;cursor:pointer;border:2px solid transparent}
.mf-cell canvas{width:100%;display:block}
.mf-cell b{position:absolute;left:5px;top:2px;color:#556;font-size:12px}
.mf-cell.skip{opacity:.35;border-color:var(--err)}
.mf-cell.empty{opacity:.5}
.mf-cell.empty::after{content:'пусто';position:absolute;right:5px;top:3px;font-size:10.5px;color:#a55}
.mf-fonts .it{display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:var(--r);background:var(--panel2)}
.mf-fonts .it span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#mfDlg input:not([type=checkbox]),#mfDlg select{background:var(--field);border:1px solid var(--line);color:var(--txt);border-radius:var(--r);height:28px;padding:0 6px}
.mf-ed{position:absolute;inset:0;z-index:5;background:var(--bg);display:none;grid-template-rows:44px 1fr}
.mf-ed.on{display:grid}
.mf-ed-top{display:flex;align-items:center;gap:10px;padding:0 12px;border-bottom:1px solid var(--line);background:var(--panel)}
.mf-ed-top .sp{flex:1}
.mf-ed-body{display:flex;min-height:0}
.mf-ed-left{flex:1 1 auto;min-width:0;padding:14px;overflow:auto;display:flex;flex-direction:column;gap:8px}
.mf-ed-left canvas{background:#fdfcf6;border-radius:6px;box-shadow:var(--shadow);cursor:crosshair;touch-action:none}
.mf-ed-grip{flex:0 0 6px;cursor:col-resize;border-left:1px solid var(--line);background:transparent}
.mf-ed-grip:hover{background:var(--acc-t)}
.mf-ed-right{width:400px;flex:0 0 auto;border-left:1px solid var(--line);background:var(--panel);padding:12px;display:flex;flex-direction:column;gap:8px;overflow:auto}
.mf-ed-top2{display:flex;align-items:center;gap:6px;padding:6px 12px;border-bottom:1px solid var(--line2);background:var(--panel);flex-wrap:wrap;font-size:12.5px}
.mf-ed-top2 label{color:var(--mut);font-weight:600}
#mfRot{cursor:grab;touch-action:none;flex:0 0 auto}
.mf-ed-alpha{display:flex;flex-wrap:wrap;gap:4px;overflow:auto;max-height:42%;align-content:flex-start;padding-bottom:6px;border-bottom:1px solid var(--line2)}
.mf-ed-alpha .mf-a-cell{width:46px;height:52px;border:1px solid var(--line);border-radius:6px;background:#fdfcf6;cursor:pointer;position:relative;padding:0;flex:0 0 auto}
.mf-ed-alpha .mf-a-cell:hover{border-color:var(--acc-h)}
.mf-ed-alpha .mf-a-cell.on{border-color:var(--acc);box-shadow:0 0 0 1.5px var(--acc)}
.mf-ed-alpha .mf-a-cell b{position:absolute;top:1px;left:3px;font-size:9.5px;color:var(--mut);font-weight:600;line-height:1}
.mf-ed-right canvas{background:#fdfcf6;border-radius:6px;border:1px solid var(--line)}
`;
  document.head.appendChild(css);
  root.innerHTML = `
  <div class="mf-top"><b>Мой почерк – шрифт по листочку</b>
    <span class="mf-steps" id="mfSteps"><button data-st="tpl" class="on">1 · Шаблон</button><button data-st="scan">2 · Фото листа</button><button data-st="check">3 · Проверка</button></span>
    <span class="sp"></span><button id="mfClose" data-i="close">Закрыть</button></div>
  <div class="mf-body">
    <div class="mf-main" id="mfMain">
      <div class="mf-pan on" data-pan="tpl"><div class="mf-langs" id="mfLangs"></div><div class="mf-tpl" id="mfTpl"></div></div>
      <div class="mf-pan" data-pan="scan"><div class="mf-scan" id="mfScanBox"><canvas id="mfCv"></canvas>
        <div class="mf-drop" id="mfDrop"><div style="color:var(--mut)">${GP.iconSVG('camera', 44)}</div><div>Перетащите сюда фото или скан заполненного листа<br>или</div><button class="pri" id="mfPick">Выбрать файл…</button><div class="hint">С телефона: кнопка «Телефон» вверху, вкладка «Почерк» – снимок придёт сюда сам.</div></div></div></div>
      <div class="mf-pan" data-pan="check"><div class="mf-grid" id="mfGrid"></div></div>
    </div>
    <div class="mf-side" id="mfSide"></div>
  </div>`;
  document.body.appendChild(root);
  const st = { step: 'tpl', im: null, corners: null, page: -1, cells: null, drag: -1, view: null };

  function setStep(s) {
    st.step = s;
    root.querySelectorAll('#mfSteps [data-st]').forEach((b) => b.classList.toggle('on', b.dataset.st === s));
    root.querySelectorAll('.mf-pan').forEach((p) => p.classList.toggle('on', p.dataset.pan === s));
    side();
    if (s === 'scan') drawScan();
    if (s === 'check') drawGrid();
  }
  $('#mfSteps').onclick = (e) => { const b = e.target.closest('[data-st]'); if (b) { if (b.dataset.st === 'check' && !st.cells) return toast('Сначала загрузите фото листа', true); setStep(b.dataset.st); } };
  $('#mfClose').onclick = () => root.classList.remove('on');
  M.open = (step) => { root.classList.add('on'); renderTpl(); setStep(step || (st.im ? 'scan' : 'tpl')); };

  function renderLangs() {
    $('#mfLangs').innerHTML = `<b>Языки шаблона:</b>${M.LANGUAGES.map((l) => `<label><input type="checkbox" data-lang="${l.code}"${M.templateLanguages.includes(l.code) ? ' checked' : ''}> ${l.name}</label>`).join('')}
      <label class="mf-extra" title="Можно добавить конкретные иероглифы, буквы или знаки">Дополнительные символы <input id="mfExtra" value="${esc(M.extraChars)}" placeholder="Например: 你好"></label>`;
  }
  $('#mfLangs').addEventListener('change', () => {
    const codes = [...$('#mfLangs').querySelectorAll('[data-lang]:checked')].map((el) => el.dataset.lang);
    if (!M.setTemplate(codes, $('#mfExtra').value)) { toast('Выберите хотя бы один язык', true); renderLangs(); return; }
    st.cells = null; st.pageSel = -1;
    renderTpl(); side();
  });
  function renderTpl() {
    renderLangs();
    $('#mfTpl').innerHTML = M.PAGES.map((p, i) => `<figure><img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(templateSVG(i))}"><figcaption>Лист ${i + 1}: ${p.name} (${p.chars.length})</figcaption></figure>`).join('');
  }
  function fontsList() {
    const L = M.list();
    return L.length ? L.map((f) => { const nch = Object.keys(f.glyphs).length, nv = Object.values(f.glyphs).reduce((s, v) => s + v.length, 0); return `<div class="it"><span title="${esc(f.name)}">${esc(f.name)}</span><small class="nx-lab">${nch} зн. · ${nv} обр.</small><button class="sm ghost" data-ren="${f.id}" data-i="pen" title="Переименовать" aria-label="Переименовать"></button><button class="sm ghost" data-fed="${f.id}" title="Редактор почерка: править буквы и соединения">Править</button><button class="sm ghost" data-del="${f.id}" data-i="trash" title="Удалить" aria-label="Удалить"></button></div>`; }).join('') : '<p class="hint">Пока нет своих шрифтов.</p>';
  }
  function side() {
    const S2 = $('#mfSide');
    const fontsBlock = `<h4>Мои шрифты</h4><div class="mf-fonts" style="display:flex;flex-direction:column;gap:5px">${fontsList()}</div>
      <div class="btns"><button class="sm" id="mfExp">Экспорт</button><button class="sm" id="mfImp">Импорт</button></div>`;
    if (st.step === 'tpl') S2.innerHTML = `<p>Напечатайте шаблон или пусть его нарисует плоттер на листе A4. Впишите в каждую клетку свою букву – обычной ручкой, как пишете всегда, на точечной линии.</p>
      <div class="btns"><button class="pri" id="mfPrint" data-i="print">Печать шаблона</button><button id="mfPlot" data-i="pen">Нарисовать плоттером…</button></div>
      <p class="hint">Достаточно листа 1 (строчные, цифры, знаки) – остальное возьмётся из встроенного шрифта. Хотите естественнее – заполните тот же лист ещё 2–3 раза и добавьте каждый скан: буквы будут чередоваться.</p>
      <button id="mfToScan" data-i="camera">Дальше: фото листа</button>${fontsBlock}`;
    else if (st.step === 'scan') S2.innerHTML = `<p>Фото сверху, весь лист в кадре, без сильной тени. Программа сама находит четыре чёрных кружка; если промахнулась – перетащите оранжевые точки на кружки.</p>
      <div class="row"><label>Лист</label><select id="mfPage"><option value="-1">определить сам</option>${M.PAGES.map((p, i) => `<option value="${i}">${i + 1}: ${p.name}</option>`).join('')}</select></div>
      <div class="btns"><button id="mfPick2">Другое фото…</button><button class="pri" id="mfRead" data-i="check"${st.im ? '' : ' disabled'}>Распознать</button></div>
      <p class="hint" id="mfScanInfo">${st.im ? (st.cornersAuto ? 'Кружки найдены автоматически.' : 'Кружки не найдены – поставьте точки вручную.') : ''}</p>${fontsBlock}`;
    else if (st.edFont) {
      const f = M.list().find((x) => x.id === st.edFont);
      S2.innerHTML = `<p>Правка набора <b>«${esc(f ? f.name : '')}»</b>: щелчок по букве – редактор (штрихи, точки входа/выхода, предпросмотр). Правки сохраняются сразу.</p>
      <div class="btns"><button class="pri" id="mfEdBack">Закончить правку</button></div>
      <p class="hint">Зелёная точка – куда входит соединение от предыдущей буквы, красная – откуда уходит к следующей. Без точек стык ищется автоматически.</p>${fontsBlock}`;
    }
    else {
      const ok = st.cells ? st.cells.filter((c) => c.strokes && !c.skip).length : 0, L = M.list();
      // куда сохранять: последний выбранный набор; если ещё ни разу не выбирали – последний обновлённый
      const defId = st.targetId && L.some((f) => f.id === st.targetId) ? st.targetId : (L.length ? L.reduce((a, b) => ((b.upd || 0) > (a.upd || 0) ? b : a)).id : '');
      S2.innerHTML = `<p>Распознано: <b>${ok}</b> из ${st.cells ? st.cells.length : 0}. Щелчок по клетке – открыть редактор: поправить штрихи, задать точки входа/выхода, посмотреть букву в тексте.</p>
      <div class="row"><label>Куда</label><select id="mfTarget"><option value="">Новый шрифт</option>${L.map((f) => `<option value="${f.id}">Добавить к «${esc(f.name)}»</option>`).join('')}</select></div>
      <div class="row" id="mfNameRow"><label>Название</label><input id="mfName" value="Мой почерк" style="width:150px"></div>
      <label><input type="checkbox" id="mfConn" checked> Соединять буквы в словах</label>
      <label title="Перезаписать старые образцы этих букв новыми (если старые получились плохими)"><input type="checkbox" id="mfReplace"> Заменить прошлые образцы этих букв</label>
      <div class="btns"><button class="pri" id="mfSave">Сохранить шрифт</button></div>
      <p class="hint">Добавление к своему шрифту – это и есть «дообучение»: каждая буква запоминается ещё раз, при письме образцы чередуются.</p>${fontsBlock}`;
      const tg = document.getElementById('mfTarget');
      if (tg) { tg.value = defId; document.getElementById('mfNameRow').style.display = tg.value ? 'none' : ''; }
    }
    wireSide();
  }
  function wireSide() {
    const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
    on('mfPrint', printTpl); on('mfPlot', plotTpl); on('mfToScan', () => setStep('scan'));
    on('mfPick2', pick); on('mfRead', read);
    on('mfSave', saveFont);
    on('mfEdBack', () => { st.edFont = null; st.cells = null; setStep('tpl'); });
    $('#mfSide').querySelectorAll('[data-fed]').forEach((b) => (b.onclick = () => {
      const f = M.list().find((x) => x.id === b.dataset.fed); if (!f) return;
      const cells = [];
      for (const ch of Object.keys(f.glyphs)) f.glyphs[ch].forEach((q, vi) => cells.push({ ch, strokes: q.s.map(dec), adv: q.a, j: q.j, fontId: f.id, variant: vi }));
      cells.sort((a, b2) => a.ch.localeCompare(b2.ch, 'ru') || a.variant - b2.variant);
      st.edFont = f.id; st.cells = cells; setStep('check');
    }));
    const tg = document.getElementById('mfTarget'); if (tg) tg.onchange = () => { st.targetId = tg.value; $('#mfNameRow').style.display = tg.value ? 'none' : ''; };
    const pg = document.getElementById('mfPage'); if (pg) { pg.value = String(st.pageSel ?? -1); pg.onchange = () => { st.pageSel = +pg.value; drawScan(); }; }
    $('#mfSide').querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { const f = M.list().find((x) => x.id === b.dataset.del); if (f && confirm(`Удалить шрифт «${f.name}»?`)) { M.remove(f.id); afterFonts(); side(); } }));
    $('#mfSide').querySelectorAll('[data-ren]').forEach((b) => (b.onclick = () => { const f = M.list().find((x) => x.id === b.dataset.ren); const n = f && prompt('Название шрифта', f.name); if (n && n.trim()) { M.rename(f.id, n.trim()); afterFonts(); side(); } }));
    on('mfExp', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, fonts: M.list() })], { type: 'application/json' })); a.download = 'moi-pocherk.json'; a.click(); });
    on('mfImp', () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => { try { const j = JSON.parse(await i.files[0].text()); const all = M.list(); for (const f of j.fonts || []) { if (!f.glyphs) continue; if (all.some((x) => x.id === f.id)) f.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5); all.push(f); register(f); } saveAll(all); afterFonts(); side(); toast('Шрифты загружены'); } catch (e) { toast('Файл не читается: ' + e.message, true); } }; i.click(); });
  }
  function afterFonts() { GP.notesUI.relayoutAll(); }

  function printTpl() {
    const w = window.open('', '_blank');
    if (!w) return toast('Браузер не дал открыть окно печати', true);
    w.document.write(`<!doctype html><html><head><title>Шаблон «Мой почерк»</title><style>@page{size:A4;margin:0}body{margin:0}svg{display:block;page-break-after:always}</style></head><body>${M.PAGES.map((_, i) => templateSVG(i)).join('')}<script>setTimeout(()=>print(),300)<\/script></body></html>`);
    w.document.close();
  }
  function plotTpl() {
    const p = +(prompt('Какой лист нарисовать? ' + M.PAGES.map((page, i) => `${i + 1} – ${page.name}`).join(', '), '1') || 0) - 1;
    if (!(p >= 0 && p < M.PAGES.length)) return;
    const l = GP.addLayer(templatePaths(p), `Шаблон почерка – лист ${p + 1}`, 'template', { kindLabel: 'Шаблон' });
    l.x = 0; l.y = 0; l.scale = 100; A.renderLayers(); GP.regen(true);
    root.classList.remove('on');
    toast('Шаблон добавлен в задание. Положите лист A4 в угол поля и запустите печать; затем заполните клетки и сфотографируйте.');
  }

  /* ----- scan step */
  function pick() { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => i.files[0] && M.openScan(i.files[0]); i.click(); }
  $('#mfPick').onclick = pick;
  const box = $('#mfScanBox');
  box.addEventListener('dragover', (e) => { e.preventDefault(); });
  box.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) M.openScan(f); });
  /** a photo of a filled sheet (from a file or from the phone) */
  M.openScan = async (blob) => {
    root.classList.add('on'); renderTpl();
    try { st.im = await loadImage(blob); } catch (e) { toast('Не удалось открыть изображение: ' + e.message, true); return; }
    const c = findMarks(st.im);
    st.cornersAuto = !!c;
    st.corners = c || [[st.im.W * 0.08, st.im.H * 0.06], [st.im.W * 0.92, st.im.H * 0.06], [st.im.W * 0.08, st.im.H * 0.94], [st.im.W * 0.92, st.im.H * 0.94]];
    st.cells = null; st.pageSel = -1;
    setStep('scan');
  };
  function drawScan() {
    const cv = $('#mfCv'), has = !!st.im;
    $('#mfDrop').style.display = has ? 'none' : 'flex'; cv.style.display = has ? 'block' : 'none';
    if (!has) return;
    const W = box.clientWidth, Hh = box.clientHeight, dpr = devicePixelRatio || 1; cv.width = W * dpr; cv.height = Hh * dpr;
    const k = Math.min((W - 30) / st.im.W, (Hh - 30) / st.im.H), ox = (W - st.im.W * k) / 2, oy = (Hh - st.im.H * k) / 2;
    st.view = { k, ox, oy };
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, Hh);
    c.drawImage(st.im.canvas, ox, oy, st.im.W * k, st.im.H * k);
    const H = homography(T.marks, st.corners), P = (x, y) => { const p = H(x, y); return [ox + p[0] * k, oy + p[1] * k]; };
    const page = st.pageSel >= 0 ? st.pageSel : Math.max(0, pageOf(st.im, H));
    c.strokeStyle = 'rgba(59,130,246,.85)'; c.lineWidth = 1;
    M.PAGES[page].chars.forEach((ch, i) => { const q = cell(i), a = P(q.bx, q.by), b = P(q.bx + q.bw, q.by), d = P(q.bx + q.bw, q.by + q.bh), e = P(q.bx, q.by + q.bh); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...d); c.lineTo(...e); c.closePath(); c.stroke(); });
    st.corners.forEach((p, i) => { const x = ox + p[0] * k, y = oy + p[1] * k; c.fillStyle = 'rgba(255,122,26,.35)'; c.beginPath(); c.arc(x, y, 16, 0, 7); c.fill(); c.strokeStyle = '#ff7a1a'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 16, 0, 7); c.stroke(); c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x + 6, y); c.moveTo(x, y - 6); c.lineTo(x, y + 6); c.stroke(); });
    const info = document.getElementById('mfScanInfo'); if (info) info.textContent = (st.cornersAuto ? 'Кружки найдены. ' : 'Кружки не найдены – поставьте оранжевые точки на кружки вручную. ') + `Лист: ${page + 1} – ${M.PAGES[page].name}. Синие рамки должны совпасть с клетками.`;
  }
  const cvS = $('#mfCv');
  cvS.addEventListener('pointerdown', (e) => {
    if (!st.view) return; const r = cvS.getBoundingClientRect(), { k, ox, oy } = st.view;
    let bi = -1, bd = 30; st.corners.forEach((p, i) => { const d = Math.hypot(e.clientX - r.left - (ox + p[0] * k), e.clientY - r.top - (oy + p[1] * k)); if (d < bd) { bd = d; bi = i; } });
    if (bi >= 0) { st.drag = bi; cvS.setPointerCapture(e.pointerId); }
  });
  cvS.addEventListener('pointermove', (e) => { if (st.drag < 0) return; const r = cvS.getBoundingClientRect(), { k, ox, oy } = st.view; st.corners[st.drag] = [(e.clientX - r.left - ox) / k, (e.clientY - r.top - oy) / k]; drawScan(); });
  cvS.addEventListener('pointerup', () => { st.drag = -1; });
  new ResizeObserver(() => { if (root.classList.contains('on') && st.step === 'scan') drawScan(); }).observe(box);
  function read() {
    if (!st.im) return;
    const r = M.readSheet(st.im, st.corners, st.pageSel ?? -1);
    st.cells = r.cells; st.page = r.page;
    const ok = r.cells.filter((c) => c.strokes).length;
    if (!ok) return toast('В клетках не нашлось букв. Проверьте, что рамки совпали с клетками.', true);
    setStep('check');
  }
  /* ----- check step */
  function drawGrid() {
    if (!st.cells) return;
    $('#mfGrid').innerHTML = st.cells.map((c, i) => `<div class="mf-cell${c.empty ? ' empty' : ''}${c.skip ? ' skip' : ''}" data-i="${i}" title="${esc(c.ch)}"><b>${esc(c.ch)}</b><canvas width="184" height="164"></canvas></div>`).join('');
    $('#mfGrid').querySelectorAll('.mf-cell').forEach((el) => {
      const c = st.cells[+el.dataset.i], cv = el.querySelector('canvas'), x = cv.getContext('2d'), W = cv.width, Hh = cv.height;
      x.fillStyle = '#fdfcf6'; x.fillRect(0, 0, W, Hh);
      if (c.ci) { // the photo of the cell, faint
        const { w, h, gray } = c.ci, id = x.createImageData(w, h);
        for (let i = 0; i < w * h; i++) { const v = 255 - (255 - Math.min(255, gray[i])) * 0.35; id.data[4 * i] = id.data[4 * i + 1] = id.data[4 * i + 2] = v; id.data[4 * i + 3] = 255; }
        const t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').putImageData(id, 0, 0); x.drawImage(t, 0, 0, W, Hh);
      }
      if (!c.strokes) return;
      let s, ox, by;
      if (c.ci) { // ячейка с фото: масштаб и базовая линия – по метрикам шаблона
        s = (W / (c.ci.w / PX)) * T.cap; by = ((T.base - c.ci.inset) * PX) * (Hh / c.ci.h); ox = (c.x0 || 0) * s;
        x.strokeStyle = 'rgba(88,132,196,.5)'; x.beginPath(); x.moveTo(0, by); x.lineTo(W, by); x.stroke();
      } else { // буква из сохранённого набора (правка без фото): вписываем глиф в ячейку по его габариту
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const st2 of c.strokes) for (const p of st2.pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
        if (!(x1 > x0) || !(y1 > y0)) return;
        const pad = 16, bw = x1 - x0, bh = y1 - y0;
        s = Math.min((W - pad * 2) / bw, (Hh - pad * 2) / bh);
        ox = (W - bw * s) / 2 - x0 * s;
        by = Hh - pad - y0 * s; // базовая линия без фото неизвестна – низ габарита кладём на нижний отступ
      }
      x.lineCap = x.lineJoin = 'round'; const cols = ['#1f2a68', '#c22', '#2a8', '#a3a'];
      c.strokes.forEach((st2, k) => { x.strokeStyle = cols[k % 4]; x.lineWidth = 2.2; x.beginPath(); st2.pts.forEach((p, j) => (j ? x.lineTo(p[0] * s + ox, by - p[1] * s) : x.moveTo(p[0] * s + ox, by - p[1] * s))); x.stroke(); x.fillStyle = '#1a9d3a'; x.beginPath(); x.arc(st2.pts[0][0] * s + ox, by - st2.pts[0][1] * s, 3.2, 0, 7); x.fill(); });
      if (c.j) { // ручные точки стыка: выход – оранжевая, вход – зелёная
        const dot = (p, col) => { x.fillStyle = col; x.beginPath(); x.arc(p[0] * s + ox, by - p[1] * s, 4, 0, 7); x.fill(); };
        if (c.j.ex) dot(c.j.ex, '#e07b00');
        if (c.j.en) dot(c.j.en, '#1a9d3a');
      }
    });
  }
  $('#mfGrid').addEventListener('click', (e) => { const el = e.target.closest('[data-i]'); if (!el) return; const c = st.cells[+el.dataset.i]; if (!c.strokes) return;
    M.editCell(c, st.cells, (cell) => { if (cell.fontId && M.editGlyph(cell.fontId, cell.ch, cell.variant, { adv: cell.adv, strokes: cell.strokes, j: cell.j })) toast(`Буква «${cell.ch}» обновлена в наборе`); drawGrid(); side(); }); });
  function saveFont() {
    const id = $('#mfTarget').value, name = id ? '' : $('#mfName').value.trim() || 'Мой почерк';
    const r = M.save(st.cells, { id, name, connect: $('#mfConn').checked, replace: $('#mfReplace') && $('#mfReplace').checked });
    if (!r) return;
    st.targetId = r.f.id; // следующий сфотканный лист по умолчанию добавится к этому же набору
    toast(`Шрифт «${r.f.name}»: сохранено букв – ${r.n}. Он есть в списке шрифтов конспекта.`);
    const l = GP.notesUI.selNotes();
    if (l && confirm(`Писать открытый конспект шрифтом «${r.f.name}»?`)) { l.notes.font = 'my:' + r.f.id; l.notes.fontName = r.f.name; GP.notesUI.changed('note:font'); }
    else afterFonts();
    side();
  }

  /* ----- редактор почерка: ручная правка штрихов буквы, точек стыка и предпросмотр «как в тексте» ----- */
  const ed = document.createElement('div');
  ed.id = 'mfEd';
  ed.className = 'mf-ed';
  ed.innerHTML = `
    <div class="mf-ed-top">
      <b id="mfEdCh"></b>
      <span class="mf-steps" id="mfEdModes">
        <button data-m="move" class="on" title="Перетащить штрих">Двигать</button>
        <button data-m="del" title="Клик по штриху – убрать его">Удалить штрих</button>
        <button data-m="draw" title="Нарисовать новый штрих: зажмите мышку и ведите. Просто клик – поставить маленькую точку. Замкнётся только если конец почти у начала длинного штриха (нарисованная петля)">Кисть</button>
        <button data-m="nodes" title="Узлы линий: перетащите узел, чтобы поправить форму. Правый клик по узлу или клавиша Delete – удалить узел">Узлы</button>
        <button data-m="en" title="Куда приходит соединение от предыдущей буквы">Точка входа</button>
        <button data-m="ex" title="Откуда уходит соединение к следующей букве">Точка выхода</button>
      </span>
      <span class="sp"></span>
      <button class="sm ghost" id="mfEdClear">Сбросить точки стыка</button>
      <button class="sm ghost" id="mfEdReset">Вернуть как было</button>
      <button class="pri sm" id="mfEdDone">Готово</button>
    </div>
    <div class="mf-ed-top2">
      <label title="Размер буквы: тяните ползунок – буква станет больше или меньше (от левого края и базовой линии)">Масштаб</label>
      <input type="range" id="mfScale" min="0.4" max="1.8" step="0.02" value="1" style="width:150px">
      <b id="mfScaleV" style="min-width:44px">100%</b>
      <button class="sm" id="mfScaleReset" title="Вернуть масштаб 100%">×</button>
      <span style="width:14px"></span>
      <label title="Поворот буквы: потяните стрелку по кругу или шагайте кнопками">Поворот</label>
      <canvas id="mfRot" width="92" height="92" title="Круг поворота: потяните синюю стрелку – буква повернётся. 0° – направо, против часовой"></canvas>
      <button class="sm" id="mfRotM5">−5°</button><button class="sm" id="mfRotM1">−1°</button>
      <b id="mfRotV" style="min-width:40px;text-align:center">0°</b>
      <button class="sm" id="mfRotP1">+1°</button><button class="sm" id="mfRotP5">+5°</button>
      <button class="sm" id="mfRotReset" title="Вернуть поворот 0°">0°</button>
    </div>
    <div class="mf-ed-body">
      <div class="mf-ed-left"><canvas id="mfEdCv"></canvas><div class="hint" id="mfEdHint"></div></div>
      <div class="mf-ed-grip" id="mfEdGrip" title="Потащите – изменить ширину панели"></div>
      <div class="mf-ed-right" id="mfEdRight">
        <div class="mf-ed-alpha" id="mfEdAlpha" style="display:none" title="Алфавит набора – щелчок открывает букву в редакторе"></div>
        <label style="font-size:12.5px">Пробный текст (живой – с соединениями)</label>
        <input id="mfEdTxt" style="width:100%" value="Мама мыла раму, задание №5">
        <canvas id="mfEdPv"></canvas>
        <label id="mfEdSkipRow"><input type="checkbox" id="mfEdSkip"> Не брать эту клетку</label>
        <div class="hint" id="mfEdStat"></div>
      </div>
    </div>`;
  root.appendChild(ed);
  const edSt = { cell: null, mode: 'move', drag: null, undo: null, onDone: null, cells: null, drawing: null, split: false, hotNode: null, nodeDrag: null, scaleF: 1, rot: 0 };
  const edCv = ed.querySelector('#mfEdCv'), edPv = ed.querySelector('#mfEdPv');
  const HINTS = {
    move: 'Перетащите штрих мышкой. Буква сама вернётся к левому краю, ширина пересчитается.',
    del: 'Кликните по лишнему штриху (обломку разлиновки, кляксе) – он исчезнет.',
    draw: 'Зажмите мышку и нарисуйте штрих. Просто клик – поставить точку. Конец близко к началу (кольцо) – штрих замкнётся.',
    nodes: 'Перетаскивайте узлы, чтобы поправить линии. Правый клик по узлу или клавиша Delete – удалить узел.',
    en: 'Кликните по узлу, куда от предыдущей буквы должно приходить соединение. Можно выбрать любой узел штриха. Ещё раз по зелёной точке – убрать.',
    ex: 'Кликните по узлу, откуда соединение должно уходить к следующей букве. Можно выбрать любой узел штриха. Ещё раз по красной точке – убрать.',
  };
  const V = { k: 62, ox: 30, oy: 130 }; // текущий вид: пикселей на cap-единицу, базовая линия
  const edView = () => V;
  const toPx = (p) => { const v = edView(); return [v.ox + p[0] * v.k, v.oy - p[1] * v.k]; };
  const toCap = (x, y) => { const v = edView(); return [(x - v.ox) / v.k, (v.oy - y) / v.k]; };
  const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)); };
  const pickStroke = (c) => { // cap-координаты → индекс штриха под курсором
    const cell = edSt.cell; if (!cell) return -1;
    let bi = -1, bd = 0.16;
    cell.strokes.forEach((s, i) => { for (let j = 1; j < s.pts.length; j++) { const d = segDist(c, s.pts[j - 1], s.pts[j]); if (d < bd) { bd = d; bi = i; } } });
    return bi;
  };
  const pickNode = (c) => { // cap-координаты → ближайший узел (вершина штриха) под курсором
    const cell = edSt.cell; if (!cell) return null;
    let best = null, bd = 0.12;
    cell.strokes.forEach((s, si) => s.pts.forEach((p, pi) => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]); if (d < bd) { bd = d; best = { si, pi }; } }));
    return best;
  };
  /* ----- масштаб и поворот буквы ----- */
  function scaleApply(f) { // f – множитель; растём/уменьшаем от левого края и базовой линии
    const cell = edSt.cell; if (!cell || !cell.strokes.length || !isFinite(f) || Math.abs(f - 1) < 1e-9) return;
    let x0 = Infinity; for (const s of cell.strokes) for (const p of s.pts) x0 = Math.min(x0, p[0]);
    if (!isFinite(x0)) return;
    const g = (p) => [+(x0 + (p[0] - x0) * f).toFixed(4), +(p[1] * f).toFixed(4)];
    for (const s of cell.strokes) s.pts = s.pts.map(g);
    if (cell.j && cell.j.en) cell.j.en = g(cell.j.en);
    if (cell.j && cell.j.ex) cell.j.ex = g(cell.j.ex);
    afterEdit(true);
  }
  function rotApply(dDeg) { // dDeg – на сколько градусов докрутить, вокруг центра буквы
    const cell = edSt.cell; if (!cell || !cell.strokes.length || !dDeg) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const s of cell.strokes) for (const p of s.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    if (!isFinite(x0)) return;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = dDeg * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
    const g = (p) => [+(cx + (p[0] - cx) * co - (p[1] - cy) * si).toFixed(4), +(cy + (p[0] - cx) * si + (p[1] - cy) * co).toFixed(4)];
    for (const s of cell.strokes) s.pts = s.pts.map(g);
    if (cell.j && cell.j.en) cell.j.en = g(cell.j.en);
    if (cell.j && cell.j.ex) cell.j.ex = g(cell.j.ex);
    afterEdit(true);
  }
  function rotSet(t) { rotApply(t - edSt.rot); edSt.rot = t; if (edSt.cell) edSt.cell._rot = t; rotDraw(); }
  function rotDraw() { // круг поворота: риски, синяя стрелка текущего угла
    const cv = ed.querySelector('#mfRot'); if (!cv) return;
    const x = cv.getContext('2d'), cx = 46, cy = 46, R = 33;
    x.clearRect(0, 0, 92, 92);
    x.fillStyle = '#fdfcf6'; x.beginPath(); x.arc(cx, cy, R + 7, 0, 7); x.fill();
    x.strokeStyle = '#c9d2e4'; x.lineWidth = 1; x.beginPath(); x.arc(cx, cy, R + 7, 0, 7); x.stroke();
    for (let d = 0; d < 360; d += 15) { const a = d * Math.PI / 180, big = d % 45 === 0, r1 = R - (big ? 7 : 4); x.strokeStyle = big ? '#8fa2c8' : '#c9d2e4'; x.lineWidth = big ? 1.6 : 1; x.beginPath(); x.moveTo(cx + r1 * Math.cos(a), cy - r1 * Math.sin(a)); x.lineTo(cx + R * Math.cos(a), cy - R * Math.sin(a)); x.stroke(); }
    const ra = edSt.rot * Math.PI / 180;
    x.strokeStyle = '#1f6fd6'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + (R - 3) * Math.cos(ra), cy - (R - 3) * Math.sin(ra)); x.stroke();
    x.fillStyle = '#d62828'; x.beginPath(); x.arc(cx + (R - 3) * Math.cos(ra), cy - (R - 3) * Math.sin(ra), 4, 0, 7); x.fill();
    x.fillStyle = '#1f2a68'; x.beginPath(); x.arc(cx, cy, 3, 0, 7); x.fill();
    const v = ed.querySelector('#mfRotV'); if (v) v.textContent = edSt.rot + '°';
  }
  const reanchor = (cell) => { // после правок: вернуть букву к левому краю (x0 ≈ 0.05) и пересчитать ширину
    let x0 = Infinity, x1 = -Infinity; for (const s of cell.strokes) for (const p of s.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
    if (!isFinite(x0)) return;
    const dx = x0 - 0.05;
    if (Math.abs(dx) > 1e-9) { cell.j && cell.j.en && (cell.j.en = [cell.j.en[0] - dx, cell.j.en[1]]); cell.j && cell.j.ex && (cell.j.ex = [cell.j.ex[0] - dx, cell.j.ex[1]]); for (const s of cell.strokes) s.pts = s.pts.map((p) => [+(p[0] - dx).toFixed(4), p[1]]); }
    cell.adv = +(x1 - dx + 0.16).toFixed(3);
  };
  function edRender() {
    const cell = edSt.cell; if (!cell) return;
    const cells = edSt.cells || [], pos = cells.indexOf(cell);
    ed.querySelector('#mfEdCh').textContent = edSt.split && pos >= 0 ? `Правка: «${cell.ch}» · ${pos + 1}/${cells.length}` : `Правка: «${cell.ch}»`;
    ed.querySelector('#mfEdHint').textContent = HINTS[edSt.mode];
    const boxL = ed.querySelector('.mf-ed-left');
    const cw = Math.max(300, boxL.clientWidth - 28), ch = Math.max(220, boxL.clientHeight - 58);
    V.k = Math.max(24, Math.min((cw - 56) / Math.max(1.2, cell.adv + 0.7), (ch - 50) / 2.3));
    V.ox = 34; V.oy = Math.round(ch * 0.6);
    const W = cw, Hh = ch, EK = V.k;
    edCv.width = W * (devicePixelRatio || 1); edCv.height = Hh * (devicePixelRatio || 1);
    edCv.style.width = W + 'px'; edCv.style.height = Hh + 'px';
    const x = edCv.getContext('2d'); x.setTransform(devicePixelRatio || 1, 0, 0, devicePixelRatio || 1, 0, 0);
    x.fillStyle = '#fdfcf6'; x.fillRect(0, 0, W, Hh);
    const line = (yy, col, dash) => { x.strokeStyle = col; x.lineWidth = 1; x.setLineDash(dash || []); x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke(); x.setLineDash([]); };
    line(edView().oy, '#9db3d6'); line(edView().oy - 0.5 * EK, '#d8e0ee', [4, 4]); line(edView().oy - 1 * EK, '#d8e0ee', [4, 4]); line(edView().oy + 0.5 * EK, '#d8e0ee', [4, 4]);
    x.lineCap = x.lineJoin = 'round'; const cols = ['#1f2a68', '#c22', '#2a8', '#a3a'];
    cell.strokes.forEach((s, k2) => { x.strokeStyle = cols[k2 % 4]; x.lineWidth = 2.4; x.beginPath(); s.pts.forEach((p, j) => { const q = toPx(p); j ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); if (s.closed) { const q = toPx(s.pts[0]); x.lineTo(q[0], q[1]); } x.stroke(); });
    const mark = (p, col) => { const q = toPx(p); x.fillStyle = col; x.beginPath(); x.arc(q[0], q[1], 6, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.6; x.stroke(); };
    if (cell.j && cell.j.en) mark(cell.j.en, '#1a9d3a');
    if (cell.j && cell.j.ex) mark(cell.j.ex, '#d62828');
    if (edSt.drawing && edSt.drawing.pts.length > 1) { x.strokeStyle = '#111'; x.lineWidth = 2.8; x.beginPath(); edSt.drawing.pts.forEach((p, j) => { const q = toPx(p); j ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); x.stroke(); }
    if (['nodes', 'en', 'ex'].includes(edSt.mode)) { // узлы видны и при выборе точек стыка: клик по квадратику назначает вход/выход
      x.setLineDash([]);
      cell.strokes.forEach((s, si) => s.pts.forEach((p, pi) => {
        const q = toPx(p);
        const hot = edSt.nodeDrag && edSt.nodeDrag.si === si && edSt.nodeDrag.pi === pi;
        const hov = !hot && edSt.hotNode && edSt.hotNode.si === si && edSt.hotNode.pi === pi;
        const rr = hot || hov ? 5 : 3.2;
        x.fillStyle = hot ? '#d62828' : hov ? '#1f6fd6' : '#ffffff';
        x.strokeStyle = hot ? '#d62828' : hov ? '#1f6fd6' : '#1f2a68';
        x.lineWidth = 1.4;
        x.fillRect(q[0] - rr, q[1] - rr, rr * 2, rr * 2);
        x.strokeRect(q[0] - rr, q[1] - rr, rr * 2, rr * 2);
      }));
    }
    const nv = (cell.j && cell.j.en ? 1 : 0) + (cell.j && cell.j.ex ? 1 : 0);
    ed.querySelector('#mfEdStat').textContent = `штрихов: ${cell.strokes.length}, ширина: ${cell.adv}` + (nv ? `, точек стыка: ${nv}` : '') + (edSt.mode === 'nodes' ? ' · узлы: тяните; правый клик/Delete – удалить' : '') + (cell.fontId ? ' · правка сохраняется сразу' : '');
  }
  /* граница между холстом и панелью предпросмотра – тянется мышкой */
  const edGrip = ed.querySelector('#mfEdGrip'), edRight = ed.querySelector('#mfEdRight');
  let gripX = null, gripW = 0;
  edGrip.addEventListener('pointerdown', (e) => { gripX = e.clientX; gripW = edRight.offsetWidth; try { edGrip.setPointerCapture(e.pointerId); } catch (err) { /* синтетика */ } });
  edGrip.addEventListener('pointermove', (e) => { if (gripX === null) return; const w = Math.max(250, Math.min(680, gripW + gripX - e.clientX)); if (Math.abs(w - edRight.offsetWidth) > 0.5) { edRight.style.width = w + 'px'; if (edSt.cell) { edRender(); pvSchedule(); } } });
  edGrip.addEventListener('pointerup', () => { gripX = null; });
  new ResizeObserver(() => { if (ed.classList.contains('on') && edSt.cell) edRender(); }).observe(ed.querySelector('.mf-ed-left'));
  let pvTimer = 0;
  const pvSchedule = () => { clearTimeout(pvTimer); pvTimer = setTimeout(pvDraw, 160); };
  function pvDraw() {
    const cell = edSt.cell; if (!cell || !edSt.cells) return;
    try {
      const conn = edSt.conn;
      M.previewFont(edSt.cells, conn);
      const lay = GP.notes.layout({ text: ed.querySelector('#mfEdTxt').value || 'Мама мыла раму', font: 'my:preview', paper: 'A5', orient: 'landscape', ml: 6, mr: 6, mt: 6, mb: 6, rule: 'none', human: 0, seed: 1, size: 3.2, lineStep: 6 });
      const paths = lay.pages.flatMap((p) => p.paths).filter((p) => p.layer === 'notes' || !p.layer);
      const W = 380, Hh = 150; edPv.width = W * (devicePixelRatio || 1); edPv.height = Hh * (devicePixelRatio || 1); edPv.style.width = W + 'px'; edPv.style.height = Hh + 'px';
      const x = edPv.getContext('2d'); x.setTransform(devicePixelRatio || 1, 0, 0, devicePixelRatio || 1, 0, 0);
      x.fillStyle = '#fdfcf6'; x.fillRect(0, 0, W, Hh);
      if (!paths.length) { x.fillStyle = '#a55'; x.fillText('нет путей', 10, 20); return; }
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of paths) for (const q of p.pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      const k = Math.min((W - 16) / Math.max(1, x1 - x0), (Hh - 16) / Math.max(1, y1 - y0)), ox = 8 - x0 * k, oy = 8 + y1 * k;
      x.strokeStyle = '#20263f'; x.lineWidth = 1.3; x.lineCap = x.lineJoin = 'round';
      for (const p of paths) { x.beginPath(); p.pts.forEach((q, j) => (j ? x.lineTo(ox + q[0] * k, oy - q[1] * k) : x.moveTo(ox + q[0] * k, oy - q[1] * k))); if (p.closed) { const q = p.pts[0]; x.lineTo(ox + q[0] * k, oy - q[1] * k); } x.stroke(); }
    } catch (e) { /* предпросмотр не должен ломать правку */ }
  }
  const afterEdit = (shift) => { if (shift) reanchor(edSt.cell); edRender(); pvSchedule(); if (edSt.split) renderAlpha(); };
  /* ----- алфавит в правой панели: экран пополам – слева редактор, справа все буквы набора ----- */
  function renderAlpha() {
    const box = ed.querySelector('#mfEdAlpha');
    if (!edSt.split) { box.style.display = 'none'; return; }
    const list = (edSt.cells || []).filter((q) => q.strokes && q.strokes.length);
    box.style.display = list.length > 1 ? '' : 'none';
    box.innerHTML = list.map((q, i) => `<button class="mf-a-cell${q === edSt.cell ? ' on' : ''}" data-i="${i}" title="Правка буквы «${esc(q.ch)}»${q.variant ? ' (образец ' + (q.variant + 1) + ')' : ''}"><b>${q.variant ? esc(q.ch) + '·' + (q.variant + 1) : esc(q.ch)}</b><canvas width="44" height="40"></canvas></button>`).join('');
    box.querySelectorAll('.mf-a-cell').forEach((el) => {
      const q = list[+el.dataset.i], cv = el.querySelector('canvas'), x = cv.getContext('2d');
      x.fillStyle = '#fdfcf6'; x.fillRect(0, 0, 44, 40);
      const s = Math.min(38 / Math.max(0.5, q.adv + 0.25), 38 / 1.7), by = 35;
      x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#1f2a68'; x.lineWidth = 1.6;
      for (const st2 of q.strokes) { x.beginPath(); st2.pts.forEach((p, j) => (j ? x.lineTo(3 + p[0] * s, by - p[1] * s) : x.moveTo(3 + p[0] * s, by - p[1] * s))); if (st2.closed) { const p = st2.pts[0]; x.lineTo(3 + p[0] * s, by - p[1] * s); } x.stroke(); }
      el.onclick = () => edSwitch(q);
    });
  }
  /** переключиться на другую букву алфавита: текущую сохраняем (как по «Готово»), новую открываем */
  function edSwitch(cell) {
    if (!cell || cell === edSt.cell) return;
    const cb = edSt.onDone;
    if (cb) { try { cb(edSt.cell); } catch (e) { /* переключение важнее */ } }
    edSt.cell = cell; edSt.hotNode = null; edSt.nodeDrag = null;
    edSt.undo = { strokes: cell.strokes.map((s) => ({ pts: s.pts.map((p) => p.slice()), closed: s.closed })), adv: cell.adv, j: cell.j ? { en: cell.j.en && cell.j.en.slice(), ex: cell.j.ex && cell.j.ex.slice() } : null, rot: cell._rot || 0 };
    ed.querySelector('#mfEdSkip').checked = !!cell.skip;
    edSt.scaleF = 1; ed.querySelector('#mfScale').value = 1; ed.querySelector('#mfScaleV').textContent = '100%';
    edSt.rot = cell._rot || 0; rotDraw();
    edRender(); pvSchedule(); renderAlpha();
  }
  ed.querySelector('#mfEdModes').onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b) return; edSt.mode = b.dataset.m; ed.querySelectorAll('#mfEdModes [data-m]').forEach((q) => q.classList.toggle('on', q === b)); edRender(); };
  /* масштаб: ползунок применяет отношение нового значения к уже применённому */
  ed.querySelector('#mfScale').addEventListener('input', (e) => {
    const v = Math.max(0.05, +e.target.value || 1);
    scaleApply(v / edSt.scaleF);
    edSt.scaleF = v;
    ed.querySelector('#mfScaleV').textContent = Math.round(v * 100) + '%';
  });
  ed.querySelector('#mfScaleReset').onclick = () => {
    if (Math.abs(edSt.scaleF - 1) > 1e-9) { scaleApply(1 / edSt.scaleF); edSt.scaleF = 1; }
    ed.querySelector('#mfScale').value = 1; ed.querySelector('#mfScaleV').textContent = '100%';
  };
  /* круг поворота: тянем стрелку; шаговые кнопки ±1°/±5° */
  let rotDrag = null;
  const rotCv = ed.querySelector('#mfRot');
  const rotAngleAt = (e) => { const r = rotCv.getBoundingClientRect(); return Math.atan2(-(e.clientY - r.top - 46), e.clientX - r.left - 46) * 180 / Math.PI; };
  rotCv.addEventListener('pointerdown', (e) => { if (!edSt.cell) return; rotDrag = rotAngleAt(e) - edSt.rot; try { rotCv.setPointerCapture(e.pointerId); } catch (err) { /* синтетика */ } });
  rotCv.addEventListener('pointermove', (e) => { if (rotDrag === null) return; rotSet(Math.round(rotAngleAt(e) - rotDrag)); });
  rotCv.addEventListener('pointerup', () => { rotDrag = null; });
  const rotStep = (d) => rotSet(edSt.rot + d);
  ed.querySelector('#mfRotP1').onclick = () => rotStep(1);
  ed.querySelector('#mfRotM1').onclick = () => rotStep(-1);
  ed.querySelector('#mfRotP5').onclick = () => rotStep(5);
  ed.querySelector('#mfRotM5').onclick = () => rotStep(-5);
  ed.querySelector('#mfRotReset').onclick = () => rotSet(0);
  /* удаление узла (режим «Узлы»): правый клик по узлу или Delete над узлом */
  const delNode = (n) => {
    const cell = edSt.cell; if (!cell || !n) return;
    const s = cell.strokes[n.si]; if (!s || !s.pts[n.pi]) return;
    s.pts.splice(n.pi, 1);
    if (s.pts.length < 2) cell.strokes.splice(n.si, 1); // штриху не хватило точек – убираем его целиком
    edSt.hotNode = null;
    afterEdit(true);
  };
  window.addEventListener('keydown', (e) => {
    if (!edSt.cell || edSt.mode !== 'nodes' || !edSt.hotNode) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delNode(edSt.hotNode); }
  });
  edCv.addEventListener('contextmenu', (e) => {
    if (!edSt.cell || edSt.mode !== 'nodes') return;
    e.preventDefault();
    const r = edCv.getBoundingClientRect(), c = toCap(e.clientX - r.left, e.clientY - r.top);
    delNode(pickNode(c));
  });
  edCv.addEventListener('pointerdown', (e) => {
    const cell = edSt.cell; if (!cell) return;
    const r = edCv.getBoundingClientRect(), c = toCap(e.clientX - r.left, e.clientY - r.top);
    if (edSt.mode === 'nodes') { const n = pickNode(c); if (n) { edSt.nodeDrag = n; try { edCv.setPointerCapture(e.pointerId); } catch (err) { /* синтетика */ } edRender(); } return; }
    if (edSt.mode === 'move') { const i = pickStroke(c); if (i >= 0) { edSt.drag = { i, x: c[0], y: c[1], orig: cell.strokes[i].pts.map((p) => p.slice()) }; edCv.setPointerCapture(e.pointerId); } }
    else if (edSt.mode === 'del') { const i = pickStroke(c); if (i >= 0) { cell.strokes.splice(i, 1); afterEdit(true); } }
    else if (edSt.mode === 'draw') { edSt.drawing = { pts: [[+c[0].toFixed(4), +c[1].toFixed(4)]] }; try { edCv.setPointerCapture(e.pointerId); } catch (err) { /* синтетика */ } }
    else if (edSt.mode === 'en' || edSt.mode === 'ex') {
      const key = edSt.mode, n = pickNode(c), q = n ? cell.strokes[n.si].pts[n.pi] : c;
      cell.j = cell.j || {}; const cur = cell.j[key];
      if (cur && Math.hypot(cur[0] - c[0], cur[1] - c[1]) < 0.18) delete cell.j[key];
      else cell.j[key] = [+q[0].toFixed(3), +q[1].toFixed(3)];
      if (!cell.j.en && !cell.j.ex) delete cell.j;
      edRender(); pvSchedule();
    }
  });
  edCv.addEventListener('pointermove', (e) => {
    const cell = edSt.cell; if (!cell) return;
    const r = edCv.getBoundingClientRect(), c = toCap(e.clientX - r.left, e.clientY - r.top);
    if (edSt.nodeDrag) { const d = edSt.nodeDrag; cell.strokes[d.si].pts[d.pi] = [+c[0].toFixed(4), +c[1].toFixed(4)]; edRender(); return; }
    if (['nodes', 'en', 'ex'].includes(edSt.mode) && !edSt.nodeDrag) { edSt.hotNode = pickNode(c); edRender(); return; }
    if (edSt.drawing) { // кисть: набираем точки, не чаще чем 0.015 единиц
      const pts = edSt.drawing.pts, last = pts[pts.length - 1];
      if (Math.hypot(c[0] - last[0], c[1] - last[1]) >= 0.015) { pts.push([+c[0].toFixed(4), +c[1].toFixed(4)]); edRender(); }
      return;
    }
    if (!edSt.drag) return;
    const d = edSt.drag;
    cell.strokes[d.i].pts = d.orig.map((p) => [+(p[0] + c[0] - d.x).toFixed(4), +(p[1] + c[1] - d.y).toFixed(4)]);
    edRender();
  });
  edCv.addEventListener('pointerup', () => {
    if (edSt.nodeDrag) { edSt.nodeDrag = null; afterEdit(true); }
    if (edSt.drawing) { // кисть: просто клик – точка (маленький замкнутый кружок); конец у начала – замкнутый штрих
      const pts = edSt.drawing.pts; edSt.drawing = null;
      let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (pts.length > 1 && len > 0.08) {
        // замыкаем только при явно нарисованной петле: штрих заметно длинный, точек хватает и конец почти у начала
        const closed = pts.length > 6 && len > 0.35 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.07;
        edSt.cell.strokes.push({ pts, closed });
        afterEdit(true);
      } else { // точка: кружок радиусом 0.007 около места клика (точка пера, а не клякса)
        const cx = pts[0][0], cy = pts[0][1], R = 0.007, dp = [];
        for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; dp.push([+(cx + R * Math.cos(a)).toFixed(4), +(cy + R * Math.sin(a)).toFixed(4)]); }
        edSt.cell.strokes.push({ pts: dp, closed: true });
        afterEdit(true);
      }
    }
    if (edSt.drag) { edSt.drag = null; afterEdit(true); }
  });
  ed.querySelector('#mfEdClear').onclick = () => { delete edSt.cell.j; edRender(); pvSchedule(); };
  ed.querySelector('#mfEdReset').onclick = () => { const u = edSt.undo; if (!u) return; edSt.cell.strokes = u.strokes; edSt.cell.adv = u.adv; if (u.j) edSt.cell.j = u.j; else delete edSt.cell.j; edSt.cell._rot = u.rot || 0; edSt.rot = u.rot || 0; edSt.scaleF = 1; ed.querySelector('#mfScale').value = 1; ed.querySelector('#mfScaleV').textContent = '100%'; rotDraw(); edRender(); pvSchedule(); if (edSt.split) renderAlpha(); };
  ed.querySelector('#mfEdDone').onclick = () => {
    const cell = edSt.cell, cb = edSt.onDone;
    ed.classList.remove('on'); edSt.cell = null; edSt.split = false; edSt.hotNode = null; edSt.nodeDrag = null;
    if (cb) cb(cell);
  };
  ed.querySelector('#mfEdSkip').onchange = (e) => { if (edSt.cell) { edSt.cell.skip = e.target.checked; if (edSt.split) renderAlpha(); } };
  ed.querySelector('#mfEdTxt').oninput = pvSchedule;
  /** открыть редактор для одной клетки; onDone – после «Готово» */
  M.editCell = (cell, cells, onDone) => {
    edSt.cell = cell; edSt.cells = cells || [cell]; edSt.onDone = onDone || null;
    edSt.split = !!(cells && cells.length > 1);
    edSt.conn = cell.fontId ? ((M.list().find((x) => x.id === cell.fontId) || {}).connect !== false) : (document.getElementById('mfConn') || { checked: true }).checked !== false;
    edSt.undo = { strokes: cell.strokes.map((s) => ({ pts: s.pts.map((p) => p.slice()), closed: s.closed })), adv: cell.adv, j: cell.j ? { en: cell.j.en && cell.j.en.slice(), ex: cell.j.ex && cell.j.ex.slice() } : null, rot: cell._rot || 0 };
    edSt.mode = 'move'; ed.querySelectorAll('#mfEdModes [data-m]').forEach((q) => q.classList.toggle('on', q.dataset.m === 'move'));
    ed.querySelector('#mfEdSkipRow').style.display = cell.fontId ? 'none' : '';
    ed.querySelector('#mfEdSkip').checked = !!cell.skip;
    edSt.scaleF = 1; ed.querySelector('#mfScale').value = 1; ed.querySelector('#mfScaleV').textContent = '100%';
    edSt.rot = cell._rot || 0; rotDraw();
    ed.classList.add('on'); edRender(); pvSchedule(); renderAlpha();
  };

  /* entry points: in the «Конспект» tab next to the font loader, and in the notes editor */
  const add = $('#nFontAdd');
  if (add) { const b = document.createElement('button'); b.className = 'sm'; b.dataset.i = 'hand'; b.textContent = 'Мой почерк по листочку…'; b.onclick = () => M.open(); add.parentNode.insertBefore(b, add.nextSibling); }
  const top = document.querySelector('#nxEd .nx-top #nxFont');
  if (top) { const b = document.createElement('button'); b.dataset.i = 'hand'; b.textContent = 'Мой почерк'; b.title = 'Свой шрифт по фото листочка'; b.onclick = () => M.open(); top.parentNode.insertBefore(b, top.nextSibling); }
  }
})();
