/* GRBL-Plotter Web — application core: settings, layers, generators, import, G-code pipeline. */
(function () {
  const GP = globalThis.GP, G = GP.geom, C = GP.gcode, I = GP.image;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const fmtTime = (s) => {
    s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return GP.i18n.format(h ? '{h} ч {m} мин {s} с' : '{m} мин {s} с', { h, m, s: s % 60 });
  };

  /* ------------------------------------------------------------------ settings */
  const CFG_KEY = 'grblplotter.web.v1';
  const defaultCfg = () => ({
    cfgVer: 2,
    gen: C.defaults(),
    sheets: { left: null, right: null }, // measured notebook pages (sheet-ui)
    notesTpl: null, // settings of the last notes layer – a new notes layer starts with them
    view: { workW: 210, workH: 300, workX0: 0, workY0: 0, margin: 2, limit: 'clip', block: true, guardManual: true, showRapid: true, tol: 0.05 },
    mach: { baud: 115200, jogStep: 1, jogFeed: 3000, continuous: false, coords: 'work', rxSize: 120, stopOnError: true, clickMove: false, probeThick: 0, probeDepth: -10, probeFeed: 60, gamepad: false, invX: false, invY: false, invZ: false },
    cam: { opacity: 50, scale: 100, x: 0, y: 0, rot: 0, flip: false },
    macros: [
      { name: 'Парковка (перо вверх, в 0,0)', cmds: 'G90\nG0 Z5\nG0 X0 Y0' },
      { name: 'Тест: квадрат 20 мм', cmds: 'G90\nG0 Z5\nG0 X0 Y0\nG1 Z0 F500\nG1 X20 F1500\nG1 Y20\nG1 X0\nG1 Y0\nG0 Z5' },
    ],
    hm: { nx: 5, ny: 5, x0: 0, y0: 0, x1: 100, y1: 100, zSafe: 5, zMax: -10, feed: 60, apply: false, maxSeg: 2 },
  });
  const merge = (a, b) => {
    if (!b || typeof b !== 'object') return a;
    for (const k of Object.keys(b)) a[k] = a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) && typeof b[k] === 'object' ? merge(a[k], b[k]) : b[k];
    return a;
  };
  const loadCfg = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(CFG_KEY)), c = merge(defaultCfg(), saved);
      // старые поля по умолчанию (300×200, 300×210) → реальное поле плоттера 210×300
      // у этого плоттера длинная ось (30 см, цифры 1…30) – это Y, короткая (21 см) – X
      if (saved && saved.view && saved.view.workW === 300 && [200, 210].includes(saved.view.workH)) { c.view.workW = 210; c.view.workH = 300; }
      if (!saved || (saved.cfgVer || 1) < 2) c.gen.returnHome = false; // v2: после рисунка перо остаётся на месте
      c.cfgVer = 2;
      return c;
    } catch (e) { return defaultCfg(); }
  };
  const saveCfg = debounce(() => { try { localStorage.setItem(CFG_KEY, JSON.stringify(S.cfg)); } catch (e) {} }, 400);

  const S = (GP.S = {
    cfg: loadCfg(), layers: [], sel: null, lines: [], parsed: null, pj: null, manual: false, uid: 1,
    gp: { type: 'text', font: 'builtin', connect: true, connectCyr: true, connectLat: true, text: 'GRBL-Plotter', height: 10, spacing: 0, latinSep: false, latinSp: 0.3, lineSpacing: 1.6, align: 'left', italic: 0, shape: 'rect', w: 50, h: 30, r: 5, n: 5, ratio: 0.4, turns: 5, step: 5, qrText: 'https://example.com', ecc: 'M', module: 1, fill: 0, bcText: 'GRBL-2026', bcType: 'code128', bcModule: 0.4, bcHeight: 12,
    plotFns: 'синяя: sin(x)\nкрасная: 0.1*x^2 - 5\nзелёная: 2*cos(x)', plotX0: -10, plotX1: 10, plotW: 100, plotH: 70, plotAxes: true, plotLabels: true, plotGrid: false, plotAspect: false, plotSheet: 'none', plotMargin: 5,
      pgW: 120, pgH: 80, pgAxes: true, pgLabels: false, pgGrid: false, pgSheet: 'none', pgMargin: 5, pgAspect: true, plotFont: 'builtin', pgFont: 'builtin' },
    hm: null, hmView: null,
  });
  const selLayer = () => S.layers.find((l) => l.id === S.sel) || null;

  /* ------------------------------------------------------------------ binding */
  const TG = { cfg: () => S.cfg, layer: selLayer, gp: () => S.gp, note: () => { const l = selLayer(); return l && l.kind === 'notes' ? l.notes : null; } };
  const getv = (path) => {
    const [t, k] = path.split(':'); let o = TG[t] && TG[t]();
    for (const p of k.split('.')) { if (o == null) return undefined; o = o[p]; }
    return o;
  };
  const setv = (path, val) => {
    const [t, k] = path.split(':'); let o = TG[t] && TG[t]();
    if (!o) return;
    const ks = k.split('.'), last = ks.pop();
    for (const p of ks) o = o[p] ??= {};
    o[last] = val;
  };
  const N = (k, l, st) => `<div class="row"><label>${l}</label><input type="number" data-k="${k}" step="${st ?? 'any'}"></div>`;
  const T = (k, l) => `<div class="row"><label>${l}</label><input type="text" data-k="${k}"></div>`;
  const CK = (k, l) => `<div class="row chk"><input type="checkbox" data-k="${k}"><label>${l}</label></div>`;
  const SEL = (k, l, o) => `<div class="row"><label>${l}</label><select data-k="${k}">${o.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>`;
  const TA = (k, l, rows = 3) => `<div class="row full"><label>${l}</label><textarea data-k="${k}" rows="${rows}" spellcheck="false"></textarea></div>`;
  const SH = (cond, html) => `<div data-show="${cond}">${html}</div>`;
  GP.ui = { $, $$, esc, N, T, CK, SEL, TA, SH, getv, setv, debounce, fmtTime };

  const evalShow = (cond) => {
    const neg = cond[0] === '!'; if (neg) cond = cond.slice(1);
    const [k, vals] = cond.split('=');
    const v = getv(k);
    const r = vals === undefined ? !!v : vals.split('|').includes(String(v));
    return neg ? !r : r;
  };
  function syncInputs(root = document) {
    $$('[data-k]', root).forEach((el) => {
      if (el === document.activeElement) return;
      const v = getv(el.dataset.k);
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v ?? '';
    });
    $$('[data-show]', root).forEach((el) => { el.style.display = evalShow(el.dataset.show) ? '' : 'none'; });
  }
  GP.syncInputs = syncInputs;

  const toast = (msg, err) => {
    let box = $('#toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.style.cssText = 'position:fixed;left:50%;bottom:40px;transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;align-items:center;z-index:50;pointer-events:none'; document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.style.position = 'static'; t.style.transform = 'none'; t.textContent = msg;
    box.appendChild(t); while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => t.remove(), err ? 6500 : 3500);
  };
  GP.toast = toast;
  // настольная версия: после системного окна confirm/alert/prompt вернуть фокус, иначе поля ввода не принимают текст
  if (window.desktop && window.desktop.refocus) for (const n of ['confirm', 'alert', 'prompt']) {
    const orig = window[n].bind(window);
    window[n] = (...a) => { const r = orig(...a); setTimeout(() => window.desktop.refocus(), 0); return r; };
  }
  GP.dialog = (html) => {
    const d = $('#dlg'); d.innerHTML = html + '<div class="btns" style="margin-top:12px"><button data-close>Закрыть</button></div>';
    d.querySelector('[data-close]').onclick = () => d.close();
    if (!d.open) d.showModal();
    return d;
  };

  /* ------------------------------------------------------------------ tabs */
  function makeTabs(tabsId, items, def) {
    const bar = $(tabsId);
    bar.innerHTML = items.map(([id, label]) => `<button data-t="${id}">${label}</button>`).join('');
    const open = (id) => { bar.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === id)); items.forEach(([i]) => $('#' + i).classList.toggle('on', i === id)); };
    bar.onclick = (e) => { const b = e.target.closest('button'); if (b) open(b.dataset.t); };
    open(def || items[0][0]);
    return open;
  }
  GP.openLeft = makeTabs('#leftTabs', [['paneLayers', 'Слои'], ['paneNotes', 'Конспект'], ['paneGen', 'Генераторы'], ['paneGcode', 'G‑код']]);

  /* ------------------------------------------------------------------ layers pane */
  $('#paneLayers').innerHTML = `
    <div class="dropzone" id="drop">Перетащите файл сюда<br><span class="hint">SVG · DXF · HPGL · Gerber · Excellon · CSV · G‑код · PNG/JPG · DOCX</span></div>
    <h4>Слои</h4><div id="layerList"></div>
    <div id="layerProps" style="display:none">
      <h4>Параметры слоя</h4>
      ${T('layer:name', 'Имя')}
      ${N('layer:x', 'Смещение X, мм')}${N('layer:y', 'Смещение Y, мм')}
      <div class="row"><label>Подвинуть стрелками</label><span style="display:flex;align-items:center;gap:6px">
        <span style="display:grid;grid-template-columns:repeat(3,26px);grid-template-rows:repeat(2,24px);gap:2px">
          <span></span><button class="sm" data-nudge="0,1" title="Вверх (зажать – непрерывно)">↑</button><span></span>
          <button class="sm" data-nudge="-1,0" title="Влево">←</button><button class="sm" data-nudge="0,-1" title="Вниз">↓</button><button class="sm" data-nudge="1,0" title="Вправо">→</button>
        </span>
        <select id="nudgeStep" title="Шаг подвижки, мм" style="width:64px"><option value="0.1">0,1</option><option value="1" selected>1</option><option value="10">10</option><option value="50">50</option></select>
      </span></div>
      ${N('layer:scale', 'Масштаб, %')}${N('layer:rotate', 'Поворот, °')}
      <div class="row2"><div class="row chk"><input type="checkbox" data-k="layer:mirrorX"><label>Зеркало X</label></div><div class="row chk"><input type="checkbox" data-k="layer:mirrorY"><label>Зеркало Y</label></div></div>
      <div class="btns"><button class="sm" data-place="origin">В начало (0,0)</button><button class="sm" data-place="center">По центру</button><button class="sm" data-place="fit">Вписать в лист</button></div>
      <h4>Заливка и обработка</h4>
      ${CK('layer:fill.on', 'Заливка штриховкой (замкнутые контуры)')}
      ${SH('layer:fill.on', N('layer:fill.spacing', 'Шаг штриховки, мм') + N('layer:fill.angle', 'Угол, °') + CK('layer:fill.cross', 'Перекрёстная штриховка') + CK('layer:fill.join', 'Без отрыва пера (зигзагом по краю)') + CK('layer:fill.outline', 'Оставить контур'))}
      ${N('layer:simplify', 'Упрощение, мм')}${N('layer:offset', 'Смещение контура, мм')}
      <div class="row"><label>Цвет линий</label><input type="text" data-k="layer:color" placeholder="исходный" title="#rrggbb; пусто – цвета из файла"></div>
      ${CK('layer:ignoreWhite', 'Игнорировать белые линии')}
      <h4>Повтор и полярное преобразование</h4>
      <div class="row"><label>Копий по X / Y</label><div class="pair"><input type="number" data-k="layer:tile.nx" min="1" title="Копий по X"><input type="number" data-k="layer:tile.ny" min="1" title="Копий по Y"></div></div>
      <div class="row"><label>Зазор X / Y, мм</label><div class="pair"><input type="number" data-k="layer:tile.gx" title="Зазор по X"><input type="number" data-k="layer:tile.gy" title="Зазор по Y"></div></div>
      ${CK('layer:polar.on', 'Намотать вокруг центра (полярное)')}
      ${SH('layer:polar.on', N('layer:polar.r0', 'Внутренний радиус, мм') + N('layer:polar.sweep', 'Угол охвата, °'))}
      <div id="imgProps">${SH('layer:kind=image', `
        <h4>Изображение → штрихи</h4>
        ${SEL('layer:ip.mode', 'Режим', [['hatch', 'Тоновая штриховка'], ['wiggle', 'Волнистые линии'], ['halftone', 'Полутон (точки)'], ['trace', 'Контур (порог)'], ['laser', 'Лазер: растровая гравировка']])}
        ${N('layer:ip.widthMm', 'Ширина, мм')}${N('layer:ip.brightness', 'Яркость (−1…1)', 0.05)}${N('layer:ip.contrast', 'Контраст (−1…1)', 0.05)}${N('layer:ip.gamma', 'Гамма', 0.1)}${CK('layer:ip.invert', 'Инвертировать')}
        ${SH('layer:ip.mode=hatch', N('layer:ip.spacing', 'Шаг линий, мм', 0.1) + N('layer:ip.levels', 'Уровней тона (1…6)', 1) + N('layer:ip.step', 'Шаг выборки, мм', 0.05))}
        ${SH('layer:ip.mode=wiggle', N('layer:ip.spacing', 'Шаг линий, мм', 0.1) + N('layer:ip.wavelength', 'Длина волны, мм', 0.1) + N('layer:ip.amp', 'Амплитуда (0…1)', 0.05) + N('layer:ip.angle', 'Угол линий, °'))}
        ${SH('layer:ip.mode=halftone', N('layer:ip.dotSpacing', 'Шаг сетки, мм', 0.1) + N('layer:ip.rings', 'Шаг колец (0 = контур), мм', 0.05) + N('layer:ip.angle', 'Угол сетки, °'))}
        ${SH('layer:ip.mode=trace', N('layer:ip.threshold', 'Порог (0…1)', 0.02) + N('layer:ip.simplify', 'Упрощение, мм', 0.01))}
        ${SH('layer:ip.mode=laser', N('layer:ip.lineStep', 'Шаг строк, мм', 0.01) + N('layer:ip.feed', 'Подача, мм/мин') + N('layer:ip.sMin', 'S мин') + N('layer:ip.sMax', 'S макс') + T('layer:ip.laserOn', 'Команда включения (M3/M4)') + '<div class="hint">В режиме лазера G‑код строится из этого слоя целиком; остальные слои игнорируются.</div>')}
      `)}</div>
    </div>`;

  const dropEl = $('#drop');
  ['dragenter', 'dragover'].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); document.body.classList.add('dragging'); }));
  ['dragleave', 'drop'].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); if (ev === 'drop' || e.target === document.documentElement) document.body.classList.remove('dragging'); }));
  document.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files.length) openFiles([...e.dataTransfer.files]); });
  $('#btnOpen').onclick = () => $('#fileIn').click();
  $('#fileIn').onchange = (e) => { openFiles([...e.target.files]); e.target.value = ''; };

  function renderLayers() {
    const box = $('#layerList');
    box.innerHTML = S.layers.length ? S.layers.map((l) => {
      const cols = [...new Set(l.paths.map((p) => p.color))].slice(0, 5);
      return `<div class="layer ${l.id === S.sel ? 'sel' : ''}" data-id="${l.id}">
        <input type="checkbox" data-vis ${l.visible ? 'checked' : ''} title="Показать/скрыть">
        <div class="nm">${esc(l.name)}<div class="k">${cols.map((c) => `<span class="sw" style="background:${c}"></span>`).join('')}${esc(l.kindLabel || l.kind)} · ${l.paths.length} путей</div></div>
        <div><button class="sm ghost" data-up data-i="up" title="Выше" aria-label="Выше"></button><button class="sm ghost" data-dn data-i="down" title="Ниже" aria-label="Ниже"></button><button class="sm ghost" data-dup data-i="copy" title="Дублировать" aria-label="Дублировать"></button><button class="sm ghost" data-del data-i="trash" title="Удалить" aria-label="Удалить"></button></div></div>`;
    }).join('') : '<div class="hint">Слоёв нет. Откройте файл или создайте объект на вкладке «Генераторы».</div>';
    $('#layerProps').style.display = selLayer() ? '' : 'none';
    syncInputs($('#paneLayers'));
  }
  $('#layerList').addEventListener('click', (e) => {
    const row = e.target.closest('.layer'); if (!row) return;
    const id = +row.dataset.id, i = S.layers.findIndex((l) => l.id === id), l = S.layers[i];
    if (e.target.matches('[data-vis]')) { l.visible = e.target.checked; regen(); return; }
    if (e.target.matches('[data-del]')) { S.layers.splice(i, 1); if (S.sel === id) S.sel = S.layers.length ? S.layers[Math.max(0, i - 1)].id : null; }
    else if (e.target.matches('[data-up]') && i > 0) [S.layers[i - 1], S.layers[i]] = [S.layers[i], S.layers[i - 1]];
    else if (e.target.matches('[data-dn]') && i < S.layers.length - 1) [S.layers[i + 1], S.layers[i]] = [S.layers[i], S.layers[i + 1]];
    else if (e.target.matches('[data-dup]')) { const c = { ...l, id: S.uid++, name: l.name + ' копия', paths: G.clone(l.paths), notes: l.notes && JSON.parse(JSON.stringify(l.notes)), info: undefined, fill: { ...l.fill }, tile: { ...l.tile }, polar: { ...l.polar }, ip: l.ip && { ...l.ip }, x: l.x + 5, y: l.y + 5 }; S.layers.splice(i + 1, 0, c); S.sel = c.id; }
    else { S.sel = id; if (l.gen) { S.gp = { ...S.gp, ...l.gen.p, type: l.gen.type }; syncInputs($('#paneGen')); } }
    renderLayers(); regen();
  });
  $('#paneLayers').addEventListener('click', (e) => {
    const b = e.target.closest('[data-place]'); if (!b) return;
    const l = selLayer(); if (l) { placeLayer(l, b.dataset.place); syncInputs($('#paneLayers')); regen(); }
  });
  /* стрелочная подвижка выбранного слоя по листу */
  const doNudge = (dx, dy) => {
    const l = selLayer();
    if (!l) { toast('Сначала выберите слой в списке', true); return; }
    const step = parseFloat(($('#nudgeStep') || {}).value || 1);
    l.x = +((+l.x || 0) + dx * step).toFixed(3);
    l.y = +((+l.y || 0) + dy * step).toFixed(3);
    syncInputs($('#paneLayers'));
    regen();
  };
  let nudgeHold = null;
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-nudge]');
    if (!b) return;
    e.preventDefault();
    const [dx, dy] = b.dataset.nudge.split(',').map(Number);
    doNudge(dx, dy); // один шаг сразу
    nudgeHold = setInterval(() => doNudge(dx, dy), 110); // зажали – едет непрерывно
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => document.addEventListener(ev, () => { if (nudgeHold) { clearInterval(nudgeHold); nudgeHold = null; } }));
  // и клавишами-стрелками, когда фокус не в поле ввода
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input,select,textarea,[contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return;
    const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!d) return;
    e.preventDefault();
    doNudge(d[0], d[1]);
  });
  function placeLayer(l, how) {
    if (l.kind === 'notes' && l.paper) { // the sheet (not the ink) is what gets placed
      const A0 = GP.safeArea();
      if (how === 'fit') { const k = Math.min((A0.x1 - A0.x0) / l.paper.w, (A0.y1 - A0.y0) / l.paper.h, 1); l.scale = +(k * 100).toFixed(2); how = 'center'; }
      const k = (l.scale || 100) / 100;
      if (how === 'origin') { l.x = +A0.x0.toFixed(3); l.y = +A0.y0.toFixed(3); }
      else { l.x = +((A0.x0 + A0.x1) / 2 - (l.paper.w * k) / 2).toFixed(3); l.y = +((A0.y0 + A0.y1) / 2 - (l.paper.h * k) / 2).toFixed(3); }
      return;
    }
    if (how === 'fit') {
      const b0 = G.bbox(GP.processLayer({ ...l, x: 0, y: 0 }));
      if (!b0 || !b0.w && !b0.h) return;
      const A = GP.safeArea(), k = Math.min((A.x1 - A.x0 - 1) / (b0.w || 1e9), (A.y1 - A.y0 - 1) / (b0.h || 1e9));
      l.scale = +(l.scale * k).toFixed(3);
      how = 'center';
    }
    const b = G.bbox(GP.processLayer({ ...l, x: 0, y: 0 })); if (!b) return;
    const A = GP.safeArea();
    if (how === 'origin') { l.x = +(A.x0 - b.x0).toFixed(3); l.y = +(A.y0 - b.y0).toFixed(3); }
    else { l.x = +((A.x0 + A.x1) / 2 - (b.x0 + b.w / 2)).toFixed(3); l.y = +((A.y0 + A.y1) / 2 - (b.y0 + b.h / 2)).toFixed(3); }
  }
  function addLayer(paths, name, kind, extra = {}) {
    const l = { ...GP.layerDefaults(), id: S.uid++, name, kind, paths, fill: { ...GP.layerDefaults().fill }, ...extra };
    const existing = G.bbox(GP.buildJob(S.layers));
    S.layers.push(l); S.sel = l.id; S.manual = false;
    const b = G.bbox(GP.processLayer(l));
    const A = GP.safeArea();
    if (b && (b.w > A.x1 - A.x0 || b.h > A.y1 - A.y0) && kind !== 'drill') { placeLayer(l, 'fit'); toast(`«${name}» больше рабочего поля – масштаб уменьшён до ${l.scale}%`); }
    else if (b) {
      placeLayer(l, 'origin');
      if (existing && kind !== 'drill') { // don't pile new objects on top of existing ones: put to the right, else above
        const nb = G.bbox(GP.processLayer(l)), gap = 10;
        if (existing.x1 + gap + nb.w <= A.x1) { l.x += existing.x1 + gap - nb.x0; }
        else if (existing.y1 + gap + nb.h <= A.y1) { l.y += existing.y1 + gap - nb.y0; }
      }
    }
    renderLayers(); regen(true);
    return l;
  }
  GP.addLayer = addLayer;

  /* ------------------------------------------------------------------ import */
  const IMG_RE = /\.(png|jpe?g|gif|bmp|webp)$/i;
  async function openFiles(files) {
    for (const f of files) {
      try {
        if (GP.notesUI && (await GP.notesUI.openFile(f))) continue;
        if (IMG_RE.test(f.name) || /^image\//.test(f.type) && !/svg/.test(f.type)) { await addImage(f); continue; }
        const text = await f.text();
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        if (['nc', 'gcode', 'gc', 'ngc', 'tap', 'cnc'].includes(ext) || (!['svg', 'dxf', 'plt', 'hpgl', 'csv', 'gbr', 'drl'].includes(ext) && /^\s*[GM]\d/m.test(text.slice(0, 600)) && !/<svg/i.test(text.slice(0, 1000)))) {
          loadProgram(text.split(/\r?\n/), f.name); continue;
        }
        const r = GP.importAuto(f.name, text, { tol: S.cfg.view.tol });
        if (!r.paths.length) { toast(`«${f.name}»: нет геометрии для импорта`, true); continue; }
        if (ext === 'svg') { const v = S.cfg.view; r.paths = GP.geom.fitField(r.paths, v.workW, v.workH); } // SVG-картинка: по ширине рабочего поля
        addLayer(r.paths, f.name, ext || 'файл', { kindLabel: ext.toUpperCase() });
        (r.warnings || []).forEach((w) => toast(f.name + ': ' + w));
      } catch (e) { console.error(e); toast(`Не удалось открыть «${f.name}»: ${e.message}`, true); }
    }
  }
  GP.openFiles = openFiles;
  function loadProgram(lines, name) {
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop(); // trailing blank lines
    S.manual = true; S.layers.forEach((l) => (l.visible = l.visible)); // keep layers, program overrides
    setProgram(lines);
    toast(`G‑код «${name}» загружен как программа (${lines.length} строк). Любое изменение слоёв заменит его.`);
  }
  async function addImage(file) {
    toast('Загрузка изображения…');
    const imgData = await I.decode(file, 1600);
    const ip = { mode: 'hatch', widthMm: Math.min(100, S.cfg.view.workW - 10), contrast: 0, brightness: 0, gamma: 1, invert: false, spacing: 1.2, levels: 4, step: 0.25, threshold: 0.5, wavelength: 1, amp: 0.95, angle: 0, dotSpacing: 2.2, rings: 0, simplify: 0.05, lineStep: 0.1, feed: 1500, sMin: 0, sMax: 800, laserOn: 'M4' };
    const l = addLayer([], file.name, 'image', { kindLabel: 'Изображение', imgData, ip });
    rebuildImage(l);
  }
  const rebuildImageNow = (l) => {
    if (!l || !l.imgData) return;
    const ip = l.ip;
    const m = I.toDark(l.imgData, { contrast: ip.contrast, brightness: ip.brightness, invert: ip.invert, gamma: ip.gamma || 1 });
    l.dark = m;
    const b = { widthMm: ip.widthMm };
    let paths = [];
    switch (ip.mode) {
      case 'hatch': paths = I.hatch(m, { ...b, spacing: ip.spacing, levels: Math.max(1, Math.min(6, ip.levels | 0)), step: ip.step }); break;
      case 'wiggle': paths = I.wiggle(m, { ...b, spacing: ip.spacing, wavelength: ip.wavelength, amp: ip.amp, angle: ip.angle }); break;
      case 'halftone': paths = I.halftone(m, { ...b, spacing: ip.dotSpacing, rings: ip.rings, angle: ip.angle || 45 }); break;
      case 'trace': paths = I.trace(m, { ...b, threshold: ip.threshold, simplify: ip.simplify }); break;
      case 'laser': paths = []; break;
    }
    l.paths = paths; renderLayers(); regen();
  };
  const rebuildImage = debounce((l) => rebuildImageNow(l), 250);
  GP.rebuildImage = rebuildImage;

  /* ------------------------------------------------------------------ generators pane */
  const fontOpts = () => [['builtin', 'Встроенный однолинейный']].concat((GP.hand || []).map((id) => [id, GP.fonts.get(id).name]), GP.fonts.list().filter((f) => f.mine && !(GP.hand || []).includes(f.id)).map((f) => [f.id, f.name + ' (мой)']));
  $('#paneGen').innerHTML = `
    ${SEL('gp:type', 'Тип объекта', [['text', 'Текст (штриховой шрифт)'], ['shape', 'Фигура'], ['qr', 'QR‑код'], ['barcode', 'Штрихкод'], ['plot', 'График (цветной)'], ['photoplot', 'График из фото'], ['cirplot', 'График из схемы (.cir)']])}
    ${SH('gp:type=text', `${TA('gp:text', 'Текст (латиница, кириллица, цифры)', 3)}${SEL('gp:font', 'Шрифт', [['builtin', 'Встроенный однолинейный']].concat((GP.hand || []).map((id) => [id, GP.fonts.get(id).name])))}${SH('gp:font=' + (GP.hand || []).join('|'), CK('gp:connect', 'Соединять буквы (без отрыва пера в слове)') + SH('gp:connect', CK('gp:connectCyr', 'Кириллица') + CK('gp:connectLat', 'Латиница')))}${N('gp:height', 'Высота заглавных, мм')}${N('gp:spacing', 'Доп. межбуквенный, мм', 0.1)}${CK('gp:latinSep', 'Свой для латиницы')}${SH('gp:latinSep', N('gp:latSp', 'Латиница: доп. мм', 0.1))}${N('gp:lineSpacing', 'Межстрочный (×высота)', 0.1)}${SEL('gp:align', 'Выравнивание', [['left', 'Слева'], ['center', 'По центру'], ['right', 'Справа']])}${N('gp:italic', 'Наклон, °')}`)}
    ${SH('gp:type=shape', `${SEL('gp:shape', 'Фигура', [['rect', 'Прямоугольник'], ['round', 'Скруглённый прямоугольник'], ['circle', 'Круг'], ['ellipse', 'Эллипс'], ['polygon', 'Многоугольник'], ['star', 'Звезда'], ['spiral', 'Спираль'], ['grid', 'Сетка'], ['cross', 'Крест'], ['calibration', 'Калибровочный тест']])}
      ${SH('gp:shape=rect|round|ellipse|grid', N('gp:w', 'Ширина, мм') + N('gp:h', 'Высота, мм'))}
      ${SH('gp:shape=round', N('gp:r', 'Радиус скругления, мм'))}
      ${SH('gp:shape=circle|polygon|star|spiral', N('gp:r', 'Радиус, мм'))}
      ${SH('gp:shape=polygon|star', N('gp:n', 'Количество вершин', 1))}
      ${SH('gp:shape=star', N('gp:ratio', 'Внутренний радиус (0…1)', 0.05))}
      ${SH('gp:shape=spiral', N('gp:turns', 'Витков', 0.5))}
      ${SH('gp:shape=grid', N('gp:step', 'Шаг, мм'))}
      ${SH('gp:shape=cross|calibration', N('gp:w', 'Размер, мм'))}`)}
    ${SH('gp:type=qr', `${TA('gp:qrText', 'Текст / ссылка', 2)}${SEL('gp:ecc', 'Коррекция ошибок', [['L', 'L (7%)'], ['M', 'M (15%)'], ['Q', 'Q (25%)'], ['H', 'H (30%)']])}${N('gp:module', 'Размер модуля, мм', 0.1)}${N('gp:fill', 'Шаг заливки, мм (0 = контуры)', 0.05)}`)}
    ${SH('gp:type=barcode', `${T('gp:bcText', 'Текст')}${SEL('gp:bcType', 'Тип', [['code128', 'Code 128'], ['code39', 'Code 39']])}${N('gp:bcModule', 'Модуль, мм', 0.05)}${N('gp:bcHeight', 'Высота, мм')}${N('gp:fill', 'Шаг заливки, мм (0 = контуры)', 0.05)}`)}
    ${SH('gp:type=plot', `${TA('gp:plotFns', 'Линии: [цвет:] выражение с x', 5)}
      ${N('gp:plotX0', 'X от')}${N('gp:plotX1', 'X до')}${N('gp:plotW', 'Ширина, мм')}${N('gp:plotH', 'Высота, мм')}
      ${CK('gp:plotAxes', 'Оси со стрелками')}${CK('gp:plotLabels', 'Деления и числа')}${CK('gp:plotGrid', 'Сетка')}${CK('gp:plotAspect', 'Одинаковый масштаб осей')}
      ${SEL('gp:plotFont', 'Шрифт чисел на осях', fontOpts())}
      ${SEL('gp:plotSheet', 'Лист', [['none', 'Свой (рабочее поле)'], ['left', 'Левая страница тетради'], ['right', 'Правая страница тетради']])}${SH('!gp:plotSheet=none', N('gp:plotMargin', 'Поля страницы, мм', 0.5))}
      <div class="hint">Строка на линию. Цвет пера – словом с двоеточием (синяя:, красная:, зелёная:, чёрная: …; без цвета – по очереди). Выражение: + − * / ^ (или **), скобки, неявное умножение (2x, 2sin(x)), функции sin cos tan sqrt abs exp ln log floor ceil round sign min max, pi e tau, переменная x. Разрывы (1/x, tan) – плоттер перо поднимет сам. «Лист: страница тетради» – график сам вписывается между полей замеренной страницы и едет вместе с ней.</div>`)}
    ${SH('gp:type=photoplot', `<div class="row" style="grid-template-columns:1fr"><button id="genPhotoBtn" data-i="image">Фото с графиком…</button></div>
      ${N('gp:pgW', 'Ширина на бумаге, мм')}${N('gp:pgH', 'Высота на бумаге, мм')}
      ${CK('gp:pgAxes', 'Оси со стрелками')}${CK('gp:pgLabels', 'Деления и числа')}${CK('gp:pgGrid', 'Сетка')}
      ${SEL('gp:pgFont', 'Шрифт чисел на осях', fontOpts())}
      ${SEL('gp:pgSheet', 'Лист', [['none', 'Свой (рабочее поле)'], ['left', 'Левая страница тетради'], ['right', 'Правая страница тетради']])}${SH('!gp:pgSheet=none', N('gp:pgMargin', 'Поля страницы, мм', 0.5))}
      <div class="hint">Загрузите фото/скриншот графика. В мастере отметьте: начало координат → точку на оси X (с её значением, например 2.000u или 2,5) → точку на оси Y (со значением, буквы единиц можно) → кликните по каждой цветной линии. Каждая линия будет нарисована ближайшей по цвету ручкой, с паузой M0 на смену. Числа на осях – в единицах графика с фото.</div>`)}
    ${SH('gp:type=cirplot', `<div class="row" style="grid-template-columns:1fr"><button id="genCirBtn" data-i="image">Файл схемы Micro‑Cap (.cir / .bak_CIR)…</button></div>
      <div class="hint" id="genCirInfo">${S.gp.cirFile ? 'Загружено: ' + esc(S.gp.cirFile.name) : 'Файл не выбран'}</div>
      ${N('gp:pgW', 'Ширина на бумаге, мм')}${N('gp:pgH', 'Высота на бумаге, мм')}
      ${CK('gp:pgAxes', 'Оси со стрелками')}${CK('gp:pgLabels', 'Деления и числа')}${CK('gp:pgGrid', 'Сетка')}
      ${CK('gp:pgAspect', 'Пропорции сигнала как в Micro‑Cap')}
      ${SEL('gp:pgFont', 'Шрифт чисел на осях', fontOpts())}
      ${SEL('gp:pgSheet', 'Лист', [['none', 'Свой (рабочее поле)'], ['left', 'Левая страница тетради'], ['right', 'Правая страница тетради']])}${SH('!gp:pgSheet=none', N('gp:pgMargin', 'Поля страницы, мм', 0.5))}
      <div class="hint">Файл Micro‑Cap содержит схему и задание анализа, но не точки графика — программа сама смоделирует transient (MNA + Ньютон) и построит графики из секции [WaveForm], каждый цветом ближайшей ручки. Поддержаны: резисторы, батарея, импульсный источник, диод, транзистор NPN, инвертор с задержками TTL. Ёмкости/заряды (qbe, cbc…) не строятся; ссылки на узлы по номерам (v(4), d(12)) разрешаются эвристикой — надёжны именованные узлы (надписи на схеме).</div>`)}
    <div class="btns"><button class="pri" id="genAdd">Добавить слой</button><button id="genUpd">Обновить выбранный</button></div>
    <div class="hint">Шрифты однолинейные (перо проходит каждую линию один раз): встроенный и рукописные. Свои TTF/OTF загружаются на вкладке «Конспект». Системные шрифты браузер не отдаёт как контуры; для них конвертируйте текст в кривые в Inkscape и откройте SVG.</div>`;

  const decodeImage = (url) => new Promise((res, rej) => { // dataURL → пиксели (с уменьшением до 1100 px)
    const im = new Image();
    im.onload = () => {
      const cv = document.createElement('canvas');
      const k = Math.min(1, 1100 / Math.max(im.width, im.height));
      cv.width = Math.max(1, Math.round(im.width * k)); cv.height = Math.max(1, Math.round(im.height * k));
      const cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(im, 0, 0, cv.width, cv.height);
      res({ data: cx.getImageData(0, 0, cv.width, cv.height).data, width: cv.width, height: cv.height });
    };
    im.onerror = () => rej(new Error('Не удалось прочитать изображение'));
    im.src = url;
  });

  async function runGenerator(type, p) {
    let paths = [], name = '', warn = null;
    if (type === 'text') {
      let r;
      if (p.font && p.font !== 'builtin' && GP.fonts.get(p.font)) { // handwriting font: lay out with the notes engine (joined letters)
        const nl = String(p.text).split('\n').length, h = +p.height || 10, step = h * (+p.lineSpacing || 1.6);
        const lay = GP.notes.layout({ text: String(p.text).replace(/^([#>|-])/gm, '\\$1'), font: p.font, connect: p.connect !== false, connectCyr: p.connectCyr !== false, connectLat: p.connectLat !== false, size: h, lineStep: step, letterSp: +p.spacing || 0, latinSep: !!p.latinSep, latinSp: +p.latSp || 0, slant: +p.italic || 0,
          align: p.align, paper: 'custom', pw: 4000, ph: nl * step + 3 * h, ml: 0, mr: 0, mt: h * 0.6, mb: 0, keepBreaks: true, h1: 1, rule: 'none', pageNum: 'none', header: '', pausePages: false });
        r = { paths: lay.pages.flatMap((pg) => pg.paths).map((q) => ({ ...q, seg: undefined, segPause: undefined, page: undefined })), missing: lay.missing };
        if (p.align !== 'left' && r.paths.length) { const b = G.bbox(r.paths); r.paths = G.translate(r.paths, -b.x0, 0); }
      } else r = GP.font.layout(p.text, { height: p.height, spacing: p.spacing, latinSep: p.latinSep, latinSp: p.latSp, lineSpacing: p.lineSpacing, align: p.align, italic: p.italic });
      paths = r.paths; name = 'Текст: ' + String(p.text).split('\n')[0].slice(0, 24);
      if (r.missing.length) warn = 'Нет символов в шрифте: ' + r.missing.join(' ');
    } else if (type === 'shape') {
      const sh = GP.shapes;
      const f = { rect: () => sh.rect(p.w, p.h), round: () => sh.rect(p.w, p.h, p.r), circle: () => sh.ellipse(p.r), ellipse: () => sh.ellipse(p.w / 2, p.h / 2), polygon: () => sh.polygon(p.n | 0, p.r), star: () => sh.star(p.n | 0, p.r, p.ratio), spiral: () => sh.spiral(p.r, p.turns), grid: () => sh.grid(p.w, p.h, p.step), cross: () => sh.cross(p.w), calibration: () => sh.calibration(p.w) }[p.shape];
      paths = f(); name = { rect: 'Прямоугольник', round: 'Скруглённый прямоугольник', circle: 'Круг', ellipse: 'Эллипс', polygon: 'Многоугольник', star: 'Звезда', spiral: 'Спираль', grid: 'Сетка', cross: 'Крест', calibration: 'Калибровка' }[p.shape];
    } else if (type === 'qr') {
      paths = GP.qrPaths(p.qrText, { ecc: p.ecc, module: p.module }).paths; name = 'QR: ' + p.qrText.slice(0, 20);
      if (p.fill > 0) paths = paths.flatMap((r) => G.hatch([r], { spacing: p.fill, angle: 0, zigzag: true }).concat([r]));
    } else if (type === 'barcode') {
      paths = GP.barcodePaths(p.bcText, { type: p.bcType, module: p.bcModule, height: p.bcHeight }).paths; name = 'Штрихкод: ' + p.bcText.slice(0, 20);
      if (p.fill > 0) paths = paths.flatMap((r) => G.hatch([r], { spacing: p.fill, angle: 90, zigzag: true }).concat([r]));
    } else if (type === 'plot') {
      const r = GP.plot.build({ fns: p.plotFns, x0: p.plotX0, x1: p.plotX1, w: p.plotW, h: p.plotH, axes: p.plotAxes, labels: p.plotLabels, grid: p.plotGrid, aspect: p.plotAspect, font: p.plotFont });
      if (r.error) throw new Error(r.error);
      paths = r.paths; name = 'График: ' + r.series[0].src.slice(0, 20);
      if (r.failed.length) warn = 'Не построено: ' + r.failed.map((f) => '«' + f.line.slice(0, 24) + '» – ' + f.msg).join('; ');
    } else if (type === 'photoplot') {
      if (!p.pgPhoto || !p.pgPhoto.img) throw new Error('Сначала нажмите «Фото с графиком…» и отметьте оси и линии');
      let img = await decodeImage(p.pgPhoto.img);
      let cal = p.pgPhoto.cal, seeds = p.pgPhoto.seeds;
      if (p.pgPhoto.crop) { // работаем только внутри выделенной области (один график на фото)
        const c = p.pgPhoto.crop;
        img = GP.pplot.cropImg(img, c);
        const sh = GP.pplot.shiftCal(cal, seeds, c[0], c[1]);
        cal = sh.cal; seeds = sh.seeds;
      }
      const r = GP.pplot.build({ img, cal, seeds, w: p.pgW, h: p.pgH, axes: p.pgAxes, labels: p.pgLabels, grid: p.pgGrid, font: p.pgFont });
      if (r.error) throw new Error(r.error);
      paths = r.paths; name = 'График из фото';
      warn = 'Линии: ' + r.series.map((s) => s.lines + ' отрез. – ' + s.pen).join('; ');
    } else if (type === 'cirplot') {
      if (!p.cirFile || !p.cirFile.text) throw new Error('Сначала нажмите «Файл схемы Micro‑Cap…» и выберите .cir / .bak_CIR');
      const r = GP.cir.build(p.cirFile.text, { w: p.pgW, h: p.pgH, axes: p.pgAxes, labels: p.pgLabels, grid: p.pgGrid, font: p.pgFont, aspect: p.pgAspect !== false });
      if (r.error) throw new Error(r.error);
      paths = r.paths; name = 'График из схемы: ' + String(p.cirFile.name).replace(/\.(bak_)?cir.*$/i, '');
      warn = 'Сигналы: ' + r.series.map((s) => s.expr + ' – ' + s.pen).join('; ') + (r.warnings.length ? '. Примечания: ' + r.warnings.join('; ') : '');
    }
    if (paths.length) { // размещение на замеренной странице тетради
      const side = (type === 'photoplot' || type === 'cirplot') ? p.pgSheet : p.plotSheet;
      const mg = +((type === 'photoplot' || type === 'cirplot') ? p.pgMargin : p.plotMargin) || 0;
      if (side && side !== 'none') {
        if (!GP.sheets) throw new Error('Модуль страниц не загружен');
        const pl = GP.plot.placeOnSheet(paths, side, mg);
        if (pl.error) throw new Error(pl.error + ' — замерьте её ручкой: вкладка «Конспект» → «📐 Замерить лист»');
        paths = pl.paths;
      }
    }
    return { paths, name, warn };
  }
  const genSide = (p) => (p.type === 'photoplot' || p.type === 'cirplot' ? p.pgSheet : p.type === 'plot' ? p.plotSheet : null);
  const plotOnSheet = (l, p) => { // график на странице: пути уже в координатах станка – сбрасываем ручные трансформации
    const side = genSide(p);
    if (!side || side === 'none') return false;
    l.x = 0; l.y = 0; l.scale = 100; l.rotate = 0; l.mirrorX = l.mirrorY = false;
    if (GP.sheets) GP.sheets.ensureBed();
    return true;
  };
  $('#genAdd').onclick = async () => {
    try {
      const p = { ...S.gp }, r = await runGenerator(p.type, p);
      if (!r.paths.length) return toast('Нечего создавать', true);
      const side = genSide(p);
      const l = addLayer(r.paths, r.name, p.type, { kindLabel: { text: 'Текст', shape: 'Фигура', qr: 'QR', barcode: 'Штрихкод', plot: 'График', photoplot: 'График из фото', cirplot: 'График из схемы' }[p.type], gen: { type: p.type, p }, absPlaced: !!side && side !== 'none' });
      if (plotOnSheet(l, p)) { renderLayers(); regen(); } // панель и G‑код – уже со сброшенными смещениями
      if (r.warn) toast(r.warn, true);
      if (p.type === 'qr' || p.type === 'barcode') l.ignoreWhite = true;
      if ((p.type === 'plot' || p.type === 'photoplot' || p.type === 'cirplot') && new Set(r.paths.map((q) => q.color)).size > 1 && S.cfg.gen.colorChange === 'none')
        toast('В графике несколько цветов: на вкладке «G‑код» включите «Смена цвета → Пауза M0», иначе плоттер не попросит сменить ручку.', true);
    } catch (e) { toast(e.message, true); }
  };
  $('#genUpd').onclick = async () => {
    const l = selLayer();
    if (!l || !l.gen) return toast('Выберите слой, созданный генератором', true);
    try {
      const p = { ...S.gp }, r = await runGenerator(p.type, p);
      l.paths = r.paths; l.gen = { type: p.type, p }; l.name = r.name; l.kind = p.type;
      const side = genSide(p);
      l.absPlaced = !!side && side !== 'none';
      plotOnSheet(l, p);
      if (r.warn) toast(r.warn, true);
      renderLayers(); regen();
    } catch (e) { toast(e.message, true); }
  };
  /** rebuild a generator layer from its saved params (e.g. the measured sheet has changed) */
  GP.rebuildGenLayer = async (l) => {
    if (!l.gen) return;
    try {
      const r = await runGenerator(l.gen.type, l.gen.p);
      l.paths = r.paths; l.name = r.name;
      plotOnSheet(l, l.gen.p);
    } catch (e) { toast(l.name + ': ' + e.message, true); }
  };

  /* ---------------- «График из фото»: мастер загрузки и калибровки ---------------- */
  const openPhotoWizard = () => {
    const cur = S.gp.pgPhoto || null;
    const photo = cur ? JSON.parse(JSON.stringify(cur)) : { img: null, cal: { o: null, ax: null, ay: null, xv: 1, yv: 1 }, seeds: [] };
    let mode = 'crop', img = null, sw = 0, sh = 0, full = null, dragRect = null;
    const d = GP.dialog(`
      <h3>График из фото</h3>
      <div class="row" style="grid-template-columns:1fr"><input type="file" id="pgFile" accept="image/*" class="btn"></div>
      <div class="btns" style="flex-wrap:wrap;margin:8px 0">
        <button data-m="crop" class="pri">✂ Область графика</button><button data-m="o">1 · Начало координат</button><button data-m="ax">2 · Точка на оси X</button><button data-m="ay">3 · Точка на оси Y</button><button data-m="seed">4 · Цвет линии</button>
      </div>
      <div class="row"><label>Значение X в точке на оси X</label><input type="text" id="pgXv" placeholder="2.000u или 2,5"></div>
      <div class="row"><label>Значение Y в точке на оси Y</label><input type="text" id="pgYv" placeholder="5 или -1,5 В"></div>
      <div id="pgChips" style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0"></div>
      <canvas id="pgCv" style="width:100%;border:1px solid var(--line2);border-radius:8px;cursor:crosshair"></canvas>
      <div class="hint" style="margin-top:8px">Порядок: если на фото несколько графиков – сначала «✂ Область графика»: протяните рамку вокруг нужного. Затем: начало координат → точка на оси X (впишите её значение, например 2.000u → 2) → точка на оси Y (со значением) → клики по цветным линиям. Метки: зелёный круг – ноль, янтарный – ось X, голубой – ось Y, квадраты – распознаваемые линии. Повторный клик по квадрату убирает линию.</div>
      <div class="btns" style="margin-top:10px"><button id="pgDone" class="pri">Готово</button></div>`);
    const cv = d.querySelector('#pgCv'), cx = cv.getContext('2d');
    d.querySelector('#pgXv').value = photo.cal.xv; d.querySelector('#pgYv').value = photo.cal.yv;
    const draw = () => {
      cx.clearRect(0, 0, cv.width, cv.height);
      if (!img) return;
      cx.drawImage(img, 0, 0, cv.width, cv.height);
      const kx = cv.width / sw, ky = cv.height / sh;
      const cr = dragRect || photo.crop;
      if (cr) { // затемняем всё вне области графика
        cx.fillStyle = 'rgba(0,0,0,0.45)';
        cx.fillRect(0, 0, cv.width, cr[1] * ky);
        cx.fillRect(0, cr[3] * ky, cv.width, cv.height - cr[3] * ky);
        cx.fillRect(0, cr[1] * ky, cr[0] * kx, (cr[3] - cr[1]) * ky);
        cx.fillRect(cr[2] * kx, cr[1] * ky, cv.width - cr[2] * kx, (cr[3] - cr[1]) * ky);
        cx.strokeStyle = '#f08c00'; cx.lineWidth = 1.6; cx.setLineDash([6, 4]);
        cx.strokeRect(cr[0] * kx, cr[1] * ky, (cr[2] - cr[0]) * kx, (cr[3] - cr[1]) * ky);
        cx.setLineDash([]);
      }
      const dot = (p, col) => { cx.beginPath(); cx.arc(p[0] * kx, p[1] * ky, 6, 0, 7); cx.strokeStyle = col; cx.lineWidth = 2.4; cx.stroke(); };
      const line = (a, b, col) => { cx.beginPath(); cx.moveTo(a[0] * kx, a[1] * ky); cx.lineTo(b[0] * kx, b[1] * ky); cx.strokeStyle = col; cx.lineWidth = 1.6; cx.setLineDash([5, 4]); cx.stroke(); cx.setLineDash([]); };
      if (photo.cal.o && photo.cal.ax) line(photo.cal.o, photo.cal.ax, '#f08c00');
      if (photo.cal.o && photo.cal.ay) line(photo.cal.o, photo.cal.ay, '#1e4fd8');
      if (photo.cal.o) dot(photo.cal.o, '#1f9d3a');
      if (photo.cal.ax) dot(photo.cal.ax, '#f08c00');
      if (photo.cal.ay) dot(photo.cal.ay, '#1e4fd8');
      for (const s of photo.seeds) { cx.fillStyle = `rgb(${s.rgb})`; cx.fillRect(s.x * kx - 5, s.y * ky - 5, 10, 10); cx.strokeStyle = '#fff'; cx.lineWidth = 1.6; cx.strokeRect(s.x * kx - 5, s.y * ky - 5, 10, 10); }
    };
    const setImg = (im2, dataURL) => {
      img = im2; photo.img = dataURL; photo.seeds = []; photo.crop = null; photo.cal = { o: null, ax: null, ay: null, xv: +d.querySelector('#pgXv').value || 1, yv: +d.querySelector('#pgYv').value || 1 };
      sw = im2.naturalWidth; sh = im2.naturalHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1), k = Math.min(1, 620 / sw);
      cv.width = Math.round(sw * k * dpr); cv.height = Math.round(sh * k * dpr);
      full = document.createElement('canvas'); full.width = sw; full.height = sh;
      full.getContext('2d', { willReadFrequently: true }).drawImage(im2, 0, 0);
      draw(); chips();
    };
    d.querySelector('#pgFile').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        const im2 = new Image();
        im2.onload = () => { // храним уменьшенную копию (≤1100 px) — калибровка в её пикселях стабильна
          const k2 = Math.min(1, 1100 / Math.max(im2.naturalWidth, im2.naturalHeight));
          const dc = document.createElement('canvas');
          dc.width = Math.max(1, Math.round(im2.naturalWidth * k2)); dc.height = Math.max(1, Math.round(im2.naturalHeight * k2));
          const dcx = dc.getContext('2d'); dcx.fillStyle = '#fff'; dcx.fillRect(0, 0, dc.width, dc.height); dcx.drawImage(im2, 0, 0, dc.width, dc.height);
          const im3 = new Image();
          im3.onload = () => setImg(im3, dc.toDataURL('image/jpeg', 0.85));
          im3.src = dc.toDataURL('image/jpeg', 0.85);
        };
        im2.src = rd.result;
      };
      rd.readAsDataURL(f);
    };
    d.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { mode = b.dataset.m; d.querySelectorAll('[data-m]').forEach((q) => q.classList.toggle('pri', q === b)); }; });
    const chips = () => {
      const box = d.querySelector('#pgChips');
      box.innerHTML = photo.seeds.map((s, i) => {
        const pen = GP.pplot.matchPen(s.rgb);
        return `<span style="display:inline-flex;align-items:center;gap:5px;border:1px solid var(--line2);border-radius:8px;padding:2px 8px"><span style="width:12px;height:12px;border-radius:3px;background:rgb(${s.rgb})"></span>${pen.name}<button data-x="${i}" title="Убрать">×</button></span>`;
      }).join('');
      box.querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => { photo.seeds.splice(+b.dataset.x, 1); chips(); draw(); }; });
    };
    const toPx = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * sw / r.width, (e.clientY - r.top) * sh / r.height]; };
    cv.addEventListener('mousedown', (e) => {
      if (mode !== 'crop' || !img) return;
      dragRect = [...toPx(e), 0, 0]; dragRect[2] = dragRect[0]; dragRect[3] = dragRect[1];
    });
    cv.addEventListener('mousemove', (e) => { if (dragRect) { const p = toPx(e); dragRect[2] = p[0]; dragRect[3] = p[1]; draw(); } });
    cv.addEventListener('mouseup', (e) => {
      if (!dragRect) return;
      const p = toPx(e); dragRect[2] = p[0]; dragRect[3] = p[1];
      const r = [Math.max(0, Math.min(dragRect[0], dragRect[2])), Math.max(0, Math.min(dragRect[1], dragRect[3])), Math.min(sw, Math.max(dragRect[0], dragRect[2])), Math.min(sh, Math.max(dragRect[1], dragRect[3]))];
      dragRect = null;
      if (r[2] - r[0] > 12 && r[3] - r[1] > 12) photo.crop = r; else photo.crop = null; // мелкий драг – снять обрезку
      draw();
    });
    cv.onclick = (e) => {
      if (mode === 'crop' || !img) return;
      const [sx, sy] = toPx(e);
      if (mode === 'seed') {
        const px = full.getContext('2d').getImageData(Math.min(sw - 1, Math.max(0, Math.round(sx))), Math.min(sh - 1, Math.max(0, Math.round(sy))), 1, 1).data;
        const rgb = [px[0], px[1], px[2]];
        const i = photo.seeds.findIndex((s) => Math.hypot(s.x - sx, s.y - sy) < 9);
        if (i >= 0) photo.seeds.splice(i, 1); else photo.seeds.push({ x: sx, y: sy, rgb });
        chips();
      } else photo.cal[mode] = [sx, sy];
      draw();
    };
    d.querySelector('#pgDone').onclick = () => {
      photo.cal.xv = d.querySelector('#pgXv').value.trim();
      photo.cal.yv = d.querySelector('#pgYv').value.trim();
      if (!photo.img) return toast('Нет фото — выберите файл', true);
      if (!photo.cal.o || !photo.cal.ax || !photo.cal.ay) return toast('Отметьте все три точки осей (шаги 1–3)', true);
      if (!photo.seeds.length) return toast('Кликните хотя бы по одной цветной линии (шаг 4)', true);
      if (!GP.pplot.parseVal(photo.cal.xv) || !GP.pplot.parseVal(photo.cal.yv)) return toast('Значения осей: начните с числа (можно с запятой и буквами: «2u», «2,5 В»)', true);
      S.gp.pgPhoto = photo;
      d.close();
      toast('Фото и калибровка запомнены — теперь «Добавить слой»');
    };
    if (photo.img) { // восстановление ранее сохранённого фото
      const im2 = new Image();
      im2.onload = () => { sw = im2.naturalWidth; sh = im2.naturalHeight; img = im2;
        full = document.createElement('canvas'); full.width = sw; full.height = sh;
        full.getContext('2d', { willReadFrequently: true }).drawImage(im2, 0, 0);
        const dpr = Math.min(2, window.devicePixelRatio || 1), k = Math.min(1, 620 / sw);
        cv.width = Math.round(sw * k * dpr); cv.height = Math.round(sh * k * dpr);
        draw(); chips(); };
      im2.src = photo.img;
    } else chips();
  };
  $('#genPhotoBtn').onclick = openPhotoWizard;

  // ---- график из схемы Micro‑Cap (.cir / .bak_CIR) ----
  const cirInput = document.createElement('input');
  cirInput.type = 'file';
  cirInput.accept = '.cir,.bak_CIR,.ckt,.txt';
  cirInput.style.display = 'none';
  document.body.appendChild(cirInput);
  $('#genCirBtn').onclick = () => cirInput.click();
  cirInput.onchange = async () => {
    const f = cirInput.files[0];
    if (!f) return;
    try {
      const buf = await f.arrayBuffer();
      let text; // Micro‑Cap пишет в ANSI (cp1251); если файл UTF‑8 — читаем как UTF‑8
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
      catch { text = new TextDecoder('windows-1251').decode(buf); }
      const info = GP.cir.quickInfo(text);
      if (/не удалось|0 компонентов/.test(info)) throw new Error('Компоненты не найдены — это файл Micro‑Cap (.cir/.bak_CIR)?');
      S.gp.cirFile = { name: f.name, text };
      $('#genCirInfo').textContent = 'Загружено: ' + f.name + ' (' + info + ')';
      toast('Схема загружена: ' + info);
    } catch (e) { toast(e.message, true); }
    cirInput.value = '';
  };

  /* ------------------------------------------------------------------ G-code settings pane */
  const modeIs = (...m) => 'cfg:gen.mode=' + m.join('|');
  $('#paneGcode').innerHTML = `
    <h4>Лист / рабочее поле</h4>
    ${N('cfg:view.workW', 'Ширина поля, мм')}${N('cfg:view.workH', 'Высота поля, мм')}
    <div class="row" style="grid-template-columns:1fr"><button id="btnWorkFromGrbl" title="Подставить $130 / $131 из GRBL (нужно подключение)">Взять размеры из станка ($130, $131)</button></div>
    ${N('cfg:view.workX0', 'Угол поля X, мм')}${N('cfg:view.workY0', 'Угол поля Y, мм')}
    ${N('cfg:view.margin', 'Запас от края, мм', 0.5)}
    ${SEL('cfg:view.limit', 'Рисунок шире поля', [['clip', 'Обрезать'], ['warn', 'Предупредить']])}
    ${CK('cfg:view.block', 'Не отправлять на станок, если G‑код выходит за поле')}
    ${CK('cfg:view.guardManual', 'Ограничивать ручные движения (джог, рамка, клик)')}
    <div class="hint">Поле считается в рабочих координатах: X0 Y0 – там, где вы обнулили станок (обычно левый нижний угол листа). Красная пунктирная линия на превью – граница, дальше которой перо не поедет.</div>
    ${N('cfg:view.tol', 'Точность кривых, мм', 0.01)}
    <h4>Инструмент (перо)</h4>
    ${SEL('cfg:gen.mode', 'Подъём/опускание', [['z', 'Ось Z'], ['servo', 'Серво (M3 S…)'], ['laser', 'Лазер (M3/M5)'], ['custom', 'Свои команды']])}
    ${SH(modeIs('z'), N('cfg:gen.zUp', 'Z вверху, мм') + N('cfg:gen.zDown', 'Z рисования, мм', 0.05) + N('cfg:gen.zStep', 'Доп. глубина за проход, мм', 0.05) + N('cfg:gen.widthToZ', 'Глубина от толщины линии (мм/мм)', 0.05) + N('cfg:gen.feedPlunge', 'Подача опускания'))}
    ${SH(modeIs('servo'), N('cfg:gen.servoUp', 'S пера вверху') + N('cfg:gen.servoDown', 'S пера внизу') + N('cfg:gen.servoDelay', 'Пауза после, с', 0.05) + T('cfg:gen.servoOn', 'Команда (M3/M4)'))}
    ${SH(modeIs('laser'), N('cfg:gen.laserPower', 'Мощность S') + T('cfg:gen.laserOn', 'Включить (M3/M4)') + T('cfg:gen.laserOff', 'Выключить'))}
    ${SH(modeIs('custom'), TA('cfg:gen.penDownCmd', 'Перо ВНИЗ (по строке)', 2) + TA('cfg:gen.penUpCmd', 'Перо ВВЕРХ (по строке)', 2) + N('cfg:gen.customDelay', 'Пауза после, с', 0.05))}
    <h4>Подачи</h4>
    ${N('cfg:gen.feedDraw', 'Подача рисования, мм/мин')}${N('cfg:gen.rapidFeed', 'Холостой ход (для оценки времени)')}${N('cfg:gen.passes', 'Проходов', 1)}${N('cfg:gen.repeat', 'Повторов программы (M98)', 1)}
    <h4>Оптимизация и цвета</h4>
    ${CK('cfg:gen.optimize', 'Склеивать и сортировать контуры')}${N('cfg:gen.joinTol', 'Допуск склейки, мм', 0.005)}
    ${SEL('cfg:gen.colorChange', 'Смена цвета', [['none', 'Не останавливаться'], ['pause', 'Пауза M0 (сменить перо)'], ['cmd', 'Своя команда']])}
    ${SH('cfg:gen.colorChange=cmd', T('cfg:gen.colorChangeCmd', 'Команда'))}
    <h4>Нож с тангенциальным поворотом (drag‑knife)</h4>
    ${CK('cfg:gen.dragKnife', 'Компенсация оффсета лезвия')}${SH('cfg:gen.dragKnife', N('cfg:gen.knifeOffset', 'Вылет лезвия, мм', 0.05) + N('cfg:gen.knifeAngle', 'Порог угла для петли, °'))}
    <h4>Сверление</h4>
    ${CK('cfg:gen.circlesToDrill', 'Маленькие окружности → точки сверления')}${SH('cfg:gen.circlesToDrill', N('cfg:gen.drillMaxR', 'Макс. радиус, мм', 0.1) + N('cfg:gen.drillDwell', 'Выдержка, с', 0.05))}
    <h4>Прочее</h4>
    ${N('cfg:gen.decimals', 'Знаков после запятой', 1)}${CK('cfg:gen.lineNumbers', 'Нумеровать строки (N10…)')}${CK('cfg:gen.returnHome', 'В конце вернуться в 0,0 (иначе перо поднимается и остаётся на месте)')}
    ${TA('cfg:gen.header', 'Заголовок (после G21 G90)', 2)}${TA('cfg:gen.footer', 'Подвал', 2)}
    <div class="btns"><button id="resetCfg" class="dng">Сбросить все настройки</button></div>`;
  $('#btnWorkFromGrbl').onclick = () => {
    const c = GP.ctl, st = c && c.settings || {};
    if (!c || !c.connected) return toast('Сначала подключитесь к станку', true);
    if (!st[130] || !st[131]) return toast('GRBL не прислал $130/$131 – откройте вкладку «Настройки $» и нажмите «Прочитать»', true);
    S.cfg.view.workW = +st[130]; S.cfg.view.workH = +st[131]; saveCfg(); syncAll(); regen();
    toast(`Поле: ${st[130]} × ${st[131]} мм (из $130/$131)`);
  };
  $('#resetCfg').onclick = () => { if (confirm('Сбросить настройки к значениям по умолчанию?')) { S.cfg = defaultCfg(); saveCfg(); syncAll(); regen(); } };

  /* ------------------------------------------------------------------ preview + pipeline */
  const preview = (GP.preview = new GP.Preview($('#cv'), {
    onCursor: (x, y) => { $('#cursorPos').textContent = `X ${x.toFixed(1)}   Y ${y.toFixed(1)}`; },
    onClick: (x, y, e) => { if (S.cfg.mach.clickMove && GP.ctl && GP.ctl.connected && (e.altKey || e.ctrlKey)) GP.onClickMove && GP.onClickMove(x, y); },
  }));
  $('#hud').innerHTML = '<button id="hFit" data-i="fit" title="Вписать вид в задание">Вписать</button><button id="hWork" data-i="sheet" title="Показать весь лист">Лист</button><span class="tag" id="hTag"></span>';
  $('#hFit').onclick = () => preview.fit(S.bbox || null);
  $('#hWork').onclick = () => preview.fit();
  // pen-up moves (travel): one switch for the 2D preview, the 3D view and the checkbox, remembered
  GP.setShowRapid = (on) => {
    S.cfg.view.showRapid = !!on; saveCfg();
    preview.showRapid = !!on; $('#chkRapid').checked = !!on;
    const hb = $('#hRapid'); if (hb) { hb.classList.toggle('on', !on); hb.textContent = on ? 'Скрыть переезды' : 'Показать переезды'; }
    if (GP.view3d) GP.view3d.dirtyStatic = true;
    preview.draw();
  };
  $('#chkRapid').onchange = (e) => GP.setShowRapid(e.target.checked);
  { const hb = document.createElement('button'); hb.id = 'hRapid'; hb.dataset.i = 'poly'; hb.title = 'Линии, по которым ручка едет поднятой (не рисует)'; hb.onclick = () => GP.setShowRapid(!S.cfg.view.showRapid); $('#hud').appendChild(hb); }
  setTimeout(() => GP.setShowRapid(S.cfg.view.showRapid !== false), 0);
  // pen up / pen down view: where the pen touches the paper and where it is lifted – before plotting
  GP.setPenMarks = (on) => {
    S.cfg.view.penMarks = !!on; saveCfg(); preview.setPenMarks(!!on);
    const b = $('#hPen'); if (b) { b.classList.toggle('on', !!on); b.textContent = 'Где перо поднято'; }
  };
  { const b = document.createElement('button'); b.id = 'hPen'; b.dataset.i = 'updown'; b.title = 'Показать, где перо пишет, где едет поднятым (высоко или низким подскоком), где опускается и поднимается'; b.onclick = () => GP.setPenMarks(!S.cfg.view.penMarks); $('#hud').appendChild(b); }
  setTimeout(() => GP.setPenMarks(!!S.cfg.view.penMarks), 0);

  GP.setView = (o) => { Object.assign(S.cfg.view, o); applyView(); saveCfg(); syncAll(); regen(); GP.onWorkChanged && GP.onWorkChanged(); };
  function applyView() { const v = S.cfg.view; preview.setWork(v.workW, v.workH, v.workX0, v.workY0, v.margin); checkWarnings(); }
  GP.safeArea = () => GP.limits.area(S.cfg.view); // с отступом: обрезка и размещение
  GP.fieldArea = () => GP.limits.area(S.cfg.view, true); // физическое поле: блокировка отправки и ручных движений

  function setProgram(lines) {
    S.lines = lines;
    const exp = C.expand(lines);
    S.parsed = C.parse(exp);
    S.pj = C.prepareJob(lines);
    preview.setParsed(S.parsed);
    preview.setProgress(-1);
    const MAX = 40000;
    $('#gcodeText').value = lines.length > MAX ? lines.slice(0, MAX).join('\n') + `\n; … ещё ${lines.length - MAX} строк (не показаны, но будут отправлены)` : lines.join('\n');
    $('#gcodeText').dataset.truncated = lines.length > MAX ? '1' : '';
    $('#btnApplyEdit').disabled = true;
    let b = null;
    const p = S.parsed;
    for (let i = 0; i < p.n; i++) if (p.flag[i] & 2) {
      const x0 = p.xy[i * 4], y0 = p.xy[i * 4 + 1], x1 = p.xy[i * 4 + 2], y1 = p.xy[i * 4 + 3];
      if (!b) b = { x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) };
      else { b.x0 = Math.min(b.x0, x0, x1); b.y0 = Math.min(b.y0, y0, y1); b.x1 = Math.max(b.x1, x0, x1); b.y1 = Math.max(b.y1, y0, y1); }
    }
    S.bbox = b;
    preview.bboxHighlight = null;
    let draw = 0, travel = 0;
    for (let i = 0; i < p.n; i++) { const l = Math.hypot(p.xy[i * 4 + 2] - p.xy[i * 4], p.xy[i * 4 + 3] - p.xy[i * 4 + 1]); if (p.flag[i] & 2) draw += l; else if (p.flag[i] & 1) travel += l; }
    S.stats = { draw, travel, time: p.time, lines: lines.length };
    $('#gStats').textContent = lines.length ? GP.i18n.format('{lines} строк · рисование {draw} м · холостой {travel} м · ~{time}{size}', {
      lines: lines.length, draw: (draw / 1000).toFixed(2), travel: (travel / 1000).toFixed(2), time: fmtTime(p.time),
      size: b ? GP.i18n.format(' · {width}×{height} мм', { width: (b.x1 - b.x0).toFixed(1), height: (b.y1 - b.y0).toFixed(1) }) : '',
    }) : '';
    $('#hTag').textContent = S.manual ? 'G‑код задан вручную' : '';
    $('#hTag').style.display = S.manual ? '' : 'none';
    checkWarnings();
    if (GP.onProgramChanged) GP.onProgramChanged();
  }
  GP.setProgram = setProgram;

  const dismissedWarn = new Set(); let lastWarn = [];
  $('#warnBox').addEventListener('click', (e) => {
    const b = e.target.closest('.wx'); if (!b) return;
    dismissedWarn.add(lastWarn[+b.dataset.i]); checkWarnings();
  });
  function checkWarnings() {
    const w = [], g = S.cfg.gen, v = S.cfg.view;
    if (S.clipInfo) w.push(`Обрезано по границе поля: ${S.clipInfo.clipped} линий обрезано, ${S.clipInfo.removed} полностью за полем убрано`);
    const lim = GP.limits.checkParsed(S.parsed, GP.fieldArea());
    S.limitCheck = lim;
    if (!lim.ok) w.push(`G‑код выходит за рабочее поле (${lim.count} движений, первое – строка ${lim.line + 1})` + (v.block ? ' – отправка на станок заблокирована' : ''));
    (GP.warnHooks || []).forEach((h) => h(w));
    if (g.mode === 'z' && Math.abs(g.zUp - g.zDown) < 0.05) w.push('Высота «вниз» не задана (равна «вверх») – настройте её: Управление → «Высота пера»');
    if (g.feedDraw <= 0) w.push('Подача рисования должна быть > 0');
    const laser = S.layers.filter((l) => l.visible && l.kind === 'image' && l.ip.mode === 'laser');
    if (laser.length && S.layers.filter((l) => l.visible).length > 1) w.push('Лазерный растр: используется только слой с изображением');
    if (S.manual) w.push('Программа задана вручную; изменение слоёв пересоздаст её');
    lastWarn = w.filter((t) => !dismissedWarn.has(t));
    $('#warnBox').innerHTML = lastWarn.map((t, i) => `<div class="warn">${esc(t)}<button class="wx" data-i="${i}" title="Скрыть это предупреждение до конца сессии">×</button></div>`).join('');
  }

  function regen(fit) {
    if (regen._t) clearTimeout(regen._t);
    regen._t = setTimeout(() => { regen._t = 0; regenNow(fit); }, fit ? 0 : 120);
  }
  function regenNow(fit) {
    const g = S.cfg.gen;
    S.manual = false;
    let lines = [];
    let stage = 'слои';
    try {
      const laser = S.layers.find((l) => l.visible && l.kind === 'image' && l.ip.mode === 'laser' && l.dark);
      if (laser) {
        S.clipInfo = null;
        const ip = laser.ip;
        lines = I.laserGcode(laser.dark, { widthMm: ip.widthMm * (laser.scale / 100), lineStep: ip.lineStep, feed: ip.feed, sMin: ip.sMin, sMax: ip.sMax, laserOn: ip.laserOn, offX: laser.x, offY: laser.y }).lines;
      } else {
        let paths = GP.buildJob(S.layers);
        stage = 'обрезка поля';
        S.clipInfo = null;
        if (paths.length && S.cfg.view.limit === 'clip') {
          const r = GP.limits.clipPaths(paths, GP.limits.area(S.cfg.view));
          if (r.clipped || r.removed) S.clipInfo = { clipped: r.clipped, removed: r.removed };
          paths = r.paths;
        }
        if (paths.length) {
          // возврат в конце – в ноль, а если ноль вне выбранного поля – в ближайшую к нему точку поля
          const F = GP.fieldArea(), cl = (v, a, b) => Math.min(b, Math.max(a, v));
          stage = 'G-код';
          lines = C.generate(paths, { ...g, homeX: cl(0, F.x0, F.x1), homeY: cl(0, F.y0, F.y1) }).lines;
        }
      }
      stage = 'карта высот';
      if (S.cfg.hm.apply && S.hm && S.hm.complete()) lines = GP.heightmap.apply(lines, S.hm, { maxSeg: S.cfg.hm.maxSeg });
    } catch (e) {
      console.error('regen error на этапе «' + stage + '»:', e);
      try { if (e.stack && navigator.clipboard) navigator.clipboard.writeText(e.stack); } catch (_) {}
      toast('Ошибка генерации (' + stage + '): ' + e.message + (e.stack && navigator.clipboard ? ' – стек скопирован в буфер, вставьте его мне' : ''), true);
    }
    setProgram(lines);
    if (fit) preview.fit(S.bbox || null);
  }
  GP.regen = regen;

  $('#gcodeText').addEventListener('input', () => { $('#btnApplyEdit').disabled = false; });
  $('#btnApplyEdit').onclick = () => {
    if ($('#gcodeText').dataset.truncated) return toast('Программа слишком длинная для правки в редакторе', true);
    S.manual = true; setProgram($('#gcodeText').value.split(/\r?\n/)); toast('Программа применена');
  };

  /* ------------------------------------------------------------------ global events for data-k */
  const onInput = (e) => {
    const el = e.target.closest('[data-k]'); if (!el) return;
    const key = el.dataset.k;
    let v;
    if (el.type === 'checkbox') v = el.checked;
    else if (el.type === 'number' || el.type === 'range') { v = parseFloat(el.value); if (!isFinite(v)) return; }
    else v = el.value;
    setv(key, v);
    const root = el.closest('.tabpane') || document;
    syncInputs(root);
    if (key.startsWith('cfg:gen.')) { regen(); saveCfg(); }
    else if (key.startsWith('cfg:view.')) { applyView(); saveCfg(); if (/^cfg:view\.(workW|workH|workX0|workY0|margin|limit)$/.test(key)) { regen(); GP.onWorkChanged && GP.onWorkChanged(); } }
    else if (key.startsWith('cfg:')) saveCfg();
    else if (key.startsWith('note:')) { GP.notesUI && GP.notesUI.changed(key); }
    else if (key.startsWith('layer:')) {
      const l = selLayer();
      if (key.startsWith('layer:ip.') && l) rebuildImage(l);
      else if (key === 'layer:name') renderLayers();
      else regen();
      if (key === 'layer:name') {}
    }
  };
  document.addEventListener('input', onInput);
  document.addEventListener('change', onInput);

  function syncAll() { syncInputs(document); applyView(); }
  GP.syncAll = syncAll;

  /* ------------------------------------------------------------------ save / copy / project */
  const download = (name, text, mime = 'text/plain') => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  GP.download = download;
  $('#btnSave').onclick = () => {
    if (!S.lines.length) return toast('Нет G‑кода', true);
    const first = S.layers[0] ? S.layers[0].name.replace(/\.[^.]+$/, '') : 'plot';
    download(first.replace(/[^\w\-а-яА-Я]+/g, '_') + '.gcode', S.lines.join('\n') + '\n');
  };
  $('#btnCopy').onclick = async () => { try { await navigator.clipboard.writeText(S.lines.join('\n')); toast('G‑код скопирован'); } catch (e) { toast('Буфер обмена недоступен', true); } };
  $('#btnProj').onclick = () => {
    const d = GP.dialog(`<h3 style="margin-top:0">Проект</h3>
      <div class="btns"><button id="pjSave">Сохранить проект (.json)</button><button id="pjLoad">Загрузить проект…</button></div>
      <div class="btns"><button id="pjExport">Экспорт настроек</button><button id="pjImport">Импорт настроек…</button></div>
      <p class="hint">В проект входят слои с векторной геометрией, генераторы и все настройки. Растровые изображения не сохраняются – откройте их заново.</p>`);
    const pick = (cb) => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => cb(JSON.parse(await i.files[0].text())); i.click(); };
    d.querySelector('#pjSave').onclick = () => { download('plotter-project.json', JSON.stringify({ v: 1, cfg: S.cfg, layers: S.layers.filter((l) => l.kind !== 'image').map(({ imgData, dark, info, _lostFont, ...r }) => r) })); };
    d.querySelector('#pjLoad').onclick = () => pick((o) => { S.cfg = merge(defaultCfg(), o.cfg); S.layers = (o.layers || []).map((l) => ({ ...GP.layerDefaults(), ...l, id: S.uid++ })); S.sel = S.layers[0] ? S.layers[0].id : null; S.layers.forEach((l) => { if (l.kind === 'notes' && GP.notesUI) GP.notesUI.updateNotesLayer(l); }); saveCfg(); syncAll(); renderLayers(); regen(true); d.close(); });
    d.querySelector('#pjExport').onclick = () => download('plotter-settings.json', JSON.stringify(S.cfg, null, 1));
    d.querySelector('#pjImport').onclick = () => pick((o) => { S.cfg = merge(defaultCfg(), o); saveCfg(); syncAll(); regen(); d.close(); });
  };
  /* light / dark theme */
  const themeBtn = () => { const dark = document.documentElement.dataset.theme === 'dark'; const b = $('#btnTheme'); if (!b) return; b.dataset.i = dark ? 'sun' : 'moon'; b.setAttribute('aria-label', dark ? 'Светлая тема' : 'Тёмная тема'); };
  GP.setTheme = (t) => { document.documentElement.dataset.theme = t; try { localStorage.setItem('gpw-theme', t); } catch (e) {} themeBtn(); if (GP.preview) GP.preview.draw(); document.dispatchEvent(new Event('themechange')); };
  $('#btnTheme').onclick = () => GP.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  themeBtn();
  $('#btnHelp').onclick = () => GP.dialog(`<h3 style="margin-top:0">GRBL‑Plotter Web</h3>
    <p>Веб‑аналог GRBL‑Plotter: импорт векторной графики и растров → G‑код для пен‑плоттера / лазера → отправка на GRBL по USB (Web Serial: в браузере Chrome/Edge или в настольной версии).</p>
    <p><b>Быстрый старт:</b> перетащите SVG → проверьте предпросмотр → вкладка «G‑код»: Z‑ход пера → «Подключить USB» → «Домой/Ноль» → «Отправить».</p>
    <p><b>Клавиши:</b> <kbd>←↑↓→</kbd> джоггинг, <kbd>PgUp/PgDn</kbd> ось Z, <kbd>Shift</kbd> шаг ×10, <kbd>Alt</kbd> шаг ÷10, <kbd>Пробел</kbd> пауза/продолжить. <kbd>Alt</kbd>+клик по холсту → «поехать в точку» (включается в «Управление»).</p>
    <p class="hint">Без станка попробуйте кнопку «Симулятор» – это виртуальный GRBL.</p>`);

  /* ------------------------------------------------------------------ init */
  GP.app = { S, selLayer, toast, regen, preview, renderLayers, syncInputs, saveCfg, fmtTime };
  syncAll(); renderLayers(); regenNow(true);
})();
