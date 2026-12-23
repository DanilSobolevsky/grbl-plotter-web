/* Visual help for hatching:
   - live preview of the selected layer's fill (outline + hatch lines) right under the fill settings;
   - an illustrated "how it works" sheet: spacing, angle, cross-hatch, outline on/off – drawn by the real hatch code;
   - picture gallery of the image → strokes modes (rendered from a test picture with the real image code), click = choose. */
(function () {
  const GP = globalThis.GP, G = GP.geom, I = GP.image, { $, esc } = GP.ui, A = GP.app, S = A.S;
  const INK = '#1b1f27', HATCH = '#e8660a', GHOST = 'rgba(27,31,39,0.28)';

  /* ---------------------------------------------------------------- drawing helper */
  function drawPaths(cv, layers, pad = 8, fixedBox = null) {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || cv.width, H = cv.clientHeight || cv.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fbfaf7'; ctx.fillRect(0, 0, W, H);
    const all = layers.flatMap((l) => l.paths);
    const b = fixedBox || G.bbox(all);
    if (!b) return;
    const k = Math.min((W - 2 * pad) / (b.w || 1), (H - 2 * pad) / (b.h || 1));
    const ox = (W - b.w * k) / 2 - b.x0 * k, oy = (H + b.h * k) / 2 + b.y0 * k;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const L of layers) {
      ctx.strokeStyle = L.color; ctx.lineWidth = L.w || 1; ctx.setLineDash(L.dash || []);
      ctx.beginPath();
      for (const p of L.paths) {
        p.pts.forEach((q, i) => (i ? ctx.lineTo(ox + q[0] * k, oy - q[1] * k) : ctx.moveTo(ox + q[0] * k, oy - q[1] * k)));
        if (p.closed) ctx.closePath();
        if (p.pts.length === 1) ctx.arc(ox + p.pts[0][0] * k, oy - p.pts[0][1] * k, 0.6, 0, 6.3);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  const canvas = (w, h, extra = '') => `<canvas width="${w}" height="${h}" style="width:100%;height:${h}px;display:block;border-radius:5px;border:1px solid var(--line);${extra}"></canvas>`;

  /* ---------------------------------------------------------------- sample shape: circle with a square hole + a triangle */
  const circle = (cx, cy, r, n = 72) => G.path(Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 6.2832), cy + r * Math.sin((i / n) * 6.2832)]), { closed: true });
  const SAMPLE = [circle(20, 20, 18), G.path([[13, 13], [27, 13], [27, 27], [13, 27]], { closed: true }), G.path([[44, 4], [66, 4], [55, 36]], { closed: true })];
  const SAMPLE_BOX = { x0: 0, y0: 0, x1: 68, y1: 40, w: 68, h: 40 };
  const hatchOf = (paths, o) => G.hatch(paths, { spacing: 2, angle: 45, cross: false, zigzag: true, ...o });

  /* ---------------------------------------------------------------- 1. fill: live preview + illustrated help */
  const fillRow = document.querySelector('[data-k="layer:fill.on"]').closest('.row');
  const fillSH = fillRow.nextElementSibling; // the block with spacing / angle / cross / outline
  const box = document.createElement('div');
  box.id = 'fillHelp';
  box.innerHTML = `
    <div style="margin:6px 0 2px">${canvas(300, 120)}</div>
    <div id="fillPvNote" class="hint"></div>
    <div class="btns" style="margin-top:4px"><button class="sm" id="fillHow">Как работает штриховка – с картинками</button></div>`;
  (fillSH || fillRow).insertAdjacentElement('afterend', box);
  const fillCv = box.querySelector('canvas');

  function layerFillPreview() {
    const l = A.selLayer();
    if (!l || !box.offsetParent) return;
    let outline, filled, note;
    try {
      outline = GP.processLayer({ ...l, fill: { ...l.fill, on: false } });
      if (l.fill && l.fill.on) {
        const all = GP.processLayer(l), set = new Set(outline.map((p) => JSON.stringify(p.pts[0]) + p.pts.length));
        filled = all.filter((p) => !set.has(JSON.stringify(p.pts[0]) + p.pts.length));
        note = `Линий штриховки: ${filled.length} · шаг ${l.fill.spacing} мм · угол ${l.fill.angle}°` + (l.fill.cross ? ' · крест' : '') + (l.fill.outline === false ? ' · контур не рисуется' : '');
      } else {
        filled = hatchOf(outline.filter((p) => p.closed || p.pts.length > 2), { spacing: Math.max(1, (G.bbox(outline) || { w: 40 }).w / 30) });
        note = 'Так будет с заливкой – включите галочку выше';
      }
    } catch (e) { return; }
    if (!outline.length) { drawPaths(fillCv, []); $('#fillPvNote').textContent = 'В слое нет замкнутых контуров'; return; }
    const on = l.fill && l.fill.on;
    drawPaths(fillCv, [
      { paths: filled, color: on ? HATCH : 'rgba(232,102,10,0.35)', w: 1 },
      { paths: outline, color: on && l.fill.outline === false ? GHOST : INK, w: 1.4, dash: on && l.fill.outline === false ? [4, 3] : null },
    ]);
    $('#fillPvNote').textContent = note;
  }

  $('#fillHow').onclick = () => {
    const cards = [
      ['Шаг 1 мм', 'частые линии – темнее, рисуется дольше', { spacing: 1 }],
      ['Шаг 3 мм', 'редкие линии – светлее и быстрее', { spacing: 3 }],
      ['Угол 0°', 'линии горизонтальные', { angle: 0 }],
      ['Угол 90°', 'линии вертикальные', { angle: 90 }],
      ['Угол 45°', 'наклонные линии', { angle: 45 }],
      ['Перекрёстная', 'второй проход под углом +90° – сетка, плотнее', { cross: true }],
      ['С контуром', '«Оставить контур» включено – край обведён', { outline: true }],
      ['Без контура', 'только штриховка, края мягче (пунктир – не рисуется)', { outline: false }],
    ];
    const d = GP.dialog(`<h3 style="margin-top:0">Штриховка: что делает каждая настройка</h3>
      <p class="hint" style="max-width:640px">Штриховка заполняет <b>замкнутые</b> контуры (круг, квадрат, буква) параллельными линиями – так перо «закрашивает» фигуру. Дырки внутри (квадрат в круге) остаются пустыми. Оранжевым – линии штриховки, чёрным – контур.</p>
      <div style="display:grid;grid-template-columns:repeat(4,minmax(150px,1fr));gap:10px;max-width:760px">${cards.map((c, i) => `<figure style="margin:0"><div data-i="${i}">${canvas(170, 100)}</div><figcaption style="margin-top:4px"><b>${esc(c[0])}</b><div class="hint">${esc(c[1])}</div></figcaption></figure>`).join('')}</div>
      <p class="hint" style="max-width:640px;margin-top:10px">Где включить: вкладка «Слои» → выберите слой → «Заливка штриховкой». Для фотографий используйте режимы в разделе «Изображение → штрихи» – там тоже есть картинки.</p>`);
    d.querySelectorAll('[data-i]').forEach((el) => {
      const [, , o] = cards[+el.dataset.i], noOutline = o.outline === false;
      const lines = hatchOf(SAMPLE, o);
      drawPaths(el.querySelector('canvas'), [{ paths: lines, color: HATCH, w: 1 }, { paths: SAMPLE, color: noOutline ? GHOST : INK, w: 1.4, dash: noOutline ? [4, 3] : null }], 8, SAMPLE_BOX);
    });
  };

  /* ---------------------------------------------------------------- 2. image modes gallery */
  const testImage = (() => { // shaded sphere + a dark bar – shows tones from white to black
    const w = 120, h = 90, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let g = 1;
      const dx = (x - 46) / 34, dy = (y - 45) / 34, r2 = dx * dx + dy * dy;
      if (r2 < 1) { const z = Math.sqrt(1 - r2), lit = Math.max(0, -dx * 0.55 - dy * 0.55 + z * 0.62); g = 0.12 + 0.85 * lit; }
      if (x > 92 && x < 112 && y > 10 && y < 80) g = Math.min(g, (y - 10) / 70); // tone strip: white → black
      const v = Math.round(Math.max(0, Math.min(1, g)) * 255), i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
    }
    return { width: w, height: h, data };
  })();
  const MODES = [
    ['hatch', 'Тоновая штриховка', 'тёмные места – больше слоёв линий под разными углами'],
    ['wiggle', 'Волнистые линии', 'параллельные линии, в тёмных местах волна сильнее'],
    ['halftone', 'Полутон (точки)', 'сетка кружков, чем темнее – тем крупнее кружок'],
    ['trace', 'Контур (порог)', 'только границы тёмных областей, без заливки'],
  ];
  const modeSel = document.querySelector('[data-k="layer:ip.mode"]');
  let gal = null;
  if (modeSel) {
    gal = document.createElement('div');
    gal.id = 'imgModes';
    gal.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:6px 0 8px';
    gal.innerHTML = MODES.map(([m, t, h]) => `<button type="button" data-mode="${m}" title="${esc(h)}" style="height:auto;display:block;padding:4px;text-align:left;white-space:normal">${canvas(140, 74, 'border:0')}<div style="font-size:12px;margin-top:3px;font-weight:600">${esc(t)}</div><div class="hint" style="font-size:11px;line-height:1.25">${esc(h)}</div></button>`).join('')
      + `<div class="hint" style="grid-column:1/-1">Нажмите на картинку, чтобы выбрать способ. Ниже – настройки выбранного способа. Результат для вашей картинки виден на превью.</div>`;
    modeSel.closest('.row').insertAdjacentElement('afterend', gal);
    const m = I.toDark(testImage);
    const geo = { widthMm: 40 };
    const render = {
      hatch: () => I.hatch(m, { ...geo, spacing: 1.1, levels: 4, step: 0.25 }),
      wiggle: () => I.wiggle(m, { ...geo, spacing: 1.3, wavelength: 1, amp: 0.95, angle: 0 }),
      halftone: () => I.halftone(m, { ...geo, spacing: 1.8, rings: 0, angle: 45 }),
      trace: () => I.trace(m, { ...geo, threshold: 0.5, simplify: 0.05 }),
    };
    let drawn = false;
    const drawGallery = () => {
      if (drawn || !gal.offsetParent) return; drawn = true;
      for (const b of gal.querySelectorAll('[data-mode]')) {
        let ps = []; try { ps = render[b.dataset.mode](); } catch (e) {}
        drawPaths(b.querySelector('canvas'), [{ paths: ps, color: INK, w: 0.8 }], 4, { x0: 0, y0: 0, x1: 40, y1: 30, w: 40, h: 30 });
      }
    };
    const mark = () => { const l = A.selLayer(); gal.querySelectorAll('[data-mode]').forEach((b) => { const on = l && l.ip && l.ip.mode === b.dataset.mode; b.style.borderColor = on ? 'var(--acc)' : ''; b.style.boxShadow = on ? '0 0 0 1px var(--acc) inset' : ''; }); };
    gal.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]'); if (!b) return;
      modeSel.value = b.dataset.mode; modeSel.dispatchEvent(new Event('input', { bubbles: true })); modeSel.dispatchEvent(new Event('change', { bubbles: true }));
      mark();
    });
    GP._imgGallery = { drawGallery, mark };
  }

  /* ---------------------------------------------------------------- refresh */
  const refresh = () => { layerFillPreview(); if (GP._imgGallery) { GP._imgGallery.drawGallery(); GP._imgGallery.mark(); } };
  const prev = GP.onProgramChanged;
  GP.onProgramChanged = () => { if (prev) prev(); refresh(); };
  document.addEventListener('input', (e) => { if (/^layer:(fill|ip\.mode)/.test((e.target.dataset && e.target.dataset.k) || '')) setTimeout(refresh, 300); });
  document.getElementById('leftTabs').addEventListener('click', () => setTimeout(refresh, 0));
  setTimeout(refresh, 0);
})();
