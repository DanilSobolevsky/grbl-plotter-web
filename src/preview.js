/* Canvas preview: pan / zoom, grid, work area, G-code segments, streaming progress, tool marker. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});

  class Preview {
    constructor(canvas, o = {}) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.view = { s: 4, ox: 40, oy: 0 }; // px per mm, screen offset of world origin
      this.work = { w: 300, h: 200, x0: 0, y0: 0, margin: 0 }; this.paper = null;
      this.parsed = null;
      this.paths = null; this.rapid = null;
      this.progK = 0; this.progPath = null;
      this.tool = null;
      this.onCursor = o.onCursor || (() => {});
      this.onClick = o.onClick || null;
      this.showRapid = true; this.dim = false;
      this.bboxHighlight = null;
      this._raf = 0;
      this._bind();
      this.resize();
      this.fit();
    }
    _bind() {
      const cv = this.cv;
      new ResizeObserver(() => { this.resize(); this.draw(); }).observe(cv.parentElement);
      cv.addEventListener('wheel', (e) => {
        e.preventDefault();
        const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
        const k = Math.exp(-e.deltaY * 0.0015), v = this.view;
        const ns = Math.max(0.05, Math.min(400, v.s * k));
        const wx = (mx - v.ox) / v.s, wy = (v.oy - my) / v.s;
        v.s = ns; v.ox = mx - wx * ns; v.oy = my + wy * ns;
        this.draw();
      }, { passive: false });
      let drag = null;
      const snapW = (e) => { const r = cv.getBoundingClientRect(), v = this.view, st = e.shiftKey ? 10 : 1; return [Math.round(((e.clientX - r.left - v.ox) / v.s) / st) * st, Math.round(((v.oy - (e.clientY - r.top)) / v.s) / st) * st]; };
      cv.addEventListener('pointerdown', (e) => {
        cv.setPointerCapture(e.pointerId);
        if (this.sel) { this.sel.a = this.sel.b = snapW(e); this.draw(); return; }
        { const h = this.handleAt(e); if (h) { this.hdrag = { h }; this.draw(); return; } }
        if (this.nearTool(e) && this.onToolDrop) { this.tdrag = { at: this.snapTool(e) }; cv.style.cursor = 'grabbing'; this.draw(); return; }
        drag = { x: e.clientX, y: e.clientY, ox: this.view.ox, oy: this.view.oy, moved: false, alt: e.altKey || e.ctrlKey };
      });
      cv.addEventListener('pointermove', (e) => {
        const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
        const v = this.view;
        this.onCursor((mx - v.ox) / v.s, (v.oy - my) / v.s);
        if (this.sel) { if (this.sel.a) { this.sel.b = snapW(e); this.draw(); } return; }
        if (this.tdrag) { this.tdrag.at = this.snapTool(e); this.draw(); return; }
        if (this.hdrag) { const w = [(mx - v.ox) / v.s, (v.oy - my) / v.s]; this.hdrag.at = [mx, my]; this.hdrag.h.drag(w[0], w[1], e); this.draw(); return; }
        if (!drag && this.handles) { const h = this.handleAt(e); const c = h ? (h.dir === 'move' ? 'move' : h.cursor || 'pointer') : ''; if (c !== this._hCur) { this._hCur = c; cv.style.cursor = c; } if (h) return; }
        if (!drag && this.onToolDrop) { const n = this.nearTool(e); if (n !== this._hoverTool) { this._hoverTool = n; cv.style.cursor = n ? 'grab' : ''; } }
        if (drag) {
          const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
          if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
          v.ox = drag.ox + dx; v.oy = drag.oy + dy;
          this.draw();
        }
      });
      cv.addEventListener('pointerup', (e) => {
        if (this.hdrag) { const h = this.hdrag.h; this.hdrag = null; if (h.end) h.end(); this.draw(); return; }
        if (this.tdrag) {
          const at = this.snapTool(e), moved = this.tool && Math.hypot(at[0] - this.tool.x, at[1] - this.tool.y) > 0.05;
          this.tdrag = null; cv.style.cursor = 'grab'; this.draw();
          if (moved) this.onToolDrop(at[0], at[1]);
          return;
        }
        if (this.sel && this.sel.a) {
          this.sel.b = snapW(e);
          const { a, b, cb } = this.sel; this.sel = null; cv.style.cursor = ''; this.draw();
          cb({ x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]) });
          return;
        }
        if (drag && !drag.moved && this.onClick) {
          const r = cv.getBoundingClientRect(), v = this.view;
          this.onClick((e.clientX - r.left - v.ox) / v.s, (v.oy - (e.clientY - r.top)) / v.s, e);
        }
        drag = null;
      });
      cv.addEventListener('dblclick', () => this.fit());
    }
    resize() {
      const p = this.cv.parentElement, dpr = window.devicePixelRatio || 1;
      const w = Math.max(50, p.clientWidth), h = Math.max(50, p.clientHeight);
      this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
      this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
      this.W = w; this.H = h; this.dpr = dpr;
    }
    /** fit work area (+ job bbox) into view */
    fit(bbox) {
      const W = this.work, b = bbox || { x0: W.x0, y0: W.y0, x1: W.x0 + W.w, y1: W.y0 + W.h };
      const x0 = Math.min(0, W.x0, b.x0), y0 = Math.min(0, W.y0, b.y0), x1 = Math.max(W.x0 + W.w, b.x1), y1 = Math.max(W.y0 + W.h, b.y1);
      const pad = 36, w = x1 - x0 || 1, h = y1 - y0 || 1;
      const s = Math.max(0.05, Math.min((this.W - 2 * pad) / w, (this.H - 2 * pad) / h));
      this.view = { s, ox: pad - x0 * s + (this.W - 2 * pad - w * s) / 2, oy: this.H - pad + y0 * s - (this.H - 2 * pad - h * s) / 2 };
      this.draw();
    }
    /** drag handles drawn over the preview: [{x, y (mm), dir:'ew'|'ns'|'move', ang (deg, of the paper), glyph, label(), drag(wx, wy, e), end()}] */
    setHandles(list) { this.handles = list && list.length ? list : null; if (!this.hdrag) this.draw(); else this.hdrag.h = (list || []).find((h) => h.id === this.hdrag.h.id) || this.hdrag.h; }
    handleAt(e) {
      if (!this.handles) return null;
      const r = this.cv.getBoundingClientRect(), v = this.view, mx = e.clientX - r.left, my = e.clientY - r.top;
      let best = null, bd = 12;
      for (const h of this.handles) { const d = Math.hypot(mx - (v.ox + h.x * v.s), my - (v.oy - h.y * v.s)); if (d < bd) { bd = d; best = h; } }
      return best;
    }
    _drawHandles(ctx, v, dpr) {
      ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const h of this.handles) {
        const x = v.ox + h.x * v.s, y = v.oy - h.y * v.s, act = this.hdrag && this.hdrag.h.id === h.id;
        ctx.fillStyle = act ? '#f59f00' : '#ffffff'; ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(x, y, 9, 0, 6.2832); ctx.fill(); ctx.stroke();
        ctx.save(); ctx.translate(x, y); ctx.rotate((-(h.ang || 0) * Math.PI) / 180);
        ctx.strokeStyle = ctx.fillStyle = act ? '#fff' : '#b45309'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
        const arrow = (rot) => { ctx.save(); ctx.rotate(rot); ctx.beginPath(); ctx.moveTo(-5.5, 0); ctx.lineTo(5.5, 0); ctx.moveTo(5.5, 0); ctx.lineTo(2.6, -2.8); ctx.moveTo(5.5, 0); ctx.lineTo(2.6, 2.8); ctx.moveTo(-5.5, 0); ctx.lineTo(-2.6, -2.8); ctx.moveTo(-5.5, 0); ctx.lineTo(-2.6, 2.8); ctx.stroke(); ctx.restore(); };
        if (h.glyph) { ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(h.glyph, 0, 0.5); }
        else if (h.dir === 'ew') arrow(0); else if (h.dir === 'ns') arrow(Math.PI / 2); else { arrow(0); arrow(Math.PI / 2); }
        ctx.restore();
        if (act && h.label) { // value while dragging
          const t = h.label(); ctx.font = '12px system-ui, sans-serif'; const tw = ctx.measureText(t).width + 12;
          const bx = Math.min(this.W - tw - 4, x + 14), by = Math.max(14, y - 22);
          ctx.fillStyle = 'rgba(20,22,28,0.9)'; ctx.fillRect(bx, by - 11, tw, 22); ctx.fillStyle = '#ffd9a8'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, bx + 6, by);
        }
      }
      ctx.restore();
    }
    /** is the pointer over the pen marker (screen distance ≤ 16 px)? */
    nearTool(e) {
      if (!this.tool) return false;
      const r = this.cv.getBoundingClientRect(), v = this.view;
      return Math.hypot(e.clientX - r.left - (v.ox + this.tool.x * v.s), e.clientY - r.top - (v.oy - this.tool.y * v.s)) <= 16;
    }
    /** pointer → mm, 0.5 mm steps (Shift = 5 mm, Alt = 0.1 mm) */
    snapTool(e) {
      const r = this.cv.getBoundingClientRect(), v = this.view, st = e.shiftKey ? 5 : e.altKey ? 0.1 : 0.5;
      const q = (n) => +(Math.round(n / st) * st).toFixed(2);
      return [q((e.clientX - r.left - v.ox) / v.s), q((v.oy - (e.clientY - r.top)) / v.s)];
    }
    /** interactive rectangle selection in the 2D view; cb({x0,y0,x1,y1}) in mm (1 mm steps, Shift = 10 mm) */
    beginSelect(cb) { this.sel = { cb, a: null, b: null }; this.cv.style.cursor = 'crosshair'; this.draw(); }
    cancelSelect() { if (this.sel) { this.sel = null; this.cv.style.cursor = ''; this.draw(); } }
    /** notes writing frames: [{o:[x,y] sheet corner, ang°, w, h, ml, mr, mt, mb, baselines, showRows, onSheet}] */
    setPaper(p) { this.paper = p ? [].concat(p) : null; this.draw(); }
    /** measured notebook pages: [{rec:{p1,ang,w,h,kind,step,gridY,gridX,margin}, side, label, active}] */
    setSheets(list) { this.sheets = list && list.length ? list : null; this.draw(); }
    _local(ctx, v, dpr, o, ang) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.translate(v.ox + o[0] * v.s, v.oy - o[1] * v.s); ctx.rotate((-ang * Math.PI) / 180); ctx.scale(v.s, -v.s); }
    _grain(ctx) {
      if (this._grainPat) return this._grainPat;
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), d = g.createImageData(128, 128);
      let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < d.data.length; i += 4) { const v = 120 + rnd() * 60; d.data[i] = v; d.data[i + 1] = v - 4; d.data[i + 2] = v - 14; d.data[i + 3] = rnd() < 0.5 ? rnd() * 18 : 0; }
      g.putImageData(d, 0, 0);
      g.strokeStyle = 'rgba(150,140,120,0.10)'; g.lineWidth = 0.6; // a few paper fibres
      for (let i = 0; i < 26; i++) { const x = rnd() * 128, y = rnd() * 128, a = rnd() * 6.28, l = 3 + rnd() * 9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      return (this._grainPat = ctx.createPattern(c, 'repeat'));
    }
    /** a notebook page as it really looks: paper, grain, printed grid / lines, red margin line, shadow at the spine */
    _drawSheet(ctx, v, dpr, S) {
      const r = S.rec, w = r.w, h = r.h, px = 1 / v.s, left = S.side !== 'right';
      ctx.save();
      this._local(ctx, v, dpr, r.p1, r.ang);
      ctx.shadowColor = 'rgba(20,25,35,0.32)'; ctx.shadowBlur = 12; ctx.shadowOffsetX = 2; ctx.shadowOffsetY = 3;
      ctx.fillStyle = '#fdfcf6'; ctx.fillRect(0, 0, w, h);
      ctx.shadowColor = 'transparent';
      ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
      const m = ctx.getTransform(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = this._grain(ctx); ctx.fillRect(0, 0, this.W, this.H); ctx.setTransform(m);
      const step = +r.step || 5, gy = (((+r.gridY || 0) % step) + step) % step, gx = (((+r.gridX || 0) % step) + step) % step;
      if ((r.kind === 'grid' || r.kind === 'lines') && step * v.s >= 2.5) {
        ctx.strokeStyle = r.kind === 'grid' ? 'rgba(88,132,196,0.42)' : 'rgba(88,132,196,0.55)'; ctx.lineWidth = Math.max(px * 0.9, 0.12);
        ctx.beginPath();
        for (let y = gy; y <= h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
        if (r.kind === 'grid') for (let x = gx; x <= w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
        ctx.stroke();
      }
      if (r.margin != null && r.margin > 0) {
        const mx = left ? +r.margin : w - r.margin;
        ctx.strokeStyle = 'rgba(214,64,64,0.78)'; ctx.lineWidth = Math.max(px * 1.3, 0.28);
        ctx.beginPath(); ctx.moveTo(mx, 0); ctx.lineTo(mx, h); ctx.stroke();
      }
      const ix = left ? w : 0, gr = ctx.createLinearGradient(ix, 0, ix + (left ? -12 : 12), 0); // spine shadow
      gr.addColorStop(0, 'rgba(60,50,30,0.20)'); gr.addColorStop(1, 'rgba(60,50,30,0)'); ctx.fillStyle = gr; ctx.fillRect(left ? w - 12 : 0, 0, 12, h);
      if (!S.active) { ctx.fillStyle = 'rgba(236,239,243,0.45)'; ctx.fillRect(0, 0, w, h); }
      ctx.restore();
      ctx.save(); this._local(ctx, v, dpr, r.p1, r.ang);
      ctx.strokeStyle = S.active ? '#f59f00' : '#b3ad9e'; ctx.lineWidth = (S.active ? 2 : 1) * px; ctx.strokeRect(0, 0, w, h);
      ctx.restore();
      // caption above the top-left corner
      const a = (r.ang * Math.PI) / 180, tlx = r.p1[0] - Math.sin(a) * h, tly = r.p1[1] + Math.cos(a) * h;
      ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = (S.active ? 'bold ' : '') + '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillStyle = S.active ? '#d97706' : '#6b7280'; ctx.fillText(S.label || '', v.ox + tlx * v.s + 2, v.oy - tly * v.s - 4);
      ctx.restore();
    }
    _drawFrame(ctx, v, dpr, P) {
      const px = 1 / v.s;
      ctx.save(); this._local(ctx, v, dpr, P.o, P.ang || 0);
      if (!P.onSheet) {
        ctx.fillStyle = 'rgba(255,248,225,0.55)'; ctx.fillRect(0, 0, P.w, P.h);
        ctx.setLineDash([5 * px, 4 * px]); ctx.lineWidth = 1.2 * px; ctx.strokeStyle = '#d98a00'; ctx.strokeRect(0, 0, P.w, P.h);
      }
      if ((P.look === 'grid' || P.look === 'lines') && P.baselines && P.baselines.length) { // a sheet from a notebook (not measured): its lines, aligned with the rows
        const st = +P.lookStep || 5, y0 = (((P.baselines[0] + (P.dy || 0)) % st) + st) % st;
        ctx.setLineDash([]); ctx.strokeStyle = 'rgba(88,132,196,0.45)'; ctx.lineWidth = px; ctx.beginPath();
        for (let y = y0; y <= P.h + 1e-6; y += st) { ctx.moveTo(0, y); ctx.lineTo(P.w, y); }
        if (P.look === 'grid') for (let x = (((P.ml || 0) % st) + st) % st; x <= P.w + 1e-6; x += st) { ctx.moveTo(x, 0); ctx.lineTo(x, P.h); }
        ctx.stroke();
      }
      if (P.showRows && P.baselines) {
        ctx.setLineDash([]); ctx.strokeStyle = 'rgba(80,130,220,0.30)'; ctx.lineWidth = px; ctx.beginPath();
        for (const b of P.baselines) { const y = b + (P.dy || 0); ctx.moveTo(P.ml, y); ctx.lineTo(P.w - P.mr, y); }
        ctx.stroke();
      }
      ctx.setLineDash([2 * px, 4 * px]); ctx.lineWidth = 1.1 * px; ctx.strokeStyle = 'rgba(217,138,0,0.7)';
      ctx.strokeRect(P.ml, P.mb, P.w - P.ml - P.mr, P.h - P.mt - P.mb);
      ctx.restore();
    }
    /** measurement marks: [{x, y, label}] and an optional outline polygon [[x,y],…] (mm) */
    setMarks(marks, poly) { this.marks = marks || null; this.markPoly = poly || null; this.draw(); }
    setWork(w, h, x0 = 0, y0 = 0, margin = 0) { this.work = { w, h, x0, y0, margin }; this.draw(); }
    /** show only some notes pages (Set of page numbers) – they lie on the same paper one after another; null = all */
    setViewPages(set) {
      const k = set ? [...set].join(',') : '';
      if (k === (this._vpKey || '')) return;
      this._vpKey = k; this.viewPages = set; this._buildPaths(); this.draw();
    }
    hiddenSeg(i) { const p = this.parsed; return !!(this.viewPages && p.pg && p.pg[i] && !this.viewPages.has(p.pg[i])); }
    setParsed(p) {
      this.parsed = p;
      this.progK = 0; this.progPath = null;
      this._buildPaths();
      this.draw();
    }
    _buildPaths() {
      const p = this.parsed;
      this.paths = null; this.rapid = null;
      if (p) {
        this.paths = new Map();
        this.rapid = new Path2D();
        const xy = p.xy;
        for (let i = 0; i < p.n; i++) {
          const f = p.flag[i], x0 = xy[i * 4], y0 = xy[i * 4 + 1], x1 = xy[i * 4 + 2], y1 = xy[i * 4 + 3];
          if (x0 === x1 && y0 === y1 && !(f & 2)) continue;
          if (this.viewPages && p.pg && p.pg[i] && !this.viewPages.has(p.pg[i])) continue;
          if (f & 2) {
            const c = p.col[i];
            let pa = this.paths.get(c);
            if (!pa) { pa = new Path2D(); this.paths.set(c, pa); }
            pa.moveTo(x0, y0); pa.lineTo(x1 + (x0 === x1 && y0 === y1 ? 0.01 : 0), y1);
          } else this.rapid.moveTo(x0, y0), this.rapid.lineTo(x1, y1);
        }
      }
      this._penAnalysis();
    }
    /** where the pen goes down / up and how high it travels: full lifts vs low hops (from the Z of the G-code) */
    _penAnalysis() {
      const p = this.parsed; this.pm = null; if (!p) return;
      const xy = p.xy, z = p.z, n = p.n, down = (i) => !!(p.flag[i] & 2);
      let zDraw = null; for (let i = 0; i < n; i++) if (down(i)) { zDraw = z[i * 2 + 1]; break; }
      let zTop = zDraw;
      for (let i = 0; i < n; i++) if (!down(i) && zDraw !== null) { const m = (z[i * 2] + z[i * 2 + 1]) / 2; if (Math.abs(m - zDraw) > Math.abs(zTop - zDraw)) zTop = m; }
      const span = zDraw === null ? 0 : Math.abs(zTop - zDraw);
      const pm = { full: new Path2D(), low: new Path2D(), downs: [], ups: [], nFull: 0, nLow: 0, zDraw, zTop };
      let prevDown = false, lastTravelLow = null;
      for (let i = 0; i < n; i++) {
        if (this.viewPages && p.pg && p.pg[i] && !this.viewPages.has(p.pg[i])) { continue; }
        const d = down(i), x0 = xy[i * 4], y0 = xy[i * 4 + 1], x1 = xy[i * 4 + 2], y1 = xy[i * 4 + 3];
        if (d && !prevDown) pm.downs.push(x0, y0);
        if (!d && prevDown) pm.ups.push(x0, y0);
        if (!d && (x0 !== x1 || y0 !== y1)) {
          const m = (z[i * 2] + z[i * 2 + 1]) / 2, low = span > 0.05 && Math.abs(m - zDraw) < 0.6 * span;
          (low ? pm.low : pm.full).moveTo(x0, y0); (low ? pm.low : pm.full).lineTo(x1, y1);
          if (lastTravelLow === null || lastTravelLow !== low || prevDown) low ? pm.nLow++ : pm.nFull++;
          lastTravelLow = low;
        }
        if (d) lastTravelLow = null;
        prevDown = d;
      }
      if (prevDown && n) pm.ups.push(xy[(n - 1) * 4 + 2], xy[(n - 1) * 4 + 3]);
      this.pm = pm;
    }
    setPenMarks(on) { this.penMarks = !!on; this.draw(); }
    /** progress: index (in the parsed line numbering) of the last completed source line; -1 = none */
    setProgress(line) {
      const p = this.parsed;
      if (!p) return;
      if (line < 0) { this.progK = 0; this.progPath = null; this.draw(); return; }
      // binary search: number of segments whose line <= `line`
      let lo = 0, hi = p.n;
      while (lo < hi) { const m = (lo + hi) >> 1; if (p.line[m] <= line) lo = m + 1; else hi = m; }
      if (lo < this.progK) { this.progK = 0; this.progPath = null; }
      if (!this.progPath) this.progPath = new Map();
      for (let i = this.progK; i < lo; i++) {
        if (!(p.flag[i] & 2)) continue;
        const c = p.col[i];
        let pa = this.progPath.get(c);
        if (!pa) { pa = new Path2D(); this.progPath.set(c, pa); }
        pa.moveTo(p.xy[i * 4], p.xy[i * 4 + 1]); pa.lineTo(p.xy[i * 4 + 2], p.xy[i * 4 + 3]);
      }
      this.progK = lo;
      this.draw();
    }
    /** pen marker; est = position is estimated from sent commands (no live status from the machine); down = pen is lowered */
    setTool(x, y, z, est = false, down = null) { this.tool = x === null ? null : { x, y, z, est, down }; this.draw(); }
    /** end point of the last drawn/executed segment of the running job */
    lastPoint() { const p = this.parsed, k = this.progK; return p && k > 0 ? [p.xy[(k - 1) * 4 + 2], p.xy[(k - 1) * 4 + 3]] : null; }
    draw() {
      if (this._raf) return;
      this._raf = requestAnimationFrame(() => { this._raf = 0; this._draw(); });
    }
    _draw() {
      const { ctx, view: v, dpr } = this;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--stage').trim() || '#e3e7ee';
      ctx.fillRect(0, 0, this.W, this.H);
      // work area
      const W = this.work, wx0 = v.ox + W.x0 * v.s, wy0 = v.oy - (W.y0 + W.h) * v.s, wyb = v.oy - W.y0 * v.s;
      ctx.fillStyle = this.sheets ? '#eff1f4' : '#ffffff'; // a light grey table makes the paper stand out
      ctx.fillRect(wx0, wy0, this.work.w * v.s, this.work.h * v.s);
      // grid
      const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500];
      const step = steps.find((s) => s * v.s >= 14) || 1000;
      ctx.lineWidth = 1;
      const major = step * 5;
      for (let x = 0; x <= this.work.w + 1e-9; x += step) {
        ctx.strokeStyle = Math.round(x) % major === 0 ? '#c3c8d0' : '#e6e9ee';
        ctx.beginPath(); ctx.moveTo(Math.round(wx0 + x * v.s) + 0.5, wy0); ctx.lineTo(Math.round(wx0 + x * v.s) + 0.5, wyb); ctx.stroke();
      }
      for (let y = 0; y <= this.work.h + 1e-9; y += step) {
        ctx.strokeStyle = Math.round(y) % major === 0 ? '#c3c8d0' : '#e6e9ee';
        ctx.beginPath(); ctx.moveTo(wx0, Math.round(wyb - y * v.s) + 0.5); ctx.lineTo(wx0 + this.work.w * v.s, Math.round(wyb - y * v.s) + 0.5); ctx.stroke();
      }
      // rulers: centimetres 1…N along the bottom and left edge of the field (like the numbers printed on the plotter)
      {
        const cm = 10 * v.s; // px per cm
        const every = [1, 2, 5, 10].find((k) => k * cm >= 17) || 20;
        ctx.save();
        const cs = getComputedStyle(document.documentElement); ctx.fillStyle = cs.getPropertyValue('--ruler').trim() || '#5b6479'; ctx.strokeStyle = cs.getPropertyValue('--ruler-tick').trim() || '#8b93a1'; ctx.lineWidth = 1; ctx.font = '11px "Golos Text", system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        for (let n = 0; n * 10 <= this.work.w + 1e-9; n++) {
          const x = Math.round(wx0 + n * cm) + 0.5, big = n % every === 0;
          ctx.beginPath(); ctx.moveTo(x, wyb); ctx.lineTo(x, wyb + (big ? 6 : 3)); ctx.stroke();
          if (big && n > 0) ctx.fillText(String(n), x, wyb + 8);
        }
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        for (let n = 0; n * 10 <= this.work.h + 1e-9; n++) {
          const y = Math.round(wyb - n * cm) + 0.5, big = n % every === 0;
          ctx.beginPath(); ctx.moveTo(wx0, y); ctx.lineTo(wx0 - (big ? 6 : 3), y); ctx.stroke();
          if (big && n > 0) ctx.fillText(String(n), wx0 - 9, y);
        }
        ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = cs.getPropertyValue('--ruler-tick').trim() || '#8b93a1';
        if (wx0 + this.work.w * v.s + 30 < this.W) ctx.fillText('см', wx0 + this.work.w * v.s + 14, wyb + 8);
        ctx.restore();
      }
      // notebook pages (measured), then the notes writing frames (margins, rows)
      if (this.sheets) for (const sh of this.sheets) this._drawSheet(ctx, v, dpr, sh);
      if (this.paper) for (const P of this.paper) this._drawFrame(ctx, v, dpr, P);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._handlesDue = true;
      // measurement marks (sheet corners measured with the pen)
      if (this.markPoly && this.markPoly.length > 1) {
        ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = '#1f9d55'; ctx.lineWidth = 2; ctx.fillStyle = 'rgba(31,157,85,0.08)';
        ctx.beginPath(); this.markPoly.forEach((q, i) => (i ? ctx.lineTo(v.ox + q[0] * v.s, v.oy - q[1] * v.s) : ctx.moveTo(v.ox + q[0] * v.s, v.oy - q[1] * v.s))); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      }
      if (this.marks) for (const m of this.marks) {
        const mx = v.ox + m.x * v.s, my = v.oy - m.y * v.s;
        ctx.save(); ctx.strokeStyle = '#1f9d55'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(mx - 7, my); ctx.lineTo(mx + 7, my); ctx.moveTo(mx, my - 7); ctx.lineTo(mx, my + 7); ctx.stroke();
        ctx.fillStyle = '#1f9d55'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(m.label, mx + 6, my - 4);
        ctx.restore();
      }
      // axes
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#d33'; ctx.beginPath(); ctx.moveTo(v.ox, v.oy); ctx.lineTo(v.ox + Math.min(30, this.work.w * v.s), v.oy); ctx.stroke();
      ctx.strokeStyle = '#2a2'; ctx.beginPath(); ctx.moveTo(v.ox, v.oy); ctx.lineTo(v.ox, v.oy - Math.min(30, this.work.h * v.s)); ctx.stroke();
      // geometry
      ctx.save();
      ctx.setTransform(dpr * v.s, 0, 0, -dpr * v.s, dpr * v.ox, dpr * v.oy);
      const px = 1 / v.s;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (this.parsed) {
        if (this.showRapid && this.rapid && !this.penMarks) { ctx.lineWidth = px; ctx.strokeStyle = 'rgba(80,140,255,0.45)'; ctx.stroke(this.rapid); }
        const running = this.progK > 0;
        ctx.lineWidth = 1.4 * px;
        for (const [c, pa] of this.paths) {
          ctx.strokeStyle = this.parsed.colors[c] || '#000';
          ctx.globalAlpha = running ? 0.3 : 1;
          ctx.stroke(pa);
        }
        ctx.globalAlpha = 1;
        if (this.penMarks && this.pm) { // pen up (dashed) and where the pen goes down (●) / up (○)
          const pm = this.pm;
          ctx.setLineDash([4 * px, 3 * px]);
          ctx.lineWidth = 1.3 * px; ctx.strokeStyle = 'rgba(234,106,16,0.9)'; ctx.stroke(pm.full);
          ctx.strokeStyle = 'rgba(206,160,0,0.95)'; ctx.stroke(pm.low);
          ctx.setLineDash([]);
          const many = pm.downs.length / 2 > 20000, r = (many ? 1.4 : 2.4) * px;
          ctx.fillStyle = '#1f9d55'; ctx.beginPath();
          for (let k = 0; k < pm.downs.length; k += 2) { ctx.moveTo(pm.downs[k] + r, pm.downs[k + 1]); ctx.arc(pm.downs[k], pm.downs[k + 1], r, 0, 6.2832); }
          ctx.fill();
          ctx.strokeStyle = '#d6336c'; ctx.lineWidth = 1.1 * px; ctx.beginPath();
          for (let k = 0; k < pm.ups.length; k += 2) { ctx.moveTo(pm.ups[k] + r * 1.25, pm.ups[k + 1]); ctx.arc(pm.ups[k], pm.ups[k + 1], r * 1.25, 0, 6.2832); }
          ctx.stroke();
        }
        if (this.progPath) {
          ctx.lineWidth = 2.2 * px;
          for (const [c, pa] of this.progPath) { ctx.strokeStyle = this.parsed.colors[c] || '#000'; ctx.stroke(pa); }
        }
      }
      if (this.bboxHighlight) {
        const b = this.bboxHighlight;
        ctx.setLineDash([4 * px, 3 * px]); ctx.lineWidth = px; ctx.strokeStyle = '#e8590c';
        ctx.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); ctx.setLineDash([]);
      }
      ctx.restore();
      // out-of-bounds hint: work-area border
      ctx.strokeStyle = '#8a93a3'; ctx.lineWidth = 1; ctx.strokeRect(wx0 + 0.5, wy0 + 0.5, this.work.w * v.s, this.work.h * v.s);
      if (W.margin > 0) { // safe area (граница, за которую перо не выйдет)
        ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = '#d33'; ctx.lineWidth = 1;
        ctx.strokeRect(wx0 + W.margin * v.s + 0.5, wy0 + W.margin * v.s + 0.5, (W.w - 2 * W.margin) * v.s, (W.h - 2 * W.margin) * v.s);
        ctx.restore();
      }
      if (this.handles) this._drawHandles(ctx, v, dpr);
      // tool marker: cross-hair over the whole field + marks on the rulers + readout
      if (this.tool) {
        const T = this.tool, tx = v.ox + T.x * v.s, ty = v.oy - T.y * v.s, col = T.est ? '#f2a900' : '#e8590c';
        const inX = tx >= wx0 - 1 && tx <= wx0 + W.w * v.s + 1, inY = ty >= wy0 - 1 && ty <= wyb + 1;
        ctx.save();
        ctx.strokeStyle = 'rgba(232,89,12,0.45)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(Math.round(tx) + 0.5, wy0); ctx.lineTo(Math.round(tx) + 0.5, wyb); ctx.moveTo(wx0, Math.round(ty) + 0.5); ctx.lineTo(wx0 + W.w * v.s, Math.round(ty) + 0.5); ctx.stroke();
        ctx.setLineDash([]);
        // rulers: pointer triangles + value in cm
        ctx.fillStyle = col; ctx.font = 'bold 11px system-ui, sans-serif';
        const rx = (T.x - W.x0) / 10, ry = (T.y - W.y0) / 10;
        if (inX) { ctx.beginPath(); ctx.moveTo(tx, wyb + 1); ctx.lineTo(tx - 5, wyb + 9); ctx.lineTo(tx + 5, wyb + 9); ctx.closePath(); ctx.fill(); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#111'; ctx.fillRect(tx - 17, wyb + 10, 34, 14); ctx.fillStyle = '#ffb27a'; ctx.fillText(rx.toFixed(1), tx, wyb + 11); }
        ctx.fillStyle = col;
        if (inY) { ctx.beginPath(); ctx.moveTo(wx0 - 1, ty); ctx.lineTo(wx0 - 9, ty - 5); ctx.lineTo(wx0 - 9, ty + 5); ctx.closePath(); ctx.fill(); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#111'; ctx.fillRect(wx0 - 44, ty - 7, 34, 14); ctx.fillStyle = '#ffb27a'; ctx.fillText(ry.toFixed(1), wx0 - 12, ty); }
        // the pen itself: filled = pen down, ring = pen up
        ctx.lineWidth = 2; ctx.strokeStyle = col;
        ctx.beginPath(); ctx.arc(tx, ty, 8, 0, 6.2832);
        ctx.fillStyle = T.down === true ? col : 'rgba(232,89,12,0.18)'; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(tx - 15, ty); ctx.lineTo(tx - 10, ty); ctx.moveTo(tx + 10, ty); ctx.lineTo(tx + 15, ty); ctx.moveTo(tx, ty - 15); ctx.lineTo(tx, ty - 10); ctx.moveTo(tx, ty + 10); ctx.lineTo(tx, ty + 15); ctx.stroke();
        // readout next to the pen
        const txt = `${T.est ? '≈ ' : ''}X ${T.x.toFixed(1)}  Y ${T.y.toFixed(1)} мм` + (T.down === true ? ' · перо ↓' : T.down === false ? ' · перо ↑' : '');
        ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        const tw = ctx.measureText(txt).width + 10, bx = tx + 16 + tw > this.W ? tx - 16 - tw : tx + 16, by = Math.max(10, Math.min(this.H - 12, ty - 20));
        ctx.fillStyle = 'rgba(20,22,28,0.85)'; ctx.fillRect(bx, by - 10, tw, 20);
        ctx.fillStyle = '#ffd9bf'; ctx.fillText(txt, bx + 5, by);
        ctx.restore();
      }
      // dragging the pen marker: ghost at the new place + line from the old one
      if (this.tdrag && this.tool) {
        const [gx, gy] = this.tdrag.at, ax = v.ox + this.tool.x * v.s, ay = v.oy - this.tool.y * v.s, bx = v.ox + gx * v.s, by = v.oy - gy * v.s;
        ctx.save();
        ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(46,160,90,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = '#2ea05a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx, by, 8, 0, 6.2832); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(bx - 15, by); ctx.lineTo(bx - 10, by); ctx.moveTo(bx + 10, by); ctx.lineTo(bx + 15, by); ctx.moveTo(bx, by - 15); ctx.lineTo(bx, by - 10); ctx.moveTo(bx, by + 10); ctx.lineTo(bx, by + 15); ctx.stroke();
        const t = `Ручка на самом деле здесь: X ${gx}  Y ${gy} мм  (${(gx / 10).toFixed(1)} × ${(gy / 10).toFixed(1)} см) – отпустите`;
        ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        const tw = ctx.measureText(t).width + 12, tx = bx + 18 + tw > this.W ? bx - 18 - tw : bx + 18, ty = Math.max(12, by - 22);
        ctx.fillStyle = 'rgba(14,50,30,0.92)'; ctx.fillRect(tx, ty - 11, tw, 22); ctx.fillStyle = '#c9f5d8'; ctx.fillText(t, tx + 6, ty);
        ctx.restore();
      }
      // rectangle selection overlay
      if (this.sel) {
        ctx.save();
        const msg = 'Обведите мышью рабочее поле  ·  Shift – шаг 10 мм  ·  Esc – отмена';
        ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const mw = ctx.measureText(msg).width + 24; ctx.fillStyle = 'rgba(20,60,110,0.92)'; ctx.fillRect(this.W / 2 - mw / 2, this.H - 44, mw, 26); ctx.fillStyle = '#e6f1ff'; ctx.fillText(msg, this.W / 2, this.H - 31);
        if (this.sel.a) {
          const [ax, ay] = this.sel.a, [bx, by] = this.sel.b, x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
          const sx = v.ox + x0 * v.s, sy = v.oy - y1 * v.s, sw = (x1 - x0) * v.s, sh = (y1 - y0) * v.s;
          ctx.fillStyle = 'rgba(77,163,255,0.18)'; ctx.fillRect(sx, sy, sw, sh);
          ctx.setLineDash([7, 4]); ctx.strokeStyle = '#4da3ff'; ctx.lineWidth = 2; ctx.strokeRect(sx, sy, sw, sh);
          ctx.setLineDash([]);
          const t = `${(x1 - x0)} × ${(y1 - y0)} мм  (${((x1 - x0) / 10).toFixed(1)} × ${((y1 - y0) / 10).toFixed(1)} см)   X ${x0}…${x1}  Y ${y0}…${y1}`;
          const tw = ctx.measureText(t).width + 14, ty = sy > 60 ? sy - 14 : sy + sh + 14;
          ctx.fillStyle = 'rgba(20,22,28,0.9)'; ctx.fillRect(Math.max(4, Math.min(this.W - tw - 4, sx)), ty - 11, tw, 22); ctx.fillStyle = '#cfe6ff'; ctx.textAlign = 'left'; ctx.fillText(t, Math.max(4, Math.min(this.W - tw - 4, sx)) + 7, ty);
        }
        ctx.restore();
      }
      // legend of the pen-up / pen-down view
      if (this.penMarks && this.pm && this.parsed) {
        const pm = this.pm, rows = [['line', '#222', 'пишет (перо внизу)'], ['dash', 'rgba(234,106,16,0.95)', `переезд, перо наверху – ${pm.nFull}`], ['dash', 'rgba(206,160,0,1)', `низкий подскок – ${pm.nLow}`], ['dot', '#1f9d55', `перо опускается – ${pm.downs.length / 2}`], ['ring', '#d6336c', `перо поднимается – ${pm.ups.length / 2}`]];
        const lw = 230, lh = rows.length * 18 + 10, lx = 10, ly = this.H - lh - 64;
        ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = 'rgba(255,255,255,0.93)'; ctx.strokeStyle = '#c8ccd4'; ctx.lineWidth = 1; ctx.fillRect(lx, ly, lw, lh); ctx.strokeRect(lx + 0.5, ly + 0.5, lw, lh);
        ctx.font = '12px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        rows.forEach(([k, c, t], i) => {
          const y = ly + 14 + i * 18;
          ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = k === 'line' ? 2 : 1.6;
          if (k === 'line' || k === 'dash') { ctx.setLineDash(k === 'dash' ? [4, 3] : []); ctx.beginPath(); ctx.moveTo(lx + 8, y); ctx.lineTo(lx + 34, y); ctx.stroke(); ctx.setLineDash([]); }
          else { ctx.beginPath(); ctx.arc(lx + 21, y, 3.5, 0, 6.2832); k === 'dot' ? ctx.fill() : ctx.stroke(); }
          ctx.fillStyle = '#333'; ctx.fillText(t, lx + 42, y);
        });
        ctx.restore();
      }
      // scale bar
      const bar = step * v.s;
      ctx.fillStyle = '#e8eaed'; ctx.font = '11px system-ui, sans-serif';
      ctx.fillRect(12, this.H - 18, bar, 3);
      ctx.fillText(step + ' мм', 12, this.H - 24);
    }
  }
  GP.Preview = Preview;
})();
