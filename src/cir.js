/* График из схемы Micro‑Cap (.cir / .bak_CIR): разбор файла, сборка нетлиста,
   транзиентный анализ (MNA + backward Euler + Newton) и построение путей для плоттера.
   Файл .cir содержит схему и задание анализа, но НЕ содержит точек графика —
   кривые получаем моделированием. Чистая логика без DOM.
   Поддержано: R, C (ёмкости в моделях), Battery (VDC), Pulse Source (PUL),
   Diode (Шокли + СЖ), NPN (Ebers‑Moll + Early + диффузионные ёмкости),
   Inverter (UGATE с задержками). Выражения: v(node), d(node), vce/vbe/vbc(part), t. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const C = (GP.cir = {});

  /* ================= числа с суффиксами: 100n, 1.4K, 10f, 11NS, 2e-8 ================= */
  const SUF = { t: 1e12, g: 1e9, meg: 1e6, k: 1e3, m: 1e-3, u: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15 };
  C.parseSI = (s) => {
    if (typeof s === 'number') return s;
    const m = /^\s*(-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*([a-zA-Z]*)\s*$/.exec(String(s ?? ''));
    if (!m) return NaN;
    let v = parseFloat(m[1]);
    let suf = m[2].toLowerCase();
    if (suf && SUF[suf] === undefined && suf.endsWith('s')) suf = suf.slice(0, -1); // 11NS → нс, 5MS → мс
    if (suf) { const k = SUF[suf]; if (k === undefined) return NaN; v *= k; }
    return v;
  };
  const fmtSI = (v) => { // для подписей: 1e-7 → «100n»
    if (!isFinite(v)) return String(v);
    const a = Math.abs(v);
    for (const [s, k] of [['T', 1e12], ['G', 1e9], ['Мег', 1e6], ['K', 1e3], ['м', 1e-3], ['u', 1e-6], ['n', 1e-9], ['p', 1e-12], ['f', 1e-15]])
      if (a >= k * 0.999 && a < k * 1000 && (k < 1 ? a >= k : true)) return String(+(v / k).toPrecision(4)) + s;
    return String(+v.toPrecision(4));
  };

  /* ================= разбор файла ================= */
  /* Секции INI‑подобные: [compdef] … описания выводов, [Comp]/[Attr] компоненты,
     [Wire] провода, [Grid Text] имена узлов, [Text Area] библиотека .MODEL,
     [Limits] задание анализа, [WaveForm] какие сигналы строить. */
  C.parse = (text) => {
    const blocks = String(text).split(/\r?\n(?=\[)/);
    const compdef = {}; // имя -> [{n,x,y}]
    const comps = [], wires = [], texts = [], waveforms = [];
    const models = {}; // имя(нижн.) -> {type, prm}
    const limitsList = [];
    const warnings = [];
    let cur = null; // текущий компонент
    let inCircuit = false;
    for (let bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi], head = b.slice(0, 40).split('\n')[0];
      if (head.startsWith('[compdef]')) {
        const name = (/^Name=(.*)$/m.exec(b) || [])[1];
        if (name) {
          compdef[name.trim()] = [];
          for (const m of b.matchAll(/^Pin="?([^",]+)"?,(-?\d+),(-?\d+)/gm)) compdef[name.trim()].push({ n: m[1].trim(), x: +m[2], y: +m[3] });
        }
        continue;
      }
      if (head.startsWith('[Circuit]')) { inCircuit = true; continue; }
      if (!inCircuit) continue;
      if (head.startsWith('[Comp]')) {
        const name = (/^Name=(.*)$/m.exec(b) || [])[1];
        const grid = (/^Grid=(-?\d+),(-?\d+)/m.exec(b) || []);
        const rot = (/^Rot=(\d+)/m.exec(b) || [0, '0'])[1];
        cur = { def: (name || '').trim(), grid: [+grid[1] || 0, +grid[2] || 0], rot: +rot & 3, attrs: {} };
        comps.push(cur);
        continue;
      }
      if (head.startsWith('[Attr]')) {
        for (const m of b.matchAll(/^ONV=[^,]*,[^,]*,([^,]+),([^\n]*)/gm))
          if (cur) cur.attrs[m[1].trim().toUpperCase()] = m[2].trim();
        continue;
      }
      if (head.startsWith('[Wire]')) {
        for (const m of b.matchAll(/^Grids=(-?\d+),(-?\d+),(-?\d+),(-?\d+)/gm)) wires.push([+m[1], +m[2], +m[3], +m[4]]);
        continue;
      }
      if (head.startsWith('[Grid Text]')) {
        const t = (/^Text=([^\n]*)/m.exec(b) || [])[1];
        const g = (/^Grid=(-?\d+),(-?\d+)/m.exec(b) || []);
        if (t !== undefined && g.length === 3) texts.push({ text: t.trim(), grid: [+g[1], +g[2]] });
        continue;
      }
      if (head.startsWith('[Text Area]')) {
        // .MODEL с продолжением строк на «+»
        const lines = b.split('\n').slice(1).map((s) => s.replace(/\s+$/, ''));
        let stmt = '';
        const flush = () => {
          const m = /\.model\s+(\S+)\s+(\S+)\s*\(([^)]*)\)/i.exec(stmt);
          if (m) {
            const prm = {};
            for (const p of m[3].matchAll(/([a-zA-Z0-9_]+)\s*=\s*("([^"]*)"|\S+)/g)) {
              const v = p[3] !== undefined ? p[3] : p[2];
              const num = C.parseSI(v);
              if (isFinite(num) && !/^"/.test(p[2])) prm[p[1].toLowerCase()] = num;
            }
            models[m[1].toLowerCase()] = { type: m[2].toLowerCase(), prm };
          }
          stmt = '';
        };
        for (const ln of lines) {
          if (/^\s*\+/.test(ln)) stmt += ' ' + ln.replace(/^\s*\+/, ' ');
          else { if (stmt.trim()) flush(); if (/^\s*\.model/i.test(ln)) stmt = ln.trim(); }
        }
        if (stmt.trim()) flush();
        continue;
      }
      if (head.startsWith('[Limits]')) {
        const one = {};
        for (const m of b.matchAll(/^([A-Za-z0-9 ]+)=([^\n]*)/gm)) {
          const k = m[1].trim().toLowerCase();
          if (k === 'analysis') one.analysis = m[2].trim();
          else one[k.replace(/ /g, '')] = C.parseSI(m[2]);
        }
        limitsList.push(one);
        continue;
      }
      if (head.startsWith('[WaveForm]')) {
        const wf = {};
        for (const m of b.matchAll(/^([A-Za-z ]+)=([^\n]*)/gm)) wf[m[1].trim().toLowerCase().replace(/ /g, '')] = m[2].trim();
        if (wf.xexp !== undefined && wf.yexp !== undefined) waveforms.push(wf);
        continue;
      }
    }
    if (!comps.length) warnings.push('Компоненты не найдены — это точно файл Micro‑Cap (.cir/.bak_CIR)?');
    // [Limits] в файле несколько (по режиму): берём transient — по нему графики XExp=T
    let limits = limitsList.find((q) => (q.analysis || '').toLowerCase() === 'transient') || limitsList[limitsList.length - 1] || {};
    return { compdef, comps, wires, texts, models, limits, waveforms, warnings };
  };

  /* ================= нетлист ================= */
  /* Провода объединяют все точки вдоль сегмента; вывод компонента — точку сетки
     (grid + k-кратный поворот (x,y)→(−y,x)). Узлам даём имена сеточных надписей. */
  const K = (p) => p[0] + ',' + p[1];
  const rotPin = (p, k) => { // k применений (x,y)→(−y,x)
    let [x, y] = p;
    for (let i = 0; i < k; i++) { const t = x; x = -y; y = t; }
    return [x, y];
  };
  C.netlist = (parsed) => {
    const { compdef, comps, wires, texts } = parsed;
    const parent = new Map();
    const find = (k) => { let r = k; while (parent.get(r) !== r) r = parent.get(r); let c = k; while (parent.get(c) !== r) { const n = parent.get(c); parent.set(c, r); c = n; } return r; };
    const uni = (a, b) => { if (!parent.has(a)) parent.set(a, a); if (!parent.has(b)) parent.set(b, b); const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
    for (const [x1, y1, x2, y2] of wires) { // весь сегмент, включая промежуточные точки
      const dx = Math.sign(x2 - x1), dy = Math.sign(y2 - y1);
      let x = x1, y = y1;
      while (true) { uni(K([x, y]), K([x + dx, y + dy])); x += dx; y += dy; if (x === x2 && y === y2) break; }
    }
    const compPins = []; // {comp, pins:{имя: сетка}}
    for (const c of comps) {
      const def = compdef[c.def];
      const pins = {};
      if (def) for (const p of def) { const q = rotPin([p.x, p.y], c.rot); const g = [c.grid[0] + q[0], c.grid[1] + q[1]]; pins[p.n] = g; if (!parent.has(K(g))) parent.set(K(g), K(g)); } // регистрируем точку; НЕ объединяем выводы между собой
      compPins.push({ c, pins });
    }
    // сети
    const nets = new Map(); // root -> {pts:Set, name, ground}
    const netOf = (g) => {
      const r = find(K(g));
      if (!nets.has(r)) nets.set(r, { pts: new Set(), name: null, ground: false });
      return nets.get(r);
    };
    for (const k of parent.keys()) netOf(k.split(',').map(Number)).pts.add(k);
    for (const t of texts) { const n = netOf(t.grid); if (!n.name) n.name = t.text; }
    // земля
    for (const { c, pins } of compPins) if (c.def === 'Ground') for (const g of Object.values(pins)) netOf(g).ground = true;
    // имена и порядок для числовых ссылок v(4): земля = 0, далее по первой точке (y,x)
    const all = [...nets.values()];
    for (const n of all) if (!n.name) { const f = [...n.pts].map((s) => s.split(',').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]; n.name = 'g' + f[0] + '_' + f[1]; }
    const gnd = all.filter((n) => n.ground);
    const rest = all.filter((n) => !n.ground).sort((a, b) => {
      const pa = [...a.pts][0].split(',').map(Number), pb = [...b.pts][0].split(',').map(Number);
      return pa[1] - pb[1] || pa[0] - pb[0];
    });
    const ordered = [...gnd, ...rest]; // индекс в этом массиве ≈ номер узла Micro‑Cap (0 — земля)
    const idxOf = new Map(ordered.map((n, i) => [n, i]));
    const netByName = new Map(ordered.map((n) => [n.name.toLowerCase(), n]));
    const numNode = (num) => { const n = ordered[num]; return n || null; }; // эвристика!
    const warnings = [];
    // устройства
    const devs = [];
    const P = (pins, n) => pins[n]; // сетка вывода
    const N = (pins, n) => { const g = pins[n]; if (!g) return null; return netOf(g); };
    for (const { c, pins } of compPins) {
      const part = (c.attrs.PART || '?').toLowerCase();
      const model = (c.attrs.MODEL || '').toLowerCase();
      const val = c.attrs.VALUE;
      const md = (name) => parsed.models[name] || parsed.models[model] || null;
      if (c.def === 'Resistor') {
        const r = C.parseSI(val);
        if (!isFinite(r) || r <= 0) { warnings.push(part + ': нет сопротивления («' + val + '») — пропущен'); continue; }
        devs.push({ t: 'R', part, a: N(pins, 'Plus'), b: N(pins, 'Minus'), r });
      } else if (c.def === 'Capacitor') {
        const cp = C.parseSI(val);
        if (!isFinite(cp) || cp <= 0) { warnings.push(part + ': нет ёмкости («' + val + '») — пропущен'); continue; }
        devs.push({ t: 'C', part, a: N(pins, 'Plus'), b: N(pins, 'Minus'), c: cp });
      } else if (c.def === 'Battery') {
        const v = C.parseSI(val);
        devs.push({ t: 'V', part, a: N(pins, 'Plus'), b: N(pins, 'Minus'), v: isFinite(v) ? v : 5 });
      } else if (c.def === 'Pulse Source') {
        const m = md('') || parsed.models['v'];
        const prm = (m && m.type === 'pul' && m.prm) || {};
        devs.push({ t: 'PULSE', part, a: N(pins, 'Plus'), b: N(pins, 'Minus'), prm: { v0: prm.vzero || 0, v1: prm.vone || 1, td: prm.p1 || 0, tr: prm.p2 || 0, tf: prm.p3 || 0, pw: prm.p4 || 0, per: prm.p5 || 0 } });
      } else if (c.def === 'Diode') {
        devs.push({ t: 'D', part, a: N(pins, 'Anode'), b: N(pins, 'Cathode'), prm: (md('d') || {}).prm || {} });
      } else if (c.def === 'NPN') {
        devs.push({ t: 'Q', part, B: N(pins, 'Base'), Cc: N(pins, 'Collector'), E: N(pins, 'Emitter'), prm: (md('qn') || {}).prm || {} });
      } else if (c.def === 'Inverter') {
        const tm = parsed.models['dly_ttl'];
        const ty = tm ? tm.prm.tplhty : 11e-9, th = tm ? tm.prm.tphlty : 8e-9;
        devs.push({ t: 'INV', part, inp: N(pins, 'In'), out: N(pins, 'Out'), tplh: ty || 11e-9, tphl: th || 8e-9, vl: 0, vh: 3.5, vth: 1.5, st: 0, pend: null });
      } else if (c.def === 'Ground') { /* уже учтено */ }
      else warnings.push(part + ': компонент «' + c.def + '» не поддерживается — пропущен');
    }
    return { nets: ordered, idxOf, netByName, numNode, devs, warnings, compPins };
  };
  C.rotPin = rotPin; // для тестов

  /* ================= выражения сигналов =================
   * v(имя|номер) – потенциал узла; d(имя) – цифровое состояние (0/1);
   * vce/vbe/vbc(part) – напряжения транзистора; t – время.
   * qbe/qbc/cbe/cbc(...) – ёмкости/заряды Micro‑Cap, не строим (предупреждение). */
  C.compileExpr = (expr, nl) => {
    const e = String(expr).trim().toLowerCase();
    const bad = /^(qbe|qbc|cbe|cbc|qbd|cbd)\s*\(/.exec(e);
    if (bad) return { error: '«' + expr + '» — ёмкости/заряды не моделируются' };
    const m = /^([a-z]+)\s*\(\s*([^()]+)\s*\)$/.exec(e);
    const node = (arg) => {
      const n = /^-?\d+$/.test(arg.trim()) ? nl.numNode(+arg.trim()) : nl.netByName.get(arg.trim().toLowerCase());
      return n || null;
    };
    if (e === 't') return { fn: (c) => c.t };
    if (m) {
      const fn = m[1], arg = m[2].trim();
      if (fn === 'v') {
        const n = node(arg);
        if (!n) return { error: 'узел «' + arg + '» не найден' };
        return { fn: (c) => c.v(n) };
      }
      if (fn === 'd') {
        const n = node(arg);
        if (!n) return { error: 'узел «' + arg + '» не найден' };
        return { fn: (c) => c.d(n) };
      }
      if (fn === 'vce' || fn === 'vbe' || fn === 'vbc') {
        const q = nl.devs.find((d) => d.t === 'Q' && d.part === arg);
        if (!q) return { error: 'транзистор «' + arg + '» не найден' };
        return { fn: (c) => c.q(q, fn) };
      }
      return { error: 'неизвестная функция «' + fn + '»' };
    }
    return { error: 'непонятное выражение «' + expr + '»' };
  };

  /* ================= транзиентный анализ ================= */
  const VT0 = 8.617e-5 * 300; // ~25.9 мВ при 27°C
  // SPICE-ограничение роста pn-перехода: не даём за итерацию улететь в экспоненту
  const pnjlim = (vnew, vold, Vt, vcrit) => {
    if (vnew > vcrit && Math.abs(vnew - vold) > 2 * Vt) {
      if (vold > 0) { const a = 1 + (vnew - vold) / Vt; vnew = a > 0 ? vold + Vt * Math.log(a) : vcrit; }
      else vnew = Vt * Math.log(vnew / Vt);
    }
    return vnew;
  };
  const pulseVal = (p, t) => {
    if (t < p.td) return p.v0;
    let tt = t - p.td;
    if (p.per > 0) tt %= p.per;
    const { v0, v1, tr, tf, pw } = p;
    if (tt < tr) return tr > 0 ? v0 + (v1 - v0) * (tt / tr) : v1;
    tt -= tr;
    if (tt < pw) return v1;
    tt -= pw;
    if (tt < tf) return tf > 0 ? v1 + (v0 - v1) * (tt / tf) : v0;
    return v0;
  };

  /** nl – из C.netlist; limits – {analysis, trange, npts, temp}
   *  Возвращает {t:[], y:Map(dev/expr…), ok, warnings, nlv: nl} — по шагам. */
  C.simulate = (nl, limits, onStep) => {
    const warn = [];
    if ((limits.analysis || 'Transient').toLowerCase() !== 'transient') return { error: 'В файле анализ «' + limits.analysis + '» — поддержан только Transient' };
    const trange = limits.trange > 0 ? limits.trange : 1e-3;
    const npts = limits.npts > 0 ? limits.npts : 50;
    const steps = Math.min(2400, Math.max(500, Math.round(npts * 40)));
    const h = trange / steps;
    const Vt = VT0 * ((273.15 + (limits.temp || 27)) / 300);
    // индексы узлов (0..n-1), земля = null
    const gnd = nl.nets.filter((n) => n.ground);
    const nodes = nl.nets.filter((n) => !n.ground);
    const nIdx = new Map(nodes.map((n, i) => [n, i]));
    const NI = (net) => (net && nIdx.has(net) ? nIdx.get(net) : -1); // -1 = земля
    for (const d of nl.devs) for (const k of ['a', 'b', 'B', 'Cc', 'E', 'inp', 'out']) if (k in d) d[k] = NI(d[k]);
    const vsrcs = nl.devs.filter((d) => d.t === 'V' || d.t === 'PULSE' || d.t === 'INV');
    const N = nodes.length + vsrcs.length;
    const A = new Float64Array(N * N), rhs = new Float64Array(N);
    const solve = () => { // Гаусс с частичным выбором ведущего
      for (let col = 0; col < N; col++) {
        let piv = col;
        for (let r = col + 1; r < N; r++) if (Math.abs(A[r * N + col]) > Math.abs(A[piv * N + col])) piv = r;
        if (piv !== col) for (let c = col; c < N; c++) { const t = A[col * N + c]; A[col * N + c] = A[piv * N + c]; A[piv * N + c] = t; }
        const t = rhs[col]; rhs[col] = rhs[piv]; rhs[piv] = t;
        let d = A[col * N + col];
        if (Math.abs(d) < 1e-30) { d = 1e-30; A[col * N + col] = d; }
        for (let r = col + 1; r < N; r++) {
          const f = A[r * N + col] / d;
          if (!f) continue;
          for (let c = col; c < N; c++) A[r * N + c] -= f * A[col * N + c];
          rhs[r] -= f * rhs[col];
        }
      }
      const x = new Float64Array(N);
      for (let r = N - 1; r >= 0; r--) {
        let s = rhs[r];
        for (let c = r + 1; c < N; c++) s -= A[r * N + c] * x[c];
        x[r] = s / A[r * N + r];
      }
      return x;
    };
    const stampG = (i, j, g) => { if (i >= 0) A[i * N + i] += g; if (j >= 0) A[j * N + j] += g; if (i >= 0 && j >= 0) { A[i * N + j] -= g; A[j * N + i] -= g; } };
    const stampI = (i, j, ieq) => { if (i >= 0) rhs[i] -= ieq; if (j >= 0) rhs[j] += ieq; }; // ток ieq: i → j
    // состояние
    let x = new Float64Array(N), xPrev = x;
    const qstat = new Map(); // Q/D/C -> {vbe, vbc, vd, …}
    for (const d of nl.devs) if (d.t === 'Q') qstat.set(d, { vbe: 0, vbc: 0 }); else if (d.t === 'D') qstat.set(d, { vd: 0 }); else if (d.t === 'C') qstat.set(d, { vd: 0 });
    const tArr = [], rec = new Map(); // d -> [] записанных значений
    const devRec = new Map();
    let t = 0, failed = 0;
    for (let step = 0; step <= steps; step++) {
      t = step * h;
      // цифровые ЛЭ: по напряжению входа на прошлом шаге
      for (const d of vsrcs) if (d.t === 'INV') {
        const vin = d.inp >= 0 ? xPrev[d.inp] : 0;
        const want = vin > d.vth ? 0 : 1;
        if (d.pend) { if (d.pend.val !== want) d.pend = null; } // инерционная задержка: короткий всплеск проглочен
        if (!d.pend && want !== d.st) d.pend = { time: t + (want ? d.tplh : d.tphl), val: want };
      }
      // источники на конец шага
      const vOf = (d) => d.t === 'V' ? d.v : d.t === 'PULSE' ? pulseVal(d.prm, t + h) : (d.pend && t + h >= d.pend.time ? (d.st = d.pend.val, d.pend = null) : 0, d.st ? d.vh : d.vl);
      // Newton
      let converged = false;
      for (let it = 0; it < 40; it++) {
        A.fill(0); rhs.fill(0);
        const xj = x;
        for (const d of nl.devs) {
          if (d.t === 'R') stampG(d.a, d.b, 1 / d.r);
          else if (d.t === 'C') { // backward Euler: g = C/h, источник g·v_prev
            const s = qstat.get(d), g = d.c / h;
            stampG(d.a, d.b, g); stampI(d.a, d.b, -g * s.vd);
            s.vdNext = (d.a >= 0 ? xj[d.a] : 0) - (d.b >= 0 ? xj[d.b] : 0);
          } else if (d.t === 'V' || d.t === 'PULSE' || d.t === 'INV') {
            const k = nodes.length + vsrcs.indexOf(d);
            const va = d.t === 'INV' ? d.out : d.a, vb = d.t === 'INV' ? d.inp : d.b;
            if (va >= 0) { A[va * N + k] += 1; A[k * N + va] += 1; }
            if (vb >= 0) { A[vb * N + k] -= 1; A[k * N + vb] -= 1; }
            rhs[k] = vOf(d);
          } else if (d.t === 'D') {
            const s = qstat.get(d);
            const is = d.prm.is || 1e-14, vc = Vt * Math.log(Vt / (Math.SQRT2 * is));
            let vd = (d.a >= 0 ? xj[d.a] : 0) - (d.b >= 0 ? xj[d.b] : 0);
            vd = pnjlim(vd, s.vdi !== undefined ? s.vdi : s.vd, Vt, vc);
            s.vdi = vd;
            const e = Math.exp(Math.min(vd, vc + 0.5) / Vt);
            const i = is * (e - 1) + 1e-12 * vd, gd = (is / Vt) * e + 1e-12;
            const ieq = i - gd * vd;
            stampG(d.a, d.b, gd); stampI(d.a, d.b, ieq);
            const cjo = d.prm.cjo || 0, tt2 = d.prm.tt || 0; // ёмкость: СЖ + диффузионная tt·gd
            if (cjo + tt2 * gd > 0) {
              const g = (cjo + tt2 * gd) / h;
              stampG(d.a, d.b, g); stampI(d.a, d.b, -g * s.vd);
              s.vdNext = vd;
            }
          } else if (d.t === 'Q') {
            const s = qstat.get(d);
            const vb = d.B >= 0 ? xj[d.B] : 0, vc = d.Cc >= 0 ? xj[d.Cc] : 0, ve = d.E >= 0 ? xj[d.E] : 0;
            const is = d.prm.is || 1e-14, vcrit = Vt * Math.log(Vt / (Math.SQRT2 * is));
            let vbe = pnjlim(vb - ve, s.vbei !== undefined ? s.vbei : s.vbe, Vt, vcrit);
            let vbc = pnjlim(vb - vc, s.vbci !== undefined ? s.vbci : s.vbc, Vt, vcrit);
            s.vbei = vbe; s.vbci = vbc;
            const p = d.prm, bf = p.bf || 100, br = p.br || 1, vaf = p.vaf || 50;
            const eF = Math.exp(Math.min(vbe, vcrit + 0.5) / Vt), eR = Math.exp(Math.min(vbc, vcrit + 0.5) / Vt);
            const If = is * (eF - 1), Ir = is * (eR - 1);
            const dIf = (is / Vt) * eF, dIr = (is / Vt) * eR;
            const aF = bf / (bf + 1), aR = br / (br + 1);
            const qf = 1 + (vc - ve) / vaf;
            // токи в устройство
            const ic = aF * If * qf - Ir, ie = -If + aR * Ir, ib = If * (1 - aF) + Ir * (1 - aR);
            // Якобиан: G[терминал][узел] = ∂i_терм / ∂v_узла
            // If зависит от vbe=vb−ve (∂/∂ve = −dIf), Ir — от vbc=vb−vc, qf — от vce
            const G = {
              b: { b: (1 - aF) * dIf + (1 - aR) * dIr, c: -(1 - aR) * dIr, e: -(1 - aF) * dIf },
              c: { b: aF * dIf * qf - dIr, c: aF * If / vaf + dIr, e: -aF * dIf * qf - aF * If / vaf },
              e: { b: -dIf + aR * dIr, c: -aR * dIr, e: dIf },
            };
            const idx = { b: d.B, c: d.Cc, e: d.E };
            const cur = { b: ib, c: ic, e: ie };
            for (const t1 of ['b', 'c', 'e']) {
              const i1 = idx[t1];
              if (i1 < 0) continue;
              let ieq = cur[t1];
              for (const t2 of ['b', 'c', 'e']) {
                const i2 = idx[t2];
                const g = G[t1][t2] || 0;
                if (!g) continue;
                if (i2 >= 0) { A[i1 * N + i2] += g; ieq -= g * xj[i2]; }
              }
              rhs[i1] -= ieq;
            }
            // ёмкости Б‑Э и Б‑К (СЖ + диффузионные tf, tr)
            const cbe = (p.cje || 0) + (p.tf || 0) * dIf, cbc = (p.cjc || 0) + (p.tr || 0) * dIr;
            if (cbe > 0) { const g = cbe / h; stampG(d.B, d.E, g); stampI(d.B, d.E, -g * s.vbe); }
            if (cbc > 0) { const g = cbc / h; stampG(d.B, d.Cc, g); stampI(d.B, d.Cc, -g * s.vbc); }
            s.vbeNext = vbe; s.vbcNext = vbc;
            s.dIf = dIf; s.dIr = dIr;
          }
        }
        const xNew = solve();
        // демпфирование шага Ньютона: не даём за один проход улететь дальше 0.5 В
        let maxd = 0;
        for (let i = 0; i < nodes.length; i++) { const dd = Math.abs(xNew[i] - xj[i]); if (dd > maxd) maxd = dd; }
        const damp = maxd > 0.5 ? 0.5 / maxd : 1;
        for (let i = 0; i < N; i++) x[i] = xj[i] + (xNew[i] - xj[i]) * damp;
        if (maxd < 1e-6) { converged = true; break; }
      }
      if (!converged) failed++;
      // зафиксировать состояния ёмкостей/переходов
      for (const [d, s] of qstat) { if (s.vdNext !== undefined) { s.vd = s.vdNext; delete s.vdNext; } if (s.vbeNext !== undefined) { s.vbe = s.vbeNext; s.vbc = s.vbcNext; delete s.vbeNext; delete s.vbcNext; } }
      tArr.push(t);
      xPrev = x;
      if (onStep) onStep(t, x, qstat, nl);
    }
    if (failed) warn.push('Не сошлось за 40 итераций на ' + failed + ' шагах из ' + steps + ' — точность на этих участках ниже');
    return { t: tArr, nIdx, warnings: warn, h, steps };
  };

  /* ================= палитра Micro‑Cap (номер → RGB) → наше перо ================= */
  const MC = ['#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa', '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff'];
  const mcPen = (num) => {
    const hex = MC[num & 15] || MC[0];
    if (GP.pplot) return GP.pplot.matchPen([1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)));
    return { hex, name: hex };
  };

  /* ================= сборка путей (как у photoplot) =================
   * text – содержимое .cir; o = { w, h, axes, labels, grid, font }
   * → { paths, series:[{expr,color,pen,lines}], w, h, warnings } или { error }. */
  /** масштаб данных (bw×bh) в рамку w×h: aspect=true – одинаковый по осям (пропорции оригинала, центрирование),
   *  aspect=false – заполнить рамку независимо по X и Y (растяжение). Возвращает {kx, ky, ox, oy}. */
  C.fitAxes = (bw, bh, w, h, aspect) => {
    const kx0 = w / (bw || 1e-9), ky0 = h / (bh || 1e-9);
    if (!aspect) return { kx: kx0, ky: ky0, ox: 0, oy: 0 };
    const k = Math.min(kx0, ky0);
    return { kx: k, ky: k, ox: (w - bw * k) / 2, oy: (h - bh * k) / 2 };
  };

  C.build = (text, o = {}) => {
    const G = GP.geom;
    const w = +o.w || 120, h = +o.h || 80;
    const parsed = C.parse(text);
    const nl = C.netlist(parsed);
    const lim = parsed.limits;
    const warnings = parsed.warnings.concat(nl.warnings);
    const wfs = parsed.waveforms.filter((q) => (q.analysis || '').toLowerCase() === 'transient' && q.xexp.trim().toLowerCase() === 't');
    const skipped = parsed.waveforms.length - wfs.length;
    if (skipped > 0) warnings.push('Пропущено графиков других режимов (AC/DC): ' + skipped);
    if (!wfs.length) warnings.push('В файле нет transient-графиков (XExp=T) — строим основные напряжения узлов');
    // компилируем выражения
    const exprs = [];
    if (wfs.length) {
      for (const q of wfs) {
        const ce = C.compileExpr(q.yexp, nl);
        if (ce.error) { warnings.push('«' + q.yexp + '»: ' + ce.error); continue; }
        exprs.push({ src: q.yexp, fn: ce.fn, color: mcPen(+(q.linecolor ?? 0)) });
      }
    } else { // запасной вариант: все узлы с именами из схемы
      for (const n of nl.nets.filter((x) => !x.ground).slice(0, 8)) {
        const ce = C.compileExpr('v(' + n.name + ')', nl);
        if (!ce.error) exprs.push({ src: 'v(' + n.name + ')', fn: ce.fn, color: mcPen(exprs.length) });
      }
    }
    if (!exprs.length) return { error: 'Ни один сигнал не построен: ' + warnings.join('; ') };
    let anyNumeric = /\( *\d+\)/.test(exprs.map((e) => e.src).join(' '));
    const nIdx = new Map(nl.nets.filter((n) => !n.ground).map((n, i) => [n, i])); // тот же порядок, что в simulate
    // симулируем с записью
    const rec = exprs.map(() => []);
    const sim = C.simulate(nl, lim, (t, x, qstat) => {
      const v = (n) => { const i = nIdx.get(n); return i === undefined ? 0 : x[i]; };
      const d = (n) => { // цифровое состояние: выход ЛЭ на этом узле, иначе по порогу 1.5 В
        const i = nIdx.get(n);
        if (i === undefined) return 0;
        const inv = nl.devs.find((q) => q.t === 'INV' && q.out === i);
        return inv ? inv.st : (x[i] > 1.5 ? 1 : 0);
      };
      const q = (qd, which) => {
        const vb = qd.B >= 0 ? x[qd.B] : 0, vc = qd.Cc >= 0 ? x[qd.Cc] : 0, ve = qd.E >= 0 ? x[qd.E] : 0;
        return which === 'vbe' ? vb - ve : which === 'vbc' ? vb - vc : vc - ve;
      };
      for (let i = 0; i < exprs.length; i++) rec[i].push(exprs[i].fn({ t, v, d, q }));
    });
    if (sim.error) return { error: sim.error };
    warnings.push(...sim.warnings);
    // outNet для d(): привязка устройств к сетям (после перенумерации в simulate теряется)
    const series = exprs.map((e, i) => ({ color: e.color.hex, pen: e.color.name, expr: e.src, pts: sim.t.map((t, j) => [t, rec[i][j]]) }));
    // общий bbox
    let gx0 = Infinity, gx1 = -Infinity, gy0 = Infinity, gy1 = -Infinity;
    for (const sr of series) for (const [x, y] of sr.pts) {
      if (!isFinite(y)) continue;
      if (x < gx0) gx0 = x; if (x > gx1) gx1 = x;
      if (y < gy0) gy0 = y; if (y > gy1) gy1 = y;
    }
    if (gx1 < gx0) return { error: 'Моделирование не дало значений' };
    const bw = gx1 - gx0 || 1e-9, bh = gy1 - gy0 || 1e-9;
    const fit = C.fitAxes(bw, bh, w, h, o.aspect !== false);
    const px = (x) => fit.ox + (x - gx0) * fit.kx, py = (y) => fit.oy + (y - gy0) * fit.ky;
    const BLACK = '#000000', GRID = '#bdbdbd';
    const P = (pts, color) => G.path(pts, { color, layer: 'plot' });
    const paths = [];
    for (const sr of series) {
      const pts = sr.pts.filter(([, y]) => isFinite(y)).map(([x, y]) => [px(x), py(y)]);
      const sm = G.simplifyPts(pts, 0.03);
      if (sm.length >= 2) paths.push(P(sm, sr.color));
      sr.lines = 1;
    }
    // ось X — время: масштаб 10^-9/10^-6/10^-3 для удобных чисел
    const tx = (v) => Math.abs(v);
    const tunit = tx(gx1) < 1e-6 ? ['нс', 1e-9] : tx(gx1) < 1e-3 ? ['мкс', 1e-6] : tx(gx1) < 1 ? ['мс', 1e-3] : ['с', 1];
    const W = w, H = h;
    const NT = GP.plot && GP.plot.niceTicks, FT = GP.plot && GP.plot.fmtTick;
    const tsc = tunit[1];
    if (o.grid && NT) {
      for (const v of NT(gx0 / tsc, gx1 / tsc)) paths.push(P([[px(v * tsc), 0], [px(v * tsc), H]], GRID));
      for (const v of NT(gy0, gy1)) paths.push(P([[0, py(v)], [W, py(v)]], GRID));
    }
    const hasX = gy0 <= 0 && gy1 >= 0, hasY = gx0 <= 0 && gx1 >= 0; // ось Y в t=0 — левая граница
    if (o.axes) {
      const ar = 2.2;
      paths.push(P([[0, -1], [0, H + 1]], BLACK)); // ось Y при t=0
      paths.push(P([[0, H + 1], [-ar * 0.7, H + 1 - ar * 1.4]], BLACK), P([[0, H + 1], [ar * 0.7, H + 1 - ar * 1.4]], BLACK));
      if (hasX) {
        paths.push(P([[-1, py(0)], [W + 1, py(0)]], BLACK));
        paths.push(P([[W + 1, py(0)], [W + 1 - ar * 1.4, py(0) - ar * 0.7]], BLACK), P([[W + 1, py(0)], [W + 1 - ar * 1.4, py(0) + ar * 0.7]], BLACK));
      }
    }
    if (o.labels && NT && FT && GP.font) {
      const th = 2.6;
      for (const v of NT(gx0 / tsc, gx1 / tsc)) { // подписи времени
        if (hasX && Math.abs(v * tsc) < 1e-18) { /* нуль подпишем у оси Y */ }
        paths.push(P([[px(v * tsc), 0], [px(v * tsc), -1.2]], BLACK));
        const lb = GP.plot.label(FT(v) + tunit[0], th, o.font);
        if (lb) { const b = G.bbox(lb); paths.push(...G.translate(lb, px(v * tsc) - (b.x0 + b.w / 2), -1.8 - b.h)); }
      }
      for (const v of NT(gy0, gy1)) {
        if (!hasX && Math.abs(v) < 1e-12) continue;
        const yy = hasX ? py(0) : 0;
        paths.push(P([[0, py(v)], [-1.2, py(v)]], BLACK));
        const lb = GP.plot.label(FT(v), th, o.font);
        if (lb) { const b = G.bbox(lb); paths.push(...G.translate(lb, -1.8 - (b.x0 + b.w), py(v) - b.h * 0.35)); }
      }
    }
    if (anyNumeric) warnings.push('Ссылки на узлы по номеру (v(4), d(12)…) разрешены эвристикой — Micro‑Cap нумерует узлы внутренне; именованные узлы (надписи на схеме) надёжны');
    return { paths, series: series.map((s) => ({ color: s.color, pen: s.pen, expr: s.expr, lines: s.lines })), w: W, h: H, warnings };
  };

  /** краткая сводка о файле для подписи кнопки */
  C.quickInfo = (text) => {
    try {
      const p = C.parse(text);
      const a = (p.limits.analysis || 'Transient');
      return p.comps.length + ' компонентов, ' + p.wires.length + ' проводов, анализ: ' + a + ', графиков: ' + p.waveforms.length;
    } catch (e) { return 'не удалось прочитать'; }
  };
})();
