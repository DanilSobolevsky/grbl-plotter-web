/* "Where is the pen really?"
   A GRBL board reboots when the USB port opens and then believes it stands at 0,0,0 wherever the carriage really is.
   This module tracks whether the shown position is tied to reality and offers ways to tie it:
   restore the last known position (carriage not moved), pen at the corner, click on the preview, read the plotter's
   own rulers, or homing ($H) if the plotter has limit switches. */
(function () {
  const GP = globalThis.GP, { $, esc } = GP.ui, A = GP.app, S = A.S, toast = A.toast, ctl = GP.ctl, pv = GP.preview;
  const KEY = 'grbl-plotter-lastpos';
  let ref = false;           // true = shown position matches the real carriage
  let checkFirst = false;    // first status after connect/boot: decide whether the board kept its position
  let pick = null;
  const f1 = (v) => (+v).toFixed(1);
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
  const save = () => { try { const st = ctl.status; localStorage.setItem(KEY, JSON.stringify({ w: st.wpos, m: ctl._raw ? ctl._raw.mpos : st.mpos, t: Date.now() })); } catch (e) {} };

  /* ---------------------------------------------------------------- UI: status line in "Позиция" + banner over the preview */
  const dro = $('#dX').closest('.dro');
  const line = document.createElement('div');
  line.className = 'refline';
  line.innerHTML = '<span class="refst"></span><button class="sm" id="refBtn">Привязать…</button>';
  dro.insertAdjacentElement('beforebegin', line);
  const banner = document.createElement('div');
  banner.id = 'refBanner';
  banner.innerHTML = `<div class="rb-t">Где сейчас ручка? После подключения плата перезагрузилась и считает, что стоит в нуле. Привяжите положение, чтобы ручка на экране совпадала с настоящей.</div>
    <div class="rb-b"><button class="sm pri" data-ref="restore"></button><button class="sm" data-ref="corner">Ручка в углу (0, 0)</button><button class="sm" data-ref="pick">Указать на превью</button><span class="hint" style="align-self:center">или перетащите прицел мышью</span><button class="sm" data-ref="home">Домой ($H)</button><button class="sm" data-ref="more">Другие способы…</button><button class="sm" data-ref="hide" data-i="close" title="Скрыть" aria-label="Скрыть"></button></div>`;
  $('#stage').appendChild(banner);
  const st = document.createElement('style');
  st.textContent = `.refline{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:12px}.refline .refst{flex:1;color:var(--mut)}.refline .refst.ok{color:var(--ok)}.refline .refst.bad{color:var(--warn)}
    #refBanner{position:absolute;left:50%;bottom:64px;transform:translateX(-50%);width:min(680px,calc(100% - 20px));background:var(--panel);border:1px solid color-mix(in srgb,var(--warn) 45%,var(--line));border-left:4px solid var(--warn);border-radius:11px;padding:10px 12px;display:none;z-index:5;box-shadow:var(--shadow)}
    #refBanner .rb-t{color:var(--txt);font-size:12.5px;line-height:1.4}#refBanner .rb-b{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}#refBanner .rb-b button{flex:0 1 auto}`;
  document.head.appendChild(st);
  let hidden = false;

  function render() {
    const c = ctl.connected, s = line.querySelector('.refst');
    line.style.display = c ? '' : 'none';
    const live = c && ctl.gotStatus;
    if (!c) { s.textContent = ''; }
    else if (ref) { s.className = 'refst ok'; s.textContent = live ? 'Положение ручки привязано к реальному' : 'Привязано (позиция считается по командам – станок не присылает свою)'; }
    else { s.className = 'refst bad'; s.textContent = 'Настоящее положение ручки неизвестно'; }
    const last = load();
    const rb = banner.querySelector('[data-ref="restore"]');
    rb.style.display = last && last.w ? '' : 'none';
    if (last && last.w) rb.textContent = GP.i18n.format('Ручку не двигали – вернуть X {x} Y {y}', { x: f1(last.w.x), y: f1(last.w.y) });
    banner.querySelector('[data-ref="home"]').style.display = +ctl.settings[22] === 1 ? '' : 'none';
    banner.style.display = c && !ref && !hidden ? 'block' : 'none';
  }
  document.addEventListener('gp:language', render);

  /* ---------------------------------------------------------------- reference actions */
  const setRef = (msg) => { ref = true; hidden = false; save(); render(); if (msg) toast(msg); GP.preview.draw(); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function setPos(x, y, z) { // tell GRBL: "the pen is here" → work coordinates; the machine does not move
    if (!ctl.connected) throw new Error('нет подключения к станку');
    const stt = () => ctl.status.state;
    // states in which GRBL rejects G10: wake up / unlock first
    if (stt() === 'Sleep') { toast('Моторы были выключены – включаю (мягкий сброс)…'); ctl.softReset(); for (let t = 0; t < 30 && stt() === 'Sleep'; t++) await wait(150); await wait(300); }
    if (/Alarm/.test(stt())) { toast('Станок был в тревоге (Alarm) – снимаю блокировку $X'); await ctl.cmd('$X'); await wait(200); }
    for (let t = 0; t < 40 && /Run|Jog|Home/.test(stt()); t++) await wait(100);
    if (/Hold|Door/.test(stt())) throw new Error(`станок на паузе (${stt()}) – нажмите «Продолжить» или «Стоп»`);
    const w = []; if (x !== undefined) w.push('X' + (+x).toFixed(3)); if (y !== undefined) w.push('Y' + (+y).toFixed(3)); if (z !== undefined) w.push('Z' + (+z).toFixed(3));
    try { await ctl.cmd('G10 L20 P1 ' + w.join(' ')); }
    catch (e) { throw new Error(`станок отклонил команду G10 (${e.message}${/error:9/.test(e.message) ? ' – станок заблокирован, нажмите $X' : ''})`); }
    await ctl.cmd('$#').catch(() => {});
    if (ctl.status.state !== 'Idle') ctl.write('?');
    await wait(450);
    // show work coordinates – machine coordinates do not change when the position is set
    if (S.cfg.mach.coords === 'machine') { S.cfg.mach.coords = 'work'; A.saveCfg(); const b = document.querySelector('#coordSeg [data-c="work"]'); if (b) b.click(); toast('Счётчик переключён на «Рабочие»: в «Станка» цифры после привязки не меняются.'); }
    // check that it took effect
    const p = GP.penPos(), bad = (x !== undefined && Math.abs(p.x - x) > 0.6) || (y !== undefined && Math.abs(p.y - y) > 0.6);
    if (bad) throw new Error(`станок ответил «ok», но сообщает X ${f1(p.x)} Y ${f1(p.y)} вместо X ${f1(x)} Y ${f1(y)}. Проверьте вкладку «Консоль» и пришлите снимок`);
  }
  async function act(kind) {
    if (!ctl.connected) return toast('Нет подключения к станку', true);
    if (ctl.running) return toast('Идёт задание', true);
    try {
      if (kind === 'hide') { hidden = true; return render(); }
      if (kind === 'restore') { const l = load(); if (!l) return; await setPos(l.w.x, l.w.y, l.w.z); return setRef(`Положение восстановлено: X ${f1(l.w.x)} Y ${f1(l.w.y)} Z ${f1(l.w.z)}`); }
      if (kind === 'corner') { await setPos(0, 0); return setRef('Ручка в углу = X 0 Y 0. Теперь положение на экране совпадает с настоящим.'); }
      if (kind === 'home') { toast('Поиск дома ($H)…'); await ctl.cmd('$H'); await ctl.cmd('$#').catch(() => {}); return setRef('Станок нашёл дом по концевикам – положение точное.'); }
      if (kind === 'pick') return startPick();
      if (kind === 'more') return dialog();
    } catch (e) { toast('Не получилось: ' + e.message, true); }
  }
  banner.addEventListener('click', (e) => { const b = e.target.closest('[data-ref]'); if (b) act(b.dataset.ref); });
  $('#refBtn').onclick = () => dialog();

  /* click on the 2D preview = "the pen is here" */
  function startPick() {
    if (GP.view3d && GP.view3d.on) GP.view3d.toggle(false);
    const prevClick = pv.onClick;
    pick = { prevClick };
    pv.cv.style.cursor = 'copy';
    toast('Щёлкните на превью то место листа, где сейчас стоит ручка (Esc – отмена)');
    pv.onClick = async (x, y) => {
      endPick();
      try { await setPos(+x.toFixed(1), +y.toFixed(1)); setRef(`Ручка привязана: X ${f1(x)} Y ${f1(y)}`); } catch (e) { toast(e.message, true); }
    };
  }
  function endPick() { if (!pick) return; pv.onClick = pick.prevClick; pv.cv.style.cursor = ''; pick = null; }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pick) { endPick(); toast('Отменено'); } });

  function dialog() {
    const last = load(), homing = +ctl.settings[22] === 1, pins = ctl.status.pins || '';
    const lastText = last ? GP.i18n.format('Последнее известное положение: X {x} Y {y} Z {z} ({date})', {
      x: f1(last.w.x), y: f1(last.w.y), z: f1(last.w.z), date: new Date(last.t).toLocaleString(GP.i18n.language),
    }) : 'Сохранённого положения пока нет.';
    const d = GP.dialog(`<h3 style="margin-top:0">Где сейчас ручка на самом деле</h3>
      <p class="hint" style="max-width:600px">Когда программа подключается, плата плоттера перезагружается и «забывает», где стоит каретка. Выберите удобный способ сказать ей настоящее положение. После этого ручка на экране (и в 3D) двигается вместе с настоящей.</p>
      <div class="refopt"><b>Ручку не двигали с прошлого раза</b><div class="hint">${lastText}</div><div class="btns"><button data-r="restore" ${last ? '' : 'disabled'}>Вернуть последнее положение</button></div></div>
      <div class="refopt"><b>Подвести ручку в угол листа</b><div class="hint">Кнопками перемещения подведите ручку в левый нижний угол листа (0, 0) и нажмите.</div><div class="btns"><button data-r="corner">Ручка в углу (0, 0)</button></div></div>
      <div class="refopt"><b>По линейкам на самом плоттере</b><div class="hint">Посмотрите, напротив каких цифр на плоттере стоит ручка, и введите их в сантиметрах.</div>
        <div class="row"><label>X, см (короткая ось 1…21)</label><input type="number" step="0.1" id="rX"></div><div class="row"><label>Y, см (длинная ось 1…30)</label><input type="number" step="0.1" id="rY"></div>
        <div class="btns"><button data-r="rulers">Ручка здесь</button></div></div>
      <div class="refopt"><b>Указать на превью</b><div class="hint">Щёлкните на экране то место листа, где стоит ручка, или просто перетащите прицел ручки мышью. Станок при этом не двигается.</div><div class="btns"><button data-r="pick">Указать на превью</button></div></div>
      <div class="refopt"><b>Домой по концевикам ($H)</b><div class="hint">${homing ? 'Самый точный способ: каретка сама едет к концевикам и знает своё положение.' : 'Выключено в станке ($22=0). Если у плоттера есть концевики, можно включить: $22=1 на вкладке «Настройки».'}${/[XY]/.test(pins) ? ` Сейчас станок сообщает <b>Pn:${esc(pins)}</b> – концевики ${esc(pins.replace(/[^XYZ]/g, ''))} нажаты. Если каретка не стоит в углу, концевики, скорее всего, инвертированы (параметр $5).` : ''}</div><div class="btns"><button data-r="home" ${homing ? '' : 'disabled'}>Домой ($H)</button></div></div>
      <style>.refopt{border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin:8px 0;max-width:600px}.refopt .btns{margin:6px 0 0}</style>`);
    const p = GP.penPos ? GP.penPos() : { x: 0, y: 0 };
    d.querySelector('#rX').value = (p.x / 10).toFixed(1); d.querySelector('#rY').value = (p.y / 10).toFixed(1);
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-r]'); if (!b) return;
      const r = b.dataset.r;
      if (r === 'rulers') {
        const x = parseFloat(d.querySelector('#rX').value) * 10, y = parseFloat(d.querySelector('#rY').value) * 10;
        if (!isFinite(x) || !isFinite(y)) return toast('Введите оба числа', true);
        d.close();
        if (!ctl.connected) return toast('Нет подключения к станку', true);
        try { await setPos(x, y); setRef(`Ручка привязана по линейкам: X ${f1(x)} Y ${f1(y)} мм`); } catch (err) { toast(err.message, true); }
        return;
      }
      d.close(); act(r);
    });
  }

  /* ---------------------------------------------------------------- tracking */
  ctl.on('connection', (c) => { if (c) { ref = false; hidden = false; checkFirst = true; } else { if (ref) save(); endPick(); } render(); });
  ctl.on('boot', (b) => { if (b.soft && ref) { checkFirst = false; return render(); } ref = false; hidden = false; checkFirst = true; render(); });
  ctl.on('status', () => {
    if (checkFirst && ctl.gotStatus) {
      checkFirst = false;
      const l = load(), m = ctl._raw ? ctl._raw.mpos : ctl.status.mpos;
      const moved = !l || !l.m || Math.abs(m.x - l.m.x) > 0.02 || Math.abs(m.y - l.m.y) > 0.02;
      const zero = Math.abs(m.x) < 1e-6 && Math.abs(m.y) < 1e-6 && Math.abs(m.z) < 1e-6;
      if (!moved && !zero) { ref = true; toast('Плата не перезагружалась и помнит положение – ручка привязана.'); }
    }
    if (ref && ctl.gotStatus && ctl.status.state === 'Idle') { if (!render._t || Date.now() - render._t > 1000) { render._t = Date.now(); save(); } }
    render();
  });
  ctl.on('alarm', () => { ref = false; render(); });
  // zero buttons / homing button / field corners also tie the position
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#bHome, [data-zero="XY"], [data-zero="XYZ"], #fC1');
    if (!b || !ctl.connected) return;
    setTimeout(() => setRef(null), 600);
  }, true);
  // shown pen: yellow «≈» while the real position is unknown
  const pset = pv.setTool.bind(pv);
  pv.setTool = (x, y, z, est, down) => pset(x, y, z, est || (x !== null && ctl.connected && !ref), down);
  // drag the crosshair on the preview to where the pen really is → only the program's idea of the position changes
  pv.onToolDrop = async (x, y) => {
    if (!ctl.connected) return;
    if (ctl.running) return toast('Идёт задание – положение сейчас менять нельзя', true);
    try { await setPos(x, y); setRef(`Положение ручки задано: X ${f1(x)} Y ${f1(y)} мм. Станок не двигался.`); }
    catch (e) { toast('Не удалось задать положение: ' + e.message, true); }
  };
  GP.ref = { get ok() { return ref; }, dialog, render };
  render();
})();
