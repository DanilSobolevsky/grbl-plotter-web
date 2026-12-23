/* G-code generator, parser, sub-program expander. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const G = GP.geom;
  const C = (GP.gcode = {});

  C.defaults = () => ({
    mode: 'z', // 'z' | 'servo' | 'laser' | 'custom'
    feedDraw: 2000, feedPlunge: 800, rapidFeed: 6000, // rapidFeed only for time estimate
    pausePowerOff: true, // на паузе смены листа отпустить моторы для ручного перемещения каретки
    zUp: 3, zDown: 0, zStep: 0, passes: 1, widthToZ: 0,
    servoUp: 200, servoDown: 800, servoDelay: 0.3, servoOn: 'M3',
    laserPower: 800, laserOn: 'M3', laserOff: 'M5',
    penUpCmd: 'M5', penDownCmd: 'M3 S500', customDelay: 0.2,
    decimals: 3,
    shortLift: 0.8, liftFull: 100, noLift: 0, // Z-режим: подъём над бумагой растёт с длиной переезда: от shortLift до zUp на liftFull мм
    header: '', footer: '', returnHome: false, // по умолчанию в конце перо поднимается и остаётся на месте
    colorChange: 'none', // 'none' | 'pause' (M0) | 'cmd'
    colorChangeCmd: 'M0',
    dragKnife: false, knifeOffset: 0.5, knifeAngle: 10,
    circlesToDrill: false, drillMaxR: 3, drillDwell: 0,
    optimize: true, joinTol: 0.02,
    lineNumbers: false,
    repeat: 1, // repeat the whole job via M98 sub-program
  });

  const fmtNum = (n, d) => {
    let s = n.toFixed(d);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s === '-0' ? '0' : s;
  };
  C.fmt = fmtNum;

  /* ---------- helpers that modify geometry before emitting ---------- */
  C.circlesToDrill = (paths, maxR) =>
    paths.map((p) => {
      if (!p.closed || p.pts.length < 8) return p;
      let cx = 0, cy = 0;
      for (const q of p.pts) { cx += q[0]; cy += q[1]; }
      cx /= p.pts.length; cy /= p.pts.length;
      const rs = p.pts.map((q) => Math.hypot(q[0] - cx, q[1] - cy));
      const r = rs.reduce((a, b) => a + b, 0) / rs.length;
      if (r > maxR || r < 1e-3) return p;
      if (rs.some((x) => Math.abs(x - r) > r * 0.03)) return p;
      return { ...p, pts: [[cx, cy]], closed: false, drill: true };
    });

  /** Path for a drag knife: returns holder positions so that the blade TIP follows the original path. */
  C.dragKnife = (p, r, thresh = 10) => {
    const src = G.dedupe([p])[0];
    if (!src || src.pts.length < 2 || !(r > 0)) return p;
    let pts = src.pts;
    const closed = src.closed && pts.length > 2;
    const n = pts.length;
    const dirs = []; // dirs[i] = direction of edge i → i+1
    const m = closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      dirs.push([(b[0] - a[0]) / d, (b[1] - a[1]) / d]);
    }
    const out = [];
    if (!closed) out.push(pts[0].slice());
    const lo = closed ? 0 : 1, hi = closed ? n : n - 1;
    for (let i = lo; i < hi; i++) {
      const dIn = dirs[(i - 1 + m) % m], dOut = dirs[i % m], v = pts[i];
      const cross = dIn[0] * dOut[1] - dIn[1] * dOut[0], dot = dIn[0] * dOut[0] + dIn[1] * dOut[1];
      const ang = Math.abs((Math.atan2(cross, dot) * 180) / Math.PI);
      if (ang > thresh) {
        const a0 = Math.atan2(dIn[1], dIn[0]);
        let da = Math.atan2(cross, dot);
        const steps = Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 12)));
        for (let k = 0; k <= steps; k++) {
          const a = a0 + (da * k) / steps;
          out.push([v[0] + r * Math.cos(a), v[1] + r * Math.sin(a)]);
        }
      } else {
        let tx = dIn[0] + dOut[0], ty = dIn[1] + dOut[1];
        const l = Math.hypot(tx, ty) || 1;
        out.push([v[0] + (r * tx) / l, v[1] + (r * ty) / l]);
      }
    }
    if (!closed) {
      const d = dirs[m - 1], v = pts[n - 1];
      out.push([v[0] + r * d[0], v[1] + r * d[1]]);
    }
    return { ...src, pts: out };
  };

  /* ---------- pens of different colours ---------- */
  C.PENS = [['#000000', 'чёрная'], ['#1e4fd8', 'синяя'], ['#d62828', 'красная'], ['#1f9d3a', 'зелёная'], ['#7b2cbf', 'фиолетовая'], ['#f08c00', 'оранжевая'], ['#8b5a2b', 'коричневая'], ['#ff4fa3', 'розовая']];
  C.colorName = (hex) => {
    const h = String(hex || '').toLowerCase(), e = C.PENS.find((q) => q[0] === h);
    if (e) return e[1];
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(h); if (!m) return h;
    const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16));
    let best = null, bd = 1e9; for (const [c, n] of C.PENS) { const q = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)), d = (q[0] - r) ** 2 + (q[1] - g) ** 2 + (q[2] - b) ** 2; if (d < bd) { bd = d; best = n; } }
    return best + ' (' + h + ')';
  };
  /** written-in-order paths (notes): inside every page/chunk all lines of one colour go together, so the pen is
      changed as rarely as possible; colours keep the order in which they first appear in the job */
  C.groupColors = (list) => {
    const order = new Map(); for (const p of list) if (!order.has(p.color)) order.set(p.color, order.size);
    if (order.size < 2) return list;
    return list.map((p, i) => ({ p, i })).sort((a, b) => (a.p.seg ?? 0) - (b.p.seg ?? 0) || order.get(a.p.color) - order.get(b.p.color) || a.i - b.i).map((x) => x.p);
  };

  /* ---------- generator ---------- */
  C.generate = (paths, o = {}) => {
    o = Object.assign(C.defaults(), o);
    const f = (n) => fmtNum(n, o.decimals);
    let work = G.dedupe(G.clone(paths));
    if (o.circlesToDrill) work = C.circlesToDrill(work, o.drillMaxR);
    if (o.optimize) {
      // paths marked `keep` (notes/handwriting) are written in their own order – first letter first;
      // only their direction may flip to save travel (never for joined words, `dir`). Everything else is optimised.
      const out = [], endOf = (p) => (p.closed ? p.pts[0] : p.pts[p.pts.length - 1]), d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      let cur = [0, 0];
      for (let i = 0; i < work.length; ) {
        const keep = !!work[i].keep; let j = i; while (j < work.length && !!work[j].keep === keep) j++;
        let run = work.slice(i, j);
        if (keep && o.colorChange !== 'none') run = C.groupColors(run);
        if (keep) run = run.map((p) => { if (!p.closed && !p.dir && p.pts.length > 1 && d2(cur, p.pts[p.pts.length - 1]) < d2(cur, p.pts[0])) p = { ...p, pts: p.pts.slice().reverse() }; cur = endOf(p); return p; });
        else { run = G.optimize(G.join(run, o.joinTol), { start: cur, byColor: true }); if (run.length) cur = endOf(run[run.length - 1]); }
        G.pushAll(out, run); i = j;
      }
      work = out;
    }
    if (o.dragKnife) work = work.map((p) => (p.drill ? p : C.dragKnife(p, o.knifeOffset, o.knifeAngle)));

    const split = (s) => String(s || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    const head = [], body = [], tail = [];
    const meta = { mode: o.mode, zUp: o.zUp, zDown: o.zDown };
    if (o.mode === 'servo') Object.assign(meta, { sUp: o.servoUp, sDown: o.servoDown });
    head.push('; GRBL-Plotter-Web ' + Object.entries(meta).map(([k, v]) => k + '=' + v).join(' '));
    const bb = G.bbox(work);
    if (bb) head.push(`; bbox X${f(bb.x0)}..${f(bb.x1)} Y${f(bb.y0)}..${f(bb.y1)}`);
    head.push('G21 G90 G17 G94');
    split(o.header).forEach((s) => head.push(s));

    const E = (s) => body.push(s);
    const dwell = (s) => { if (s > 0) E('G4 P' + f(s)); };
    let feedSet = null;
    let penIsDown = false, penZ = null, upZ = null; // upZ – абсолютная Z, на которой перо сейчас (если поднято)
    const penUp = () => {
      penIsDown = false;
      switch (o.mode) {
        case 'z': E('G0 Z' + f(o.zUp)); upZ = +o.zUp; break;
        case 'servo': E(`${o.servoOn} S${f(o.servoUp)}`); dwell(o.servoDelay); break;
        case 'laser': E(o.laserOff); break;
        default: split(o.penUpCmd).forEach(E); dwell(o.customDelay);
      }
    };
    const penDown = (z) => {
      penIsDown = true;
      switch (o.mode) {
        case 'z': E(`G1 Z${f(z)} F${f(o.feedPlunge)}`); feedSet = o.feedPlunge; penZ = z; break;
        case 'servo': E(`${o.servoOn} S${f(o.servoDown)}`); dwell(o.servoDelay); break;
        case 'laser': E(`${o.laserOn} S${f(o.laserPower)}`); break;
        default: split(o.penDownCmd).forEach(E); dwell(o.customDelay);
      }
    };

    const stats = { draw: 0, travel: 0, paths: 0, pens: 0, time: 0 };
    let cx = 0, cy = 0, lastColor = null, lastSeg, lastPage;
    const passes = Math.max(1, o.passes | 0);
    if (work.length) penUp(); // исходное состояние пера неизвестно – сначала «наверх», иначе первый G0 X.. Y.. мог бы чертить
    for (const p of work) {
      if (p.seg !== undefined && p.seg !== lastSeg) { // segment of a notes job (page / ink chunk): optional pause before it
        if (lastSeg !== undefined && p.segPause) { penUp(); E('; ' + p.segPause); E('M0 (' + String(p.segPause).replace(/[()]/g, '') + ')'); }
        lastSeg = p.seg;
      }
      if (p.page !== undefined && p.page !== lastPage) { E('; page ' + p.page); lastPage = p.page; } // lets the preview show one page at a time
      if (p.color !== lastColor) {
        if (lastColor !== null && o.colorChange !== 'none') {
          penUp();
          E(`; color ${p.color}`);
          E(o.colorChange === 'pause' ? `M0 (Поставьте ручку: ${C.colorName(p.color)})` : o.colorChangeCmd);
        } else E(`; color ${p.color}`);
        lastColor = p.color;
      }
      const pts = G.explicitClose(p);
      if (!pts.length) continue;
      stats.paths++;
      for (let k = 0; k < passes; k++) {
        const z = o.zDown - (o.zUp >= o.zDown ? 1 : -1) * ((p.width || 0) * o.widthToZ + k * o.zStep);
        // open paths: alternate direction on every pass so no travel back is needed
        const seq = k % 2 && !p.closed && !p.drill ? pts.slice().reverse() : pts;
        const s0 = seq[0], dTravel = Math.hypot(s0[0] - cx, s0[1] - cy);
        const zDir = o.zUp >= o.zDown ? 1 : -1;
        if (o.mode === 'z' && penIsDown && penZ === z && +o.noLift > 0 && dTravel <= +o.noLift) {
          // next line starts right here: keep the pen on the paper
          E(`G1 X${f(s0[0])} Y${f(s0[1])} F${f(o.feedDraw)}`); feedSet = o.feedDraw;
          stats.draw += dTravel; cx = s0[0]; cy = s0[1];
        } else {
          if (o.mode === 'z') {
            // подъём над бумагой растёт с длиной переезда: короткий – почти у бумаги
            // (быстро и без следов), длинный – до полного zUp (страховка от неровного листа)
            const clearTop = Math.abs(o.zUp - z);
            const base = Math.min(+o.shortLift, clearTop);
            const full = Math.max(1, +o.liftFull || 100);
            const need = +o.shortLift > 0
              ? Math.min(clearTop, base + (clearTop - base) * Math.min(1, dTravel / full))
              : clearTop; // 0 – классика: всегда поднимать наверх
            const target = z + zDir * need;
            if (penIsDown) { E('G0 Z' + f(target)); penIsDown = false; }
            else if (upZ !== null && upZ < target - 1e-9) E('G0 Z' + f(target)); // раньше было низко – поднять выше
            upZ = target;
          } else if (penIsDown) penUp();
          E(`G0 X${f(s0[0])} Y${f(s0[1])}`);
          stats.travel += dTravel;
          cx = s0[0]; cy = s0[1];
          penDown(z);
          stats.pens++;
        }
        if (p.drill || seq.length === 1) { dwell(o.drillDwell); continue; }
        let first = true;
        for (let i = 1; i < seq.length; i++) {
          const q = seq[i];
          let line = (first ? 'G1 ' : '') + `X${f(q[0])} Y${f(q[1])}`;
          if (first || feedSet !== o.feedDraw) { line += ` F${f(o.feedDraw)}`; feedSet = o.feedDraw; }
          first = false;
          E(line);
          stats.draw += Math.hypot(q[0] - cx, q[1] - cy);
          cx = q[0]; cy = q[1];
        }
      }
    }
    penUp();

    if (o.returnHome) tail.push('G0 X' + f(o.homeX || 0) + ' Y' + f(o.homeY || 0));
    if (o.mode === 'laser') tail.push('M5'); // серво: M5 снял бы ШИМ и перо могло бы упасть
    split(o.footer).forEach((s) => tail.push(s));

    let lines;
    const reps = Math.max(1, o.repeat | 0);
    if (reps > 1) lines = [...head, `M98 P1 L${reps}`, ...tail, 'M30', 'O1', ...body, 'M99'];
    else lines = [...head, ...body, ...tail];
    if (o.lineNumbers) {
      let n = 0;
      lines = lines.map((s) => (/^[;(]/.test(s) || /^O\d/.test(s) ? s : 'N' + ++n * 10 + ' ' + s));
    }
    stats.time = ((stats.draw / o.feedDraw + stats.travel / o.rapidFeed) * 60 + stats.pens * (o.mode === 'z' ? 0.4 : 0.1)) * reps;
    return { lines, stats, bbox: bb };
  };

  /** Добавляет отключение моторов только к M0 смены листа.
      До M0 делается короткий ход Z туда-обратно с $1=0: после него драйверы
      отпускают каретку. Следующая строка возвращает исходное $1, поэтому после
      «Продолжить» моторы снова включатся при первом движении. Сброс не нужен. */
  C.addPageMotorOff = (lines, idle = 255) => {
    const restore = Number.isFinite(+idle) ? +idle : 255;
    const out = [];
    let count = 0;
    for (const line of lines) {
      if (/^(?:N\d+\s+)?M0\s*\(Смените лист(?:\s+-\s+страница\s+\d+)?\)/i.test(line)) {
        out.push('$1=0', 'G91 G21', 'G1 Z0.010 F200', 'G1 Z-0.010 F200', 'G90', line, `$1=${restore}`);
        count++;
      } else out.push(line);
    }
    return { lines: out, count };
  };

  /** Текст последнего отправленного M0: prepareJob убирает комментарии из
      рабочих строк, поэтому сообщение восстанавливается через expanded/map. */
  C.jobPauseMessage = (job, expanded) => {
    if (!job) return '';
    for (let i = Math.min(job.sent, job.lines.length) - 1; i >= 0; i--) {
      if (!/^M0$/i.test(job.lines[i])) continue;
      const raw = expanded && job.map ? expanded[job.map[i]] : job.lines[i];
      const m = /^(?:N\d+\s+)?M0\s*\((.*)\)/i.exec(raw || '');
      return m ? m[1] : '';
    }
    return '';
  };

  /* ---------- tokenizer / parser ---------- */
  C.stripComments = (line) => {
    let out = line.replace(/\([^)]*\)/g, '');
    const i = out.indexOf(';');
    if (i >= 0) out = out.slice(0, i);
    return out.trim();
  };
  C.tokenize = (line) => {
    const clean = C.stripComments(line).toUpperCase();
    const words = [];
    const re = /([A-Z])\s*([-+]?(?:\d+\.?\d*|\.\d+))/g;
    let m;
    while ((m = re.exec(clean))) words.push([m[1], parseFloat(m[2])]);
    return words;
  };

  /** Parse G-code into segments. Returns typed arrays for fast drawing. */
  C.parse = (lines, opts = {}) => {
    const xy = [], zz = [], flag = [], lnA = [], colA = [], tcum = [], pgA = []; let curPg = 0;
    const colors = ['#000000'];
    let colIdx = 0;
    let x = 0, y = 0, z = opts.startZ ?? 0, abs = true, inch = false, mode = 0, feed = 1000, rapid = opts.rapid || 6000;
    let spOn = false, sVal = 0, offX = 0, offY = 0, offZ = 0, t = 0;
    let meta = { mode: null, zThresh: null };
    let hasZ = false;
    for (const l of lines) {
      const m = /GRBL-Plotter-Web (.*)/.exec(l);
      if (m && /^\s*;/.test(l)) {
        const kv = Object.fromEntries(m[1].split(/\s+/).map((s) => s.split('=')));
        meta = { mode: kv.mode, zUp: +kv.zUp, zDown: +kv.zDown, sUp: kv.sUp !== undefined ? +kv.sUp : null, sDown: kv.sDown !== undefined ? +kv.sDown : null };
        break;
      }
    }
    hasZ = meta.mode === 'z' || (!meta.mode && lines.some((s) => /\bZ-?[\d.]/i.test(C.stripComments(s))));
    const zKnown = (meta.mode === 'z' || meta.mode === 'custom') && isFinite(meta.zUp) && isFinite(meta.zDown);
    const zThresh = zKnown ? (meta.zUp + meta.zDown) / 2 : opts.zThresh ?? 0;
    const zSign = zKnown && meta.zUp < meta.zDown ? -1 : 1; // the pen may go DOWN with a bigger Z (axis pointing down)
    const below = (zEnd) => (zEnd - zThresh) * zSign <= 0;
    const isDown = (zEnd) => {
      if (meta.mode === 'servo' && meta.sDown !== null) return spOn && Math.abs(sVal - meta.sDown) < Math.abs(sVal - meta.sUp);
      if (meta.mode === 'laser' || (!hasZ && !meta.mode)) return spOn && sVal > 0;
      if (meta.mode === 'custom') return spOn || below(zEnd);
      return below(zEnd);
    };
    const push = (x0, y0, z0, x1, y1, z1, g, li) => {
      const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
      const f = g === 0 ? rapid : feed || 1000;
      t += (len / f) * 60;
      xy.push(x0, y0, x1, y1); zz.push(z0, z1);
      const down = g !== 0 && isDown(z1);
      flag.push((g === 0 ? 1 : 0) | (down ? 2 : 0));
      lnA.push(li); colA.push(colIdx); tcum.push(t); pgA.push(curPg);
    };
    for (let li = 0; li < lines.length; li++) {
      const raw = lines[li];
      const pm = /^;\s*page\s+(\d+)/.exec(raw); if (pm) curPg = +pm[1];
      const cm = /(?:;|\()\s*color\s+(#[0-9a-fA-F]{6})/.exec(raw);
      if (cm) {
        const c = cm[1].toLowerCase();
        colIdx = colors.indexOf(c);
        if (colIdx < 0) { colors.push(c); colIdx = colors.length - 1; }
      }
      const w = C.tokenize(raw);
      if (!w.length) continue;
      const v = {};
      const gs = [], ms = [];
      for (const [k, n] of w) { if (k === 'G') gs.push(n); else if (k === 'M') ms.push(n); else v[k] = n; }
      for (const g of gs) {
        if (g === 0 || g === 1 || g === 2 || g === 3) mode = g;
        else if (g === 20) inch = true;
        else if (g === 21) inch = false;
        else if (g === 90) abs = true;
        else if (g === 91) abs = false;
      }
      for (const mm of ms) { if (mm === 3 || mm === 4) spOn = true; else if (mm === 5) spOn = false; }
      if (v.S !== undefined) sVal = v.S;
      if (v.F !== undefined) feed = v.F * (inch ? 25.4 : 1);
      const u = inch ? 25.4 : 1;
      if (gs.includes(92)) { // coordinate offset: current position becomes given value
        if (v.X !== undefined) offX = x - v.X * u - 0;
        if (v.Y !== undefined) offY = y - v.Y * u - 0;
        continue;
      }
      if (gs.includes(28) || gs.includes(30)) continue;
      const hasMove = v.X !== undefined || v.Y !== undefined || v.Z !== undefined;
      if (!hasMove || !(gs.some((g) => g <= 3) || (!gs.length && mode >= 0))) continue;
      if (gs.some((g) => g === 4 || g === 10 || g === 53)) continue;
      let nx = x, ny = y, nz = z;
      if (abs) {
        if (v.X !== undefined) nx = v.X * u + offX;
        if (v.Y !== undefined) ny = v.Y * u + offY;
        if (v.Z !== undefined) nz = v.Z * u + offZ;
      } else {
        if (v.X !== undefined) nx += v.X * u;
        if (v.Y !== undefined) ny += v.Y * u;
        if (v.Z !== undefined) nz += v.Z * u;
      }
      if (mode === 2 || mode === 3) {
        let cx, cy, r;
        if (v.I !== undefined || v.J !== undefined) { cx = x + (v.I || 0) * u; cy = y + (v.J || 0) * u; r = Math.hypot(x - cx, y - cy); }
        else if (v.R !== undefined) {
          const R = v.R * u, dx = nx - x, dy = ny - y, len = Math.hypot(dx, dy), q = len / 2;
          if (len > 1e-9) {
            const h = Math.sqrt(Math.max(0, R * R - q * q));
            const sg = (mode === 3 ? 1 : -1) * (R >= 0 ? 1 : -1);
            cx = x + dx / 2 + (sg * h * -dy) / len;
            cy = y + dy / 2 + (sg * h * dx) / len;
            r = Math.abs(R);
          }
        }
        if (cx !== undefined) {
          const a0 = Math.atan2(y - cy, x - cx);
          let a1 = Math.atan2(ny - cy, nx - cx), sw = a1 - a0;
          if (mode === 2) { if (sw >= 0) sw -= 2 * Math.PI; } else if (sw <= 0) sw += 2 * Math.PI;
          if (Math.abs(nx - x) < 1e-9 && Math.abs(ny - y) < 1e-9) sw = mode === 2 ? -2 * Math.PI : 2 * Math.PI;
          const steps = Math.max(2, Math.ceil(Math.abs(sw) / (Math.PI / 36)));
          let px = x, py = y, pz = z;
          for (let i = 1; i <= steps; i++) {
            const a = a0 + (sw * i) / steps;
            const qx = i === steps ? nx : cx + r * Math.cos(a), qy = i === steps ? ny : cy + r * Math.sin(a), qz = z + ((nz - z) * i) / steps;
            push(px, py, pz, qx, qy, qz, mode, li);
            px = qx; py = qy; pz = qz;
          }
          x = nx; y = ny; z = nz;
          continue;
        }
      }
      if (nx !== x || ny !== y || nz !== z) push(x, y, z, nx, ny, nz, mode, li);
      x = nx; y = ny; z = nz;
    }
    const n = flag.length;
    return {
      n,
      xy: Float32Array.from(xy),
      z: Float32Array.from(zz),
      flag: Uint8Array.from(flag),
      line: Uint32Array.from(lnA),
      col: Uint16Array.from(colA),
      pg: Uint16Array.from(pgA),
      t: Float32Array.from(tcum),
      colors,
      time: t,
      meta,
    };
  };

  /** parsed segments → paths (only drawing segments), for importing existing G-code */
  C.toPaths = (parsed) => {
    const out = [];
    let cur = null;
    for (let i = 0; i < parsed.n; i++) {
      const draw = parsed.flag[i] & 2;
      const a = [parsed.xy[i * 4], parsed.xy[i * 4 + 1]], b = [parsed.xy[i * 4 + 2], parsed.xy[i * 4 + 3]];
      if (!draw || (a[0] === parsed.xy[i * 4 + 2] && a[1] === parsed.xy[i * 4 + 3])) { if (!draw) cur = null; continue; }
      const color = parsed.colors[parsed.col[i]];
      if (!cur || cur.color !== color || Math.hypot(cur.pts[cur.pts.length - 1][0] - a[0], cur.pts[cur.pts.length - 1][1] - a[1]) > 1e-6) {
        cur = G.path([a, b], { color, layer: 'gcode' });
        out.push(cur);
      } else cur.pts.push(b);
    }
    return out;
  };

  /* ---------- sub-program expander: O<n> ... M99 and M98 P<n> L<k> ---------- */
  C.expand = (lines, depth = 0) => {
    const subs = new Map(), main = [];
    let cur = null;
    for (const raw of lines) {
      const code = C.stripComments(raw).toUpperCase();
      const mo = /^(?:N\d+\s*)?O0*(\d+)\b\s*$/.exec(code);
      if (mo) { cur = []; subs.set(mo[1], cur); continue; }
      if (cur) {
        if (/\bM99\b/.test(code)) { cur = null; continue; }
        cur.push(raw);
        continue;
      }
      main.push(raw);
    }
    if (!subs.size && !main.some((l) => /\bM98\b/i.test(l))) return lines;
    const out = [];
    const run = (list, d) => {
      for (const raw of list) {
        const code = C.stripComments(raw).toUpperCase();
        if (/\bM(?:30|2)\b/.test(code) && d === 0) { out.push(raw); continue; }
        const m = /\bM98\b/.test(code) && /\bP0*(\d+)/.exec(code);
        if (m) {
          const l = /\bL(\d+)/.exec(code);
          const body = subs.get(m[1]);
          if (!body || d > 12) continue;
          for (let k = 0; k < (l ? +l[1] : 1); k++) run(body, d + 1);
        } else out.push(raw);
      }
    };
    run(main, 0);
    return out;
  };

  /** Like prepare(), but also returns the expanded source lines and a map prepared-index → expanded-index
   *  (so the preview, which parses the expanded lines, can follow streaming progress). */
  C.prepareJob = (lines) => {
    const expanded = C.expand(lines);
    const out = [], map = [];
    expanded.forEach((raw, i) => {
      const s = C.stripComments(raw);
      if (s) { out.push(s); map.push(i); }
    });
    return { lines: out, map, expanded };
  };

  /** Prepare lines for sending: expand subs, strip comments & blanks. Keeps mapping to the source line. */
  C.prepare = (lines) => {
    const ex = C.expand(lines);
    const out = [];
    for (const raw of ex) {
      const s = C.stripComments(raw);
      if (s) out.push(s);
    }
    return out;
  };
})();
