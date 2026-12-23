/* Formulas for notes: a small LaTeX-like language → boxes → pen strokes.
 *   $1/2$  $(a+b)/(c-d)$  $\frac{a}{b}$  $\sqrt{x}$  $\sqrt[3]{x}$  $√x$  $x^2$  $a_{n+1}$  $\vec{AB}$  $\bar{x}$
 *   $\sys{x+y=5; x-y=1}$ (система)  $\sum_{i=1}^{n} i$  $\int_0^1 f\,dx$  $\lim_{x\to0}$  \alpha \pi \cdot \le \to …
 * Units: 1 = cap height; y up, baseline at 0. The box draws itself as a list of ops:
 *   {g: ch, x, y, k}  – glyph of the font, scale k (1 = normal letter);   {l: [[x,y]…]} – a drawn line */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const M = (GP.math = {});

  const SYM = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', eta: 'η', theta: 'θ', lambda: 'λ', mu: 'μ', nu: 'ν',
    pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡',
    to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftrightarrow: '⇔', uparrow: '↑', downarrow: '↓',
    infty: '∞', deg: '°', circ: '°', angle: '∠', perp: '⊥', parallel: '∥', in: '∈', notin: '∉', cup: '∪', cap: '∩', subset: '⊂', supset: '⊃',
    forall: '∀', exists: '∃', emptyset: '∅', partial: '∂', nabla: '∇', prime: '′', '%': '%', '#': '#', '&': '&', '{': '{', '}': '}', '$': '$', '_': '_',
  };
  const FUNCS = new Set(['sin', 'cos', 'tg', 'ctg', 'tan', 'cot', 'arcsin', 'arccos', 'arctg', 'log', 'lg', 'ln', 'exp', 'max', 'min', 'lim', 'mod', 'sh', 'ch']);
  const BIG = { sum: 'sum', prod: 'prod', int: 'int', oint: 'int' };
  const OPS = new Set(['+', '-', '−', '=', '<', '>', '≤', '≥', '≠', '≈', '≡', '±', '∓', '·', '×', '÷', '→', '←', '↔', '⇒', '⇔', '∈', '∉', '∪', '∩', '⊂', '⊃', '|']);
  const DESC = /[gjpqyуфдрщцз,;()\[\]{}|βγζημξρφχψ∫]/;
  const PAIRS = [['<=', '≤'], ['>=', '≥'], ['!=', '≠'], ['->', '→'], ['=>', '⇒'], ['<->', '↔'], ['+-', '±'], ['*', '·']];

  /* ------------------------------------------------------------- parser → tree */
  M.parse = (src) => {
    let i = 0;
    const errs = [];
    const peek = () => src[i];
    const skipWs = () => { while (i < src.length && src[i] === ' ') i++; };
    const group = () => { // {…} or one atom
      skipWs();
      if (src[i] === '{') { i++; const r = row('}'); if (src[i] === '}') i++; else errs.push({ at: i, msg: 'нет закрывающей }' }); return r; }
      const a = atom(); return a || { t: 'row', items: [] };
    };
    const cmd = () => { // after "\"
      const m = /^[A-Za-z]+/.exec(src.slice(i));
      if (!m) { const ch = src[i++] || ''; if (ch === ',' || ch === ' ' || ch === ';') return { t: 'sp', w: ch === ';' ? 0.4 : 0.22 }; if (ch === '\\') return { t: 'nl' }; return { t: 'ch', c: SYM[ch] || ch }; }
      const name = m[0], at = i - 1; i += name.length;
      if (name === 'frac' || name === 'dfrac') { const n = group(), d = group(); return { t: 'frac', n, d }; }
      if (name === 'sqrt') {
        let idx = null; skipWs();
        if (src[i] === '[') { i++; idx = row(']'); if (src[i] === ']') i++; }
        return { t: 'sqrt', x: group(), idx };
      }
      if (name === 'vec' || name === 'overrightarrow') return { t: 'acc', k: 'vec', x: group() };
      if (name === 'bar' || name === 'overline') return { t: 'acc', k: 'bar', x: group() };
      if (name === 'hat') return { t: 'acc', k: 'hat', x: group() };
      if (name === 'dot') return { t: 'acc', k: 'dot', x: group() };
      if (name === 'underline') return { t: 'acc', k: 'under', x: group() };
      if (name === 'sys' || name === 'cases' || name === 'system') {
        skipWs(); const rows = [];
        if (src[i] === '{') { i++; let cur = row('};', true); rows.push(cur); while (src[i] === ';') { i++; rows.push(row('};', true)); } if (src[i] === '}') i++; }
        else errs.push({ at, msg: '\\' + name + ' – нужны строки в { ; }' });
        return { t: 'sys', rows: rows.map((r) => r) };
      }
      if (name === 'text' || name === 'mathrm' || name === 'textrm') { skipWs(); if (src[i] === '{') { i++; const st = i; while (i < src.length && src[i] !== '}') i++; const tx = src.slice(st, i); i++; return { t: 'row', items: [...tx].map((c) => (c === ' ' ? { t: 'sp', w: 0.35 } : { t: 'ch', c })) }; } }
      if (BIG[name]) return { t: 'big', k: BIG[name] };
      if (FUNCS.has(name)) return { t: 'fn', name };
      if (name === 'quad') return { t: 'sp', w: 1 };
      if (name === 'left' || name === 'right') return null; // \left( … \right) – the brackets size themselves anyway
      if (SYM[name]) return { t: 'ch', c: SYM[name] };
      errs.push({ at, msg: 'неизвестная команда \\' + name });
      return { t: 'row', items: [...name].map((c) => ({ t: 'ch', c })) };
    };
    const atom = () => {
      skipWs();
      const c = src[i];
      if (c === undefined) return null;
      if (c === '\\') { i++; return cmd(); }
      if (c === '{') { i++; const r = row('}'); if (src[i] === '}') i++; return r; }
      if (c === '(' || c === '[' || (c === '|' && false)) {
        const close = c === '(' ? ')' : ']'; i++;
        const r = row(close); if (src[i] === close) i++; else errs.push({ at: i, msg: 'нет закрывающей ' + close });
        return { t: 'par', o: c, c: close, x: r };
      }
      if (c === '√') { i++; return { t: 'sqrt', x: group(), idx: null }; }
      if (/[0-9]/.test(c)) { const m = /^[0-9]+(?:[.,][0-9]+)?/.exec(src.slice(i)); i += m[0].length; return { t: 'row', num: true, items: [...m[0]].map((q) => ({ t: 'ch', c: q })) }; }
      for (const [a, b] of PAIRS) if (src.startsWith(a, i)) { i += a.length; return { t: 'ch', c: b }; }
      i++;
      return { t: 'ch', c };
    };
    function row(stop, sysRow) {
      const items = [];
      while (i < src.length) {
        skipWs();
        const c = src[i];
        if (c === undefined || (stop && stop.includes(c))) break;
        if (c === '^' || c === '_') {
          i++;
          const arg = group();
          let base = items.pop() || { t: 'row', items: [] };
          if (base.t !== 'scr') base = { t: 'scr', base, sup: null, sub: null };
          if (c === '^') base.sup = arg; else base.sub = arg;
          items.push(base); continue;
        }
        if (c === '/' ) {
          i++;
          let num = items.pop() || { t: 'row', items: [] };
          if (num.t === 'par' && num.o === '(') num = num.x; // (a+b)/(c-d): the brackets are only grouping
          let den = atom() || { t: 'row', items: [] };
          if (den.t === 'par' && den.o === '(') den = den.x;
          // x^2/3 → scripts stay with the base on top
          while (src[i] === '^' || src[i] === '_') { const k = src[i++]; const a = group(); if (den.t !== 'scr') den = { t: 'scr', base: den, sup: null, sub: null }; if (k === '^') den.sup = a; else den.sub = a; }
          items.push({ t: 'frac', n: num, d: den }); continue;
        }
        if (c === ')' || c === ']' || c === '}') { errs.push({ at: i, msg: 'лишняя ' + c }); i++; continue; }
        const a = atom();
        if (a) items.push(a);
      }
      return { t: 'row', items };
    }
    const tree = row('');
    return { tree, errs };
  };

  /* ------------------------------------------------------------- tree → box */
  /** metric(ch) → advance in cap units or null (unknown glyph) */
  M.box = (tree, metric) => {
    const glyphBox = (c, s) => {
      const adv = metric(c);
      const w = (adv ?? 0.6) * s, op = OPS.has(c), pad = op ? 0.2 * s : 0.03 * s;
      const a = /[a-zа-яё]/.test(c) && !/[bdfhklбдё]/.test(c) ? 0.72 * s : c === '·' || c === '−' || c === '-' ? 0.6 * s : s;
      return { w: w + 2 * pad, a, d: DESC.test(c) ? 0.3 * s : 0.02 * s, draw: (x, y, out) => out.push({ g: c, x: x + pad, y, k: s }) };
    };
    const rowOf = (boxes) => {
      let w = 0, a = 0, d = 0;
      for (const b of boxes) { w += b.w; a = Math.max(a, b.a); d = Math.max(d, b.d); }
      return { w, a, d, draw: (x, y, out) => { let xx = x; for (const b of boxes) { b.draw(xx, y, out); xx += b.w; } } };
    };
    const line = (pts) => ({ l: pts });
    const B = (n, s) => {
      switch (n.t) {
        case 'ch': return glyphBox(n.c, s);
        case 'sp': return { w: n.w * s, a: 0, d: 0, draw: () => {} };
        case 'nl': return { w: 0, a: 0, d: 0, draw: () => {} };
        case 'fn': return rowOf([...n.name].map((c) => glyphBox(c, s)).concat([{ w: 0.15 * s, a: 0, d: 0, draw: () => {} }]));
        case 'row': {
          if (!n.items.length) return { w: 0.4 * s, a: 0.7 * s, d: 0, draw: () => {} };
          return rowOf(n.items.map((q) => B(q, s)));
        }
        case 'frac': {
          const ks = Math.max(0.5, s * 0.82), nb = B(n.n, ks), db = B(n.d, ks);
          const axis = 0.42 * s, gap = 0.16 * s, w = Math.max(nb.w, db.w) + 0.3 * s;
          return {
            w: w + 0.12 * s, a: axis + gap + nb.d + nb.a, d: Math.max(0, db.a + db.d + gap - axis),
            draw: (x, y, out) => {
              out.push(line([[x + 0.06 * s, y + axis], [x + 0.06 * s + w, y + axis]]));
              nb.draw(x + 0.06 * s + (w - nb.w) / 2, y + axis + gap + nb.d, out);
              db.draw(x + 0.06 * s + (w - db.w) / 2, y + axis - gap - db.a, out);
            },
          };
        }
        case 'sqrt': {
          const ib = B(n.x, s), xb = n.idx ? B(n.idx, s * 0.55) : null;
          const lead = xb ? Math.max(0, xb.w - 0.25 * s) : 0, top = ib.a + 0.2 * s, bot = Math.max(ib.d, 0.05 * s);
          const rw = 0.58 * s;
          return {
            w: lead + rw + ib.w + 0.12 * s, a: top + 0.06 * s + (xb ? 0 : 0), d: bot,
            draw: (x, y, out) => {
              const x0 = x + lead;
              out.push(line([[x0, y + 0.32 * top], [x0 + 0.14 * s, y + 0.42 * top], [x0 + 0.3 * s, y - bot], [x0 + rw - 0.06 * s, y + top], [x0 + rw + ib.w + 0.1 * s, y + top]]));
              if (xb) xb.draw(x0 + 0.2 * s - xb.w, y + 0.5 * top, out);
              ib.draw(x0 + rw, y, out);
            },
          };
        }
        case 'acc': {
          const ib = B(n.x, s), up = n.k === 'under' ? 0 : n.k === 'vec' ? 0.42 * s : n.k === 'hat' ? 0.38 * s : 0.26 * s;
          return {
            w: ib.w, a: ib.a + up, d: n.k === 'under' ? ib.d + 0.25 * s : ib.d,
            draw: (x, y, out) => {
              ib.draw(x, y, out);
              const ya = y + ib.a + 0.16 * s, x0 = x + 0.05 * s, x1 = x + ib.w - 0.02 * s;
              if (n.k === 'vec') { out.push(line([[x0, ya + 0.1 * s], [x1, ya + 0.1 * s]])); out.push(line([[x1 - 0.2 * s, ya + 0.22 * s], [x1, ya + 0.1 * s], [x1 - 0.2 * s, ya - 0.02 * s]])); }
              else if (n.k === 'bar') out.push(line([[x0, ya], [x1, ya]]));
              else if (n.k === 'hat') { const m = (x0 + x1) / 2; out.push(line([[m - 0.22 * s, ya], [m, ya + 0.2 * s], [m + 0.22 * s, ya]])); }
              else if (n.k === 'dot') { const m = (x0 + x1) / 2; out.push(line([[m, ya], [m, ya + 0.05 * s]])); }
              else if (n.k === 'under') out.push(line([[x0, y - ib.d - 0.15 * s], [x1, y - ib.d - 0.15 * s]]));
            },
          };
        }
        case 'scr': {
          const bigBase = n.base.t === 'big';
          const bb = B(n.base, s), ks = Math.max(0.45, s * 0.62);
          const sp = n.sup ? B(n.sup, ks) : null, sb = n.sub ? B(n.sub, ks) : null;
          if (bigBase && n.base.k !== 'int') { // limits above and below Σ / Π
            const w = Math.max(bb.w, sp ? sp.w : 0, sb ? sb.w : 0);
            return {
              w, a: bb.a + (sp ? sp.a + sp.d + 0.12 * s : 0), d: bb.d + (sb ? sb.a + sb.d + 0.12 * s : 0),
              draw: (x, y, out) => {
                bb.draw(x + (w - bb.w) / 2, y, out);
                if (sp) sp.draw(x + (w - sp.w) / 2, y + bb.a + 0.12 * s + sp.d, out);
                if (sb) sb.draw(x + (w - sb.w) / 2, y - bb.d - 0.12 * s - sb.a, out);
              },
            };
          }
          const upY = sp ? Math.max(0.5 * s, bb.a - 0.55 * sp.a) : 0, dnY = sb ? Math.max(0.22 * s, bb.d + (bigBase ? 0 : 0.02 * s)) : 0;
          const wS = Math.max(sp ? sp.w : 0, sb ? sb.w : 0);
          return {
            w: bb.w + wS + 0.04 * s, a: Math.max(bb.a, sp ? upY + sp.a : 0), d: Math.max(bb.d, sb ? dnY + sb.d : 0),
            draw: (x, y, out) => { bb.draw(x, y, out); if (sp) sp.draw(x + bb.w + 0.02 * s, y + upY, out); if (sb) sb.draw(x + bb.w + (bigBase ? -0.1 * s : 0.02 * s), y - dnY, out); },
          };
        }
        case 'big': {
          const h = 1.5 * s, w = n.k === 'int' ? 0.55 * s : 1.0 * s, y0 = -0.3 * s;
          return {
            w: w + 0.16 * s, a: y0 + h, d: -y0,
            draw: (x, y, out) => {
              const X = x + 0.08 * s, b = y + y0, t = y + y0 + h;
              if (n.k === 'sum') out.push(line([[X + w, t], [X, t], [X + 0.55 * w, (b + t) / 2], [X, b], [X + w, b]]));
              else if (n.k === 'prod') { out.push(line([[X, t], [X + w, t]])); out.push(line([[X + 0.15 * w, t], [X + 0.15 * w, b]])); out.push(line([[X + 0.85 * w, t], [X + 0.85 * w, b]])); }
              else out.push(line([[X + w, t - 0.05 * s], [X + 0.8 * w, t], [X + 0.6 * w, t - 0.12 * s], [X + 0.45 * w, (b + t) / 2], [X + 0.32 * w, b + 0.1 * s], [X + 0.15 * w, b], [X, b + 0.05 * s]]));
            },
          };
        }
        case 'par': {
          const ib = B(n.x, s), tall = ib.a > 1.12 * s || ib.d > 0.36 * s;
          if (!tall) return rowOf([glyphBox(n.o, s), ib, glyphBox(n.c, s)]);
          const t = ib.a + 0.08 * s, b = ib.d + 0.08 * s, pw = 0.32 * s;
          const bracket = (x, y, left, sq) => {
            const X0 = left ? x + pw : x, X1 = left ? x + 0.06 * s : x + pw - 0.06 * s, pts = [];
            if (sq) return [[X0, y + t], [X1, y + t], [X1, y - b], [X0, y - b]];
            for (let k = 0; k <= 10; k++) { const u = k / 10, yy = y + t - u * (t + b), bulge = Math.sin(u * Math.PI); pts.push([X0 + (X1 - X0) * bulge, yy]); }
            return pts;
          };
          return {
            w: ib.w + 2 * pw + 0.06 * s, a: t, d: b,
            draw: (x, y, out) => { out.push(line(bracket(x, y, true, n.o === '['))); ib.draw(x + pw + 0.03 * s, y, out); out.push(line(bracket(x + pw + 0.06 * s + ib.w, y, false, n.o === '['))); },
          };
        }
        case 'sys': {
          const rs = n.rows.map((r) => B(r, s)), gap = 0.32 * s;
          const H = rs.reduce((a, r) => a + r.a + r.d, 0) + gap * Math.max(0, rs.length - 1);
          const axis = 0.42 * s, top = axis + H / 2, bw = 0.42 * s;
          const w = bw + 0.12 * s + Math.max(0, ...rs.map((r) => r.w));
          return {
            w: w + 0.24 * s, a: top, d: Math.max(0, H / 2 - axis),
            draw: (x0, y, out) => {
              const x = x0 + 0.14 * s, T = y + top, Bt = y + top - H, mid = (T + Bt) / 2, X = x + bw, xm = X - 0.5 * bw, tip = X - bw, q = Math.min(0.14 * H, 0.5 * s);
              let pts = [[X, T], [xm, T - q * 0.6], [xm, mid + q * 0.6], [tip, mid], [xm, mid - q * 0.6], [xm, Bt + q * 0.6], [X, Bt]];
              for (let it = 0; it < 3; it++) { const nx = [pts[0]]; for (let k = 0; k + 1 < pts.length; k++) { const A = pts[k], C = pts[k + 1]; nx.push([0.75 * A[0] + 0.25 * C[0], 0.75 * A[1] + 0.25 * C[1]], [0.25 * A[0] + 0.75 * C[0], 0.25 * A[1] + 0.75 * C[1]]); } nx.push(pts[pts.length - 1]); pts = nx; }
              out.push(line(pts));
              let yy = T;
              for (const r of rs) { yy -= r.a; r.draw(X + 0.12 * s, yy, out); yy -= r.d + gap; }
            },
          };
        }
        default: return { w: 0, a: 0, d: 0, draw: () => {} };
      }
    };
    return B(tree, 1);
  };

  /** parse + box with a cache: metric(ch) → advance */
  M.layout = (src, metric) => { const p = M.parse(src); const b = M.box(p.tree, metric); const ops = []; b.draw(0, 0, ops); return { w: b.w, a: b.a, d: b.d, ops, errs: p.errs }; };
})();
