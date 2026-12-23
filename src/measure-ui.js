/* "Замерить лист": the pen is jogged to three corners of the real notebook sheet; the notes layer gets the measured
   size, position and rotation, the working field is limited to the sheet, and (optionally) the writing rows are
   snapped to a ruling line of the notebook. Lives at the top of the "Конспект" tab (not modal – the jog pad stays usable). */
(function () {
  const GP = globalThis.GP, { $, esc } = GP.ui, A = GP.app, S = A.S, toast = A.toast, pv = GP.preview, G = GP.geom;
  const f1 = (v) => (+v).toFixed(1);
  const STEPS = [
    ['p1', 'Левый нижний угол страницы', 'нижний левый – как при чтении текста'],
    ['p2', 'Правый нижний угол', 'по той же нижней кромке страницы'],
    ['p3', 'Левый верхний угол', 'верхний левый угол страницы'],
  ];
  const M = { p1: null, p2: null, p3: null, line: null, margin: null, step: 10 };
  const OPT = { line: ['Пересечение линий клетки', 'или любая линия строки – чтобы текст лёг на линии'], margin: ['Красная линия полей', 'коснитесь любой точки красной линии'] };

  const box = document.createElement('div');
  box.id = 'measureBox'; box.style.display = 'none';
  box.innerHTML = `
    <div class="mhead"><b>Замер тетрадного листа</b><button class="sm ghost" data-m="close" data-i="close" title="Закрыть" aria-label="Закрыть"></button></div>
    <div class="hint">Стрелками ниже (или справа, или клавишами ← ↑ → ↓) подведите кончик ручки точно к углу листа и нажмите «Запомнить». Чтобы проверить, опустите перо – оно должно коснуться самого угла.</div>
    <div class="mjog">
      <span></span><button data-j="0,1" data-i="up" aria-label="Вперёд"></button><span></span><button class="sm" data-pen="up" data-i="penup" title="Перо вверх">Поднять</button>
      <button data-j="-1,0" data-i="prev" aria-label="Влево"></button><button data-j="0,-1" data-i="down" aria-label="Назад"></button><button data-j="1,0" data-i="next" aria-label="Вправо"></button><button class="sm" data-pen="down" data-i="pendown" title="Перо вниз – проверить точку">Опустить</button>
    </div>
    <div class="row"><label>Шаг</label><div class="seg" id="mStep">${[10, 1, 0.2].map((v) => `<button data-s="${v}">${v} мм</button>`).join('')}</div></div>
    <div class="mpos hint"></div>
    <div class="msteps">${STEPS.map(([k, t, h], i) => `<div class="mstep" data-st="${k}"><span class="mn">${i + 1}</span><div class="mt"><b>${t}</b><div class="hint mval">${h}</div></div><button class="sm" data-take="${k}">Запомнить</button></div>`).join('')}
${Object.entries(OPT).map(([k, [t, h]], i) => `<div class="mstep" data-st="${k}"><span class="mn">${i + 4}</span><div class="mt"><b>${t}</b> <span class="hint">(необязательно)</span><div class="hint mval">${h}</div></div><button class="sm" data-take="${k}">Запомнить</button></div>`).join('')}
    </div>
    <div class="mres hint"></div>
    <div class="row"><label>Тетрадь</label><select id="mKind"><option value="grid">в клетку (5 мм)</option><option value="lines">в линейку (8 мм)</option><option value="plain">без линий</option></select></div>
    <div class="btns"><button class="pri" data-m="save" data-side="left" disabled>Сохранить как левую</button><button class="pri" data-m="save" data-side="right" disabled>…как правую</button></div>
    <div class="btns"><button data-m="reset">Заново</button></div>
    <div class="msaved hint"></div>`;
  $('#paneNotes').insertAdjacentElement('afterbegin', box);
  const st = document.createElement('style');
  st.textContent = `#measureBox{border:1px solid color-mix(in srgb,var(--ok) 35%,var(--line));border-radius:12px;padding:10px 12px;margin:0 0 10px;background:var(--ok-t)}
    #measureBox .mhead{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}#measureBox .mhead b{color:var(--txt)}
    #measureBox .mjog{display:grid;grid-template-columns:repeat(3,44px) 1fr;grid-auto-rows:34px;gap:5px;margin:8px 0}#measureBox .mjog button{height:100%}
    #measureBox .mstep{display:grid;grid-template-columns:22px 1fr auto;gap:8px;align-items:center;padding:6px 0;border-top:1px solid color-mix(in srgb,var(--ok) 20%,transparent)}
    #measureBox .mn{width:22px;height:22px;border-radius:50%;background:var(--panel);color:var(--ok);border:1px solid color-mix(in srgb,var(--ok) 40%,transparent);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600}
    #measureBox .mstep.done .mn{background:var(--ok);color:#fff;border-color:var(--ok)}#measureBox .mstep.next{background:rgba(31,157,85,.08)}
    #measureBox .mres{margin:6px 0;color:var(--txt);font-weight:500}`;
  document.head.appendChild(st);

  /* ---------------------------------------------------------------- geometry of the measured sheet */
  function sheet() {
    const { p1, p2, p3 } = M; if (!p1 || !p2 || !p3) return null;
    const ux = p2.x - p1.x, uy = p2.y - p1.y, w = Math.hypot(ux, uy); if (w < 20) return { err: 'Углы 1 и 2 слишком близко' };
    const ex = [ux / w, uy / w], ey = [-ex[1], ex[0]]; // sheet axes (y = towards the top edge)
    const h = (p3.x - p1.x) * ey[0] + (p3.y - p1.y) * ey[1]; if (h < 20) return { err: 'Угол 3 должен быть выше нижней кромки' };
    const skew = (p3.x - p1.x) * ex[0] + (p3.y - p1.y) * ex[1]; // how far corner 3 is off the perpendicular
    const ang = (Math.atan2(uy, ux) * 180) / Math.PI;
    const corners = [[p1.x, p1.y], [p1.x + ex[0] * w, p1.y + ex[1] * w], [p1.x + ex[0] * w + ey[0] * h, p1.y + ex[1] * w + ey[1] * h], [p1.x + ey[0] * h, p1.y + ey[1] * h]];
    const loc = (q) => [(q.x - p1.x) * ex[0] + (q.y - p1.y) * ex[1], (q.x - p1.x) * ey[0] + (q.y - p1.y) * ey[1]];
    const gridY = M.line ? loc(M.line)[1] : null, gridX = M.line ? loc(M.line)[0] : null, marginX = M.margin ? loc(M.margin)[0] : null;
    return { w, h, ang, skew, corners, ex, ey, gridY, gridX, marginX };
  }
  function render() {
    const P = GP.penPos ? GP.penPos() : null, c = GP.ctl && GP.ctl.connected;
    box.querySelector('.mpos').textContent = c && P ? `Ручка сейчас: X ${f1(P.x)}  Y ${f1(P.y)} мм${P.est ? ' (≈ по командам)' : ''}` : 'Подключите плоттер (или «Симулятор»), чтобы двигать ручку.';
    let next = null;
    for (const [k] of STEPS.concat([['line'], ['margin']])) {
      const el = box.querySelector(`.mstep[data-st="${k}"]`), p = M[k];
      el.classList.toggle('done', !!p);
      if (!p && !next && !OPT[k]) next = k;
      el.classList.toggle('next', k === next);
      if (p) el.querySelector('.mval').textContent = `X ${f1(p.x)}  Y ${f1(p.y)} мм`;
      else el.querySelector('.mval').textContent = OPT[k] ? OPT[k][1] : STEPS.find((s) => s[0] === k)[2];
    }
    box.querySelectorAll('#mStep button').forEach((b) => b.classList.toggle('on', +b.dataset.s === M.step));
    const sh = sheet(), res = box.querySelector('.mres'), saveBtns = box.querySelectorAll('[data-m="save"]');
    const apply = { set disabled(v) { saveBtns.forEach((b) => (b.disabled = v)); } };
    if (!sh) { res.textContent = 'Запомните углы 1, 2 и 3.'; apply.disabled = true; }
    else if (sh.err) { res.textContent = sh.err; apply.disabled = true; }
    else {
      const std = [['тетрадь 165×203', 165, 203], ['A5 148×210', 148, 210], ['A4 210×297', 210, 297], ['B5 176×250', 176, 250]].find(([, a, b]) => Math.abs(sh.w - a) < 4 && Math.abs(sh.h - b) < 4);
      res.innerHTML = `Лист <b>${f1(sh.w)} × ${f1(sh.h)} мм</b>${std ? ` (похоже на ${std[0]})` : ''} · поворот ${Math.abs(sh.ang) < 0.2 ? 'нет' : f1(sh.ang) + '°'}` +
        (Math.abs(sh.skew) > 3 ? `<br>Внимание: угол 3 смещён вбок на ${f1(sh.skew)} мм – проверьте, что это левый верхний угол.` : '') +
        (sh.gridY !== null ? `<br>Линия тетради на ${f1(sh.gridY)} мм от нижней кромки.` : '');
      apply.disabled = false;
    }
    // marks on the preview
    const marks = []; STEPS.forEach(([k], i) => { if (M[k]) marks.push({ x: M[k].x, y: M[k].y, label: String(i + 1) }); });
    if (M.line) marks.push({ x: M.line.x, y: M.line.y, label: 'линия' });
    if (M.margin) marks.push({ x: M.margin.x, y: M.margin.y, label: 'поля' });
    const fs = (r) => (r ? `${(+r.w).toFixed(1)}×${(+r.h).toFixed(1)} мм, ${new Date(r.t || 0).toLocaleDateString()}` : 'не замерена');
    box.querySelector('.msaved').textContent = `Сохранено: левая – ${fs(GP.sheets.get('left'))}; правая – ${fs(GP.sheets.get('right'))}.`;
    const shown = box.style.display !== 'none';
    pv.setMarks(shown ? marks : null, shown && sh && !sh.err ? sh.corners : null);
  }

  /* ---------------------------------------------------------------- actions */
  async function jog(dx, dy) {
    const ctl = GP.ctl; if (!ctl || !ctl.connected) return toast('Нет подключения к станку', true);
    if (ctl.running) return toast('Идёт задание', true);
    let jx = dx * M.step, jy = dy * M.step;
    if (S.cfg.view.guardManual) {
      const c = GP.penPos(), t = GP.limits.clampMove([c.x, c.y], [c.x + jx, c.y + jy], GP.fieldArea());
      jx = t[0] - c.x; jy = t[1] - c.y;
      if (!jx && !jy) return toast('Граница рабочего поля. Если лист дальше – вкладка «G-код» → «Весь стол 21×30 см».', true);
    }
    ctl.jog(jx, jy, 0, S.cfg.mach.jogFeed || 3000).catch((e) => toast(e.message, true));
  }
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.j) { const [dx, dy] = b.dataset.j.split(',').map(Number); return jog(dx, dy); }
    if (b.dataset.s) { M.step = +b.dataset.s; return render(); }
    if (b.dataset.pen) { if (!GP.ctl || !GP.ctl.connected) return toast('Нет подключения к станку', true); return GP.mach.run(GP.mach.penLines(b.dataset.pen === 'down')); }
    if (b.dataset.take) {
      if (!GP.ctl || !GP.ctl.connected) return toast('Подключите плоттер – координаты берутся с него', true);
      if (/Run|Jog/.test(GP.ctl.status.state)) await new Promise((r) => setTimeout(r, 500));
      const p = GP.penPos(); M[b.dataset.take] = { x: +p.x.toFixed(2), y: +p.y.toFixed(2) };
      toast(`Запомнено: X ${f1(p.x)} Y ${f1(p.y)}`);
      return render();
    }
    const m = b.dataset.m;
    if (m === 'close') return open(false);
    if (m === 'reset') { M.p1 = M.p2 = M.p3 = M.line = M.margin = null; return render(); }
    if (m === 'save') return save(b.dataset.side);
  });

  function save(side) {
    const sh = sheet(); if (!sh || sh.err) return;
    const kind = $('#mKind').value, step = kind === 'lines' ? 8 : 5, md = (v) => ((v % step) + step) % step;
    const rec = { side, p1: [+M.p1.x.toFixed(3), +M.p1.y.toFixed(3)], ang: +sh.ang.toFixed(3), w: +sh.w.toFixed(1), h: +sh.h.toFixed(1), kind, step,
      gridY: sh.gridY !== null && kind !== 'plain' ? +md(sh.gridY).toFixed(2) : null, gridX: sh.gridX !== null && kind === 'grid' ? +md(sh.gridX).toFixed(2) : null,
      margin: sh.marginX !== null ? +(side === 'left' ? sh.marginX : sh.w - sh.marginX).toFixed(1) : null, t: Date.now() };
    GP.sheets.ensureBed();
    let l = GP.notesUI.selNotes() || S.layers.find((x) => x.kind === 'notes');
    if (!l) l = GP.notesUI.createNotes();
    S.sel = l.id;
    const nt = l.notes;
    if (rec.gridY !== null) { nt.snap = true; if (!+nt.lineEvery) nt.lineEvery = kind === 'lines' ? 1 : 2; } // text on the notebook lines
    if (rec.margin !== null && nt.ml < rec.margin + 2) nt.ml = +(rec.margin + 3).toFixed(1); // text starts after the red line
    const other = side === 'left' ? 'right' : 'left';
    nt.sheet = nt.sheet === 'spread' || (GP.sheets.get(other) && nt.sheet === other) ? 'spread' : side;
    GP.sheets.set(side, rec); // re-lays out all notes layers
    pv.fit();
    toast(`${side === 'left' ? 'Левая' : 'Правая'} страница сохранена: ${f1(rec.w)} × ${f1(rec.h)} мм${Math.abs(rec.ang) >= 0.2 ? `, поворот ${f1(rec.ang)}°` : ''}. ` +
      (GP.sheets.get(other) ? 'Обе страницы замерены – переключайте «Левая / Правая / Разворот» вверху вкладки.' : `Теперь можно замерить ${side === 'left' ? 'правую' : 'левую'} страницу – углы 1, 2, 3 заново.`));
    M.p1 = M.p2 = M.p3 = M.line = M.margin = null;
    render();
  }

  function open(on = true) {
    box.style.display = on ? '' : 'none';
    if (on) { GP.openLeft('paneNotes'); if (GP.view3d && GP.view3d.on) GP.view3d.toggle(false); box.scrollIntoView({ block: 'start' }); }
    render();
  }
  GP.measureSheet = open;

  /* entry points: empty notes screen, "Бумага и поля", G-code field section */
  const add = (where, pos, text, cls) => { if (!where) return; const b = document.createElement('button'); b.textContent = text; b.dataset.i = 'ruler'; if (cls) b.className = cls; b.onclick = () => open(true); where.insertAdjacentElement(pos, b); return b; };
  add($('#nCreate'), 'afterend', 'Замерить лист ручкой');
  const fit = $('#nFitField'); if (fit) add(fit, 'beforebegin', 'Замерить лист ручкой', 'sm');
  const fFull = $('#fFull'); if (fFull) add(fFull.closest('.btns'), 'afterend', 'Замерить тетрадный лист ручкой (для конспекта)', 'sm').style.cssText = 'width:100%;margin:4px 0';

  GP.ctl.on('status', () => { if (box.style.display !== 'none' && !render._q) render._q = setTimeout(() => { render._q = 0; render(); }, 150); });
  GP.ctl.on('connection', () => render());
  render();
})();
