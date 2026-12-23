/* Notebook pages: the left and the right page of an open notebook are measured once (measure-ui) and kept in the
   settings. A notes layer can be written on the left page, the right page, or on the spread (odd pages left, even
   pages right, a pause only when the leaf has to be turned). Pages are drawn on the preview / 3D with a real
   notebook texture inside the whole plotter table. */
(function () {
  const GP = globalThis.GP, { $, esc } = GP.ui, A = GP.app, S = A.S, toast = A.toast, pv = GP.preview, G = GP.geom;
  const BED = { workX0: 0, workY0: 0, workW: 210, workH: 300 };
  const LABEL = { left: 'Левая страница', right: 'Правая страница' };
  const D2R = Math.PI / 180;
  const store = () => S.cfg.sheets || (S.cfg.sheets = { left: null, right: null });
  const get = (side) => store()[side] || null;
  const toM = (r, x, y) => { const a = r.ang * D2R, c = Math.cos(a), s = Math.sin(a); return [r.p1[0] + c * x - s * y, r.p1[1] + s * x + c * y]; };
  const corners = (r) => [toM(r, 0, 0), toM(r, r.w, 0), toM(r, r.w, r.h), toM(r, 0, r.h)];
  const wrap = (d, step) => { const m = ((d % step) + step) % step; return m > step / 2 ? m - step : m; };
  const sidesFor = (mode) => (mode === 'left' ? ['left'] : mode === 'right' ? ['right'] : mode === 'spread' ? ['left', 'right'] : []);

  function ensureBed() {
    const v = S.cfg.view;
    if (v.workW < BED.workW - 0.5 || v.workH < BED.workH - 0.5 || v.workX0 > 0.5 || v.workY0 > 0.5) {
      GP.setView({ ...BED, margin: Math.min(+v.margin || 2, 2) }); pv.fit();
      toast('Рабочее поле – снова весь стол 21×30 см, лист виден внутри него.');
      return true;
    }
    return false;
  }

  /* step of the lines the text should lie on: the measured notebook page (grid / lines) or the drawn grid; 0 = none */
  GP.notesBase = (l) => {
    const nt = l.notes, sides = l._sheetMissing ? [] : sidesFor(nt.sheet);
    if (sides.length) { const r = get(nt.sheet === 'right' ? 'right' : 'left'); if (r && r.kind !== 'plain') return { step: +r.step || 5, gridY: r.gridY, from: r.kind === 'lines' ? 'линейка тетради' : 'клетка тетради' }; }
    if (nt.rule === 'grid') return { step: Math.max(1, +nt.ruleStep || 5), gridY: null, from: 'нарисованная клетка' };
    if (nt.look === 'grid' || nt.look === 'lines') return { step: +nt.lookStep || (nt.look === 'grid' ? 5 : 8), gridY: null, from: nt.look === 'grid' ? 'клетка листа' : 'линейка листа' };
    return null;
  };
  // rows on every n-th line: line step = n × line spacing of the notebook, rows snapped to its lines
  GP.notesRows = (l, eff) => {
    const nt = l.notes, n = +nt.lineEvery || 0, b = n > 0 ? GP.notesBase(l) : null;
    if (!b) return;
    for (const o of [nt, eff]) { o.lineStep = +(n * b.step).toFixed(2); if (b.gridY != null) { o.snap = true; o.gridY = +b.gridY.toFixed(2); } }
  };

  /* ---------------------------------------------------------------- notes layer on the pages */
  // before layout: paper size from the measured page(s); returns true if the layer is placed on pages
  GP.sheetPrepare = (l, eff) => {
    const nt = l.notes, sides = sidesFor(nt.sheet);
    l._sheetMissing = null;
    if (!sides.length) return false;
    const recs = sides.map(get);
    if (recs.some((r) => !r)) { l._sheetMissing = sides.filter((s, i) => !recs[i]).map((s) => LABEL[s]).join(' и '); return false; }
    for (const o of [nt, eff]) {
      o.paper = 'custom'; o.orient = 'portrait';
      o.pw = +Math.min(...recs.map((r) => r.w)).toFixed(1); o.ph = +Math.min(...recs.map((r) => r.h)).toFixed(1);
      const prim = get(nt.sheet === 'right' ? 'right' : 'left');
      const red = Math.max(...recs.map((r) => (r.margin != null ? +r.margin : 0))); // text never crosses the red margin line
      if (red > 0 && o.ml < red + 2) o.ml = +(red + 3).toFixed(1);
      if (o.snap && prim.gridY != null) o.gridY = +prim.gridY.toFixed(2);
    }
    return true;
  };
  // after layout: put every page onto its notebook page (absolute machine coordinates)
  GP.sheetPlace = (l) => {
    const nt = l.notes, mode = nt.sheet, L = get('left'), R = get('right');
    const dyR = mode === 'spread' && nt.snap && L.gridY != null && R.gridY != null ? wrap(R.gridY - L.gridY, +R.step || 5) : 0;
    const together = mode === 'spread' && GP.sheets.apart(); // both pages lie under the pen at the same time
    l.paths = l.paths.map((p) => {
      const pg = p.page || 1, side = mode === 'spread' ? (pg % 2 ? 'left' : 'right') : mode, rec = get(side);
      const dx = side === 'right' ? nt.mr - nt.ml : 0, dy = side === 'right' ? dyR : 0; // right page: margins mirrored
      const q = { ...p, pts: p.pts.map((t) => toM(rec, t[0] + dx, t[1] + dy)) };
      if (q.segPause && /^Смените лист/.test(q.segPause)) {
        if (mode === 'spread') q.segPause = pg % 2 === 0 ? (together ? undefined : `Сдвиньте тетрадь – под ручку правую страницу (стр. ${pg})`)
          : together ? `Переверните лист тетради – страницы ${pg}–${pg + 1}` : `Переверните лист и положите под ручку левую страницу (стр. ${pg})`;
        else q.segPause = `Переверните лист тетради – страница ${pg} (${side === 'left' ? 'левая' : 'правая'})`;
      }
      return q;
    });
    l.x = 0; l.y = 0; l.rotate = 0; l.scale = 100; l.mirrorX = l.mirrorY = false;
  };
  // writing frames for the preview (margins, rows) – on pages or on a free (possibly rotated) paper
  GP.sheetFrames = (l) => {
    const nt = l.notes, i = l.info; if (!i) return null;
    const base = { w: i.PW, h: i.PH, mt: nt.mt, mb: nt.mb, baselines: i.baselines };
    const sides = l._sheetMissing ? [] : sidesFor(nt.sheet);
    if (sides.length) {
      const L = get('left'), R = get('right');
      const dyR = nt.sheet === 'spread' && nt.snap && L && R && L.gridY != null && R.gridY != null ? wrap(R.gridY - L.gridY, +R.step || 5) : 0;
      const pg = +nt.page || viewedPage(l), use = nt.sheet === 'spread' && pg ? [pg % 2 ? 'left' : 'right'] : sides;
      return use.map((side) => { const r = get(side); return { ...base, o: r.p1, ang: r.ang, ml: side === 'right' ? nt.mr : nt.ml, mr: side === 'right' ? nt.ml : nt.mr, dy: side === 'right' ? dyR : 0, showRows: false, onSheet: true, mir: side === 'right' }; });
    }
    if (l.scale !== 100 || l.mirrorX || l.mirrorY) return null;
    const pr = GP.processLayer({ ...l, paths: [G.path([[0, 0], [1, 0]], {})], fill: { on: false } })[0].pts;
    return [{ ...base, o: pr[0], ang: (Math.atan2(pr[1][1] - pr[0][1], pr[1][0] - pr[0][0]) * 180) / Math.PI, ml: nt.ml, mr: nt.mr, showRows: nt.rule === 'none' && !(nt.look === 'grid' || nt.look === 'lines'), onSheet: false, look: nt.rule === 'none' ? nt.look : null, lookStep: +nt.lookStep || (nt.look === 'grid' ? 5 : 8) }];
  };
  GP.sheetBox = (l) => { const f = GP.sheetFrames(l); if (!f) return null; return G.bbox(f.map((F) => G.path([[0, 0], [F.w, 0], [F.w, F.h], [0, F.h]].map(([x, y]) => toM({ p1: F.o, ang: F.ang }, x, y)), { closed: true }))); };

  /* ---------------------------------------------------------------- preview: pages always visible on the table */
  GP.sheetSync = () => {
    const l = GP.notesUI.selNotes() || S.layers.find((x) => x.kind === 'notes');
    let act = l && !l._sheetMissing ? sidesFor(l.notes.sheet) : [];
    const pg = l ? +l.notes.page || viewedPage(l) : 0;
    if (l && l.notes.sheet === 'spread' && pg) act = [pg % 2 ? 'left' : 'right']; // a single page is chosen: only its side is active
    const ap = apart(), list = ['left', 'right'].filter(get).map((side) => ({ rec: get(side), side, label: ap || act.includes(side) ? LABEL[side] : '', active: act.includes(side) }));
    list.sort((a, b) => a.active - b.active); // the active page lies on top
    pv.setSheets(list);
    viewPages(l);
    renderBar();
  };

  /* ---------------------------------------------------------------- 2D/3D preview: one page (or one sheet) at a time */
  // all pages of a notes job lie on the same paper one after another – drawn together they are an unreadable blob
  const viewRow = document.createElement('div');
  viewRow.id = 'nViewRow'; viewRow.className = 'hint'; viewRow.style.cssText = 'display:none;margin:4px 0 6px';
  viewRow.innerHTML = 'На превью: <b class="vr-l"></b> <button class="sm" data-v="-1" data-i="prev" aria-label="Предыдущая"></button> <button class="sm" data-v="1" data-i="next" aria-label="Следующая"></button> <span class="vr-i"></span>';
  { const nav = $('#nAll'); if (nav) nav.closest('.btns').insertAdjacentElement('afterend', viewRow); }
  function viewedPage(l) {
    if (!l || !l.info || l.info.nPages < 2) return 0;
    const g = viewGroups(l); if (g.length < 2) return 0;
    const v = g[Math.max(1, Math.min(g.length, l._view || 1)) - 1];
    return v.length === 1 ? v[0] : 0;
  }
  function viewGroups(l) {
    const n = l.info ? l.info.nPages : 1, mode = l._sheetMissing ? 'none' : l.notes.sheet;
    if (mode === 'spread' && apart()) { const g = []; for (let i = 1; i <= n; i += 2) g.push(i + 1 <= n ? [i, i + 1] : [i]); return g; }
    return Array.from({ length: n }, (_, i) => [i + 1]);
  }
  function viewPages(l) {
    if (!l || !l.visible || !l.info || +l.notes.page || l.info.nPages < 2) { pv.setViewPages(null); viewRow.style.display = 'none'; return; }
    const g = viewGroups(l);
    if (g.length < 2) { pv.setViewPages(null); viewRow.style.display = 'none'; return; }
    l._view = Math.max(1, Math.min(g.length, l._view || 1));
    pv.setViewPages(new Set(g[l._view - 1]));
    viewRow.style.display = '';
    viewRow.querySelector('.vr-l').textContent = (g[l._view - 1].length > 1 ? 'стр. ' + g[l._view - 1].join('–') : 'стр. ' + g[l._view - 1][0]) + ` (${l._view} из ${g.length})`;
    viewRow.querySelector('.vr-i').textContent = ' – остальные ложатся на это же место после паузы. Отправляются все страницы. Все сразу – «📖 Листы».';
  }
  viewRow.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); const l = GP.notesUI.selNotes(); if (!b || !l) return;
    const n = viewGroups(l).length; l._view = (((l._view || 1) - 1 + +b.dataset.v + n) % n) + 1; pv.setPaper(GP.sheetFrames(l)); GP.sheetSync();
  });

  /* ---------------------------------------------------------------- quick switch in the notes tab */
  const bar = document.createElement('div');
  bar.id = 'nSheetBar';
  bar.innerHTML = `<div class="hint" style="margin-bottom:4px">Где писать</div>
    <div class="seg" id="nSheetSeg"><button data-sheet="none" title="Свой размер и место листа">Свой лист</button><button data-sheet="left">Левая</button><button data-sheet="right">Правая</button><button data-sheet="spread" title="Нечётные страницы – слева, чётные – справа">Разворот</button></div>
    <div class="hint" id="nSheetInfo" style="margin-top:4px"></div>`;
  $('#nBody').insertAdjacentElement('afterbegin', bar);
  const st = document.createElement('style');
  st.textContent = '#nSheetBar{margin:0 0 10px;padding-bottom:8px;border-bottom:1px solid var(--line2)}#nSheetSeg button{font-size:12px}';
  document.head.appendChild(st);
  function renderBar() {
    const l = GP.notesUI.selNotes(); if (!l) return;
    const tr = (s) => GP.i18n ? GP.i18n.translate(s) : s;
    const mode = l.notes.sheet || 'none';
    bar.querySelectorAll('[data-sheet]').forEach((b) => { b.classList.toggle('on', b.dataset.sheet === mode); const need = sidesFor(b.dataset.sheet); b.title = need.length && need.some((s) => !get(s)) ? tr('Сначала замерьте') + ' ' + need.filter((s) => !get(s)).map((s) => tr(LABEL[s])).join(' ' + tr('и') + ' ') : tr(b.dataset.sheet === 'none' ? 'Свой размер и место листа' : b.dataset.sheet === 'spread' ? 'Нечётные страницы – слева, чётные – справа' : LABEL[b.dataset.sheet]); });
    const L = get('left'), R = get('right'), f = (r) => `${(+r.w).toFixed(0)}×${(+r.h).toFixed(0)} мм`;
    const missing = l._sheetMissing ? l._sheetMissing.split(' и ').map(tr).join(' ' + tr('и') + ' ') : '';
    $('#nSheetInfo').innerHTML = (missing ? `${tr('Не замерена')}: ${esc(missing)}. ` : '') +
      `${tr('Замерено')}: ${tr('левая')} ${L ? f(L) : '—'}, ${tr('правая')} ${R ? f(R) : '—'}. <a href="#" id="nSheetMeasure">${tr('Замерить…')}</a>` +
      (mode !== 'none' ? '<br>' + tr('Размер и место листа берутся из замера; на правой странице поля отражаются (широкое поле – с внешней стороны).') : '');
  }
  document.addEventListener('gp:language', renderBar);
  bar.addEventListener('click', (e) => {
    if (e.target.id === 'nSheetMeasure') { e.preventDefault(); return GP.measureSheet(true); }
    const b = e.target.closest('[data-sheet]'); if (!b) return;
    const l = GP.notesUI.selNotes(); if (!l) return;
    const need = sidesFor(b.dataset.sheet).filter((s) => !get(s));
    if (need.length) { toast('Сначала замерьте: ' + need.map((s) => LABEL[s]).join(' и ') + ' (ручкой по углам листа)', true); return GP.measureSheet(true); }
    l.notes.sheet = b.dataset.sheet;
    if (b.dataset.sheet !== 'none') ensureBed();
    GP.notesUI.updateNotesLayer(l); A.renderLayers(); GP.regen(); GP.notesUI.refresh();
    toast(b.dataset.sheet === 'none' ? 'Конспект – на своём листе' : b.dataset.sheet === 'spread' ? 'Конспект на развороте: нечётные страницы слева, чётные справа' : 'Конспект пишется на ' + (b.dataset.sheet === 'left' ? 'левой' : 'правой') + ' странице');
  });

  // do the two measured pages lie side by side (no overlap) – or is it one place where the notebook is moved?
  const apart = () => {
    const L = get('left'), R = get('right'); if (!L || !R) return false;
    const a = G.bbox(corners(L).map((q) => G.path([q]))), b = G.bbox(corners(R).map((q) => G.path([q])));
    const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    return !(ox > 0 && oy > 0 && ox * oy > 0.1 * Math.min(L.w * L.h, R.w * R.h));
  };
  GP.sheets = { apart, get, set(side, rec) { store()[side] = rec; A.saveCfg(); for (const l of S.layers) { if (l.kind === 'notes') GP.notesUI.updateNotesLayer(l); else if (l.kind === 'plot' && l.gen && l.gen.p.plotSheet && l.gen.p.plotSheet !== 'none') GP.rebuildGenLayer(l); } A.renderLayers(); GP.regen(); GP.sheetSync(); }, toM, corners, ensureBed, LABEL };
  setTimeout(() => { for (const l of S.layers) { if (l.kind === 'notes' && l.notes.sheet && l.notes.sheet !== 'none') GP.notesUI.updateNotesLayer(l); else if (l.kind === 'plot' && l.gen && l.gen.p.plotSheet && l.gen.p.plotSheet !== 'none') GP.rebuildGenLayer(l); } GP.regen(); GP.sheetSync(); }, 0);
})();
