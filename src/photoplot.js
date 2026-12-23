/* График из фото: вытаскиваем цветные линии с фотографии/скриншота графика.
   Чистая логика без DOM (img = {data: Uint8ClampedArray, width, height}).
   Калибровка: три точки в пикселях — начало координат, точка на оси X (со значением xv),
   точка на оси Y (со значением yv). Линии ищем заливкой по цвету от точки клика. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const PP = (GP.pplot = {});

  /* ---------------- calibration ---------------- */
  /** pixel → graph units: p = o + α·(ax−o) + β·(ay−o); graph = (α·xv, β·yv) */
  PP.pxToGraph = (cal, p) => {
    const ux = cal.ax[0] - cal.o[0], uy = cal.ax[1] - cal.o[1];
    const vx = cal.ay[0] - cal.o[0], vy = cal.ay[1] - cal.o[1];
    const det = ux * vy - uy * vx;
    if (Math.abs(det) < 1e-9) throw new Error('Точки осей лежат на одной прямой — отметьте ось X и ось Y заново');
    const dx = p[0] - cal.o[0], dy = p[1] - cal.o[1];
    const a = (dx * vy - vx * dy) / det, b = (ux * dy - dx * uy) / det;
    return [a * cal.xv, b * cal.yv];
  };

  /* ---------------- color matching ---------------- */
  const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
  /** похож ли пиксель data[i..i+2] на образец seed [r,g,b]? Устойчиво к теням/пересвету JPEG. */
  PP.closeTo = (data, i, seed) => {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const smx = Math.max(seed[0], seed[1], seed[2]), smn = Math.min(seed[0], seed[1], seed[2]);
    const schroma = smx ? (smx - smn) / smx : 0;
    if (schroma < 0.12) { // серая линия (чёрная/серая): сравниваем яркость
      return Math.abs(lum(r, g, b) - lum(seed[0], seed[1], seed[2])) < 52;
    }
    // цветная: сравниваем направление цвета (нормировка на сумму) + допустимый разброс яркости
    const s = seed[0] + seed[1] + seed[2] || 1, t = r + g + b || 1;
    const dr = r / t - seed[0] / s, dg = g / t - seed[1] / s, db = b / t - seed[2] / s;
    if (Math.sqrt(dr * dr + dg * dg + db * db) >= 0.055) return false;
    const lr = t / s;
    return lr > 0.45 && lr < 2.3;
  };

  /** ближайшее перо из палитры PENS; серое → чёрная, цветное → ближайший оттенок (по hue) */
  const rgb2hsv = (r, g, b) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return [h, mx ? d / mx : 0, mx];
  };
  PP.matchPen = (rgb) => {
    const P = (GP.gcode && GP.gcode.PENS) || [['#000000', 'чёрная']];
    const [h, s] = rgb2hsv(rgb[0], rgb[1], rgb[2]);
    if (s < 0.12) return { hex: '#000000', name: 'чёрная' };
    let best = P[0][0], bn = P[0][1], bd = 1e9;
    for (const [hex, name] of P) {
      const q = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
      const [hp, sp] = rgb2hsv(q[0], q[1], q[2]);
      if (sp < 0.12) continue; // чёрную по hue не меряем
      let dh = Math.abs(h - hp); if (dh > 180) dh = 360 - dh;
      const d = dh - Math.min(sp, s) * 8; // при прочих равных – более насыщенное перо
      if (d < bd) { bd = d; best = hex; bn = name; }
    }
    if (bd > 60) { // оттенка нет в палитре – ближайший по RGB
      bd = 1e9;
      for (const [hex, name] of P) {
        const q = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
        const d = (q[0] - rgb[0]) ** 2 + (q[1] - rgb[1]) ** 2 + (q[2] - rgb[2]) ** 2;
        if (d < bd) { bd = d; best = hex; bn = name; }
      }
    }
    return { hex: best, name: bn };
  };

  /* ---------------- extraction ----------------
   * Заливка по цвету → компоненты линии → по столбцам берём средний Y (центр штриха),
   * разрывы столбцов разбивают линию на непрерывные участки (runs).
   * Берём все заметные компоненты этого цвета (кривая может быть прервана пересечением
   * или пунктиром) – мелочь вроде букв подписи отсекаем по размеру. */
  PP.extractRuns = (img, seed) => {
    const { data, width: w, height: h } = img;
    const s0 = (Math.round(seed.y) * w + Math.round(seed.x)) * 4;
    if (Math.round(seed.x) < 0 || Math.round(seed.y) < 0 || Math.round(seed.x) >= w || Math.round(seed.y) >= h || !PP.closeTo(data, s0, seed.rgb)) return []; // клик мимо линии этого цвета
    const mask = new Uint8Array(w * h); // 0 – не проверяли, 1 – взяли, 2 – отвергнули
    const stack = [];
    let count = 0;
    const CAP = 2000000; // страховка от огромных одноцветных областей
    const flood = (start) => { // возвращает [пиксели компонента] или null при отсечке; помечает mask
      stack.length = 0; stack.push(start); mask[start] = 1;
      const comp = [start]; let x0 = start % w, x1 = x0;
      while (stack.length) {
        const c = stack.pop();
        if (++count > CAP) break;
        const cx = c % w;
        if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
        for (const d of [c - 1, c + 1, c - w, c + w]) {
          const nx = d % w;
          if (d < 0 || d >= w * h || Math.abs(nx - cx) > 1) continue; // без переноса строк
          if (mask[d]) continue;
          if (PP.closeTo(data, d * 4, seed.rgb)) { mask[d] = 1; stack.push(d); comp.push(d); }
        }
      }
      if (comp.length < 25 || x1 - x0 < 8) { for (const c of comp) mask[c] = 2; return null; }
      return comp;
    };
    const comps = [];
    const first = flood(Math.round(seed.y) * w + Math.round(seed.x));
    if (first) comps.push(first);
    for (let y = 0; y < h; y++) { // остальные компоненты того же цвета (другие ветки/участки)
      for (let x = 0; x < w; x++) {
        const c = y * w + x;
        if (mask[c]) continue;
        if (!PP.closeTo(data, c * 4, seed.rgb)) { mask[c] = 2; continue; }
        const comp = flood(c);
        if (comp) comps.push(comp);
        if (count > CAP) break;
      }
      if (count > CAP) break;
    }
    // средний Y по каждому столбцу каждого компонента; сглаживание скользящим средним (окно 5)
    const runs = [];
    for (const comp of comps) {
      const byX = new Map();
      for (const c of comp) { const x = c % w, y = (c / w) | 0; if (!byX.has(x)) byX.set(x, [0, 0]); const a = byX.get(x); a[0] += y; a[1]++; }
      const raw = [...byX.keys()].sort((a, b) => a - b).map((x) => [x, byX.get(x)[0] / byX.get(x)[1]]);
      const pts = [];
      for (let i = 0; i < raw.length; i++) {
        let xs = 0, ys = 0, n = 0;
        for (let j = Math.max(0, i - 2); j <= Math.min(raw.length - 1, i + 2); j++) { xs += raw[j][0]; ys += raw[j][1]; n++; }
        pts.push([xs / n, ys / n]);
      }
      let cur = null;
      for (const p of pts) {
        if (cur && p[0] - cur[cur.length - 1][0] <= 2.5) cur.push(p);
        else { if (cur && cur.length >= 4) runs.push(cur); cur = [p]; }
      }
      if (cur && cur.length >= 4) runs.push(cur);
    }
    // склеиваем участки, разорванные пунктиром сетки или пересечением (малый горизонтальный разрыв)
    runs.sort((a, b) => a[0][0] - b[0][0]);
    const merged = [];
    for (const r of runs) {
      const m = merged[merged.length - 1];
      if (m && r[0][0] - m[m.length - 1][0] <= 10) {
        const xa = m[m.length - 1][0], ya = m[m.length - 1][1], xb = r[0][0], yb = r[0][1];
        m.push([(xa + xb) / 2, (ya + yb) / 2], ...r);
      } else merged.push(r.slice());
    }
    return merged;
  };

  /* ---------------- crop ---------------- */
  /** вырезать прямоугольник [x0,y0,x1,y1] (px) — чтобы работать с одним графиком на фото */
  PP.cropImg = (img, r) => {
    const x0 = Math.max(0, Math.round(r[0])), y0 = Math.max(0, Math.round(r[1]));
    const x1 = Math.min(img.width, Math.round(r[2])), y1 = Math.min(img.height, Math.round(r[3]));
    const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) data.set(img.data.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x1) * 4), y * w * 4);
    return { data, width: w, height: h };
  };
  /** сдвинуть точки калибровки и затравки на начало кропа */
  PP.shiftCal = (cal, seeds, dx, dy) => ({
    cal: cal ? { ...cal, o: [cal.o[0] - dx, cal.o[1] - dy], ax: [cal.ax[0] - dx, cal.ax[1] - dy], ay: [cal.ay[0] - dx, cal.ay[1] - dy] } : cal,
    seeds: (seeds || []).map((s) => ({ ...s, x: s.x - dx, y: s.y - dy })),
  });

  /** разбор значения оси: число (запятая или точка) + хвост-буквы («2.000u» → {v:2, unit:'u'}, «2,5 В» → {v:2.5, unit:'В'}) */
  PP.parseVal = (s) => {
    const m = /^\s*(-?(?:\d+(?:[.,]\d+)?|[.,]\d+))\s*(\S*)\s*$/.exec(String(s ?? ''));
    if (!m) return null;
    const v = parseFloat(m[1].replace(',', '.'));
    return isFinite(v) ? { v, unit: m[2] || '' } : null;
  };

  /* ---------------- build ----------------
   * o = { img:{data,width,height}, cal:{o,ax,ay,xv,yv}, seeds:[{x,y,rgb}], w, h,
   *       axes, labels, grid } → { paths, series, failed, w, h } в мм, Y вверх, bbox от 0.
   * Каждая затравка → одна или несколько линий цветом ближайшего пера. */
  PP.build = (o = {}) => {
    const G = GP.geom;
    const w = +o.w || 120, h = +o.h || 80;
    if (!o.img || !o.img.data || !o.cal || !Array.isArray(o.seeds)) return { error: 'Нет фото, калибровки или цветов' };
    const cx = PP.parseVal(o.cal.xv), cy = PP.parseVal(o.cal.yv);
    if (!cx || !cx.v || !cy || !cy.v) return { error: 'Значения точек на осях должны начинаться с ненулевого числа (можно с буквами: «2u», «2,5 В»)' };
    const cal = { ...o.cal, xv: cx.v, yv: cy.v };
    const series = [];
    for (const s of o.seeds) {
      const pen = PP.matchPen(s.rgb);
      const gRuns = PP.extractRuns(o.img, s).map((run) => run.map(([x, y]) => PP.pxToGraph(cal, [x, y])));
      if (gRuns.length) series.push({ color: pen.hex, pen: pen.name, runs: gRuns });
    }
    if (!series.length) return { error: 'Линии не распознаны — кликните точнее на цветную линию (не на фон)' };
    // общий bbox в единицах графика
    let gx0 = Infinity, gx1 = -Infinity, gy0 = Infinity, gy1 = -Infinity;
    for (const sr of series) for (const run of sr.runs) for (const [x, y] of run) {
      if (x < gx0) gx0 = x; if (x > gx1) gx1 = x;
      if (y < gy0) gy0 = y; if (y > gy1) gy1 = y;
    }
    const bw = gx1 - gx0 || 1e-6, bh = gy1 - gy0 || 1e-6;
    const k = Math.min(w / bw, h / bh); // вписываем с сохранением пропорций фото
    const px = (x) => (x - gx0) * k, py = (y) => (y - gy0) * k;
    const BLACK = '#000000', GRID = '#bdbdbd';
    const P = (pts, color) => G.path(pts, { color, layer: 'plot' });
    const paths = [];
    for (const sr of series) {
      for (const run of sr.runs) {
        const pts = run.map(([x, y]) => [px(x), py(y)]);
        const sm = G.simplifyPts(pts, 0.03); // убираем пиксельный шум
        if (sm.length >= 2) paths.push(P(sm, sr.color));
      }
    }
    const hasX = gy0 <= 0 && gy1 >= 0, hasY = gx0 <= 0 && gx1 >= 0;
    const W = bw * k, H = bh * k;
    const NT = GP.plot && GP.plot.niceTicks, FT = GP.plot && GP.plot.fmtTick;
    if (o.grid && NT) {
      for (const v of NT(gx0, gx1)) paths.push(P([[px(v), 0], [px(v), H]], GRID));
      for (const v of NT(gy0, gy1)) paths.push(P([[0, py(v)], [W, py(v)]], GRID));
    }
    if (o.axes) {
      const ar = 2.2;
      if (hasY) { paths.push(P([[px(0), -1], [px(0), H + 1]], BLACK)); paths.push(P([[px(0), H + 1], [px(0) - ar * 0.7, H + 1 - ar * 1.4]], BLACK), P([[px(0), H + 1], [px(0) + ar * 0.7, H + 1 - ar * 1.4]], BLACK)); }
      if (hasX) { paths.push(P([[-1, py(0)], [W + 1, py(0)]], BLACK)); paths.push(P([[W + 1, py(0)], [W + 1 - ar * 1.4, py(0) - ar * 0.7]], BLACK), P([[W + 1, py(0)], [W + 1 - ar * 1.4, py(0) + ar * 0.7]], BLACK)); }
    }
    if (o.labels && NT && FT && GP.font) {
      const th = 2.6;
      if (hasX) for (const v of NT(gx0, gx1)) {
        if (hasY && Math.abs(v) < 1e-12) continue;
        paths.push(P([[px(v), py(0)], [px(v), py(0) - 1.2]], BLACK));
        const lb = GP.plot.label(FT(v) + cx.unit, th, o.font);
        if (lb) { const b = G.bbox(lb); paths.push(...G.translate(lb, px(v) - (b.x0 + b.w / 2), py(0) - 1.8 - b.h)); }
      }
      if (hasY) for (const v of NT(gy0, gy1)) {
        paths.push(P([[px(0), py(v)], [px(0) - 1.2, py(v)]], BLACK));
        const lb = GP.plot.label(FT(v) + cy.unit, th, o.font);
        if (lb) { const b = G.bbox(lb); paths.push(...G.translate(lb, px(0) - 1.8 - (b.x0 + b.w), py(v) - b.h * 0.35)); }
      }
    }
    return { paths, series: series.map((s) => ({ color: s.color, pen: s.pen, lines: s.runs.length })), w: W, h: H };
  };
})();
