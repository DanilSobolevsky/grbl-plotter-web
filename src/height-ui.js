/* Simplified pen height (Z) setup with a side-view picture: paper, "pen up" and "drawing" heights and the curved path
   the pen takes (descend → draw → lift → travel). Three steps: find the paper (Ноль Z), choose the lift, draw a test wave.
   Shown on the control tab and at the top of the pen section of the G-code tab. */
(function () {
  const GP = globalThis.GP, { $, esc } = GP.ui, A = GP.app, S = A.S, toast = A.toast;
  const f = (n) => +(+n).toFixed(2);
  const cards = [];

  const html = (id) => `
    <div class="hcard" id="${id}">
      <canvas height="150" style="width:100%;height:150px;display:block;border-radius:6px;border:1px solid var(--line);background:#fbfaf7"></canvas>
      <div class="hint hnote" style="margin:4px 0 6px"></div>
      <div class="hz">
        <div class="hauto"><div><b>Найти бумагу сам</b><div class="hint">Плоттер нарисует 16 черточек на разной глубине, а по фото программа поймёт, с какой ручка пишет.</div></div><button class="sm pri" data-hact="auto" data-i="camera">По фото</button></div>
        <div class="hint" style="margin:8px 0 4px">Или вручную:</div>
        <div class="hint"><b>1.</b> Ручка стоит так, как вы её поставили (поднята над бумагой). Нажмите «Это верх».</div>
        <div class="btns" style="margin:4px 0"><button class="sm pri" data-hact="top">Это верх (Ноль Z)</button></div>
        <div class="hint" style="margin-top:6px"><b>2.</b> Опускайте ручку кнопками со стрелкой вниз, пока она не коснётся бумаги, и нажмите «Это низ».</div>
        <div class="btns" style="margin:4px 0"><button class="sm" data-hz="dn1" data-i="heightdown" title="Ниже на 1 мм">1 мм</button><button class="sm" data-hz="dn02" data-i="heightdown" title="Ниже на 0,2 мм">0,2</button><button class="sm" data-hz="up02" data-i="heightup" title="Выше на 0,2 мм">0,2</button><button class="sm" data-hz="up1" data-i="heightup" title="Выше на 1 мм">1 мм</button></div>
        <div class="hhold" style="display:none;margin:6px 0;padding:6px 8px;border:1px solid color-mix(in srgb,var(--warn) 40%,var(--line));border-radius:9px;background:var(--warn-t)">
          <div style="font-size:12px;color:var(--txt)">Ручка опускается и сразу возвращается? Станок отключает моторы после каждого движения (<b>$1=<span class="h1v"></span></b>), и пружина поднимает ручку обратно.</div>
          <div class="btns" style="margin:6px 0 0"><button class="sm pri" data-hact="hold">Держать моторы включёнными ($1=255)</button></div>
        </div>
        <div class="btns" style="margin:4px 0"><button class="sm pri" data-hact="bottom">Это низ – ручка касается бумаги</button></div>
        <div class="hint" style="margin-top:6px"><b>3.</b> Проверьте: плоттер нарисует волну 30 мм там, где сейчас ручка. Если линия бледная – «Прижать сильнее».</div>
        <div class="row"><label>Низ, мм <b class="hv" data-v="zDown"></b></label><div class="pair"><button class="sm" data-hact="less" title="Низ ближе к верху на 0.2 мм">Слабее</button><button class="sm" data-hact="more" title="Низ дальше от верха на 0.2 мм">Сильнее</button></div></div>
        <div class="hint" style="margin-top:8px"><b>Между линиями</b> – чтобы перо не взлетало на каждой букве и линии штриховки.</div>
        <div class="row"><label>Минимальный подъём, мм <b class="hv" data-v="shortLift"></b></label><input type="range" min="0" max="5" step="0.5" data-k="cfg:gen.shortLift" title="Подъём над бумагой на коротких переездах. 0 – всегда поднимать наверх"></div>
        <div class="row"><label>Полный подъём на переездах ≥, мм</label><input type="number" step="1" min="1" data-k="cfg:gen.liftFull" title="На такой длине переезда перо поднимается до самого верха"></div>
        <div class="row"><label>Не отрывать, если ближе, мм</label><input type="number" step="0.1" min="0" data-k="cfg:gen.noLift" title="Перо не поднимается и проводит соединяющую линию. 0 – выключено"></div>
        <div class="hint">Перо поднимается над бумагой на минимальную высоту, а на дальние переезды – до самого верха (плавно, по длине переезда). 0 – всегда поднимать наверх. «Не отрывать» проводит короткую соединяющую черту: 0.2–0.5 мм подойдёт. Для штриховки есть галочка «Без отрыва пера» в настройках заливки.</div>
        <div class="btns" style="margin:4px 0"><button class="sm pri" data-hact="wave" data-i="wave">Нарисовать пробную волну</button></div>
        <div class="btns" style="margin:4px 0"><button class="sm" data-hact="up" data-i="penup">На верх</button><button class="sm" data-hact="down" data-i="pendown">На низ</button></div>
      </div>
      <div class="hother hint" style="display:none">Перо поднимается не осью Z, а сервоприводом или своими командами – высоту настраивает «Подбор» (кнопка рядом с «Перо ↑ / ↓»).</div>
    </div>`;

  function mount(where, pos, id, title, open) {
    if (!where) return;
    const d = document.createElement('details');
    d.className = 'hbox'; d.open = open;
    d.innerHTML = `<summary>${esc(title)}</summary>` + html(id);
    where.insertAdjacentElement(pos, d);
    const c = { el: d, cv: d.querySelector('canvas') };
    cards.push(c);
    d.addEventListener('toggle', () => draw(c));
    new ResizeObserver(() => draw(c)).observe(d); // redraw when its tab becomes visible
    d.addEventListener('click', onClick);
  }

  /* ---------------------------------------------------------------- picture */
  function draw(c) {
    const tr = (text) => GP.i18n.translate(text);
    const format = (text, values) => GP.i18n.format(text, values);
    if (!c.el.open || !c.cv.offsetParent) return;
    const g = S.cfg.gen, zMode = g.mode === 'z';
    c.el.querySelector('.hz').style.display = zMode ? '' : 'none';
    c.el.querySelector('.hother').style.display = zMode ? 'none' : '';
    c.el.querySelectorAll('.hv').forEach((b) => (b.textContent = f(g[b.dataset.v])));
    { const st1 = GP.ctl && GP.ctl.connected ? GP.ctl.settings[1] : undefined, hb = c.el.querySelector('.hhold');
      hb.style.display = zMode && st1 !== undefined && +st1 !== 255 ? '' : 'none'; c.el.querySelector('.h1v').textContent = st1 ?? ''; }
    const cv = c.cv, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fbfaf7'; ctx.fillRect(0, 0, W, H);
    const up = zMode ? +g.zUp : 0, dn = zMode ? +g.zDown : -4;
    const span = Math.max(1, Math.abs(up - dn)), dir = dn <= up ? -1 : 1; // which way is "down" for this machine
    // picture coordinates: t = 0 at "верх", t = 1 at "низ" (paper)
    const top = 40, paperY = H - 34, L = 92, R = W - 10;
    const Yt = (t) => top + t * (paperY - top);
    const tOf = (z) => (z - up) / (dn - up || 1e-9);
    // paper
    ctx.fillStyle = '#e9e4d8'; ctx.fillRect(L, paperY, R - L, H - paperY);
    ctx.strokeStyle = '#b9b1a0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(L, paperY + 0.5); ctx.lineTo(R, paperY + 0.5); ctx.stroke();
    ctx.font = '11px "Segoe UI",system-ui,sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.setLineDash([4, 3]); ctx.strokeStyle = '#3d7be0'; ctx.beginPath(); ctx.moveTo(L, Yt(0) + 0.5); ctx.lineTo(R, Yt(0) + 0.5); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#3d7be0'; ctx.fillText(format('верх  Z {z}', { z: f(up) }), L - 6, Yt(0));
    ctx.fillStyle = '#d4570a'; ctx.fillText(format('низ  Z {z}', { z: f(dn) }), L - 6, paperY);
    ctx.fillStyle = '#8a8170'; ctx.fillText(tr('бумага'), L - 6, paperY + 14);
    // arrow with the distance
    ctx.strokeStyle = '#9aa0aa'; ctx.lineWidth = 1; const ax = L + 10;
    ctx.beginPath(); ctx.moveTo(ax, Yt(0) + 3); ctx.lineTo(ax, paperY - 3); ctx.moveTo(ax - 3, paperY - 8); ctx.lineTo(ax, paperY - 3); ctx.lineTo(ax + 3, paperY - 8); ctx.stroke();
    if (W > 380) { ctx.fillStyle = '#6b7280'; ctx.textAlign = 'left'; ctx.fillText(format('{n} мм', { n: f(span) }), ax + 5, (Yt(0) + paperY) / 2); }
    // pen path: travel at the top, curved descent, draw on the paper, curved lift
    const segs = [[0.22, 0.40], [0.47, 0.62], [0.74, 0.90]];
    const hopT = zMode && +g.shortLift > 0 ? Math.min(1, +g.shortLift / span) : 1;                 // короткий переезд
    const rampT = zMode && +g.shortLift > 0 ? Math.min(1, (2 * +g.shortLift) / Math.max(1, +g.liftFull || 100)) : 1; // средний (нарастание)
    const x = (t) => L + t * (R - L), yUp = Yt(0), yDn = paperY - 1.5, drop = Math.min(34, (R - L) * 0.07);
    ctx.lineWidth = 2; ctx.strokeStyle = '#3d7be0';
    ctx.beginPath(); ctx.moveTo(x(0.06), yUp);
    ctx.lineTo(x(segs[0][0]) - drop, yUp);
    ctx.bezierCurveTo(x(segs[0][0]) - drop * 0.25, yUp, x(segs[0][0]), yDn - (yDn - yUp) * 0.35, x(segs[0][0]), yDn);
    segs.forEach(([a, b], i) => {
      ctx.lineTo(x(b), yDn);
      const nx = segs[i + 1];
      if (!nx) { ctx.bezierCurveTo(x(b), yDn - (yDn - yUp) * 0.35, x(b) + drop * 0.25, yUp, x(b) + drop, yUp); return; }
      const top = i === 0 ? yDn - (yDn - yUp) * hopT : i === 1 && rampT < 1 ? yDn - (yDn - yUp) * rampT : yUp; // короткий → низко, средний → нарастание, дальние → наверх
      const m = (x(b) + x(nx[0])) / 2;
      ctx.bezierCurveTo(x(b), top, m, top, m, top);
      ctx.bezierCurveTo(m, top, x(nx[0]), top, x(nx[0]), yDn);
    });
    ctx.lineTo(x(1), yUp); ctx.stroke();
    if (zMode && +g.shortLift > 0 && hopT < 1) { ctx.font = '10px "Segoe UI",system-ui,sans-serif'; ctx.fillStyle = '#3d7be0'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(tr('коротко – низко'), x(0.435), yDn - (yDn - yUp) * hopT - 3);
      if (rampT < 1) ctx.fillText(tr('подъём растёт с длиной'), x(0.68), yDn - (yDn - yUp) * Math.min(rampT, 0.98) - 3); }
    const set = Math.abs(up - dn) >= 0.05;
    for (const [a, b] of segs) { ctx.strokeStyle = set ? '#1b1f27' : 'rgba(212,87,10,0.6)'; ctx.lineWidth = set ? 3 : 1.5; ctx.setLineDash(set ? [] : [3, 3]); ctx.beginPath(); ctx.moveTo(x(a), paperY - 1); ctx.lineTo(x(b), paperY - 1); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillStyle = '#3d7be0'; ctx.fillText(tr(W > 380 ? 'длинный переезд – наверх' : 'далеко – наверх'), R - 2, yUp - 3);
    ctx.textBaseline = 'top'; ctx.fillStyle = set ? '#1b1f27' : '#d4570a'; ctx.textAlign = 'left'; ctx.fillText(tr(set ? 'линии на бумаге' : 'низ ещё не задан'), x(segs[0][0]), paperY + 4);
    const Y = (z) => Yt(Math.max(-0.15, Math.min(1.15, tOf(z)))), zMin = -1e9, zMax = 1e9;
    // live pen
    if (GP.ctl && GP.ctl.connected && GP.penPos) {
      const p = GP.penPos(), yz = Y(Math.max(zMin, Math.min(zMax, p.z)));
      const px = x(0.12);
      ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(px, yz - 2); ctx.lineTo(px + 10, yz - 34); ctx.stroke();
      ctx.strokeStyle = '#1b1f27'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, yz); ctx.lineTo(px + 2, yz - 6); ctx.stroke(); ctx.lineCap = 'butt';
      ctx.fillStyle = '#1b1f27'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(`${p.est ? '≈' : ''}Z ${f(p.z)}`, px + 14, yz - 20);
    }
    // note under the picture
    let note = '';
    if (zMode) note = !set
      ? tr('«Низ» совпадает с «верхом» – опустите ручку до бумаги и нажмите «Это низ».')
      : format('Между линиями ручка на верху (Z {up}), рисует на Z {down} – опускается на {span} мм.', {
          up: f(up), down: f(dn), span: f(span),
        });
    c.el.querySelector('.hnote').textContent = note;
  }
  const drawAll = () => cards.forEach(draw);
  document.addEventListener('gp:language', drawAll);

  /* ---------------------------------------------------------------- actions */
  async function onClick(e) {
    const b = e.target.closest('[data-hz],[data-hact]'); if (!b) return;
    if (b.dataset.hact === 'auto') return GP.penFind.open();
    const ctl = GP.ctl;
    if (!ctl || !ctl.connected) return toast('Подключите плоттер (или «Симулятор»)', true);
    if (ctl.running) return toast('Идёт задание', true);
    const g = S.cfg.gen, run = (l) => GP.mach.run(l);
    const dirDn = (+g.zDown <= +g.zUp ? -1 : 1) * (S.cfg.mach.invZ ? 1 : 1);
    if (b.dataset.hz) { const v = { dn1: -1, dn02: -0.2, up02: 0.2, up1: 1 }[b.dataset.hz]; return ctl.jog(0, 0, v, 600).then(() => setTimeout(drawAll, 300)).catch((err) => toast(err.message, true)); }
    const act = b.dataset.hact;
    const save = () => { A.saveCfg(); cards.forEach((c) => GP.syncInputs(c.el)); A.syncInputs(document.getElementById('paneGcode')); A.regen(); drawAll(); };
    if (act === 'hold') {
      try { await ctl.setSetting(1, 255); toast('$1=255 записано: моторы больше не отключаются, ручка будет стоять там, куда её опустили. Попробуйте ▼ снова.'); } catch (err) { toast('Не удалось записать $1: ' + err.message, true); }
      return drawAll();
    }
    if (act === 'top') {
      try { await ctl.setZero('Z'); } catch (err) { return toast(err.message, true); }
      g.zUp = 0; if (Math.abs(g.zDown) < 0.05 || g.zDown > 0 && !S.cfg.mach.invZ) g.zDown = 0; save();
      return toast('Верх запомнен (Z = 0). Теперь опускайте ручку кнопками со стрелкой вниз до бумаги и нажмите «Это низ».');
    }
    if (act === 'bottom') {
      await new Promise((r) => setTimeout(r, 400));
      const z = +GP.penPos().z;
      if (Math.abs(z - g.zUp) < 0.05) return toast('Ручка на той же высоте, что и верх – сначала опустите её кнопками со стрелкой вниз', true);
      g.zDown = +z.toFixed(2); save();
      await run(GP.mach.penLines(false));
      return toast(`Низ запомнен: Z ${f(z)}. Ручка поднята обратно. Нажмите «Нарисовать пробную волну».`);
    }
    if (act === 'more' || act === 'less') {
      const d = dirDn === 0 ? -1 : dirDn; g.zDown = +(+g.zDown + (act === 'more' ? d : -d) * 0.2).toFixed(2); save();
      return toast(`Низ: Z ${f(g.zDown)}`);
    }
    if (act === 'up') return run(GP.mach.penLines(false));
    if (act === 'down') return run(GP.mach.penLines(true));
    if (act === 'wave') {
      const p = GP.penPos(), F = GP.fieldArea(), len = 30, amp = 3;
      let x0 = p.x, y0 = p.y;
      if (x0 + len > F.x1) x0 = F.x1 - len;
      if (x0 < F.x0) x0 = F.x0;
      if (y0 - amp < F.y0) y0 = F.y0 + amp; if (y0 + amp > F.y1) y0 = F.y1 - amp;
      if (F.x1 - F.x0 < len || F.y1 - F.y0 < 2 * amp) return toast('Поле слишком маленькое для пробной волны', true);
      const pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60; pts.push([x0 + t * len, y0 + amp * Math.sin(t * Math.PI * 4)]); }
      const fx = (n) => n.toFixed(3);
      const lines = [...GP.mach.penLines(false), 'G90', `G0 X${fx(pts[0][0])} Y${fx(pts[0][1])}`, ...GP.mach.penLines(true), ...pts.slice(1).map((q, i) => `G1 X${fx(q[0])} Y${fx(q[1])}` + (i ? '' : ` F${+g.feedDraw || 1500}`)), ...GP.mach.penLines(false)];
      toast('Рисую пробную волну 30 мм…');
      await run(lines);
      toast('Готово. Линия бледная или с разрывами – «Сильнее». Ручка царапает или рвёт бумагу – «Слабее».');
    }
  }

  /* ---------------------------------------------------------------- mount: control tab + G-code tab */
  const penRow = document.getElementById('bPenUp') && document.getElementById('bPenUp').closest('.btns');
  mount(penRow, 'afterend', 'hcardCtl', 'Высота пера – настроить с картинкой', false);
  const zBlock = document.querySelector('#paneGcode [data-show="cfg:gen.mode=z"]');
  if (zBlock) {
    // advanced Z options go under "Дополнительно", the simple card goes first
    const adv = document.createElement('details'); adv.className = 'hadv';
    adv.innerHTML = '<summary>Дополнительно: точные значения Z</summary>';
    while (zBlock.firstChild) adv.appendChild(zBlock.firstChild);
    zBlock.appendChild(adv);
    mount(zBlock, 'afterbegin', 'hcardGc', 'Высота пера', true);
  }

  const st = document.createElement('style');
  st.textContent = '.hbox{border:1px solid var(--line2);border-radius:12px;padding:2px 12px 8px;margin:8px 0;background:var(--panel2)}.hbox>summary{font-weight:600;font-size:12.5px;color:var(--lab);padding:6px 0;cursor:pointer}.hbox input[type=range]{height:var(--h)}.hbox .row{grid-template-columns:minmax(0,1fr) 120px}.hv{color:var(--txt);font-weight:600}.hadv{margin-top:6px}.hauto{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:8px 10px;margin:2px 0 4px;border-radius:9px;background:color-mix(in srgb,var(--acc) 8%,transparent);border:1px solid color-mix(in srgb,var(--acc) 22%,var(--line))}.hauto .hint{margin:2px 0 0}.hauto button{flex:none;white-space:nowrap;width:auto;padding:0 12px}';
  document.head.appendChild(st);

  document.addEventListener('input', (e) => {
    const k = (e.target.dataset && e.target.dataset.k) || '';
    if (/^cfg:gen\.(zUp|zDown|mode|shortLift|liftFull|noLift)$/.test(k)) { cards.forEach((c) => GP.syncInputs(c.el)); A.syncInputs(document.getElementById('paneGcode')); drawAll(); }
  });
  GP.ctl && GP.ctl.on('settings', () => drawAll());
  const prev = GP.onProgramChanged; GP.onProgramChanged = () => { if (prev) prev(); drawAll(); };
  GP.ctl && GP.ctl.on('status', () => { if (cards.some((c) => c.el.open)) { if (!drawAll._q) drawAll._q = requestAnimationFrame(() => { drawAll._q = 0; drawAll(); }); } });
  setInterval(() => { if (GP.ctl && GP.ctl.connected && !GP.ctl.gotStatus) drawAll(); }, 500);
  new ResizeObserver(drawAll).observe(document.body);
  cards.forEach((c) => GP.syncInputs(c.el));
  setTimeout(drawAll, 0);
})();
