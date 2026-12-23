/* Field setup: choose the working field with the mouse, mark its corners with the real pen position,
   let the plotter walk / draw the field border. Lives at the top of the "G-код" tab and as a HUD button. */
(function () {
  const GP = globalThis.GP, G = GP.geom, { $, esc } = GP.ui, A = GP.app, S = A.S, toast = A.toast, pv = GP.preview;
  const FULL = { workX0: 0, workY0: 0, workW: 210, workH: 300 }; // the plotter: 21 cm (X) × 30 cm (Y)

  $('#paneGcode').insertAdjacentHTML('afterbegin', `
    <h4>Поле: выбрать и обозначить границы</h4>
    <div class="btns"><button class="pri" id="fSelect" title="Обвести прямоугольник мышью на превью">Выделить поле мышью</button></div>
    <div class="hint">Нажмите кнопку и обведите на превью прямоугольник – он станет рабочим полем (за красную границу перо не выйдет). Shift – шаг 10 мм, Esc – отмена.</div>
    <div class="btns"><button id="fC1" title="Подведите перо кнопками в левый нижний угол листа и нажмите">Угол 1 – ручка здесь</button><button id="fC2" title="Подведите перо в правый верхний угол листа и нажмите">Угол 2 – ручка здесь</button></div>
    <div class="row chk"><input type="checkbox" id="fZero"><label>Угол 1 сделать нулём станка (X0 Y0)</label></div>
    <div id="fCorners" class="hint"></div>
    <div class="btns"><button id="fWalk" title="Перо вверху обходит границы поля – проверить, что лист лежит правильно">Обойти границы</button><button id="fDraw" title="Добавляет слой-рамку по границе поля – отправьте его как обычное задание">Нарисовать границы</button></div>
    <div class="btns"><button id="fFull" title="Поле по умолчанию – 21×30 см">Весь стол 21×30 см</button><button id="fSheet" title="Поле = лист выбранного конспекта">По листу конспекта</button></div>
    <div id="fInfo" class="hint"></div>`);

  const C = { c1: null, c2: null };
  const fmt = (c) => (c ? `X ${c.x.toFixed(1)}  Y ${c.y.toFixed(1)}` : '—');
  function info() {
    const v = S.cfg.view;
    $('#fInfo').innerHTML = `Сейчас поле: <b>X ${+v.workX0.toFixed(2)}…${+(v.workX0 + v.workW).toFixed(2)} · Y ${+v.workY0.toFixed(2)}…${+(v.workY0 + v.workH).toFixed(2)} мм</b> (${(v.workW / 10).toFixed(1)} × ${(v.workH / 10).toFixed(1)} см)`;
    $('#fCorners').textContent = (C.c1 || C.c2) ? `Угол 1: ${fmt(C.c1)}   ·   Угол 2: ${fmt(C.c2)}` : '';
  }
  function applyField(x0, y0, x1, y1, how) {
    const w = +(x1 - x0).toFixed(3), h = +(y1 - y0).toFixed(3);
    if (w < 20 || h < 20) return toast('Область слишком маленькая (меньше 20 мм) – поле не изменено', true);
    GP.setView({ workX0: +x0.toFixed(3), workY0: +y0.toFixed(3), workW: w, workH: h });
    pv.fit(); info();
    toast(`${how}: поле ${w} × ${h} мм (${(w / 10).toFixed(1)} × ${(h / 10).toFixed(1)} см), X ${+x0.toFixed(1)}…${+x1.toFixed(1)}, Y ${+y0.toFixed(1)}…${+y1.toFixed(1)}`);
  }

  /* mouse selection */
  function startSelect() {
    if (GP.view3d && GP.view3d.on) GP.view3d.toggle(false);
    pv.beginSelect((r) => applyField(r.x0, r.y0, r.x1, r.y1, 'Выделено'));
    toast('Обведите поле на превью (Esc – отмена)');
  }
  $('#fSelect').onclick = startSelect;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pv.sel) { pv.cancelSelect(); toast('Выбор поля отменён'); } });

  /* corners from the real pen position */
  const needPen = () => {
    if (!GP.ctl || !GP.ctl.connected) { toast('Подключите станок (или «Симулятор»), подведите перо в угол и нажмите снова', true); return null; }
    const p = GP.penPos();
    if (p.est) toast('Станок не присылает позицию – используется расчётная (≈). Если сомневаетесь, проверьте на глаз.', false);
    return { x: p.x, y: p.y };
  };
  $('#fC1').onclick = async () => {
    const p = needPen(); if (!p) return;
    if ($('#fZero').checked) { try { await GP.ctl.setZero('XY'); } catch (e) { return toast('Не удалось обнулить: ' + e.message, true); } p.x = 0; p.y = 0; }
    C.c1 = p; C.c2 = null; info();
    toast('Угол 1 запомнен. Теперь подведите перо в противоположный (правый верхний) угол и нажмите «Угол 2»');
  };
  $('#fC2').onclick = () => {
    const p = needPen(); if (!p) return;
    if (!C.c1) return toast('Сначала задайте «Угол 1»', true);
    C.c2 = p;
    applyField(Math.min(C.c1.x, p.x), Math.min(C.c1.y, p.y), Math.max(C.c1.x, p.x), Math.max(C.c1.y, p.y), 'По углам');
  };

  /* presets */
  $('#fFull').onclick = () => { GP.setView(FULL); pv.fit(); info(); toast('Поле: весь стол 210 × 300 мм'); };
  $('#fSheet').onclick = () => {
    const l = S.layers.find((x) => x.id === S.sel && x.kind === 'notes') || S.layers.find((x) => x.kind === 'notes');
    if (!l || !l.paper) return toast('Нет слоя «Конспект» – создайте его на вкладке «Конспект»', true);
    const b = GP.sheetBox && GP.sheetBox(l);
    if (!b) return toast('Лист конспекта отражён или масштабирован – задайте поле мышью', true);
    applyField(b.x0, b.y0, b.x1, b.y1, 'По листу «' + l.name + '»');
  };

  /* the plotter itself walks / draws the border */
  const rectLines = (a, inkDown) => {
    const pts = [[a.x0, a.y0], [a.x1, a.y0], [a.x1, a.y1], [a.x0, a.y1], [a.x0, a.y0]];
    return pts.map((q) => `G0 X${q[0].toFixed(3)} Y${q[1].toFixed(3)}`);
  };
  $('#fWalk').onclick = async () => {
    if (!GP.ctl || !GP.ctl.connected) return toast('Нет подключения к станку', true);
    if (GP.ctl.running) return toast('Идёт задание', true);
    const a = GP.safeArea();
    toast('Перо вверху обходит границы поля…');
    await GP.mach.run([...GP.mach.penLines(false), 'G90', ...rectLines(a)]);
  };
  $('#fDraw').onclick = () => {
    const a = GP.safeArea(), w = a.x1 - a.x0, h = a.y1 - a.y0;
    if (w < 5 || h < 5) return toast('Поле слишком маленькое для рамки', true);
    const path = G.path([[0, 0], [w, 0], [w, h], [0, h], [0, 0]], { closed: true, color: '#000000' });
    const l = GP.addLayer([path], 'Границы поля', 'shape', { kindLabel: 'Границы' });
    l.scale = 100; l.rotate = 0; l.x = +a.x0.toFixed(3); l.y = +a.y0.toFixed(3);
    A.renderLayers(); A.regen();
    toast(`Слой «Границы поля» ${+w.toFixed(1)} × ${+h.toFixed(1)} мм добавлен (по линии отступа). Нажмите «Отправить», чтобы перо нарисовало границы.`);
  };

  /* HUD shortcut (2D view) */
  const hud = $('#hud'), b = document.createElement('button');
  b.id = 'hField'; b.dataset.i = 'field'; b.textContent = 'Выбрать поле'; b.title = 'Обвести рабочее поле мышью на превью';
  b.onclick = startSelect; hud.insertBefore(b, $('#hTag'));

  const sw = pv.setWork.bind(pv);
  pv.setWork = (...a) => { const r = sw(...a); info(); return r; };
  info();
})();
