/* Plots: y = f(x) as coloured pen lines on the sheet.
   Series: one per line, "[цвет:] выражение" – цвет = название пера (синяя, красная, зелёная…).
   The expression parser is self-contained (no eval): + - * / % ^, implicit multiplication
   (2x, 2sin(x), (x+1)(x-2)), functions sin cos tan asin acos atan sinh cosh tanh sqrt abs
   exp ln log floor ceil round sign min max pow atan2, constants pi e tau, variable x (кириллическое «х» тоже).
   Axes with arrowheads at zero, optional grid and tick labels (шрифт GP.font). */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const G = GP.geom;
  const PL = (GP.plot = {});

  /* ---------------- expression parser ---------------- */
  const FUNCS = { sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10, floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign, min: Math.min, max: Math.max, pow: Math.pow, atan2: Math.atan2 };
  const CONSTS = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };

  PL.compile = (src) => {
    const s = String(src).replace(/\*\*/g, '^'); // привычная запись тоже принимается
    const toks = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[\d.]/.test(c)) {
        const m = /^\d*\.?\d+([eE][+-]?\d+)?/.exec(s.slice(i));
        if (!m || m[0] === '.') throw new Error('число у символа ' + (i + 1));
        toks.push({ t: 'n', v: parseFloat(m[0]) }); i += m[0].length; continue;
      }
      const id = /^[A-Za-zА-Яа-я_][A-Za-zА-Яа-я\w]*/.exec(s.slice(i));
      if (id) { toks.push({ t: 'id', v: id[0].toLowerCase() === 'х' ? 'x' : id[0].toLowerCase() }); i += id[0].length; continue; } // русская «х» → x
      if ('+-*/%^(),'.includes(c)) { toks.push({ t: c }); i++; continue; }
      throw new Error('непонятный символ «' + c + '»');
    }
    let pos = 0;
    const peek = () => toks[pos];
    const eat = (t) => (peek() && peek().t === t ? toks[pos++] : null);
    const expect = (t) => { if (!eat(t)) throw new Error('ждём «' + t + '»'); };
    const parseExpr = () => { let n = parseTerm(); for (;;) { if (eat('+')) n = ['+', n, parseTerm()]; else if (eat('-')) n = ['-', n, parseTerm()]; else return n; } };
    const parseTerm = () => {
      let n = parseUnary();
      for (;;) {
        if (eat('*')) n = ['*', n, parseUnary()];
        else if (eat('/')) n = ['/', n, parseUnary()];
        else if (eat('%')) n = ['%', n, parseUnary()];
        else if (peek() && (peek().t === 'n' || peek().t === 'id' || peek().t === '(')) n = ['*', n, parseUnary()]; // неявное умножение: 2x, 2sin(x), (x+1)(x-2)
        else return n;
      }
    };
    const parseUnary = () => (eat('-') ? ['neg', parseUnary()] : (eat('+'), parsePow()));
    const parsePow = () => { const b = parseAtom(); return eat('^') ? ['^', b, parseUnary()] : b; }; // правоассоциативно: 2^-3
    function parseAtom() {
      const tk = peek();
      if (!tk) throw new Error('выражение оборвалось');
      if (eat('(')) { const n = parseExpr(); expect(')'); return n; }
      if (tk.t === 'n') { pos++; return ['n', tk.v]; }
      if (tk.t === 'id') {
        pos++;
        const name = tk.v;
        if (eat('(')) {
          const args = [parseExpr()];
          while (eat(',')) args.push(parseExpr());
          expect(')');
          if (!FUNCS[name]) throw new Error('нет функции «' + name + '»');
          return ['f', name, args];
        }
        if (name === 'x') return ['x'];
        if (CONSTS[name] != null) return ['n', CONSTS[name]];
        throw new Error('не знаю «' + name + '»');
      }
      throw new Error('ждём число, «x» или скобку');
    }
    const ast = parseExpr();
    if (pos < toks.length) throw new Error('лишнее «' + (toks[pos].v != null ? toks[pos].v : toks[pos].t) + '»');
    const ev = (n, x) => {
      switch (n[0]) {
        case 'n': return n[1];
        case 'x': return x;
        case 'neg': return -ev(n[1], x);
        case 'f': return FUNCS[n[1]](...n[2].map((a) => ev(a, x)));
        default: { const a = ev(n[1], x), b = ev(n[2], x); return n[0] === '+' ? a + b : n[0] === '-' ? a - b : n[0] === '*' ? a * b : n[0] === '/' ? a / b : n[0] === '%' ? a % b : Math.pow(a, b); }
      }
    };
    return (x) => ev(ast, x);
  };

  /* ---------------- pen colours ---------------- */
  const norm = (s) => String(s).toLowerCase().replace(/ё/g, 'е').trim();
  PL.findPen = (name) => {
    const n = norm(name);
    for (const [hex, pen] of GP.gcode.PENS) {
      const a = norm(pen), al = [a];
      if (a.endsWith('яя')) al.push(a.slice(0, -2) + 'ий'); // синяя → синий
      else if (a.endsWith('ая')) al.push(a.slice(0, -2) + 'ый'); // красная → красный
      if (al.includes(n)) return hex;
    }
    return null;
  };
  /** colours for series without an explicit one: bright pens first, чёрная – последней */
  PL.palette = () => { const c = GP.gcode.PENS.map((p) => p[0]); return c.slice(1).concat(c[0]); };

  /** "lines" – текст построчно → { series:[{src, color, fn}], failed:[{line, msg}] } */
  PL.parseSeries = (lines) => {
    const series = [], failed = [];
    const pal = PL.palette();
    String(lines || '').split(/\r?\n/).forEach((raw) => {
      const line = raw.trim();
      if (!line || line.startsWith('//')) return;
      let color = null, expr = line;
      const m = /^([^\s:()]+)\s*:\s*(.+)$/.exec(line);
      if (m) {
        const c = PL.findPen(m[1]);
        if (c) { color = c; expr = m[2].trim(); }
        else if (/^[а-яa-z]+$/i.test(m[1])) { failed.push({ line, msg: 'нет пера «' + m[1] + '»' }); return; }
        // иначе двоеточие – часть выражения (например, в тексте) – отдаём парсеру
      }
      try { series.push({ src: expr, color: color || pal[series.length % pal.length], fn: PL.compile(expr) }); }
      catch (e) { failed.push({ line, msg: e.message }); }
    });
    return { series, failed };
  };

  /* ---------------- nice ticks ---------------- */
  const niceTicks = (a, b, target = 6) => {
    const span = b - a;
    if (!(span > 0)) return [];
    const raw = span / target, p = Math.pow(10, Math.floor(Math.log10(raw)));
    let step = p * 10;
    for (const m of [1, 2, 2.5, 5, 10]) if (p * m >= raw) { step = p * m; break; }
    const out = [];
    for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toPrecision(12));
    return out;
  };
  const fmtTick = (v) => { const a = Math.abs(v); return a >= 10000 || (a < 0.01 && a > 0) ? v.toExponential(1).replace('.', ',') : String(+v.toFixed(2)).replace('.', ','); };
  PL.niceTicks = niceTicks; PL.fmtTick = fmtTick; // общие с photoplot.js

  /** подпись деления → пути (мм, от базовой линии), шрифт: 'builtin' или id из GP.fonts (рукописные, «Мой почерк») */
  PL.label = (text, th, font) => {
    const esc = (s) => String(s).replace(/^([#>|-])/gm, '\\$1');
    if (font && font !== 'builtin' && GP.fonts && GP.fonts.get(font) && GP.notes) {
      try {
        const lay = GP.notes.layout({ text: esc(text), font, connect: true, size: th, lineStep: th * 2, letterSp: 0, slant: 0, align: 'left', paper: 'custom', pw: 4000, ph: th * 5, ml: 0, mr: 0, mt: 0, mb: 0, keepBreaks: true, h1: 1, rule: 'none', pageNum: 'none', header: '', pausePages: false });
        if (!lay.missing.length && lay.pages[0].paths.length) return lay.pages[0].paths;
      } catch (e) { /* нет глифа/сбой – ниже встроенный */ }
    }
    const t = GP.font.layout(String(text), { height: th, align: 'left' });
    return t.paths.length ? t.paths : null;
  };

  /* ---------------- placement on a measured notebook page ---------------- */
  /** scale the graph (local box 0…w × 0…h) to fit the page between margins, centre it, return absolute machine coords */
  PL.placeOnSheet = (paths, side, margin = 5) => {
    const rec = GP.sheets && GP.sheets.get(side);
    if (!rec) return { error: 'Не замерена ' + (side === 'right' ? 'правая' : 'левая') + ' страница тетради' };
    const b = G.bbox(paths);
    if (!b || !(b.w > 0) || !(b.h > 0)) return { error: 'Нечего размещать' };
    const k = Math.min(Math.max(1, rec.w - 2 * margin) / b.w, Math.max(1, rec.h - 2 * margin) / b.h);
    const ox = (rec.w - b.w * k) / 2, oy = (rec.h - b.h * k) / 2;
    return { paths: paths.map((p) => ({ ...p, pts: p.pts.map(([x, y]) => GP.sheets.toM(rec, ox + (x - b.x0) * k, oy + (y - b.y0) * k)) })), rec, k };
  };

  /* ---------------- build ---------------- */
  PL.build = (o = {}) => {
    const x0 = +o.x0, x1 = +o.x1, w = +o.w || 100, h = +o.h || 70;
    if (!isFinite(x0) || !isFinite(x1) || x0 >= x1) return { error: 'Диапазон X: слева меньше, справа больше.', failed: [] };
    const { series, failed } = PL.parseSeries(o.fns);
    if (!series.length) return { error: 'Нет ни одной строки с функцией.', failed };
    // sample every series, split into runs at discontinuities
    const N = 480, xs = [];
    for (let i = 0; i <= N; i++) xs.push(x0 + ((x1 - x0) * i) / N);
    let yMin = Infinity, yMax = -Infinity;
    const runs = series.map(() => []);
    series.forEach((sr, si) => {
      let run = null;
      for (const x of xs) {
        let y;
        try { y = sr.fn(x); } catch (e) { y = NaN; }
        if (isFinite(y) && Math.abs(y) < 1e9) {
          if (!run) run = [];
          run.push([x, y]);
          if (y < yMin) yMin = y;
          if (y > yMax) yMax = y;
        } else if (run) { runs[si].push(run); run = null; }
      }
      if (run) runs[si].push(run);
      if (!runs[si].length) failed.push({ line: sr.src, msg: 'не определена ни в одной точке' });
    });
    if (!isFinite(yMin)) return { error: 'Ни одна функция ничего не дала.', failed };
    if (yMax - yMin < 1e-12) { yMin -= 1; yMax += 1; } // горизонтальная прямая
    // map to the box w × h (Y up); "1:1" keeps the same scale on both axes
    let kx = w / (x1 - x0), ky = h / (yMax - yMin), ox = 0, oy = 0;
    if (o.aspect) {
      const k = Math.min(kx, ky);
      kx = ky = k;
      ox = (w - k * (x1 - x0)) / 2;
      oy = (h - k * (yMax - yMin)) / 2;
    }
    const px = (x) => ox + (x - x0) * kx, py = (y) => oy + (y - yMin) * ky;
    const P = (pts, color) => G.path(pts, { color, layer: 'plot' });
    const paths = [];
    series.forEach((sr, si) => {
      for (const run of runs[si]) paths.push(P(run.map(([x, y]) => [px(x), py(y)]), sr.color));
    });
    const hasX = yMin <= 0 && yMax >= 0, hasY = x0 <= 0 && x1 >= 0; // ноль внутри диапазона?
    const BLACK = '#000000', GRID = '#bdbdbd';
    if (o.grid) {
      for (const v of niceTicks(x0, x1)) paths.push(P([[px(v), 0], [px(v), h]], GRID));
      for (const v of niceTicks(yMin, yMax)) paths.push(P([[0, py(v)], [w, py(v)]], GRID));
    }
    if (o.axes) {
      if (hasY) paths.push(P([[px(0), 0], [px(0), h]], BLACK));
      if (hasX) paths.push(P([[0, py(0)], [w, py(0)]], BLACK));
      const ar = 2.2; // стрелки на концах осей
      if (hasY) paths.push(P([[px(0), h], [px(0) - ar * 0.7, h - ar * 1.4]], BLACK), P([[px(0), h], [px(0) + ar * 0.7, h - ar * 1.4]], BLACK));
      if (hasX) paths.push(P([[w, py(0)], [w - ar * 1.4, py(0) - ar * 0.7]], BLACK), P([[w, py(0)], [w - ar * 1.4, py(0) + ar * 0.7]], BLACK));
    }
    if (o.labels) {
      const th = 2.6; // высота цифр, мм
      if (hasX) {
        for (const v of niceTicks(x0, x1)) {
          if (hasY && Math.abs(v) < 1e-12) continue; // ноль подпишем один раз у вертикальной оси
          paths.push(P([[px(v), py(0)], [px(v), py(0) - 1.2]], BLACK));
          const lb = PL.label(fmtTick(v), th, o.font);
          if (lb) {
            const b = G.bbox(lb);
            paths.push(...G.translate(lb, px(v) - (b.x0 + b.w / 2), py(0) - 1.8 - b.h));
          }
        }
      }
      if (hasY) {
        for (const v of niceTicks(yMin, yMax)) {
          paths.push(P([[px(0), py(v)], [px(0) - 1.2, py(v)]], BLACK));
          const lb = PL.label(fmtTick(v), th, o.font);
          if (lb) {
            const b = G.bbox(lb);
            const left = hasX ? px(0) : 0; // если горизонтальной оси нет – у левого края
            paths.push(...G.translate(lb, left - 1.8 - (b.x0 + b.w), py(v) - b.h * 0.35));
          }
        }
      }
    }
    return { paths, series, failed, x0, x1, yMin, yMax, w, h };
  };
})();
