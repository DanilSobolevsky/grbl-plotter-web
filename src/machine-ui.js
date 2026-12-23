/* Machine panel: connection, DRO, jog, job control, overrides, console, $ settings, height map, camera, gamepad. */
(function () {
  const GP = globalThis.GP, G = GP.geom, C = GP.gcode;
  const { $, $$, esc, N, T, CK, SEL, TA, SH, syncInputs } = Object.assign({}, GP.ui, { syncInputs: GP.syncInputs });
  const S = GP.S, toast = GP.toast, preview = GP.preview;

  const ctl = (GP.ctl = new GP.GrblController({ rxSize: S.cfg.mach.rxSize, stopOnError: S.cfg.mach.stopOnError }));

  const openRight = (function () {
    const items = [['paneCtl', 'Управление'], ['paneCon', 'Консоль'], ['paneSet', 'Настройки'], ['paneHm', 'Рельеф'], ['paneCam', 'Камера']];
    const bar = $('#rightTabs');
    bar.innerHTML = items.map(([id, l]) => `<button data-t="${id}">${l}</button>`).join('');
    const open = (id) => { bar.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === id)); items.forEach(([i]) => $('#' + i).classList.toggle('on', i === id)); };
    bar.onclick = (e) => { const b = e.target.closest('button'); if (b) open(b.dataset.t); };
    open('paneCtl');
    return open;
  })();

  /* ------------------------------------------------------------------ control pane */
  $('#paneCtl').innerHTML = `
    <div class="row"><label>Скорость порта</label><select data-k="cfg:mach.baud"><option>9600</option><option>57600</option><option>115200</option><option>230400</option><option>250000</option><option>460800</option></select></div>
    <h4>Позиция</h4>
    <div class="dro"><span class="ax">X</span><div class="val" id="dX">—</div><button class="sm" data-z="X">0</button></div>
    <div class="dro"><span class="ax">Y</span><div class="val" id="dY">—</div><button class="sm" data-z="Y">0</button></div>
    <div class="dro"><span class="ax">Z</span><div class="val" id="dZ">—</div><button class="sm" data-z="Z">0</button></div>
    <div class="row" style="grid-template-columns:1fr 1fr;gap:6px"><div class="seg" id="coordSeg"><button data-c="work">Рабочие</button><button data-c="machine">Станка</button></div><div class="hint" id="dInfo" style="text-align:right"></div></div>
    <h4>Задание</h4>
    <div class="btns"><button class="pri" id="jSend" data-i="play">Отправить</button><button id="jPause" data-i="pause">Пауза</button><button id="jResume" data-i="resume">Продолжить</button><button class="dng" id="jStop" data-i="stop">Стоп</button></div>
    <div class="progress"><i id="jBar"></i></div><div class="hint" id="jText" style="margin-top:4px">Нет задания</div>
    <div class="btns"><button id="bFrame" data-i="frame" title="Обвести габариты задания пером вверху">Рамка</button><button id="bPenUp" data-i="penup" title="Поднять перо">Поднять</button><button id="bPenDn" data-i="pendown" title="Опустить перо">Опустить</button></div>
    <h4>Станок</h4>
    <div class="btns"><button id="bHome" data-i="home">Домой $H</button><button id="bUnlock" data-i="unlock">$X</button><button id="bReset" data-i="rotate">Сброс</button></div>
    <div class="btns"><button data-zero="XY">Ноль XY</button><button data-zero="Z">Ноль Z</button><button data-zero="XYZ">Ноль всё</button><button id="bGoZero" data-i="target">К 0,0</button></div>
    <h4>Ручное перемещение</h4>
    <div class="jogpad" id="jogpad">
      <div class="jog-group"><span class="jog-caption">XY</span><div class="jog-xy">
        <span></span><button data-d="0,1,0" data-i="up" aria-label="Y вперёд" title="Y+"><span>Y+</span></button><span></span>
        <button data-d="-1,0,0" data-i="prev" aria-label="X влево" title="X−"><span>X−</span></button><button data-d="0,0,0" id="jogStop" data-i="stop" title="Стоп джоггинга" aria-label="Стоп"></button><button data-d="1,0,0" data-i="next" aria-label="X вправо" title="X+"><span>X+</span></button>
        <span></span><button data-d="0,-1,0" data-i="down" aria-label="Y назад" title="Y−"><span>Y−</span></button><span></span>
      </div></div>
      <div class="jog-group"><span class="jog-caption">Z</span><div class="jog-z">
        <button data-d="0,0,1" data-i="up" title="Z вверх (PgUp)"><span>Z+</span></button>
        <button data-d="0,0,-1" data-i="down" title="Z вниз (PgDn)"><span>Z−</span></button>
      </div></div>
    </div>
    <div class="row" style="grid-template-columns:50px 1fr"><label>Шаг</label><div class="seg" id="stepSeg">${[0.1, 1, 10, 50].map((v) => `<button data-s="${v}">${v}</button>`).join('')}</div></div>
    ${N('cfg:mach.jogStep', 'Свой шаг, мм', 0.1)}${N('cfg:mach.jogFeed', 'Подача джоггинга, мм/мин')}
    ${CK('cfg:mach.continuous', 'Непрерывно, пока нажата кнопка / клавиша')}
    ${CK('cfg:mach.clickMove', 'Alt+клик по холсту → ехать в точку')}
    <details id="dirBox"><summary style="cursor:pointer;font-weight:600;padding:5px 0">Направление осей (стрелка едет не туда)</summary>
      <div class="hint">Если на настоящем станке ось идёт в обратную сторону, рисунок тоже получится зеркальным. Исправьте это здесь – меняется параметр станка <b>$3</b> (запоминается в контроллере). Нужно подключение.</div>
      <div class="btns"><button id="dirX" data-i="swap">X</button><button id="dirY" data-i="swap">Y</button><button id="dirZ" data-i="swap">Z</button></div>
      <div id="dirState" class="hint"></div>
      <div class="hint"><b>Если $3 не помогает</b> (прошивка его игнорирует) – включите программную инверсию: программа сама отправляет эту ось с обратным знаком и разворачивает ответы станка. Включайте <u>либо $3, либо это</u>, не оба сразу.</div>
      ${CK('cfg:mach.invX', 'Программно: X наоборот')}${CK('cfg:mach.invY', 'Программно: Y наоборот')}${CK('cfg:mach.invZ', 'Программно: Z наоборот')}
    </details>
    <h4>Коррекции</h4>
    <div class="row" style="grid-template-columns:70px 1fr"><label>Подача <b id="ovF">100</b>%</label><div class="seg" data-ov="f"><button data-a="dec10">−10</button><button data-a="dec1">−1</button><button data-a="reset">100</button><button data-a="inc1">+1</button><button data-a="inc10">+10</button></div></div>
    <div class="row" style="grid-template-columns:70px 1fr"><label>Холост. <b id="ovR">100</b>%</label><div class="seg" data-ov="r"><button data-a="quarter">25</button><button data-a="half">50</button><button data-a="reset">100</button></div></div>
    <div class="row" style="grid-template-columns:70px 1fr"><label>Шпиндель <b id="ovS">100</b>%</label><div class="seg" data-ov="s"><button data-a="dec10">−10</button><button data-a="reset">100</button><button data-a="inc10">+10</button><button data-a="toggle">вкл/выкл</button></div></div>
    <h4>Макросы</h4><div id="macroList"></div><div class="btns"><button class="sm" id="macroAdd">+ Макрос</button></div>
    <h4>Касание Z (зонд)</h4>
    ${N('cfg:mach.probeDepth', 'Глубина поиска, мм')}${N('cfg:mach.probeFeed', 'Подача, мм/мин')}${N('cfg:mach.probeThick', 'Толщина щупа, мм', 0.01)}
    <div class="btns"><button id="bProbe">Найти поверхность и обнулить Z</button></div>
    <h4>Прочее</h4>
    ${N('cfg:mach.rxSize', 'Буфер стримера, байт', 1)}${CK('cfg:mach.stopOnError', 'Останавливать задание при error:')}
  `;

  const setBtns = () => {
    const c = ctl.connected, j = ctl.job, run = ctl.running;
    $('#jSend').disabled = !c || run || !S.lines.length;
    $('#jPause').disabled = !(j && j.state === 'running');
    $('#jResume').disabled = !(j && (j.state === 'paused' || j.state === 'error')) && !/Hold|Door/.test(ctl.status.state);
    $('#jStop').disabled = !c || !(run || /Run|Hold|Jog|Home/.test(ctl.status.state));
    $$('#paneCtl [data-zero], #paneCtl [data-z], #bHome, #bUnlock, #bReset, #bGoZero, #bFrame, #bPenUp, #bPenDn, #bProbe, #jogpad button').forEach((b) => (b.disabled = !c));
  };
  GP.onProgramChanged = setBtns;

  /* connection */
  $('#btnConnect').onclick = async () => {
    if (ctl.connected) return ctl.disconnect();
    if (!('serial' in navigator)) return toast('Web Serial не поддерживается этим браузером. Используйте Chrome/Edge (HTTPS или file://).', true);
    try {
      const port = (GP.lastPort = await navigator.serial.requestPort());
      ctl.rxSize = S.cfg.mach.rxSize; ctl.stopOnError = S.cfg.mach.stopOnError;
      await ctl.connect(new GP.WebSerialTransport(port, +S.cfg.mach.baud));
    } catch (e) {
      if (e.name === 'NotFoundError') return;
      let hint = '';
      if (e.name === 'NetworkError' || /Failed to open/i.test(e.message))
        hint = '\nПорт занят или недоступен: закройте другие программы, держащие COM-порт (GRBL-Plotter, UGS, Arduino IDE/монитор порта, другие вкладки с этим приложением), затем выдерните и вставьте USB-кабель и попробуйте снова. Если порт не открывается – проверьте драйвер (CH340/CP210x/FTDI) и кабель (нужен data-кабель). Linux: пользователь должен быть в группе dialout.';
      else if (e.name === 'SecurityError') hint = '\nДоступ к порту запрещён – проверьте разрешения сайта в браузере.';
      toast('Подключение не удалось: ' + e.message + hint, true);
    }
  };

  /* настольная версия (Electron): выбор COM-порта в окне программы */
  if (window.desktop && window.desktop.onPortList) {
    let sess = null;
    const view = (ports) => `<h3 style="margin-top:0">Выберите порт станка</h3>` + (ports.length
      ? ports.map((p) => `<div class="btns"><button data-port="${esc(p.portId)}" style="flex:1;justify-content:flex-start" data-i="usb">${esc(p.label)}</button></div>`).join('')
      : '<p class="hint">Порты не найдены. Подключите станок по USB – список обновится сам. Если порт есть в Диспетчере устройств, но не виден здесь – проверьте драйвер.</p>');
    window.desktop.onPortList((ports) => {
      const d = GP.dialog(view(ports));
      d.querySelectorAll('[data-port]').forEach((b) => (b.onclick = () => { if (sess) sess.picked = true; window.desktop.choosePort(b.dataset.port); sess = null; d.close(); }));
      if (!sess) {
        sess = { picked: false };
        d.addEventListener('close', () => { if (sess && !sess.picked) window.desktop.choosePort(''); sess = null; }, { once: true });
      }
    });
  }
  $('#btnSim').onclick = async () => {
    if (ctl.connected) return ctl.disconnect();
    ctl.rxSize = S.cfg.mach.rxSize; ctl.stopOnError = S.cfg.mach.stopOnError;
    try { await ctl.connect(new GP.SimTransport({ speed: 6 })); toast('Подключён виртуальный GRBL (ускорение ×6)'); } catch (e) { toast(e.message, true); }
  };
  ctl.on('connection', (c) => {
    $('#btnConnect').textContent = c ? 'Отключить' : 'Подключить USB'; $('#btnConnect').dataset.i = c ? 'close' : 'usb';
    $('#btnConnect').classList.toggle('pri', !c);
    $('#btnSim').disabled = c && !(ctl.t instanceof GP.SimTransport);
    if (!c) { $('#connBadge').className = 'badge'; $('#connBadge').textContent = 'Отключено'; preview.setTool(null); log('sys', 'Отключено'); }
    else log('sys', 'Подключено');
    setBtns();
  });

  /* position tracking: live status when the machine reports it, otherwise estimated from the commands we sent */
  const est = { x: 0, y: 0, z: 0, abs: true };
  const live = () => ctl.connected && Date.now() - (ctl.lastStatusAt || 0) < 1500 && ctl.gotStatus;
  function track(line) {
    let t = String(line).toUpperCase().replace(/\(.*?\)|;.*$/g, '').replace(/^\$J=/, '').trim();
    if (!t || /^[$?!~]/.test(t) || /G5[34]|G28|G30|G92/.test(t)) return;
    if (/G10\s*L20/.test(t)) { for (const m of t.matchAll(/([XYZ])\s*(-?[\d.]+)/g)) est[m[1].toLowerCase()] = +m[2]; return; }
    if (/G91(?!\.)/.test(t)) est.abs = false; if (/G90(?!\.)/.test(t)) est.abs = true;
    if (/G2[01]/.test(t) && /G20/.test(t)) return; // inches – not tracked
    let moved = false;
    for (const m of t.matchAll(/([XYZ])\s*(-?\d*\.?\d+)/g)) {
      const a = m[1].toLowerCase(), v = +m[2];
      est[a] = est.abs ? v : est[a] + v; moved = true;
    }
    if (moved) showPen();
  }
  /** current pen position (mm, work coordinates) and whether it is live or estimated */
  const penPos = () => (live() ? { x: ctl.status.wpos.x, y: ctl.status.wpos.y, z: ctl.status.wpos.z, est: false } : { x: est.x, y: est.y, z: est.z, est: true });
  function penDown(z) { const g = S.cfg.gen; return g.mode === 'z' ? Math.abs(z - g.zDown) < Math.abs(z - g.zUp) : null; }
  function showPen() {
    if (!ctl.connected) return preview.setTool(null);
    let p = penPos();
    if (p.est && ctl.running) { const lp = preview.lastPoint(); if (lp) p = { x: lp[0], y: lp[1], z: p.z, est: true }; } // job: follow acknowledged lines
    preview.setTool(p.x, p.y, p.z, p.est, penDown(p.z));
  }
  GP.penPos = penPos;
  ctl.on('log', (kind, text) => { if (kind === 'tx') track(text); });
  ctl.on('connection', (c) => { est.x = est.y = est.z = 0; est.abs = true; });
  setInterval(() => { if (ctl.connected && !live()) showPen(); }, 250);

  /* DRO / status */
  let drawQ = 0;
  ctl.on('status', () => { if (!drawQ) drawQ = requestAnimationFrame(updateStatus); });
  let prevState = '';
  function updateStatus() {
    drawQ = 0;
    const st = ctl.status;
    if (st.state === 'Hold' && st.sub === '0' && prevState !== 'Hold' && ctl.running) {
      const j = ctl.job, msg = C.jobPauseMessage(j, S.pj && S.pj.expanded);
      const freeCarriage = /^Смените лист/.test(msg) && S.cfg.gen.pausePowerOff && S.cfg.gen.mode === 'z';
      toast(freeCarriage
        ? 'Страница готова, моторы отключены. Переверните тетрадь, передвиньте перо рукой, нажмите «Ноль XY», затем «Продолжить».'
        : 'Пауза (M0): ' + (msg || 'смените перо / выполните действие') + ' – затем «Продолжить»');
    }
    prevState = st.state;
    const m = S.cfg.mach, p = m.coords === 'machine' ? st.mpos : st.wpos;
    const f = (v) => (v === undefined || !isFinite(v) ? '—' : v.toFixed(3));
    $('#dX').textContent = f(p.x); $('#dY').textContent = f(p.y); $('#dZ').textContent = f(p.z);
    const b = $('#connBadge');
    b.className = 'badge ' + st.state; b.textContent = st.state + (st.sub && st.state !== 'Idle' ? ':' + st.sub : '') + (ctl.t instanceof GP.SimTransport ? ' (сим)' : '');
    $('#dInfo').textContent = `F${Math.round(st.feed || 0)} S${Math.round(st.spindle || 0)}` + (st.buf ? ` · буф ${st.buf.planner}/${st.buf.rx}` : '') + (st.pins ? ' · Pn:' + st.pins : '');
    $('#ovF').textContent = st.ov.f; $('#ovR').textContent = st.ov.r; $('#ovS').textContent = st.ov.s;
    if (live()) { est.x = st.wpos.x; est.y = st.wpos.y; est.z = st.wpos.z; }
    showPen();
    $$('#coordSeg button').forEach((x) => x.classList.toggle('on', x.dataset.c === m.coords));
    updateFooter();
    setBtns();
  }
  $('#coordSeg').onclick = (e) => { const b = e.target.closest('button'); if (b) { S.cfg.mach.coords = b.dataset.c; GP.app.saveCfg(); updateStatus(); } };

  const footer = $('#status');
  function updateFooter() {
    const st = ctl.status, j = ctl.job;
    footer.innerHTML = `<span>Станок: <b>${esc(st.state)}</b></span>` +
      `<span>WPos <b>${st.wpos.x.toFixed(2)}, ${st.wpos.y.toFixed(2)}, ${st.wpos.z.toFixed(2)}</b></span>` +
      (j ? `<span>Задание: <b>${j.state}</b> ${j.acked}/${j.total}</span>` : '') +
      `<span class="sp"></span><span>${GP.i18n.format('{lines} строк G‑кода', { lines: S.lines.length })}</span><span>GRBL‑Plotter Web</span>`;
  }

  /* job */
  const penLines = (down) => {
    const g = S.cfg.gen, f = (n) => C.fmt(n, 3);
    const split = (s) => String(s || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    switch (g.mode) {
      case 'z': return down ? ['G90', `G1 Z${f(g.zDown)} F${f(g.feedPlunge)}`] : ['G90', `G0 Z${f(g.zUp)}`];
      case 'servo': return [`${g.servoOn} S${f(down ? g.servoDown : g.servoUp)}`];
      case 'laser': return down ? ['M3 S10'] : [g.laserOff || 'M5'];
      default: return split(down ? g.penDownCmd : g.penUpCmd);
    }
  };
  const run = async (lines) => { try { await ctl.cmds(lines); } catch (e) { toast('Команда не выполнена: ' + e.message, true); } };
  GP.mach = { run, penLines };
  $('#bPenUp').onclick = () => run(penLines(false));
  $('#bPenDn').onclick = () => run(penLines(true));
  $('#bFrame').onclick = async () => {
    const b = S.bbox; if (!b) return toast('Нет геометрии', true);
    if (S.cfg.view.guardManual && !GP.limits.checkParsed(S.parsed, GP.fieldArea()).ok) return toast('Рамка выходит за границу рабочего поля – сначала поместите рисунок в поле', true);
    await run([...penLines(false), 'G90', `G0 X${b.x0.toFixed(3)} Y${b.y0.toFixed(3)}`, `G0 X${b.x1.toFixed(3)} Y${b.y0.toFixed(3)}`, `G0 X${b.x1.toFixed(3)} Y${b.y1.toFixed(3)}`, `G0 X${b.x0.toFixed(3)} Y${b.y1.toFixed(3)}`, `G0 X${b.x0.toFixed(3)} Y${b.y0.toFixed(3)}`]);
  };
  $('#jSend').onclick = () => {
    if (!S.lines.length) return toast('Нет G‑кода для отправки', true);
    const st = ctl.status.state;
    if (st !== 'Idle') { if (!confirm(`Станок в состоянии «${st}», а не Idle. Всё равно отправить?`)) return; }
    const v = S.cfg.view, lim = GP.limits.checkParsed(S.parsed, GP.fieldArea());
    if (!lim.ok) {
      const bb = lim.bbox, a = GP.fieldArea();
      const msg = `G‑код выходит за рабочее поле: ${lim.count} движений вне X ${a.x0}…${a.x1}, Y ${a.y0}…${a.y1} мм (габариты программы X ${bb.x0.toFixed(1)}…${bb.x1.toFixed(1)}, Y ${bb.y0.toFixed(1)}…${bb.y1.toFixed(1)}; первая строка ${lim.line + 1}).`;
      if (v.block) return toast('Отправка заблокирована. ' + msg + ' Уменьшите/сдвиньте рисунок или отключите блокировку в настройках поля.', true);
      if (!confirm(msg + '\nВсё равно отправить?')) return;
    }
    ctl.rxSize = S.cfg.mach.rxSize; ctl.stopOnError = S.cfg.mach.stopOnError;
    try {
      const g = S.cfg.gen;
      let jobLines = S.lines, motorPauses = 0;
      if (g.pausePowerOff && g.mode === 'z') {
        const r = C.addPageMotorOff(jobLines, ctl.settings[1] !== undefined ? ctl.settings[1] : 255);
        jobLines = r.lines; motorPauses = r.count;
      }
      S.pj = C.prepareJob(jobLines); preview.setProgress(-1); ctl.startJob(S.pj.lines, S.pj.map);
      if (motorPauses) toast('После каждой страницы моторы будут отпущены. Переверните тетрадь, передвиньте перо рукой, нажмите «Ноль XY», затем «Продолжить».');
    } catch (e) { toast(e.message, true); }
  };
  $('#jPause').onclick = () => ctl.pause();
  $('#jResume').onclick = () => ctl.resume();
  $('#jStop').onclick = () => { if (ctl.running ? confirm('Остановить задание? Позиция может быть потеряна.') : true) { if (ctl.running) ctl.abortJob('user'); else { ctl.rt(0x21); setTimeout(() => ctl.softReset(), 120); } } };
  ctl.on('progress', (job) => {
    preview.setProgress(job.ackedSrc);
    const pct = job.total ? (job.acked / job.total) * 100 : 0;
    $('#jBar').style.width = pct.toFixed(1) + '%';
    const el = (Date.now() - job.t0) / 1000, eta = job.acked > 20 ? (el / job.acked) * (job.total - job.acked) : null;
    $('#jText').textContent = `${job.acked}/${job.total} строк (${pct.toFixed(0)}%) · прошло ${GP.ui.fmtTime(el)}` + (eta !== null ? ` · осталось ~${GP.ui.fmtTime(eta)}` : '') + (job.errors.length ? ` · ошибок: ${job.errors.length}` : '');
  });
  ctl.on('job', (job) => {
    if (job.state === 'aborted') { $('#jText').textContent = 'Задание прервано' + (job.reason && job.reason !== 'user' ? ' (' + job.reason + ')' : ''); }
    if (job.state === 'paused') $('#jText').textContent += ' · пауза';
    setBtns();
  });
  ctl.on('jobDone', (job) => { $('#jBar').style.width = '100%'; $('#jText').textContent = `Готово за ${GP.ui.fmtTime((job.t1 - job.t0) / 1000)}` + (job.errors.length ? ` · ошибок: ${job.errors.length}` : ''); toast('Задание выполнено'); setBtns(); });
  ctl.on('jobError', (e) => toast(`GRBL: error:${e.code} на «${e.line}». Задание на паузе – «Продолжить» или «Стоп».`, true));
  ctl.on('alarm', (n) => toast(`ALARM:${n} – ${GP.GRBL_ALARMS[n] || ''}. Нажмите $X, чтобы разблокировать.`, true));

  /* machine buttons */
  $('#bHome').onclick = () => run(['$H']);
  $('#bUnlock').onclick = () => run(['$X']);
  $('#bReset').onclick = () => ctl.softReset();
  $('#bGoZero').onclick = () => run(['G90', 'G0 X0 Y0']);
  $('#paneCtl').addEventListener('click', (e) => {
    const z = e.target.closest('[data-zero]');
    if (z) run2(() => ctl.setZero(z.dataset.zero));
    const z1 = e.target.closest('[data-z]');
    if (z1) run2(() => ctl.setZero(z1.dataset.z));
    const ov = e.target.closest('[data-ov] button');
    if (ov) ctl.override(ov.parentElement.dataset.ov, ov.dataset.a);
    const st = e.target.closest('#stepSeg button');
    if (st) { S.cfg.mach.jogStep = +st.dataset.s; GP.app.saveCfg(); syncInputs($('#paneCtl')); markStep(); }
  });
  const run2 = async (fn) => { try { await fn(); } catch (e) { toast(e.message, true); } };
  const markStep = () => $$('#stepSeg button').forEach((b) => {
    const selected = +b.dataset.s === +S.cfg.mach.jogStep;
    b.classList.toggle('on', selected);
    b.setAttribute('aria-pressed', String(selected));
  });
  document.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.k === 'cfg:mach.jogStep') markStep(); });
  markStep();

  /* jog */
  const travel = (ax) => ({ x: ctl.settings[130], y: ctl.settings[131], z: ctl.settings[132] }[ax] || 300);
  let jogActive = false, pressedButton = null;
  const jogpad = $('#jogpad');
  function setPressed(b) {
    if (pressedButton === b) return;
    if (pressedButton) pressedButton.classList.remove('is-pressed');
    pressedButton = b || null;
    if (pressedButton) pressedButton.classList.add('is-pressed');
  }
  function jogStart(dx, dy, dz, mult = 1) {
    if (!ctl.connected || ctl.running) return;
    if (/Alarm/.test(ctl.status.state)) return toast('Станок в тревоге – нажмите $X', true);
    const m = S.cfg.mach, feed = m.jogFeed;
    let jx, jy, jz = dz * (m.continuous ? travel('z') : m.jogStep * mult);
    if (m.continuous) { jx = dx * travel('x'); jy = dy * travel('y'); } else { jx = dx * m.jogStep * mult; jy = dy * m.jogStep * mult; }
    if (S.cfg.view.guardManual) {
      const c = penPos(), t = GP.limits.clampMove([c.x, c.y], [c.x + jx, c.y + jy], GP.fieldArea());
      jx = t[0] - c.x; jy = t[1] - c.y;
      if (!jx && !jy && !jz) return toast('Граница рабочего поля', false);
    }
    if (m.continuous) { jogActive = true; ctl.jog(jx, jy, jz, feed).catch(() => {}); }
    else ctl.jog(jx, jy, jz, feed).catch((e) => toast('Джоггинг: ' + e.message, true));
  }
  function jogEnd() {
    setPressed(null);
    if (jogActive) { jogActive = false; ctl.jogCancel(); }
  }
  jogpad.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled || e.button !== 0) return;
    e.preventDefault();
    setPressed(b);
    try { jogpad.setPointerCapture(e.pointerId); } catch (_) {}
    if (b.id === 'jogStop') { jogActive = false; ctl.jogCancel(); return; }
    const [dx, dy, dz] = b.dataset.d.split(',').map(Number);
    jogStart(dx, dy, dz, e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => jogpad.addEventListener(ev, jogEnd));
  window.addEventListener('blur', jogEnd);
  const keyMap = { ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], PageUp: [0, 0, 1], PageDown: [0, 0, -1] };
  document.addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable) return;
    if (e.code === 'Space' && ctl.connected) { e.preventDefault(); const j = ctl.job; if (j && j.state === 'running') ctl.pause(); else if (j || /Hold/.test(ctl.status.state)) ctl.resume(); return; }
    const k = keyMap[e.key];
    if (!k) return;
    e.preventDefault();
    setPressed(jogpad.querySelector(`[data-d="${k.join(',')}"]`));
    if (e.repeat) return;
    jogStart(k[0], k[1], k[2], e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
  });
  document.addEventListener('keyup', (e) => { if (keyMap[e.key]) jogEnd(); });
  GP.onClickMove = (x, y) => { if (ctl.running) return; if (S.cfg.view.guardManual && !GP.limits.inside([x, y], GP.fieldArea())) return toast('Точка за границей рабочего поля – движение отменено', true); if (confirm(`Поехать в X${x.toFixed(2)} Y${y.toFixed(2)}?\n(Z не меняется – убедитесь, что перо поднято)`)) ctl.goto(x, y, null, S.cfg.mach.jogFeed).catch((e) => toast(e.message, true)); };

  /* probe Z */
  $('#bProbe').onclick = () => run2(async () => {
    const m = S.cfg.mach;
    toast('Поиск поверхности…');
    const z = await ctl.probeZ(m.probeDepth, m.probeFeed);
    await ctl.cmd(`G10 L20 P1 Z${+m.probeThick || 0}`);
    await ctl.cmd('$#');
    await ctl.cmd('G91'); await ctl.cmd('G0 Z3'); await ctl.cmd('G90');
    toast(`Поверхность найдена (Z был ${z.toFixed(3)}), Z обнулён`);
  });

  /* macros */
  function renderMacros() {
    $('#macroList').innerHTML = S.cfg.macros.map((m, i) => `<div class="macro"><button data-run="${i}" title="${esc(m.cmds)}">${esc(m.name)}</button><button class="sm ghost" data-edit="${i}" data-i="pen" title="Изменить" aria-label="Изменить"></button></div>`).join('') || '<div class="hint">Нет макросов</div>';
  }
  $('#macroList').addEventListener('click', (e) => {
    const r = e.target.closest('[data-run]'), ed = e.target.closest('[data-edit]');
    if (r) { if (!ctl.connected) return toast('Нет подключения', true); run(S.cfg.macros[+r.dataset.run].cmds.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)); }
    if (ed) editMacro(+ed.dataset.edit);
  });
  $('#macroAdd').onclick = () => editMacro(-1);
  function editMacro(i) {
    const m = i >= 0 ? S.cfg.macros[i] : { name: '', cmds: '' };
    const d = GP.dialog(`<h3 style="margin-top:0">${i >= 0 ? 'Изменить' : 'Новый'} макрос</h3><div class="row full"><label>Название</label><input type="text" id="mName"></div><div class="row full"><label>G‑код (по строке на команду)</label><textarea id="mCmds" rows="8"></textarea></div><div class="btns"><button class="pri" id="mSave">Сохранить</button>${i >= 0 ? '<button class="dng" id="mDel">Удалить</button>' : ''}</div>`);
    d.querySelector('#mName').value = m.name; d.querySelector('#mCmds').value = m.cmds;
    d.querySelector('#mSave').onclick = () => { const o = { name: d.querySelector('#mName').value || 'Макрос', cmds: d.querySelector('#mCmds').value }; if (i >= 0) S.cfg.macros[i] = o; else S.cfg.macros.push(o); GP.app.saveCfg(); renderMacros(); d.close(); };
    if (i >= 0) d.querySelector('#mDel').onclick = () => { S.cfg.macros.splice(i, 1); GP.app.saveCfg(); renderMacros(); d.close(); };
  }
  renderMacros();

  /* ------------------------------------------------------------------ console */
  $('#paneCon').innerHTML = `<div id="console"></div>
    <div class="row" style="grid-template-columns:1fr auto;margin-top:6px"><input type="text" id="conIn" placeholder="G‑код или $‑команда, Enter – отправить" spellcheck="false"><button id="conSend" data-i="send" title="Отправить" aria-label="Отправить"></button></div>
    <div class="row chk"><input type="checkbox" id="conVerbose"><label>Показывать строки задания и «ok»</label></div>
    <div class="btns"><button class="sm" id="conClear">Очистить</button><button class="sm" id="conSave">Сохранить лог</button><button class="sm" data-q="$G">$G</button><button class="sm" data-q="$#">$#</button><button class="sm" data-q="$I">$I</button><button class="sm" data-q="?">?</button></div>
    <div class="btns"><button class="sm" id="conDiag" data-i="search" title="Перебирает скорости порта и показывает, что отвечает станок">Диагностика связи (≈30 с)</button></div>`;
  const conEl = $('#console'), hist = []; let hi = 0; const logBuf = [];
  function log(kind, text, quiet) {
    logBuf.push(`${kind} ${text}`); if (logBuf.length > 5000) logBuf.shift();
    if (quiet && !$('#conVerbose').checked) return;
    const d = document.createElement('div'); d.className = kind;
    if (kind === 'sys') d.dataset.i18nSource = text;
    d.textContent = (kind === 'tx' ? '> ' : '') + (kind === 'sys' ? GP.i18n.translate(text) : text);
    const near = conEl.scrollTop + conEl.clientHeight >= conEl.scrollHeight - 30;
    conEl.appendChild(d);
    while (conEl.childNodes.length > 700) conEl.removeChild(conEl.firstChild);
    if (near) conEl.scrollTop = conEl.scrollHeight;
  }
  document.addEventListener('gp:language', () => {
    conEl.querySelectorAll('.sys[data-i18n-source]').forEach((d) => { d.textContent = GP.i18n.translate(d.dataset.i18nSource); });
  });
  ctl.on('log', log);
  /* диагностика связи: перебор скоростей */
  $('#conDiag').onclick = async () => {
    if (!('serial' in navigator)) return toast('Web Serial не поддерживается этим браузером', true);
    try {
      if (ctl.connected) await ctl.disconnect();
      let port = GP.lastPort;
      if (!port) port = GP.lastPort = await navigator.serial.requestPort();
      const btn = $('#conDiag'); btn.disabled = true;
      log('sys', '── Диагностика: слушаю порт на разных скоростях (около 4 с на скорость) ──');
      const res = await GP.WebSerialTransport.probe(port, undefined, (b) => { btn.textContent = `Проверяю ${b}…`; log('sys', `Скорость ${b}…`); });
      btn.disabled = false; btn.textContent = 'Диагностика связи (≈30 с)';
      for (const r of res) {
        if (r.error) { log('err', `${r.baud}: не удалось открыть порт – ${r.error}`); continue; }
        log(r.score >= 70 ? 'ok' : r.bytes ? 'err' : 'sys', `${r.baud}: ${r.bytes ? r.bytes + ' байт – «' + r.text.replace(/\s+/g, ' ').slice(0, 120) + '»' + (r.score < 70 ? ' [hex ' + r.hex + ']' : '') : 'тишина'}`);
      }
      const best = res.filter((r) => !r.error).sort((a, b) => b.score - a.score)[0];
      if (best && best.score >= 70) {
        S.cfg.mach.baud = best.baud; GP.app.saveCfg(); const sel = document.querySelector('[data-k="cfg:mach.baud"]'); if (sel) sel.value = String(best.baud);
        log('ok', `Найдено: GRBL отвечает на ${best.baud}. Скорость выставлена – нажмите «Подключить USB».`);
        toast(`Найдена скорость ${best.baud} – теперь «Подключить USB»`);
      } else if (best && best.bytes) {
        log('err', `Что‑то отвечает на ${best.baud}, но это не похоже на GRBL. Скопируйте строки выше (кнопка «Сохранить лог») – по ним можно понять протокол прошивки.`);
        toast('Ответ есть, но это не GRBL – см. консоль', true);
      } else {
        log('err', 'Ни на одной скорости ответа нет. Проверьте: другой USB‑кабель (data), питание платы от адаптера, драйвер CH340/CP210x, что выбран верный COM‑порт, и что на станке не стоит другая прошивка.');
        toast('Станок молчит на всех скоростях – см. консоль', true);
      }
    } catch (e) { $('#conDiag').disabled = false; $('#conDiag').textContent = 'Диагностика связи (≈30 с)'; if (e.name !== 'NotFoundError') toast('Диагностика: ' + e.message, true); }
  };

  const sendCon = () => {
    const el = $('#conIn'), t = el.value.trim(); if (!t) return;
    hist.push(t); hi = hist.length; el.value = '';
    if (!ctl.connected) return log('err', 'Нет подключения');
    if (t === '?' || t === '!' || t === '~') return ctl.write(t);
    ctl.cmd(t).catch((e) => log('err', e.message));
  };
  $('#conIn').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendCon();
    else if (e.key === 'ArrowUp') { if (hi > 0) $('#conIn').value = hist[--hi]; e.preventDefault(); }
    else if (e.key === 'ArrowDown') { $('#conIn').value = hi < hist.length - 1 ? hist[++hi] : ''; hi = Math.min(hi + 1, hist.length); e.preventDefault(); }
  });
  $('#conSend').onclick = sendCon;
  $('#conClear').onclick = () => { conEl.innerHTML = ''; };
  $('#conSave').onclick = () => GP.download('grbl-log.txt', logBuf.join('\n'));
  $('#paneCon').addEventListener('click', (e) => { const q = e.target.closest('[data-q]'); if (q) { if (q.dataset.q === '?') ctl.write('?'); else ctl.cmd(q.dataset.q).catch(() => {}); } });

  /* ------------------------------------------------------------------ $ settings */
  const SETNAME = { 0: 'Длительность шагового импульса, мкс', 1: 'Задержка отключения шаговиков, мс', 2: 'Инверсия STEP', 3: 'Инверсия DIR (маска осей)', 4: 'Инверсия Enable', 5: 'Инверсия концевиков', 6: 'Инверсия зонда', 10: 'Состав статуса', 11: 'Отклонение на стыках, мм', 12: 'Допуск дуги, мм', 13: 'Отчёт в дюймах', 20: 'Программные лимиты', 21: 'Аппаратные лимиты', 22: 'Цикл homing', 23: 'Направление homing (маска)', 24: 'Подача точного homing', 25: 'Подача поиска homing', 26: 'Подавление дребезга homing, мс', 27: 'Отскок homing, мм', 30: 'Макс. S шпинделя/лазера', 31: 'Мин. S', 32: 'Режим лазера', 100: 'Шагов/мм X', 101: 'Шагов/мм Y', 102: 'Шагов/мм Z', 110: 'Макс. скорость X, мм/мин', 111: 'Макс. скорость Y', 112: 'Макс. скорость Z', 120: 'Ускорение X, мм/с²', 121: 'Ускорение Y', 122: 'Ускорение Z', 130: 'Ход X, мм', 131: 'Ход Y, мм', 132: 'Ход Z, мм' };
  $('#paneSet').innerHTML = `<div class="btns"><button id="setRead">Прочитать $$</button><button id="setSave">В файл</button><button id="setLoad">Из файла…</button></div><div class="hint">Изменение значения: Enter в поле. Значения отправляются на контроллер сразу.</div><table class="set" id="setTbl"></table>`;
  function renderSettings() {
    const k = Object.keys(ctl.settings).map(Number).sort((a, b) => a - b);
    $('#setTbl').innerHTML = k.length ? k.map((n) => `<tr><td>$${n}</td><td><input type="text" data-n="${n}" value="${ctl.settings[n]}"></td><td class="hint">${esc(SETNAME[n] || '')}</td></tr>`).join('') : '<tr><td colspan=3 class="hint">Нет данных – подключитесь и нажмите «Прочитать».</td></tr>';
  }
  /* axis direction ($3 bit mask: X=1, Y=2, Z=4) */
  const DIRBITS = { X: 1, Y: 2, Z: 4 };
  function dirInfo() {
    const v = ctl.settings[3];
    $('#dirState').textContent = v === undefined || !ctl.connected ? 'Подключитесь к станку – тогда здесь будет видно текущее значение $3.' : `$3 = ${v}:  X ${v & 1 ? 'развёрнута' : 'обычная'} · Y ${v & 2 ? 'развёрнута' : 'обычная'} · Z ${v & 4 ? 'развёрнута' : 'обычная'}`;
    for (const a of Object.keys(DIRBITS)) { const b = $('#dir' + a); b.classList.toggle('pri', v !== undefined && !!(v & DIRBITS[a])); b.title = 'Развернуть направление оси ' + a; }
  }
  for (const a of Object.keys(DIRBITS)) {
    $('#dir' + a).onclick = () => run2(async () => {
      if (!ctl.connected) return toast('Нет подключения к станку', true);
      if (ctl.running) return toast('Идёт задание', true);
      if (ctl.settings[3] === undefined) await ctl.readSettings();
      const cur = +ctl.settings[3] || 0, nv = cur ^ DIRBITS[a];
      if (!confirm(`Развернуть направление оси ${a}?\n\nПараметр $3 станка изменится: ${cur} → ${nv} и сохранится в контроллере.\nПотом подведите перо в левый нижний угол листа и нажмите «Ноль XY» – координаты после смены считаются в другую сторону.\n(Если пользуетесь возвратом в ноль $H, возможно, понадобится развернуть и $23.)`)) return;
      await ctl.setSetting(3, nv);
      toast(`$3=${nv} записано: ось ${a} теперь идёт в другую сторону. Подведите перо в левый нижний угол и нажмите «Ноль XY».`);
      dirInfo();
    });
  }
  const applyInv = () => { const m = S.cfg.mach; ctl.invert = { x: !!m.invX, y: !!m.invY, z: !!m.invZ }; };
  applyInv();
  document.addEventListener('input', (e) => { if (e.target.dataset && /^cfg:mach\.inv[XYZ]$/.test(e.target.dataset.k || '')) { setTimeout(applyInv, 0); toast('Инверсия оси изменена. Подведите перо в левый нижний угол и нажмите «Ноль XY».'); } });
  ctl.on('settings', () => { renderSettings(); dirInfo(); }); renderSettings(); dirInfo();
  ctl.on('connection', dirInfo);
  $('#setRead').onclick = () => run2(() => ctl.readSettings());
  $('#setTbl').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.n) run2(async () => { await ctl.setSetting(e.target.dataset.n, e.target.value); toast(`$${e.target.dataset.n}=${e.target.value} записано`); }); });
  $('#setSave').onclick = () => GP.download('grbl-settings.txt', Object.keys(ctl.settings).map((n) => `$${n}=${ctl.settings[n]}`).join('\n') + '\n');
  $('#setLoad').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.onchange = async () => { const lines = (await i.files[0].text()).split(/\r?\n/).filter((l) => /^\$\d+=/.test(l.trim())); if (!lines.length) return toast('В файле нет строк $n=значение', true); if (confirm(`Записать ${lines.length} настроек в контроллер?`)) run2(async () => { await ctl.cmds(lines.map((l) => l.trim())); await ctl.readSettings(); toast('Настройки записаны'); }); }; i.click(); };

  /* ------------------------------------------------------------------ height map */
  $('#paneHm').innerHTML = `
    <p class="hint">Автовыравнивание по карте высот: станок касается поверхности в узлах сетки, G‑код получает поправку по Z. Для пен‑плоттера компенсирует неровность листа/стола.</p>
    <div class="row3">${['x0', 'y0'].map((k) => `<div><label class="hint">${k.toUpperCase()}</label><input type="number" data-k="cfg:hm.${k}"></div>`).join('')}<div></div></div>
    <div class="row3">${['x1', 'y1'].map((k) => `<div><label class="hint">${k.toUpperCase()}</label><input type="number" data-k="cfg:hm.${k}"></div>`).join('')}<div></div></div>
    <div class="btns"><button class="sm" id="hmFromJob">Область = габариты задания</button></div>
    ${N('cfg:hm.nx', 'Точек по X', 1)}${N('cfg:hm.ny', 'Точек по Y', 1)}${N('cfg:hm.zSafe', 'Безопасная высота Z, мм')}${N('cfg:hm.zMax', 'Глубина поиска Z, мм')}${N('cfg:hm.feed', 'Подача касания, мм/мин')}${N('cfg:hm.maxSeg', 'Макс. длина сегмента, мм', 0.5)}
    <div class="btns"><button class="pri" id="hmProbe">Измерить</button><button id="hmCancel">Отмена</button><button id="hmClear">Очистить</button></div>
    ${CK('cfg:hm.apply', 'Применять карту к G‑коду')}
    <canvas class="hm" id="hmCv"></canvas><div class="hint" id="hmInfo">Карта не измерена</div>
    <div class="btns"><button class="sm" id="hmSave">Сохранить…</button><button class="sm" id="hmLoad">Загрузить…</button></div>`;
  function drawHm() {
    const cv = $('#hmCv'), dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const hm = S.hm; if (!hm) return;
    const [lo, hi] = hm.range(), span = Math.max(1e-6, hi - lo), cw = w / hm.nx, ch = h / hm.ny;
    for (let j = 0; j < hm.ny; j++) for (let i = 0; i < hm.nx; i++) {
      const v = hm.z[j][i];
      ctx.fillStyle = v === null ? '#222' : `hsl(${220 - ((v - lo) / span) * 200},70%,45%)`;
      ctx.fillRect(i * cw, h - (j + 1) * ch, cw - 1, ch - 1);
      if (v !== null && cw > 34) { ctx.fillStyle = '#fff'; ctx.font = '10px monospace'; ctx.fillText(v.toFixed(2), i * cw + 3, h - j * ch - 5); }
    }
    $('#hmInfo').textContent = `${hm.count()}/${hm.nx * hm.ny} точек · разброс ${(hi - lo).toFixed(3)} мм`;
  }
  $('#hmFromJob').onclick = () => { const b = S.bbox; if (!b) return toast('Нет геометрии', true); Object.assign(S.cfg.hm, { x0: +b.x0.toFixed(2), y0: +b.y0.toFixed(2), x1: +b.x1.toFixed(2), y1: +b.y1.toFixed(2) }); syncInputs($('#paneHm')); GP.app.saveCfg(); };
  $('#hmProbe').onclick = () => run2(async () => {
    if (!ctl.connected) throw new Error('Нет подключения');
    const h = S.cfg.hm;
    if (!confirm(`Измерение ${h.nx}×${h.ny} точек. Перо/щуп должен находиться над рабочим полем, Z=0 – на уровне поверхности в углу карты. Начать?`)) return;
    S.hm = new GP.HeightMap(h);
    toast('Измерение запущено…');
    await ctl.probeHeightMap(S.hm, { zSafe: h.zSafe, zMax: h.zMax, feed: h.feed }, () => drawHm());
    drawHm(); toast('Карта высот готова'); if (h.apply) GP.regen();
  });
  $('#hmCancel').onclick = () => ctl.cancelProbe();
  $('#hmClear').onclick = () => { S.hm = null; drawHm(); if (S.cfg.hm.apply) GP.regen(); };
  $('#hmSave').onclick = () => S.hm ? GP.download('heightmap.json', JSON.stringify(S.hm.toJSON())) : toast('Нет карты', true);
  $('#hmLoad').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.onchange = async () => { S.hm = GP.HeightMap.from(JSON.parse(await i.files[0].text())); drawHm(); if (S.cfg.hm.apply) GP.regen(); }; i.click(); };
  document.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.k === 'cfg:hm.apply') GP.regen(); });
  new ResizeObserver(drawHm).observe($('#paneHm'));

  /* ------------------------------------------------------------------ camera + gamepad */
  $('#paneCam').innerHTML = `
    <p class="hint">Наложение изображения с веб‑камеры на предпросмотр – для совмещения рисунка с заготовкой. Камера только отображается, в G‑код ничего не добавляется.</p>
    <div class="row" style="grid-template-columns:1fr"><select id="camDev"><option value="">Камера по умолчанию</option></select></div>
    <div class="btns"><button id="camOn" class="pri">Включить камеру</button><button id="camOff">Выключить</button></div>
    ${N('cfg:cam.opacity', 'Прозрачность, %')}${N('cfg:cam.scale', 'Масштаб, %')}${N('cfg:cam.x', 'Смещение X, px')}${N('cfg:cam.y', 'Смещение Y, px')}${N('cfg:cam.rot', 'Поворот, °', 0.1)}${CK('cfg:cam.flip', 'Зеркально')}
    <h4>Геймпад</h4>
    ${CK('cfg:mach.gamepad', 'Управлять станком геймпадом')}
    <div class="hint">Левый стик – XY, правый стик по вертикали – Z, A – перо вниз, B – перо вверх, Start – пауза/продолжить. Скорость берётся из «Подача джоггинга».</div>`;
  const cam = $('#cam');
  const applyCam = () => {
    const c = S.cfg.cam;
    cam.style.opacity = c.opacity / 100;
    cam.style.transform = `translate(${c.x}px,${c.y}px) rotate(${c.rot}deg) scale(${c.scale / 100 * (c.flip ? -1 : 1)},${c.scale / 100})`;
  };
  document.addEventListener('input', (e) => { if (e.target.dataset && /^cfg:cam\./.test(e.target.dataset.k || '')) applyCam(); });
  document.addEventListener('change', (e) => { if (e.target.dataset && /^cfg:cam\./.test(e.target.dataset.k || '')) applyCam(); });
  $('#camOn').onclick = async () => {
    if (!navigator.mediaDevices) return toast('Камера недоступна в этом контексте', true);
    try {
      const id = $('#camDev').value;
      cam.srcObject = await navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id } } : true });
      await cam.play(); cam.style.display = 'block'; applyCam();
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      $('#camDev').innerHTML = '<option value="">Камера по умолчанию</option>' + devs.map((d) => `<option value="${d.deviceId}">${esc(d.label || d.deviceId.slice(0, 8))}</option>`).join('');
    } catch (e) { toast('Камера: ' + e.message, true); }
  };
  $('#camOff').onclick = () => { if (cam.srcObject) cam.srcObject.getTracks().forEach((t) => t.stop()); cam.srcObject = null; cam.style.display = 'none'; };

  let gpHeld = false, gpPrev = {};
  setInterval(() => {
    if (!S.cfg.mach.gamepad || !ctl.connected || !navigator.getGamepads) return;
    const gp = [...navigator.getGamepads()].find(Boolean); if (!gp) return;
    const dz = (v) => (Math.abs(v) < 0.25 ? 0 : v);
    const ax = dz(gp.axes[0] || 0), ay = -dz(gp.axes[1] || 0), az = -dz(gp.axes[3] || 0);
    const btn = (i) => gp.buttons[i] && gp.buttons[i].pressed, was = (i) => gpPrev[i];
    if (btn(0) && !was(0)) run(penLines(true));
    if (btn(1) && !was(1)) run(penLines(false));
    if (btn(9) && !was(9)) { const j = ctl.job; if (j && j.state === 'running') ctl.pause(); else ctl.resume(); }
    gpPrev = { 0: btn(0), 1: btn(1), 9: btn(9) };
    if (ctl.running) return;
    if (ax || ay || az) {
      const feed = S.cfg.mach.jogFeed, mag = Math.max(Math.abs(ax), Math.abs(ay), Math.abs(az)), f = Math.max(50, feed * mag), d = (f / 60) * 0.12;
      const planner = ctl.status.buf ? ctl.status.buf.planner : 15;
      if (planner >= 10) ctl.jog(ax * d, ay * d, az * d, Math.round(f)).catch(() => {});
      gpHeld = true;
    } else if (gpHeld) { gpHeld = false; ctl.jogCancel(); }
  }, 100);

  /* ------------------------------------------------------------------ init */
  GP.onWorkChanged = () => {};
  syncInputs(document); applyCam(); drawHm(); setBtns(); updateFooter(); markStep();
  if (!('serial' in navigator)) log('sys', 'Web Serial недоступен в этом браузере – используйте Chrome или Edge. Симулятор работает везде.');
})();
