/* "📖 Листы": a 3D notebook view of a multi-page notes layer – which text goes onto which page and where.
   Open spread with pages bending into the spine, notebook texture (grid / lines / red margin), the text of every page;
   ◀ ▶ turn pages with an animated page flip, "▶ Писать" animates the writing in the real order (pen moving over the
   paper) and turns the page by itself when a spread is finished. Plain canvas 2D with a perspective camera. */
(function () {
  const GP = globalThis.GP, { $ } = GP.ui, A = GP.app, S = A.S, toast = A.toast, N = GP.notes, FN = GP.fonts;
  const D2R = Math.PI / 180, INK = '#1f3a93';
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  const stage = $('#stage'), hud = $('#hud');
  const cv = document.createElement('canvas');
  cv.id = 'cvBook'; cv.style.cssText = 'position:absolute;inset:0;display:none;cursor:grab;touch-action:none;z-index:3';
  stage.appendChild(cv);
  const ctx = cv.getContext('2d');
  const bar = document.createElement('div');
  bar.id = 'bookBar';
  bar.innerHTML = `<button data-b="prev" data-i="prev" title="Предыдущий разворот" aria-label="Предыдущий разворот"></button><span class="bk-lbl"></span><button data-b="next" data-i="next" title="Следующий разворот" aria-label="Следующий разворот"></button>
    <button data-b="play" class="pri" data-i="play">Писать</button><button data-b="restart" data-i="rotate" title="С первой страницы" aria-label="С первой страницы"></button>
    <select data-b="speed" title="Скорость анимации"><option value="1">×1</option><option value="5" selected>×5</option><option value="20">×20</option><option value="100">×100</option></select>
    <button data-b="close" data-i="close" title="Закрыть" aria-label="Закрыть"></button><div class="bk-info"></div>`;
  stage.appendChild(bar);
  const st = document.createElement('style');
  st.textContent = `#bookBar{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);display:none;width:min(660px,calc(100% - 20px));box-sizing:border-box;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;z-index:4;background:var(--panel);border:1px solid var(--line2);border-radius:12px;padding:6px 8px;max-width:calc(100% - 20px);box-shadow:var(--shadow)}
    #bookBar .bk-lbl{min-width:150px;text-align:center;font-weight:600;font-size:12.5px}#bookBar .bk-info{flex-basis:100%;text-align:center;color:var(--mut);font-size:11.5px}#bookBar select{width:auto;height:28px}`;
  document.head.appendChild(st);

  const B = { on: false, l: null, lay: null, spreads: [], cur: 0, cache: new Map(), flip: null, play: null, speed: 5, cam: { yaw: 0, pitch: 52 * D2R, d: 600, tx: 0, ty: 0, tz: 0 } };

  /* ---------------------------------------------------------------- data: pages → spreads */
  function build() {
    const l = GP.notesUI.selNotes() || S.layers.find((x) => x.kind === 'notes');
    B.l = l; B.cache.clear();
    if (!l) { B.lay = null; B.spreads = []; return; }
    const nt = l.notes, fnt = nt.font === FN.BUILTIN ? null : FN.get(nt.font);
    const cfg = { ...nt, page: 0, startLine: 0, font: fnt || nt.font === FN.BUILTIN ? nt.font : FN.BUILTIN };
    if (GP.sheetPrepare) GP.sheetPrepare({ ...l, notes: { ...nt } }, cfg);
    B.lay = N.layout(cfg);
    const n = B.lay.nPages, mode = l._sheetMissing ? 'none' : nt.sheet || 'none', sp = [];
    if (mode === 'spread') for (let i = 1; i <= n; i += 2) sp.push({ L: i, R: i + 1 <= n ? i + 1 : null });
    else if (mode === 'left') for (let i = 1; i <= n; i++) sp.push({ L: i, R: null });
    else for (let i = 1; i <= n; i++) sp.push({ L: null, R: i });
    B.spreads = sp; B.mode = mode;
    B.W = B.lay.PW; B.H = B.lay.PH;
    const tx = (side) => {
      const r = GP.sheets && GP.sheets.get(side);
      if (r && mode !== 'none') return r;
      return { kind: nt.snap ? 'grid' : 'grid', step: 5, gridY: nt.snap ? nt.gridY : 0, gridX: 0, margin: null };
    };
    B.tex = { left: tx('left'), right: tx('right') };
    B.cur = Math.max(0, Math.min(B.cur, sp.length - 1));
  }
  // page content in page-local mm (x from the page's left edge, y up); right pages: margins mirrored like on the plotter
  function pageStrokes(pg, side) {
    const key = pg + side; if (B.cache.has(key)) return B.cache.get(key);
    let out = [];
    if (pg && B.lay.pages[pg - 1]) {
      const nt = B.l.notes, mirror = side === 'right' && B.mode !== 'none' ? nt.mr - nt.ml : 0;
      out = B.lay.pages[pg - 1].paths.filter((p) => p.layer !== 'rule' || true).map((p) => {
        const pts = (p.closed ? p.pts.concat([p.pts[0]]) : p.pts).map((q) => [q[0] + mirror, q[1]]);
        let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        return { pts, len: Math.max(len, 0.3), color: p.layer === 'rule' ? '#7a8fa6' : INK };
      });
    }
    B.cache.set(key, out); return out;
  }

  /* ---------------------------------------------------------------- camera & projection */
  function camSetup() {
    const c = B.cam, cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const eye = [c.tx + c.d * cp * Math.sin(c.yaw), c.ty - c.d * cp * Math.cos(c.yaw), c.tz + c.d * sp];
    let f = [c.tx - eye[0], c.ty - eye[1], c.tz - eye[2]]; const fl = Math.hypot(...f); f = f.map((v) => v / fl);
    let r = [f[1], -f[0], 0]; const rl = Math.hypot(r[0], r[1]) || 1; r = [r[0] / rl, r[1] / rl, 0];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    B.eye = eye; B.fw = f; B.rt = r; B.up = u; B.f = B.Hs / 2 / Math.tan(20 * D2R);
  }
  const P = (x, y, z) => {
    const e = B.eye, vx = x - e[0], vy = y - e[1], vz = z - e[2], r = B.rt, u = B.up, f = B.fw;
    const zc = vx * f[0] + vy * f[1] + vz * f[2], k = B.f / Math.max(1, zc);
    return [B.Ws / 2 + (vx * r[0] + vy * r[1] + vz * r[2]) * k, B.Hs / 2 - (vx * u[0] + vy * u[1] + vz * u[2]) * k, k];
  };
  // camera distance so that the whole open notebook fits above the control bar
  function fit() {
    const W = B.W || 150, H = B.H || 200, c = B.cam, top = 16, bottom = B.Hs - (bar.offsetHeight || 90) - 24;
    c.tx = 0; c.ty = H * 0.5; c.tz = 0;
    const pts = [[-W - 8, -10, 0], [W + 8, -10, 0], [W + 8, H + 8, 0], [-W - 8, H + 8, 0]];
    for (c.d = 200; c.d < 5000; c.d *= 1.05) {
      camSetup(); const q = pts.map((p) => P(...p));
      const ys = q.map((p) => p[1]), xs = q.map((p) => p[0]);
      if (Math.min(...xs) > 16 && Math.max(...xs) < B.Ws - 16 && Math.max(...ys) - Math.min(...ys) < bottom - top) {
        c.ty -= ((Math.min(...ys) + Math.max(...ys)) / 2 - (top + bottom) / 2) * (c.d / B.f) * 0.9 / Math.max(0.3, Math.sin(c.pitch)); // centre in the free area
        break;
      }
    }
  }

  /* ---------------------------------------------------------------- page surfaces */
  const bendZ = (bx) => 0.6 + 5.5 * (1 - Math.exp(-Math.abs(bx) / 14)); // pages rise from the spine valley, then lie flat
  // mapping page-local (x,y) → world for a resting page on `side`
  const restMap = (side) => (x, y) => { const bx = side === 'left' ? x - B.W : x; return [bx, y, bendZ(bx)]; };
  // the turning page (a right page lifted around the spine by angle th); back = left-page coordinates on its back side
  const turnMap = (th, back) => (x, y) => {
    const xr = back ? B.W - x : x, lift = Math.sin(th) * 0.18 * xr * (xr / B.W);
    const bz = bendZ(Math.max(xr * Math.abs(Math.cos(th)), 0.001));
    return [xr * Math.cos(th) - Math.sin(th) * lift * 0.3, y, bz * Math.abs(Math.cos(th)) + xr * Math.sin(th) + lift];
  };
  function drawPage(map, side, pg, shade = 1, progress = Infinity) {
    const W = B.W, H = B.H, n = 28;
    // paper strips with light shading by slope
    for (let i = 0; i < n; i++) {
      const x0 = (W * i) / n, x1 = (W * (i + 1)) / n;
      const a = map(x0, 0), b = map(x1, 0), c = map(x1, H), d = map(x0, H);
      const sx = b[0] - a[0], sz = b[2] - a[2], sl = Math.hypot(sx, sz) || 1, nx = -sz / sl, nz = sx / sl;
      const lam = Math.max(0.55, Math.min(1, 0.75 + 0.35 * (nz * 0.8 - nx * 0.45 * (side === 'left' ? -1 : 1)))) * shade;
      const q = [a, b, c, d].map((p) => P(...p));
      ctx.beginPath(); q.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
      const col = `rgb(${Math.round(253 * lam)},${Math.round(252 * lam)},${Math.round(244 * lam)})`;
      ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 0.8; ctx.stroke();
    }
    const tex = B.tex[side] || B.tex.right, step = +tex.step || 5;
    const line = (pts, color, w) => { ctx.beginPath(); pts.forEach((p, k) => { const q = P(...map(p[0], p[1])); k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); };
    if (tex.kind === 'grid' || tex.kind === 'lines') {
      const gy = (((+tex.gridY || 0) % step) + step) % step, gx = (((+tex.gridX || 0) % step) + step) % step, xs = [];
      for (let x = 0; x <= W + 0.01; x += 6) xs.push(Math.min(x, W));
      ctx.globalAlpha = shade;
      for (let y = gy; y <= H; y += step) line(xs.map((x) => [x, y]), 'rgba(88,132,196,0.45)', 0.7);
      if (tex.kind === 'grid') for (let x = gx; x <= W; x += step) line([[x, 0], [x, H]], 'rgba(88,132,196,0.40)', 0.7);
      ctx.globalAlpha = 1;
    }
    if (tex.margin) { const mx = side === 'right' ? W - tex.margin : +tex.margin; line([[mx, 0], [mx, H]], 'rgba(214,64,64,0.8)', 1.2); }
    // ink, up to `progress` mm of pen travel on this page
    const strokes = pageStrokes(pg, side);
    let left = progress, tip = null;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const s of strokes) {
      if (left <= 0) break;
      const zoom = P(...map(s.pts[0][0], s.pts[0][1]))[2];
      ctx.strokeStyle = s.color; ctx.lineWidth = Math.max(0.7, 0.45 * zoom) * (shade < 1 ? 0.9 : 1);
      ctx.beginPath();
      let acc = 0;
      for (let i = 0; i < s.pts.length; i++) {
        let p = s.pts[i];
        if (i) {
          const q = s.pts[i - 1], dl = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (acc + dl > left) { const t = (left - acc) / (dl || 1); p = [q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t]; tip = p; const pp = P(...map(p[0], p[1])); ctx.lineTo(pp[0], pp[1]); acc = left + 1; break; }
          acc += dl;
        }
        const pp = P(...map(p[0], p[1])); i ? ctx.lineTo(pp[0], pp[1]) : ctx.moveTo(pp[0], pp[1]);
      }
      ctx.stroke();
      left -= s.len;
      if (left > 0) tip = s.pts[s.pts.length - 1];
    }
    // page number under the outer corner
    if (pg) { const lp = P(...map(side === 'right' ? W - 4 : 4, -6)); ctx.font = '600 12px "Golos Text", system-ui, sans-serif'; ctx.fillStyle = document.documentElement.dataset.theme === 'dark' ? 'rgba(230,234,240,0.9)' : 'rgba(27,34,50,0.75)'; ctx.textAlign = side === 'right' ? 'right' : 'left'; ctx.textBaseline = 'middle'; ctx.fillText('стр. ' + pg, lp[0], lp[1]); }
    return tip;
  }
  const pageLen = (pg, side) => pageStrokes(pg, side).reduce((a, s) => a + s.len, 0);

  /* ---------------------------------------------------------------- frame */
  function draw() {
    if (!B.on) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, B.Hs); const dk = document.documentElement.dataset.theme === 'dark'; g.addColorStop(0, dk ? '#3b3f47' : '#eef1f6'); g.addColorStop(1, dk ? '#202227' : '#c9d1dd');
    ctx.fillStyle = g; ctx.fillRect(0, 0, B.Ws, B.Hs);
    if (!B.lay || !B.spreads.length) { ctx.fillStyle = dk ? '#c9ced6' : '#4a5468'; ctx.font = '14px "Golos Text", system-ui'; ctx.textAlign = 'center'; ctx.fillText('Нет конспекта – создайте его на вкладке «Конспект»', B.Ws / 2, B.Hs / 2); return; }
    camSetup();
    const W = B.W, H = B.H;
    // cover + page block thickness
    const quad = (pts, fill, stroke) => { ctx.beginPath(); pts.map((p) => P(...p)).forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); } };
    quad([[-W - 30, -24, -2], [W + 30, -24, -2], [W + 30, H + 22, -2], [-W - 30, H + 22, -2]], 'rgba(0,0,0,0.22)');
    quad([[-W - 6, -6, -0.8], [W + 6, -6, -0.8], [W + 6, H + 6, -0.8], [-W - 6, H + 6, -0.8]], '#2c4473', '#1d2f52');
    for (const side of ['left', 'right']) { const m = restMap(side); for (let k = 3; k >= 1; k--) quad([m(0, 0), m(W, 0), m(W, H), m(0, H)].map((p) => [p[0], p[1] - k * 0.5, p[2] - k * 0.5]), k === 1 ? '#e8e5da' : '#d9d5c8'); }
    const sp = B.spreads[B.cur], F = B.flip, PL = B.play;
    let tip = null;
    const prog = (side) => (PL && PL.spread === B.cur ? (side === 'left' ? PL.done : PL.done - pageLen(sp.L, 'left')) : Infinity);
    if (F) {
      const t = ease(Math.min(1, (performance.now() - F.t0) / F.dur)), th = F.dir > 0 ? t * Math.PI : (1 - t) * Math.PI;
      const a = B.spreads[F.from], b = B.spreads[F.to];
      const baseL = F.dir > 0 ? a.L : b.L, baseR = F.dir > 0 ? b.R : a.R, front = F.dir > 0 ? a.R : b.R, backPg = F.dir > 0 ? b.L : a.L;
      const fresh = B.play && F.dir > 0 ? 0 : Infinity; // while writing, the next sheet is still empty
      drawPage(restMap('left'), 'left', baseL); drawPage(restMap('right'), 'right', baseR, 1, fresh);
      if (th < Math.PI / 2) drawPage(turnMap(th, false), 'right', front, 1 - 0.35 * Math.sin(th));
      else drawPage(turnMap(th, true), 'left', backPg, 1 - 0.35 * Math.sin(th), fresh);
      if (t >= 1) { B.cur = F.to; B.flip = null; label(); if (F.then) F.then(); }
    } else {
      const tl = drawPage(restMap('left'), 'left', sp.L, 1, prog('left'));
      const tr = drawPage(restMap('right'), 'right', sp.R, 1, prog('right'));
      if (PL && PL.spread === B.cur) tip = PL.done < pageLen(sp.L, 'left') ? (tl ? restMap('left')(...tl) : null) : tr ? restMap('right')(...tr) : null;
    }
    // the pen while writing
    if (tip) {
      const s0 = P(tip[0], tip[1], tip[2]), s1 = P(tip[0] + 14, tip[1] - 10, tip[2] + 70), sh = P(tip[0] + 8, tip[1] + 6, tip[2]);
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(sh[0], sh[1], 10 * sh[2], 3 * sh[2], 0, 0, 6.3); ctx.fill();
      ctx.lineCap = 'round'; ctx.strokeStyle = '#26324f'; ctx.lineWidth = Math.max(4, 6 * s0[2]); ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]); ctx.stroke();
      ctx.strokeStyle = '#e8ecf3'; ctx.lineWidth = Math.max(2.5, 4 * s0[2]); ctx.beginPath(); ctx.moveTo(s0[0] + (s1[0] - s0[0]) * 0.12, s0[1] + (s1[1] - s0[1]) * 0.12); ctx.lineTo(s1[0], s1[1]); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(s0[0], s0[1], 2.2, 0, 6.3); ctx.fill();
    }
    if (B.flip || (B.play && !B.play.paused)) schedule();
  }
  let last = 0;
  const schedule = () => { if (!B.raf) B.raf = requestAnimationFrame((t) => { B.raf = 0; tick(t); }); };
  function tick(now) {
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    const PL = B.play;
    if (PL && !PL.paused && !B.flip) {
      const sp = B.spreads[B.cur], total = pageLen(sp.L, 'left') + pageLen(sp.R, 'right');
      const v = ((+(S.cfg.gen.feedDraw) || 1500) / 60) * B.speed; // mm/s of the real pen × animation speed
      PL.done += v * dt;
      if (PL.done >= total) {
        PL.done = total;
        if (B.cur < B.spreads.length - 1) { PL.paused = true; setTimeout(() => { if (B.play !== PL) return; turn(1, () => { PL.spread = B.cur; PL.done = 0; PL.paused = false; last = 0; schedule(); }); }, 500); }
        else { B.play = null; setPlayBtn(); toast('Анимация закончена: все страницы написаны'); }
      }
      label();
    }
    draw();
  }

  /* ---------------------------------------------------------------- controls */
  function label() {
    const sp = B.spreads[B.cur]; if (!sp) { bar.querySelector('.bk-lbl').textContent = ''; return; }
    const pages = [sp.L, sp.R].filter(Boolean), n = B.lay ? B.lay.nPages : 0;
    bar.querySelector('.bk-lbl').textContent = `Лист ${B.cur + 1} из ${B.spreads.length} · стр. ${pages.join('–')} из ${n}`;
    const mode = B.mode, where = mode === 'spread' ? 'нечётные страницы – слева, чётные – справа' : mode === 'left' ? 'каждая страница – на левой странице тетради' : mode === 'right' ? 'каждая страница – на правой странице тетради' : 'свой лист';
    let info = `Конспект «${B.l.name}»: ${where}.`;
    if (B.play) info += ` Пишется… ${Math.round(B.play.done)} мм пути пера на этом листе.`;
    else if (B.cur < B.spreads.length - 1) info += ' После этого листа – пауза для смены / переворота листа.';
    bar.querySelector('.bk-info').textContent = info;
    bar.querySelector('[data-b="prev"]').disabled = B.cur <= 0 || !!B.flip;
    bar.querySelector('[data-b="next"]').disabled = B.cur >= B.spreads.length - 1 || !!B.flip;
  }
  function turn(dir, then) {
    const to = B.cur + dir; if (to < 0 || to >= B.spreads.length || B.flip) return;
    B.flip = { from: B.cur, to, dir, t0: performance.now(), dur: 900 / Math.max(1, Math.min(3, B.speed / 5)), then };
    label(); schedule();
  }
  const setPlayBtn = () => { const b = bar.querySelector('[data-b="play"]'); const pl = B.play && !B.play.paused; b.textContent = pl ? 'Пауза' : 'Писать'; b.dataset.i = pl ? 'pause' : 'play'; };
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-b]'); if (!b || b.tagName === 'SELECT') return;
    const k = b.dataset.b;
    if (k === 'close') return open(false);
    if (k === 'prev') { B.play = null; setPlayBtn(); return turn(-1); }
    if (k === 'next') { B.play = null; setPlayBtn(); return turn(1); }
    if (k === 'restart') { B.play = null; B.cur = 0; setPlayBtn(); label(); return draw(); }
    if (k === 'play') {
      if (B.play) { B.play.paused = !B.play.paused; last = 0; setPlayBtn(); if (!B.play.paused) schedule(); return; }
      B.play = { spread: B.cur, done: 0, paused: false }; last = 0; setPlayBtn(); schedule();
    }
  });
  bar.querySelector('[data-b="speed"]').onchange = (e) => { B.speed = +e.target.value; };

  // orbit / pan / zoom
  let drag = null;
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; drag = { x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey, yaw: B.cam.yaw, pitch: B.cam.pitch, tx: B.cam.tx, ty: B.cam.ty }; });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y, c = B.cam;
    if (drag.pan) { const k = c.d / (B.f || 800); c.tx = drag.tx - dx * k * Math.cos(c.yaw); c.ty = drag.ty + dy * k / Math.max(0.3, Math.sin(c.pitch)); }
    else { c.yaw = drag.yaw - dx * 0.006; c.pitch = Math.max(12 * D2R, Math.min(89 * D2R, drag.pitch + dy * 0.006)); }
    draw();
  });
  const end = () => { drag = null; cv.style.cursor = 'grab'; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); B.cam.d = Math.max(120, Math.min(4000, B.cam.d * Math.exp(e.deltaY * 0.0015))); draw(); }, { passive: false });
  cv.addEventListener('dblclick', () => { B.cam.yaw = 0; B.cam.pitch = 52 * D2R; fit(); draw(); });
  document.addEventListener('keydown', (e) => { if (!B.on || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; if (e.key === 'PageDown') { turn(1); e.preventDefault(); } if (e.key === 'PageUp') { turn(-1); e.preventDefault(); } });

  function resize() {
    const dpr = window.devicePixelRatio || 1, w = stage.clientWidth, h = stage.clientHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px';
    B.Ws = w; B.Hs = h;
  }
  new ResizeObserver(() => { if (B.on) { resize(); draw(); } }).observe(stage);

  function open(on = true) {
    B.on = on; B.play = null; B.flip = null;
    cv.style.display = on ? '' : 'none'; bar.style.display = on ? 'flex' : 'none';
    hb.classList.toggle('pri', on);
    [...hud.children].forEach((c) => { if (c !== hb) c.style.visibility = on ? 'hidden' : ''; });
    if (on) {
      resize(); build(); const l = B.l;
      if (l && +l.notes.page) B.cur = B.spreads.findIndex((s) => s.L === +l.notes.page || s.R === +l.notes.page);
      if (B.cur < 0) B.cur = 0;
      fit(); setPlayBtn(); label(); draw();
    }
  }
  GP.book3d = { open, get on() { return B.on; } };
  document.addEventListener('themechange', () => { if (B.on) schedule(); });

  /* entry points: HUD (when there is a notes layer) and the page navigation of the notes tab */
  const hb = document.createElement('button');
  hb.id = 'hBook'; hb.dataset.i = 'book'; hb.textContent = 'Тетрадь'; hb.title = 'Объёмный вид тетради: какие страницы и где будут написаны, анимация письма и перелистывания';
  hb.onclick = () => open(!B.on);
  hud.appendChild(hb);
  const nAll = $('#nAll');
  if (nAll) { const b = document.createElement('button'); b.className = 'sm'; b.dataset.i = 'book'; b.textContent = '3D'; b.title = 'Показать страницы в объёмной тетради'; b.onclick = () => open(true); nAll.insertAdjacentElement('afterend', b); }
  const showBtn = () => { hb.style.display = S.layers.some((x) => x.kind === 'notes') ? '' : 'none'; };
  const prev = GP.onProgramChanged;
  GP.onProgramChanged = () => { if (prev) prev(); showBtn(); if (B.on && !B.play && !B.flip) { build(); label(); draw(); } };
  showBtn();
})();
