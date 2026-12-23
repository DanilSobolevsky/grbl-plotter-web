/* 3D model of the pen plotter (Golden Drywriting Neo‑2.0 style, black): a solid black bed with a printed cm grid on
   four screw feet, two low side rails (Y), one moving beam (X), a carriage with a servo pen lift and a vertical pen
   clamp; plus the job path and the ink the pen has actually drawn. Plain canvas-2D with a perspective camera.
   Orbit: drag · pan: right-drag / Shift-drag · zoom: wheel · reset: double click. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const D2R = Math.PI / 180;

  class View3D {
    constructor(preview, stage, hud) {
      this.pv = preview;
      this.on = false;
      this.cam = { yaw: -32 * D2R, pitch: 36 * D2R, d: 560, tx: 150, ty: 105, tz: 0 };
      this.trail = []; this.trailN = 0; // arrays of [x,y] while the pen is down
      this.drawing = false;
      const cv = (this.cv = document.createElement('canvas'));
      cv.id = 'cv3'; cv.style.cssText = 'position:absolute;inset:0;display:none;cursor:grab;touch-action:none';
      stage.insertBefore(cv, hud);
      this.ctx = cv.getContext('2d');
      this.layer = document.createElement('canvas'); // cached static layer (bed, grid, rulers, job path)
      this.lctx = this.layer.getContext('2d');
      this.dirtyStatic = true; this._raf = 0;
      new ResizeObserver(() => { this.resize(); this.draw(); }).observe(stage);
      this._bind();
      this._buttons(hud);
      // follow the 2D preview: every change of tool / program / progress / field redraws the 3D view too
      const pdraw = preview.draw.bind(preview);
      preview.draw = () => { pdraw(); if (this.on) this.draw(); };
      const pset = preview.setTool.bind(preview);
      preview.setTool = (x, y, z, est, down) => { this._trailAdd(x, y, down); pset(x, y, z, est, down); };
      for (const m of ['setParsed', 'setWork', 'setPaper', 'setSheets', 'setViewPages', 'setPenMarks']) { const f = preview[m].bind(preview); preview[m] = (...a) => { this.dirtyStatic = true; return f(...a); }; }
      this.resize();
    }

    /* ---------------------------------------------------------------- UI */
    _buttons(hud) {
      const mk = (id, text, title, ic) => { const b = document.createElement('button'); b.id = id; b.textContent = text; if (ic) b.dataset.i = ic; b.title = title; hud.appendChild(b); return b; };
      this.bTog = mk('h3d', '3D', 'Объёмная модель плоттера (Golden Drywriting Neo‑2.0): каретка и перо двигаются вместе с реальными', 'cube');
      this.extra = [
        mk('h3dTop', 'Сверху', 'Вид сверху'), mk('h3dFront', 'Спереди', 'Вид спереди'), mk('h3dIso', 'Объём', 'Вид под углом'),
        mk('h3dRot', '90°', 'Повернуть вид на 90° (чтобы стол был ориентирован как у вас на столе)', 'rotate'), mk('h3dClr', 'Очистить след', 'Стереть нарисованный пером след'),
      ];
      this.bTog.onclick = () => this.toggle();
      document.getElementById('h3dTop').onclick = () => this.setView(0, 89.5);
      document.getElementById('h3dFront').onclick = () => this.setView(0, 14);
      document.getElementById('h3dIso').onclick = () => this.setView(-32, 36);
      document.getElementById('h3dRot').onclick = () => { this.cam.yaw += Math.PI / 2; this.dirtyStatic = true; this.draw(); };
      document.getElementById('h3dClr').onclick = () => { this.trail = []; this.trailN = 0; this.draw(); };
      this.extra.forEach((b) => (b.style.display = 'none'));
    }
    toggle(on = !this.on) {
      this.on = on;
      this.cv.style.display = on ? '' : 'none';
      this.bTog.classList.toggle('pri', on);
      this.extra.forEach((b) => (b.style.display = on ? '' : 'none'));
      ['hFit', 'hWork', 'hField'].forEach((id) => { const b = document.getElementById(id); if (b) b.style.display = on ? 'none' : ''; });
      const cp = document.getElementById('cursorPos'); if (cp) cp.style.display = on ? 'none' : '';
      if (on) { this.resize(); this.dirtyStatic = true; this.draw(); }
      try { localStorage.setItem('grbl-plotter-view3d', on ? '1' : '0'); } catch (e) {}
    }
    setView(yawDeg, pitchDeg) { const w = this.pv.work; this.cam.yaw = yawDeg * D2R; this.cam.pitch = pitchDeg * D2R; this.cam.tx = w.x0 + w.w / 2; this.cam.ty = w.y0 + w.h / 2; this.cam.tz = 0; this.cam.d = this._fitDist(); this.dirtyStatic = true; this.draw(); }
    _fitDist() { const w = this.pv.work; return Math.hypot(w.w + 80, w.h + 80) * 1.0 + 90; }
    _bind() {
      const cv = this.cv; let drag = null;
      cv.addEventListener('contextmenu', (e) => e.preventDefault());
      cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey || e.button === 1, yaw: this.cam.yaw, pitch: this.cam.pitch, tx: this.cam.tx, ty: this.cam.ty }; });
      cv.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y, c = this.cam;
        if (drag.pan) {
          const k = c.d / (this.f || 800), cy = Math.cos(drag.yaw), sy = Math.sin(drag.yaw);
          c.tx = drag.tx - (dx * cy + dy * sy * Math.sin(drag.pitch)) * k; c.ty = drag.ty + (dx * sy - dy * cy * Math.sin(drag.pitch)) * k;
        } else { c.yaw = drag.yaw - dx * 0.008; c.pitch = Math.max(6 * D2R, Math.min(89.5 * D2R, drag.pitch + dy * 0.008)); }
        this.dirtyStatic = true; this.draw();
      });
      const end = () => { drag = null; cv.style.cursor = 'grab'; };
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
      cv.addEventListener('wheel', (e) => { e.preventDefault(); this.cam.d = Math.max(120, Math.min(3000, this.cam.d * Math.exp(e.deltaY * 0.0015))); this.dirtyStatic = true; this.draw(); }, { passive: false });
      cv.addEventListener('dblclick', () => this.setView(-32, 36));
    }
    resize() {
      const p = this.cv.parentElement, dpr = window.devicePixelRatio || 1;
      const w = Math.max(50, p.clientWidth), h = Math.max(50, p.clientHeight);
      for (const c of [this.cv, this.layer]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
      this.W = w; this.H = h; this.dpr = dpr; this.dirtyStatic = true;
      if (!this._fitted) { this._fitted = true; this.cam.d = this._fitDist(); }
    }

    /* ---------------------------------------------------------------- trail of the real pen */
    _trailAdd(x, y, down) {
      if (x === null || x === undefined) { this.drawing = false; return; }
      if (down !== true) { this.drawing = false; return; }
      let cur = this.drawing ? this.trail[this.trail.length - 1] : null;
      if (!cur) { cur = []; this.trail.push(cur); this.drawing = true; }
      const l = cur[cur.length - 1];
      if (!l || Math.hypot(l[0] - x, l[1] - y) > 0.05) { cur.push([x, y]); this.trailN++; }
      while (this.trailN > 30000 && this.trail.length) { this.trailN -= this.trail.shift().length; }
      if (this.on) this.dirtyStatic = true;
    }

    /* ---------------------------------------------------------------- camera */
    _camSetup() {
      const c = this.cam, cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
      // yaw 0 = looking from the front (−Y) towards +Y
      const eye = [c.tx + c.d * cp * Math.sin(c.yaw), c.ty - c.d * cp * Math.cos(c.yaw), c.tz + c.d * sp];
      let f = [c.tx - eye[0], c.ty - eye[1], c.tz - eye[2]]; const fl = Math.hypot(...f); f = f.map((v) => v / fl);
      let r = [f[1] * 1 - f[2] * 0, f[2] * 0 - f[0] * 1, 0]; // f × (0,0,1)
      const rl = Math.hypot(r[0], r[1]) || 1; r = [r[0] / rl, r[1] / rl, 0];
      const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      this.eye = eye; this.fw = f; this.rt = r; this.up = u;
      this.f = (this.H / 2) / Math.tan(21 * D2R);
    }
    P(x, y, z) {
      const e = this.eye, vx = x - e[0], vy = y - e[1], vz = z - e[2], r = this.rt, u = this.up, f = this.fw;
      const zc = vx * f[0] + vy * f[1] + vz * f[2];
      const k = this.f / Math.max(1, zc);
      return [this.W / 2 + (vx * r[0] + vy * r[1] + vz * r[2]) * k, this.H / 2 - (vx * u[0] + vy * u[1] + vz * u[2]) * k, zc, k];
    }

    /* ---------------------------------------------------------------- drawing primitives */
    _poly(ctx, pts, fill, stroke, lw = 1) {
      ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    }
    _box(ctx, x0, y0, z0, x1, y1, z1, rgb) {
      const V = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
      const faces = [[[0, 1, 2, 3], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[3, 0, 4, 7], [-1, 0, 0]]];
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, e = this.eye, L = [-0.35, -0.55, 0.75], Ll = Math.hypot(...L);
      const pr = V.map((v) => this.P(v[0], v[1], v[2]));
      if (pr.some((p) => p[2] < 5)) return;
      for (const [idx, n0] of faces) {
        const fc = [cx + n0[0] * (x1 - x0) / 2, cy + n0[1] * (y1 - y0) / 2, cz + n0[2] * (z1 - z0) / 2];
        const front = n0[0] * (e[0] - fc[0]) + n0[1] * (e[1] - fc[1]) + n0[2] * (e[2] - fc[2]) > 0;
        const n = front ? n0 : [-n0[0], -n0[1], -n0[2]]; // обратная сторона: рисуем с перевёрнутой нормалью
        const off = front ? 0 : 0.06;                    // и чуть наружу – чтобы не мерцать в одной плоскости со смежными деталями
        const sh = 0.5 + 0.5 * Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / Ll);
        this._poly(ctx, idx.map((i) => this.P(V[i][0] + n[0] * off, V[i][1] + n[1] * off, V[i][2] + n[2] * off)), `rgb(${(rgb[0] * sh) | 0},${(rgb[1] * sh) | 0},${(rgb[2] * sh) | 0})`, 'rgba(0,0,0,0.35)', 1);
      }
    }
    /* ---------- face-based solids: collected into this._faces, rendered sorted by depth ---------- */
    _tipHeight(tp) {
      const S = GP.app && GP.app.S, g = S && S.cfg.gen;
      if (g && g.mode === 'z' && Math.abs(g.zUp - g.zDown) > 0.05) {
        const dir = g.zUp > g.zDown ? 1 : -1, lift = Math.abs(g.zUp - g.zDown);
        const h = (((tp.z || 0) - g.zDown) * dir) * Math.max(1, 6 / lift); // exaggerate tiny lifts so they are visible
        return Math.max(0, Math.min(40, h));
      }
      return tp.down === true ? 0 : 6;
    }
    _boxF(x0, y0, z0, x1, y1, z1, rgb, o = {}) {
      if (o.seg && o.n > 1) {
        const n = o.n, a0 = o.seg === 'x' ? x0 : y0, a1 = o.seg === 'x' ? x1 : y1;
        for (let i = 0; i < n; i++) { const s0 = a0 + ((a1 - a0) * i) / n, s1 = a0 + ((a1 - a0) * (i + 1)) / n; if (o.seg === 'x') this._boxF(s0, y0, z0, s1, y1, z1, rgb, { slot: o.slot, segAxis: 'x', soft: true, strips: o.strips }); else this._boxF(x0, s0, z0, x1, s1, z1, rgb, { slot: o.slot, segAxis: 'y', soft: true, strips: o.strips }); }
        return;
      }
      const V = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
      const faces = [[[0, 3, 2, 1], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[3, 0, 4, 7], [-1, 0, 0]]];
      for (const [idx, n] of faces) {
        const f = { p: idx.map((k) => V[k]), n, rgb, soft: !!o.soft };
        if (o.strips) f.strips = o.strips.filter((st) => st.n[0] === n[0] && st.n[1] === n[1] && st.n[2] === n[2]);
        if (o.slot && o.segAxis && ((o.segAxis === 'y' && n[1] === 0) || (o.segAxis === 'x' && n[0] === 0))) f.slot = o.segAxis;
        this._faces.push(f);
      }
    }
    _cylF(axis, a, b, r, t0, t1, n, rgb) {
      const pt = (ang, t) => { const u = a + r * Math.cos(ang), v = b + r * Math.sin(ang); return axis === 'z' ? [u, v, t] : axis === 'y' ? [u, t, v] : [t, u, v]; };
      const nrm = (ang) => { const u = Math.cos(ang), v = Math.sin(ang); return axis === 'z' ? [u, v, 0] : axis === 'y' ? [u, 0, v] : [0, u, v]; };
      const cap0 = [], cap1 = [];
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * 6.2832, a1 = ((i + 1) / n) * 6.2832, am = (a0 + a1) / 2;
        this._faces.push({ p: [pt(a0, t0), pt(a1, t0), pt(a1, t1), pt(a0, t1)], n: nrm(am), rgb, soft: true });
        cap0.push(pt(a0, t0)); cap1.push(pt(a0, t1));
      }
      const ax = axis === 'z' ? [0, 0, 1] : axis === 'y' ? [0, 1, 0] : [1, 0, 0];
      this._faces.push({ p: cap1, n: ax, rgb }, { p: cap0.reverse(), n: ax.map((v) => -v), rgb });
    }
    _coneF(cx, cy, z0, z1, r0, r1, n, rgb) { // along z: radius r1 at z0 (tip side), r0 at z1
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * 6.2832, a1 = ((i + 1) / n) * 6.2832, am = (a0 + a1) / 2, k = (r0 - r1) / (z1 - z0);
        const len = Math.hypot(1, k);
        this._faces.push({ p: [[cx + r1 * Math.cos(a0), cy + r1 * Math.sin(a0), z0], [cx + r1 * Math.cos(a1), cy + r1 * Math.sin(a1), z0], [cx + r0 * Math.cos(a1), cy + r0 * Math.sin(a1), z1], [cx + r0 * Math.cos(a0), cy + r0 * Math.sin(a0), z1]], n: [Math.cos(am) / len, Math.sin(am) / len, -k / len], rgb, soft: true });
      }
    }
    /** NEMA17-like stepper: silver caps, black body, shaft along `axis` ('x' → shaft points −x, 'y' → shaft points −y) */
    _motor(x0, y0, z0, axis, MOT, CAP) {
      const s = 42, L = 40, c = 6;
      if (axis === 'y') {
        this._boxF(x0, y0, z0, x0 + s, y0 + c, z0 + s, CAP); this._boxF(x0, y0 + c, z0, x0 + s, y0 + L - c, z0 + s, MOT); this._boxF(x0, y0 + L - c, z0, x0 + s, y0 + L, z0 + s, CAP);
      } else {
        this._boxF(x0, y0, z0, x0 + c, y0 + s, z0 + s, CAP); this._boxF(x0 + c, y0, z0, x0 + L - c, y0 + s, z0 + s, MOT); this._boxF(x0 + L - c, y0, z0, x0 + L, y0 + s, z0 + s, CAP);
      }
    }
    _renderFaces(ctx, F) {
      const e = this.eye, fw = this.fw, L = [-0.42, -0.5, 0.76], Ll = Math.hypot(...L);
      const items = [];
      for (const f0 of F) {
        let cx = 0, cy = 0, cz = 0; for (const q of f0.p) { cx += q[0]; cy += q[1]; cz += q[2]; } const m = f0.p.length; cx /= m; cy /= m; cz /= m;
        // грани двусторонние: обратную рисуем с перевёрнутой нормалью (иное освещение) и микросдвигом против z‑fighting
        const front = f0.n[0] * (e[0] - cx) + f0.n[1] * (e[1] - cy) + f0.n[2] * (e[2] - cz) > 0;
        const f = { ...f0, n: front ? f0.n : [-f0.n[0], -f0.n[1], -f0.n[2]], back: !front };
        const off = front ? 0 : 0.06;
        const pr = f.p.map((q) => this.P(q[0] + f.n[0] * off, q[1] + f.n[1] * off, q[2] + f.n[2] * off)); if (pr.some((q) => q[2] < 5)) continue;
        items.push({ f, pr, d: (cx - e[0]) * fw[0] + (cy - e[1]) * fw[1] + (cz - e[2]) * fw[2] });
      }
      items.sort((a, b) => b.d - a.d);
      for (const { f, pr } of items) {
        const nl = (f.n[0] * L[0] + f.n[1] * L[1] + f.n[2] * L[2]) / Ll;
        // half-vector specular for metal look
        const h = [L[0] / Ll - fw[0], L[1] / Ll - fw[1], L[2] / Ll - fw[2]], hl = Math.hypot(...h) || 1;
        const spec = Math.pow(Math.max(0, (f.n[0] * h[0] + f.n[1] * h[1] + f.n[2] * h[2]) / hl), 24) * 0.35;
        // Both sides retain the material colour; the back gets extra ambient light instead of turning black.
        const k = (f.back ? 0.60 : 0.42) + (f.back ? 0.40 : 0.58) * Math.max(0, nl);
        const c = f.rgb.map((v) => Math.min(255, Math.round(v * k + 255 * spec)));
        this._poly(ctx, pr, `rgb(${c[0]},${c[1]},${c[2]})`, f.soft ? `rgb(${c[0]},${c[1]},${c[2]})` : 'rgba(0,0,0,0.38)', f.soft ? 1.1 : 0.8);
        if (f.strips && f.strips.length) for (const st of f.strips) { // belt etc. painted on the face
          const lo = [0, 1, 2].map((a) => Math.min(...f.p.map((q) => q[a]))), hi = [0, 1, 2].map((a) => Math.max(...f.p.map((q) => q[a])));
          const A = st.axis, a0 = Math.max(lo[A], st.from), a1 = Math.min(hi[A], st.to); if (a1 <= a0) continue;
          lo[A] = a0; hi[A] = a1;
          const fixed = [0, 1, 2].find((a) => f.n[a] !== 0), [u, v] = [0, 1, 2].filter((a) => a !== fixed);
          const corner = (cu, cv) => { const q = [0, 0, 0]; q[fixed] = f.n[fixed] > 0 ? hi[fixed] : lo[fixed]; q[u] = cu; q[v] = cv; return this.P(q[0], q[1], q[2]); };
          const c2 = st.rgb.map((x) => Math.round(x * (0.6 + 0.4 * Math.max(0, nl))));
          this._poly(ctx, [corner(lo[u], lo[v]), corner(hi[u], lo[v]), corner(hi[u], hi[v]), corner(lo[u], hi[v])], `rgb(${c2[0]},${c2[1]},${c2[2]})`, `rgb(${c2[0]},${c2[1]},${c2[2]})`, 0.8);
        }
        if (f.slot) { // T-slot groove along the profile: through the middle of the face, along the profile axis
          const ax = f.slot === 'x' ? 0 : 1, mids = [];
          for (let q = 0; q < 4; q++) { const A = f.p[q], B = f.p[(q + 1) % 4]; if (Math.abs(A[ax] - B[ax]) < 1e-6) mids.push(this.P((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2)); }
          if (mids.length === 2) { ctx.strokeStyle = 'rgba(30,34,40,0.55)'; ctx.lineWidth = Math.max(1, 2.2 * mids[0][3]); ctx.beginPath(); ctx.moveTo(mids[0][0], mids[0][1]); ctx.lineTo(mids[1][0], mids[1][1]); ctx.stroke(); }
        }
      }
    }

    _line3(ctx, pts, color, lw) {
      ctx.beginPath(); let started = false;
      for (const p of pts) { const q = this.P(p[0], p[1], p[2] || 0); if (q[2] < 5) { started = false; continue; } if (started) ctx.lineTo(q[0], q[1]); else { ctx.moveTo(q[0], q[1]); started = true; } }
      ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
    }
    /** текст, лежащий в плоскости z (печать в текстуре стола): проецируется вместе со столом, полосами для перспективы */
    _textFlat(ctx, s, x, y, z, color, size = 3.2, rotDeg = 0, align = 'center') {
      if (!s) return;
      if (!this._txtc) { this._txtc = new Map(); this._mctx = document.createElement('canvas').getContext('2d'); }
      // size is millimetres on the bed, while the texture itself stays high-resolution on HiDPI screens.
      const texScale = Math.max(6, Math.ceil((this.dpr || 1) * 6));
      const key = s + '|' + color + '|' + size + '|' + texScale;
      let t = this._txtc.get(key);
      if (!t) {
        const c = document.createElement('canvas'), font = `700 ${Math.round(size * texScale)}px "Segoe UI",system-ui,sans-serif`;
        this._mctx.font = font;
        const pad = Math.ceil(size * texScale * 0.12);
        c.width = Math.max(2, Math.ceil(this._mctx.measureText(s).width) + pad * 2);
        c.height = Math.ceil(size * 1.35 * texScale);
        const g = c.getContext('2d');
        g.font = font; g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillText(s, pad, c.height / 2);
        this._txtc.set(key, c); t = c;
      }
      const w = t.width / texScale, h = t.height / texScale, a = rotDeg * D2R, ca = Math.cos(a), sa = Math.sin(a);
      const u0 = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
      const loc = (u, v) => [x + u * ca - v * sa, y + u * sa + v * ca]; // u – вдоль базовой линии, v – «вверх» цифры
      const strips = Math.max(1, Math.min(24, Math.ceil(t.width / 8)));
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      for (let i = 0; i < strips; i++) {
        const p0 = (t.width * i) / strips, p1 = (t.width * (i + 1)) / strips;
        const A = this.P(...loc(u0 + p0 / texScale, h), z), B = this.P(...loc(u0 + p1 / texScale, h), z);
        const C = this.P(...loc(u0 + p1 / texScale, 0), z), D = this.P(...loc(u0 + p0 / texScale, 0), z);
        if (A[2] < 5 || B[2] < 5 || C[2] < 5 || D[2] < 5) continue;
        this._triTex(ctx, t, [p0, 0], [p1, 0], [p1, t.height], A, B, C);
        this._triTex(ctx, t, [p0, 0], [p1, t.height], [p0, t.height], A, C, D);
      }
    }
    /** аффинно переносит треугольник текстуры src → треугольник экрана dst (с клипом) */
    _triTex(ctx, img, s0, s1, s2, d0, d1, d2) {
      const [x0, y0] = s0, [x1, y1] = s1, [x2, y2] = s2, [X0, Y0] = d0, [X1, Y1] = d1, [X2, Y2] = d2;
      const den = x0 * (y1 - y2) + x1 * (y2 - y0) + x2 * (y0 - y1);
      if (!den) return;
      const a = (X0 * (y1 - y2) + X1 * (y2 - y0) + X2 * (y0 - y1)) / den;
      const c = (X0 * (x2 - x1) + X1 * (x0 - x2) + X2 * (x1 - x0)) / den;
      const e = (X0 * (x1 * y2 - x2 * y1) + X1 * (x2 * y0 - x0 * y2) + X2 * (x0 * y1 - x1 * y0)) / den;
      const b = (Y0 * (y1 - y2) + Y1 * (y2 - y0) + Y2 * (y0 - y1)) / den;
      const d = (Y0 * (x2 - x1) + Y1 * (x0 - x2) + Y2 * (x1 - x0)) / den;
      const f = (Y0 * (x1 * y2 - x2 * y1) + Y1 * (x2 * y0 - x0 * y2) + Y2 * (x0 * y1 - x1 * y0)) / den;
      ctx.save(); ctx.beginPath(); ctx.moveTo(X0, Y0); ctx.lineTo(X1, Y1); ctx.lineTo(X2, Y2); ctx.closePath(); ctx.clip();
      ctx.transform(a, b, c, d, e, f); ctx.drawImage(img, 0, 0); ctx.restore();
    }
    _text(ctx, s, x, y, z, color, size = 11, align = 'center') {
      const q = this.P(x, y, z); if (q[2] < 5) return;
      ctx.font = `${size}px system-ui, sans-serif`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, q[0], q[1]);
    }

    /* ---------------------------------------------------------------- scene */
    draw() { if (this._raf || !this.on) return; this._raf = requestAnimationFrame(() => { this._raf = 0; this._draw(); }); }
    _drawStatic() {
      const ctx = this.lctx, dpr = this.dpr, W = this.pv.work, pv = this.pv;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = ctx.createLinearGradient(0, 0, 0, this.H); const dk = document.documentElement.dataset.theme === 'dark'; g.addColorStop(0, dk ? '#3a404b' : '#eef1f6'); g.addColorStop(1, dk ? '#23262c' : '#cdd4df');
      ctx.fillStyle = g; ctx.fillRect(0, 0, this.W, this.H);
      const fx0 = W.x0, fy0 = W.y0, fx1 = W.x0 + W.w, fy1 = W.y0 + W.h;
      // Ground shadow and screw feet sit UNDER the bed. Painting them before the bed gives correct occlusion:
      // the threaded stems enter the base instead of looking like loose discs lying on top of it.
      this._poly(ctx, [this.P(fx0 - 72, fy0 - 60, -23.3), this.P(fx1 + 54, fy0 - 60, -23.3), this.P(fx1 + 54, fy1 + 92, -23.3), this.P(fx0 - 72, fy1 + 92, -23.3)], 'rgba(0,0,0,0.28)');
      this._faces = [];
      for (const [nx, ny] of [[fx0 - 54, fy0 - 42], [fx1 + 36, fy0 - 42], [fx0 - 54, fy1 + 74], [fx1 + 36, fy1 + 74]]) {
        this._cylF('z', nx, ny, -23, -21, 5.5, 20, [22, 23, 26]);    // compact rubber sole
        this._coneF(nx, ny, -21, -19, 2.8, 5.5, 20, [30, 31, 35]);  // short tapered support
        this._cylF('z', nx, ny, -19, -12, 2.8, 16, [172, 177, 185]); // stem still enters the bed
        for (const tz of [-17.5, -15.5]) this._cylF('z', nx, ny, tz, tz + 0.55, 3.1, 16, [112, 117, 126]);
        this._cylF('z', nx, ny, -15, -12, 4, 16, [65, 68, 75]);      // fixed mounting socket
      }
      this._renderFaces(ctx, this._faces); this._faces = [];
      this._box(ctx, fx0 - 64, fy0 - 52, -14, fx1 + 46, fy1 + 84, 0, [29, 30, 34]);
      // печатная сетка чёрного стола (сантиметры, видны по краям листа)
      for (let x = Math.ceil((fx0 - 64) / 10) * 10; x <= fx1 + 46 + 1e-6; x += 10) this._line3(ctx, [[x, fy0 - 52, 0.25], [x, fy1 + 84, 0.25]], x % 50 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.055)', 1);
      for (let y = Math.ceil((fy0 - 52) / 10) * 10; y <= fy1 + 84 + 1e-6; y += 10) this._line3(ctx, [[fx0 - 64, y, 0.25], [fx1 + 46, y, 0.25]], y % 50 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.055)', 1);
      // paper (the field)
      const top = [this.P(fx0, fy0, 0.2), this.P(fx1, fy0, 0.2), this.P(fx1, fy1, 0.2), this.P(fx0, fy1, 0.2)];
      this._poly(ctx, top, '#f7f7f4', '#9aa0aa', 1);
      // centimetre grid
      ctx.lineWidth = 1;
      for (let x = 0; x <= W.w + 1e-6; x += 10) this._line3(ctx, [[fx0 + x, fy0, 0.3], [fx0 + x, fy1, 0.3]], x % 50 === 0 ? 'rgba(120,130,150,0.55)' : 'rgba(150,160,175,0.28)', 1);
      for (let y = 0; y <= W.h + 1e-6; y += 10) this._line3(ctx, [[fx0, fy0 + y, 0.3], [fx1, fy0 + y, 0.3]], y % 50 === 0 ? 'rgba(120,130,150,0.55)' : 'rgba(150,160,175,0.28)', 1);
      // notes sheet
      { // measured notebook pages with their printed grid / lines and the red margin line; free notes paper
        const loc = (o, ang, x, y) => { const a = (ang * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a); return [o[0] + c * x - sn * y, o[1] + sn * x + c * y]; };
        for (const sh of pv.sheets || []) {
          const r = sh.rec, q = (x, y, z) => { const m = loc(r.p1, r.ang, x, y); return [m[0], m[1], z]; };
          this._poly(ctx, [[0, 0], [r.w, 0], [r.w, r.h], [0, r.h]].map(([x, y]) => this.P(...q(x, y, 0.35))), sh.active ? '#fdfcf5' : '#eceae2', sh.active ? '#f59f00' : '#a8a293', sh.active ? 1.6 : 1);
          const step = +r.step || 5, gy = (((+r.gridY || 0) % step) + step) % step, gx = (((+r.gridX || 0) % step) + step) % step, col = 'rgba(88,132,196,0.40)';
          if (r.kind === 'grid' || r.kind === 'lines') {
            for (let y = gy; y <= r.h; y += step) this._line3(ctx, [q(0, y, 0.45), q(r.w, y, 0.45)], col, 1);
            if (r.kind === 'grid') for (let x = gx; x <= r.w; x += step) this._line3(ctx, [q(x, 0, 0.45), q(x, r.h, 0.45)], col, 1);
          }
          if (r.margin != null && r.margin > 0) { const mx = sh.side === 'right' ? r.w - r.margin : +r.margin; this._line3(ctx, [q(mx, 0, 0.5), q(mx, r.h, 0.5)], 'rgba(214,64,64,0.85)', 1.5); }
          const t = q(2, r.h + 6, 0.5); this._text(ctx, sh.label || '', t[0], t[1], t[2], sh.active ? '#ffb347' : '#aab2bf', 11, 'left');
        }
        for (const P of pv.paper || []) if (!P.onSheet) this._poly(ctx, [[0, 0], [P.w, 0], [P.w, P.h], [0, P.h]].map(([x, y]) => { const m = loc(P.o, P.ang || 0, x, y); return this.P(m[0], m[1], 0.4); }), 'rgba(255,238,190,0.75)', '#d98a00', 1.2);
      }
      // safe margin
      if (W.margin > 0) { const m = W.margin; this._line3(ctx, [[fx0 + m, fy0 + m, 0.5], [fx1 - m, fy0 + m, 0.5], [fx1 - m, fy1 - m, 0.5], [fx0 + m, fy1 - m, 0.5], [fx0 + m, fy0 + m, 0.5]], 'rgba(230,60,60,0.7)', 1); }
      // rulers 1…N cm – crisp high-resolution digits, correctly sized in millimetres on the bed
      const rulerLabels = (count, at, color, rot) => {
        const pts = []; for (let n = 1; n <= count; n++) pts.push([n, this.P(...at(n))]);
        const gap = Math.hypot(pts[0] && pts[1] ? pts[1][1][0] - pts[0][1][0] : 99, pts[0] && pts[1] ? pts[1][1][1] - pts[0][1][1] : 0);
        const every = [1, 2, 5, 10].find((k) => k * gap >= 12) || 10;
        for (const [n] of pts) if (n % every === 0 || n === 1) { const p = at(n); this._textFlat(ctx, String(n), p[0], p[1], 0.55, color, 3.2, rot); }
      };
      rulerLabels(Math.floor(W.w / 10 + 1e-6), (n) => [fx0 + n * 10, fy0 - 8, 0.55], 'rgba(255,210,122,0.96)', 0);
      rulerLabels(Math.floor(W.h / 10 + 1e-6), (n) => [fx0 - 8, fy0 + n * 10, 0.55], 'rgba(159,224,255,0.96)', -90);
      const unitCm = GP.i18n ? GP.i18n.translate('см') : 'см';
      this._textFlat(ctx, 'X ' + unitCm, fx1 + 16, fy0 - 8, 0.55, 'rgba(255,210,122,0.96)', 3.2, 0, 'left');
      this._textFlat(ctx, 'Y ' + unitCm, fx0 - 8, fy1 + 16, 0.55, 'rgba(159,224,255,0.96)', 3.2, -90, 'left');
      // origin
      this._line3(ctx, [[0, 0, 0.6], [25, 0, 0.6]], '#e33', 2.5); this._line3(ctx, [[0, 0, 0.6], [0, 25, 0.6]], '#3b3', 2.5); this._line3(ctx, [[0, 0, 0.6], [0, 0, 25]], '#38f', 2.5);
      this._text(ctx, 'X', 32, 0, 0.6, '#e66', 11); this._text(ctx, 'Y', 0, 32, 0.6, '#5c5', 11); this._text(ctx, 'Z', 0, 0, 32, '#7af', 11);
      const p = pv.parsed;
      // pen up / down: travels at their real height (arcs over the paper), points where the pen goes down / up
      // рисуем ПЕРЕД штрихами конспекта, чтобы точки не закрывали почерк
      if (pv.penMarks && p && p.n) {
        const h = (zz) => this._tipHeight({ z: zz, down: false }) + 0.8, pm = pv.pm;
        ctx.setLineDash([4, 3]);
        const step = p.n > 60000 ? Math.ceil(p.n / 60000) : 1;
        ctx.beginPath();
        for (let i = 0; i < p.n; i += step) {
          if ((p.flag[i] & 2) || pv.hiddenSeg(i)) continue;
          const a = this.P(p.xy[i * 4], p.xy[i * 4 + 1], h(p.z[i * 2])), b = this.P(p.xy[i * 4 + 2], p.xy[i * 4 + 3], h(p.z[i * 2 + 1]));
          ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        }
        ctx.strokeStyle = 'rgba(234,106,16,0.45)'; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
        if (pm && pm.downs.length / 2 < 20000) {
          ctx.fillStyle = 'rgba(31,157,85,0.85)'; ctx.beginPath();
          for (let k = 0; k < pm.downs.length; k += 2) { const q = this.P(pm.downs[k], pm.downs[k + 1], 0.9); ctx.moveTo(q[0] + 1.6, q[1]); ctx.arc(q[0], q[1], 1.6, 0, 6.2832); }
          ctx.fill();
          ctx.strokeStyle = 'rgba(214,51,108,0.85)'; ctx.lineWidth = 1.1; ctx.beginPath();
          for (let k = 0; k < pm.ups.length; k += 2) { const q = this.P(pm.ups[k], pm.ups[k + 1], 0.9); ctx.moveTo(q[0] + 2.0, q[1]); ctx.arc(q[0], q[1], 2.0, 0, 6.2832); }
          ctx.stroke();
        }
      }
      // Job path: never subsample pen-down segments — skipping them tears letters into isolated dots.
      if (p && p.n) {
        if (pv.showRapid && !pv.penMarks) {
          const rapidStep = p.n > 80000 ? Math.ceil(p.n / 80000) : 1;
          ctx.beginPath();
          for (let i = 0; i < p.n; i += rapidStep) { if ((p.flag[i] & 2) || pv.hiddenSeg(i)) continue; const a = this.P(p.xy[i * 4], p.xy[i * 4 + 1], 0.7), b = this.P(p.xy[i * 4 + 2], p.xy[i * 4 + 3], 0.7); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
          ctx.strokeStyle = 'rgba(70,120,255,0.35)'; ctx.lineWidth = 1; ctx.stroke();
        }
        const by = new Map();
        for (let i = 0; i < p.n; i++) { if (!(p.flag[i] & 2) || pv.hiddenSeg(i)) continue; let a = by.get(p.col[i]); if (!a) by.set(p.col[i], (a = [])); a.push(i); }
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const [c, list] of by) {
          ctx.beginPath();
          for (const i of list) { const a = this.P(p.xy[i * 4], p.xy[i * 4 + 1], 0.8), b = this.P(p.xy[i * 4 + 2] + (p.xy[i * 4] === p.xy[i * 4 + 2] && p.xy[i * 4 + 1] === p.xy[i * 4 + 3] ? 0.01 : 0), p.xy[i * 4 + 3], 0.8); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
          ctx.strokeStyle = this.pv.progK > 0 ? 'rgba(120,120,130,0.55)' : (p.colors[c] || '#142b70'); ctx.lineWidth = 1.35; ctx.stroke();
        }
      }
      // rails (fixed part of the machine)
      this.rails = true;
    }
    _draw() {
      this._camSetup();
      const ctx = this.ctx, dpr = this.dpr, W = this.pv.work, pv = this.pv, p = pv.parsed;
      if (this.dirtyStatic || this._progK !== pv.progK) {
        this._camSetup(); this._drawStatic(); this.dirtyStatic = false; this._progK = pv.progK;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.layer, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const fx0 = W.x0, fy0 = W.y0, fx1 = W.x0 + W.w, fy1 = W.y0 + W.h;
      // executed part of the job (bright) – every pen-down segment is kept so letters remain whole
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (p && pv.progK > 0) {
        const K = Math.min(pv.progK, p.n), by = new Map();
        for (let i = 0; i < K; i++) { if (!(p.flag[i] & 2) || pv.hiddenSeg(i)) continue; let a = by.get(p.col[i]); if (!a) by.set(p.col[i], (a = [])); a.push(i); }
        for (const [c, list] of by) {
          ctx.beginPath();
          for (const i of list) { const a = this.P(p.xy[i * 4], p.xy[i * 4 + 1], 1), b = this.P(p.xy[i * 4 + 2] + 0.01, p.xy[i * 4 + 3], 1); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
          ctx.strokeStyle = p.colors[c] || '#142b70'; ctx.lineWidth = 2.2; ctx.stroke();
        }
      }
      // ink actually drawn by the pen
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const seg of this.trail) if (seg.length > 1) this._line3(ctx, seg.map((q) => [q[0], q[1], 1.2]), '#1d4ed8', 2);
      // pen position (tip height above the paper from the pen settings: «низ» = touching, «верх» = lifted)
      const T = pv.tool, hasTool = !!T, tp = T || { x: 0, y: 0, z: 3, est: false, down: null };
      const outside = hasTool && (tp.x < fx0 - 1 || tp.x > fx1 + 1 || tp.y < fy0 - 1 || tp.y > fy1 + 1);
      const px = Math.max(fx0 - 18, Math.min(fx1 + 10, tp.x)), py = Math.max(fy0 - 20, Math.min(fy1 + 16, tp.y));
      const tipZ = this._tipHeight(tp);
      // soft shadow of the gantry and the pen on the paper
      const rl = fx0 - 46, rr = fx1 + 14, ya = fy0 - 40, yb = fy1 + 30, by = py + 20; // rails x, rails y-range, beam centre y
      const shade = (x0, y0, x1, y1, a) => this._poly(ctx, [this.P(x0, y0, 0.8), this.P(x1, y0, 0.8), this.P(x1, y1, 0.8), this.P(x0, y1, 0.8)], `rgba(10,12,16,${a})`);
      shade(rl, by - 22, rr + 20, by + 20, 0.06); shade(rl + 6, by - 14, rr + 14, by + 12, 0.07); shade(px - 26, py - 6, px + 26, py + 16, 0.06);
      const sh = this.P(px, py, 0.9);
      ctx.beginPath(); ctx.ellipse(sh[0], sh[1], 8 * sh[3], 8 * sh[3] * Math.abs(Math.sin(this.cam.pitch)) + 1, 0, 0, 6.2832);
      ctx.strokeStyle = '#e8590c'; ctx.lineWidth = 1.5; ctx.stroke();
      this._line3(ctx, [[px, py, 0.9], [px, fy0, 0.9]], 'rgba(232,89,12,0.30)', 1);
      this._line3(ctx, [[px, py, 0.9], [fx0, py, 0.9]], 'rgba(232,89,12,0.30)', 1);
      // ---- the machine (Golden Drywriting Neo‑2.0, black), as faces sorted far → near
      const F = []; this._faces = F;
      const ALB = [36, 37, 42], BLK = [26, 27, 31], MOT = [30, 31, 35], CAP = [172, 177, 185], BELT = [18, 18, 20], RUB = [22, 23, 26];
      // низкие боковые направляющие Y: чёрный профиль с пазом и ремнём сверху
      for (const rx of [rl, rr]) this._boxF(rx, ya, 0, rx + 16, yb, 14, ALB, { seg: 'y', n: 8, slot: true, strips: [{ n: [0, 0, 1], axis: 0, from: rx + 2, to: rx + 6, rgb: BELT }] });
      // моторы Y в задних концах направляющих + шкивы, натяжные ролики спереди
      for (const rx of [rl, rr]) {
        const cx = rx + 8;
        this._motor(cx - 21, yb + 6, 6, 'y', MOT, CAP);
        this._cylF('y', cx, 22, 4, yb - 4, yb + 6, 10, CAP);
        this._cylF('y', cx, 22, 4.5, ya + 2, ya + 10, 10, CAP);
      }
      // балка X: чёрный профиль на салазках над направляющими, мотор X справа, ремень по передней грани
      const plate = (rx, outer) => {
        const x0 = outer ? rx - 5 : rx + 16, x1 = outer ? rx : rx + 21;
        this._boxF(x0, by - 30, -1, x1, by + 20, 30, BLK);
        for (const wy of [by - 16, by + 8]) this._cylF('x', wy, 7, 5.5, outer ? x0 - 3 : x1, outer ? x0 : x1 + 3, 12, RUB);
      };
      plate(rl, true); plate(rr, false);
      this._boxF(rl - 5, by - 10, 26, rr + 21, by + 10, 62, ALB, { seg: 'x', n: 8, slot: true, strips: [{ n: [0, -1, 0], axis: 2, from: 30, to: 35, rgb: BELT }] });
      this._motor(rr + 21, by - 26, 34, 'x', MOT, CAP);
      // каретка: чёрная пластина перед балкой, колёса, сервоподъём пера, зажим ручки
      const cy0 = by - 15, cy1 = by - 10.4;
      this._boxF(px - 26, cy0, 22, px + 26, cy1, 66, BLK);
      for (const wx of [px - 17, px + 17]) this._cylF('y', wx, 60, 5, cy1, by - 10.2, 12, RUB);
      this._boxF(px - 13, cy0 - 14, 54, px + 13, cy0, 78, MOT);        // сервопривод подъёма Z
      const holder = py - 1; // pen axis is at (px, py)
      for (const hz of [tipZ + 18, tipZ + 42]) { this._boxF(px - 4, holder + 4, hz - 3, px + 4, cy0, hz + 3, BLK); this._cylF('z', px, py, 6.2, hz - 3.5, hz + 3.5, 14, BLK); }
      // pen: body, grip, cone, tip; cap on top
      const penCol = hasTool ? (tp.est ? [242, 169, 0] : [236, 240, 245]) : [200, 204, 212];
      this._cylF('z', px, py, 4.6, tipZ + 9, tipZ + 70, 14, penCol);
      this._cylF('z', px, py, 5.0, tipZ + 9, tipZ + 26, 14, [44, 92, 205]);
      this._cylF('z', px, py, 5.2, tipZ + 70, tipZ + 86, 14, [44, 92, 205]);
      this._coneF(px, py, tipZ + 1.2, tipZ + 9, 4.6, 1.2, 12, [60, 64, 72]);
      this._cylF('z', px, py, 0.8, tipZ, tipZ + 1.4, 8, [15, 15, 18]);
      this._renderFaces(ctx, F);
      // readout (canvas text is translated explicitly: DOM observers cannot see it)
      const tr = (s) => GP.i18n ? GP.i18n.translate(s) : s;
      const txt = hasTool ? `${tp.est ? '≈ ' : ''}X ${tp.x.toFixed(1)}  Y ${tp.y.toFixed(1)}  Z ${(tp.z || 0).toFixed(1)} ${tr('мм')}  (${(tp.x / 10).toFixed(1)} × ${(tp.y / 10).toFixed(1)} ${tr('см')})` + (tp.down === true ? ' · ' + tr('перо опущено') : tp.down === false ? ' · ' + tr('перо поднято') : '') : tr('Нет подключения – ручка показана в нуле');
      ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      if (outside) { const w = tr('Ручка за пределами поля (по данным станка) – проверьте нули X/Y: «Ноль XY» или «Домой $H»'); const ww = ctx.measureText(w).width + 14; ctx.fillStyle = 'rgba(160,30,30,0.92)'; ctx.fillRect(10, this.H - 58, Math.min(ww, this.W - 20), 22); ctx.fillStyle = '#fff'; ctx.fillText(w, 17, this.H - 47); }
      const tw = ctx.measureText(txt).width + 14;
      const dk2 = document.documentElement.dataset.theme === 'dark'; ctx.fillStyle = dk2 ? 'rgba(25,29,37,0.9)' : 'rgba(255,255,255,0.92)'; ctx.fillRect(10, this.H - 30, tw, 22);
      ctx.fillStyle = dk2 ? '#e4e8f0' : '#1b2232'; ctx.fillText(txt, 17, this.H - 19);
      { const h = tr('ЛКМ – вращать · ПКМ/Shift – сдвиг · колесо – масштаб · 2× щелчок – сброс'); if (tw + ctx.measureText(h).width + 40 < this.W) { ctx.fillStyle = dk2 ? 'rgba(200,205,215,0.7)' : 'rgba(40,50,70,0.6)'; ctx.textAlign = 'right'; ctx.fillText(h, this.W - 10, this.H - 19); } }
    }
  }
  GP.View3D = View3D;

  /* auto-install once the 2D preview and its HUD exist */
  function install() {
    if (GP.view3d || !GP.preview) return;
    const hud = document.getElementById('hud'), stage = document.getElementById('stage');
    if (!hud || !stage) return;
    GP.view3d = new View3D(GP.preview, stage, hud);
    document.addEventListener('themechange', () => { GP.view3d.dirtyStatic = true; GP.view3d.draw(); });
    // Canvas labels are not DOM nodes: repaint them immediately when the interface language changes.
    document.addEventListener('gp:language', () => GP.view3d.draw());
    try { if (localStorage.getItem('grbl-plotter-view3d') === '1') GP.view3d.toggle(true); } catch (e) {}
  }
  if (typeof document !== 'undefined') { if (GP.preview) install(); else document.addEventListener('DOMContentLoaded', () => setTimeout(install, 0)); }
  GP._install3d = install;
})();
