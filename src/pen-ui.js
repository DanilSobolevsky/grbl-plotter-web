/* Pen-lift setup wizard: try the three usual ways a plotter lifts its pen (Z axis, servo on the spindle PWM,
   custom commands), watch the machine, keep the one that works. */
(function () {
  const GP = globalThis.GP, { $, esc } = GP.ui, A = GP.app, S = A.S, toast = A.toast;
  const f = (n) => +(+n).toFixed(3);

  function open() {
    const g = S.cfg.gen;
    const d = GP.dialog(`
      <h3 style="margin-top:0">Подбор подъёма пера</h3>
      <p class="hint">Подключитесь к станку и нажимайте «Вверх» / «Вниз» у каждого способа – смотрите на ручку. У того способа, при котором ручка действительно поднимается и опускается, нажмите «Использовать». Перед пробой на Z подведите перо к бумаге и нажмите «Ноль Z» на вкладке «Управление».</p>
      <div class="penm" data-m="z">
        <b>1. Ось Z</b> <span class="hint">шаговый или серво-привод оси Z</span>
        <div class="hint" style="margin:4px 0">Верх – там, где вы поставили ручку. Нажмите «Это верх», опустите ручку кнопками «мм» вниз до бумаги и нажмите «Это низ».</div>
        <div class="btns"><button class="sm" data-act="ztop">Это верх (Ноль Z)</button><button class="sm" data-act="zj" data-v="-1" data-i="heightdown">1 мм</button><button class="sm" data-act="zj" data-v="-0.2" data-i="heightdown">0,2</button><button class="sm" data-act="zj" data-v="0.2" data-i="heightup">0,2</button><button class="sm" data-act="zbot">Это низ</button></div>
        <div class="row"><label>Верх, Z мм</label><input type="number" step="0.1" data-f="zUp" value="${f(g.zUp)}"></div>
        <div class="row"><label>Низ (бумага), Z мм</label><input type="number" step="0.1" data-f="zDown" value="${f(g.zDown)}"></div>
        <div class="btns"><button class="sm" data-act="up" data-i="penup">На верх</button><button class="sm" data-act="down" data-i="pendown">На низ</button><button class="sm pri" data-act="use">Использовать</button></div>
        <div class="hint">Станок не двигается или отвечает ошибкой – оси Z нет, берите способ 2 или 3. Ручка опускается и тут же возвращается – станок отключает моторы после движения: запишите <b>$1=255</b> (кнопка в Управление → «Высота пера»). С картинкой и пробной волной – там же.</div>
      </div>
      <div class="penm" data-m="servo">
        <b>2. Серво (ШИМ шпинделя, M3 S…)</b> <span class="hint">типично для самодельных плоттеров</span>
        <div class="row"><label>S вверху</label><input type="number" step="10" data-f="servoUp" value="${f(g.servoUp)}"></div>
        <div class="row"><label>S внизу</label><input type="number" step="10" data-f="servoDown" value="${f(g.servoDown)}"></div>
        <div class="row"><label>Пробное S</label><input type="number" step="10" data-f="sTry" value="500"><button class="sm" data-act="try" style="margin-left:6px">Послать</button></div>
        <div class="btns"><button class="sm" data-act="up" data-i="penup">Вверх</button><button class="sm" data-act="down" data-i="pendown">Вниз</button><button class="sm pri" data-act="use">Использовать</button></div>
        <div class="hint">Подберите «S вверху» и «S внизу», посылая пробные значения (0…1000), запишите значения в поля.</div>
      </div>
      <div class="penm" data-m="custom">
        <b>3. Свои команды</b> <span class="hint">любые G-коды / M-коды</span>
        <div class="row"><label>Готовый вариант</label><select data-f="preset"><option value="">—</option>
          <option value="M5|M3 S1000">M5 / M3 S1000</option><option value="M3 S0|M3 S1000">M3 S0 / M3 S1000</option><option value="M9|M8">M9 / M8 (охлаждение)</option><option value="M5|M4 S1000">M5 / M4 S1000</option></select></div>
        <div class="row full"><label>Перо ВВЕРХ (по строке)</label><textarea rows="2" data-f="penUpCmd">${esc(g.penUpCmd)}</textarea></div>
        <div class="row full"><label>Перо ВНИЗ (по строке)</label><textarea rows="2" data-f="penDownCmd">${esc(g.penDownCmd)}</textarea></div>
        <div class="row"><label>Пауза после, с</label><input type="number" step="0.05" data-f="customDelay" value="${f(g.customDelay)}"></div>
        <div class="btns"><button class="sm" data-act="up" data-i="penup">Вверх</button><button class="sm" data-act="down" data-i="pendown">Вниз</button><button class="sm pri" data-act="use">Использовать</button></div>
      </div>
      <style>.penm{border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin:8px 0}.penm .row{margin:4px 0}.penm textarea{width:100%;box-sizing:border-box}</style>`);
    const val = (box, k) => { const e = box.querySelector(`[data-f="${k}"]`); return e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' ? e.value : +e.value; };
    const lines = (box, up) => {
      const m = box.dataset.m, split = (s) => String(s || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      if (m === 'z') return up ? ['G90', `G0 Z${f(val(box, 'zUp'))}`] : ['G90', `G1 Z${f(val(box, 'zDown'))} F${f(g.feedPlunge)}`];
      if (m === 'servo') return [`${g.servoOn || 'M3'} S${f(val(box, up ? 'servoUp' : 'servoDown'))}`];
      return split(val(box, up ? 'penUpCmd' : 'penDownCmd'));
    };
    d.querySelector('[data-f="preset"]').onchange = (e) => {
      if (!e.target.value) return; const [u, dn] = e.target.value.split('|'), b = e.target.closest('.penm');
      b.querySelector('[data-f="penUpCmd"]').value = u; b.querySelector('[data-f="penDownCmd"]').value = dn;
    };
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const box = b.closest('.penm'), act = b.dataset.act;
      if (act === 'use') {
        const m = box.dataset.m;
        if (m === 'z') Object.assign(g, { mode: 'z', zUp: val(box, 'zUp'), zDown: val(box, 'zDown') });
        else if (m === 'servo') Object.assign(g, { mode: 'servo', servoUp: val(box, 'servoUp'), servoDown: val(box, 'servoDown') });
        else Object.assign(g, { mode: 'custom', penUpCmd: val(box, 'penUpCmd'), penDownCmd: val(box, 'penDownCmd'), customDelay: val(box, 'customDelay') });
        A.saveCfg(); A.syncInputs(document);
        const sel = document.querySelector('[data-k="cfg:gen.mode"]'); if (sel) sel.dispatchEvent(new Event('input', { bubbles: true })); else A.regen();
        d.close();
        return toast('Способ подъёма пера сохранён: ' + { z: 'ось Z', servo: 'серво (M3 S…)', custom: 'свои команды' }[m] + '. Кнопки «Перо ↑ / ↓» теперь работают так же.');
      }
      if (!GP.ctl || !GP.ctl.connected) return toast('Нет подключения к станку (можно проверить на «Симуляторе»)', true);
      if (act === 'zj') { return GP.ctl.jog(0, 0, +b.dataset.v, 600).catch((err) => toast(err.message, true)); }
      if (act === 'ztop') { try { await GP.ctl.setZero('Z'); box.querySelector('[data-f="zUp"]').value = 0; toast('Верх = Z 0. Опускайте ручку кнопками вниз до бумаги и нажмите «Это низ».'); } catch (err) { toast(err.message, true); } return; }
      if (act === 'zbot') { await new Promise((r) => setTimeout(r, 400)); const z = +GP.penPos().z; box.querySelector('[data-f="zDown"]').value = +z.toFixed(2); toast(`Низ = Z ${+z.toFixed(2)}. Проверьте «▲ на верх / ▼ на низ» и нажмите «Использовать».`); return; }
      if (GP.ctl.running) return toast('Идёт задание', true);
      const cmds = act === 'try' ? [`${g.servoOn || 'M3'} S${f(val(box, 'sTry'))}`] : lines(box, act === 'up');
      if (!cmds.length) return toast('Нет команд для отправки', true);
      try { await GP.ctl.cmds(cmds); toast('Отправлено: ' + cmds.join(' ; ')); } catch (err) { toast(`Станок ответил ошибкой на «${cmds.join(' ; ')}»: ${err.message}`, true); }
    });
  }

  /* entry points: control tab (next to Перо ↑/↓) and the tool section of the G-code tab */
  const b1 = document.createElement('button'); b1.id = 'bPenWiz'; b1.textContent = 'Подбор'; b1.dataset.i = 'gear'; b1.title = 'Подобрать способ подъёма пера'; b1.onclick = open;
  const dn = $('#bPenDn'); if (dn) dn.insertAdjacentElement('afterend', b1);
  const sel = document.querySelector('[data-k="cfg:gen.mode"]');
  if (sel) { const row = sel.closest('.row') || sel.parentElement, b2 = document.createElement('button'); b2.className = 'sm'; b2.textContent = 'Подобрать способ подъёма пера…'; b2.dataset.i = 'gear'; b2.style.cssText = 'margin:4px 0 8px'; b2.onclick = open; row.insertAdjacentElement('afterend', b2); }
  GP.penWizard = open;
})();
