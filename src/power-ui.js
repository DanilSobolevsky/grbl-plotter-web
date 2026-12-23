/* Motors off / on. With $1=255 (pen plotter) the steppers are always energised – this switches them off:
   pen up → $SLP (GRBL 1.1 sleep: steppers released, carriage can be moved by hand). "On" = soft reset (+ $X if locked).
   Firmware without $SLP: $1=0 + a tiny Z move, so the drivers switch off after that move; $1 is restored before the next motion. */
(function () {
  const GP = globalThis.GP, { $, $$ } = GP.ui, A = GP.app, S = A.S, toast = A.toast, ctl = GP.ctl;
  let off = null; // null | 'sleep' | 'idle' (fallback; holds the previous $1)
  let prevIdle = 255;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitIdle = async (ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (!/Run|Jog|Home/.test(ctl.status.state)) return; await sleep(100); } };

  // buttons: header + "Станок" section
  const hb = document.createElement('button'); hb.id = 'btnPower'; hb.title = 'Выключить / включить моторы плоттера';
  $('#btnConnect').insertAdjacentElement('beforebegin', hb);
  const row = $('#bHome').closest('.btns');
  row.insertAdjacentHTML('afterend', '<div class="btns"><button id="bPower"></button></div>');
  const btns = () => [hb, $('#bPower')];

  function render() {
    const c = ctl.connected, isOff = c && (off || ctl.status.state === 'Sleep');
    if (!c) off = null;
    hb.style.display = c ? '' : 'none';
    for (const b of btns()) {
      b.textContent = isOff ? 'Включить моторы' : 'Выключить моторы'; b.dataset.i = 'power';
      b.classList.toggle('pri', !!isOff);
      b.disabled = !c || ctl.running;
    }
  }

  async function turnOff() {
    if (!ctl.connected) return;
    if (ctl.running) return toast('Идёт задание – сначала остановите его', true);
    try {
      await ctl.cmds(GP.mach.penLines(false)); await waitIdle();
      try {
        await ctl.cmd('$SLP'); off = 'sleep';
        toast('Моторы выключены. Каретку можно двигать рукой (координаты тогда собьются – потом снова поставьте ноль). Для работы – «Включить моторы».');
      } catch (e) {
        // no sleep command: let the drivers switch off after a tiny move
        prevIdle = ctl.settings[1] !== undefined ? +ctl.settings[1] : 255;
        await ctl.setSetting(1, 0);
        await ctl.cmd('$J=G91 G21 Z0.01 F200'); await ctl.cmd('$J=G91 G21 Z-0.01 F200'); await waitIdle();
        off = 'idle';
        toast('Моторы выключены ($1=0). Перед следующим движением программа сама вернёт $1=' + prevIdle + '.');
      }
    } catch (e) { toast('Не удалось выключить моторы: ' + e.message, true); }
    render();
  }
  async function turnOn() {
    if (!ctl.connected) return;
    try {
      if (off === 'idle') { await ctl.setSetting(1, prevIdle); off = null; toast('Моторы включатся при первом движении ($1=' + prevIdle + ').'); return render(); }
      ctl.softReset(); off = null;
      const t0 = Date.now(); while (Date.now() - t0 < 4000 && (ctl.status.state === 'Sleep' || ctl.status.state === 'Disconnected')) await sleep(150);
      await sleep(300);
      if (/Alarm/.test(ctl.status.state)) await ctl.cmd('$X');
      toast('Моторы включены. Если каретку двигали рукой – поставьте ручку в угол листа и нажмите «Ноль XY».');
    } catch (e) { toast('Не удалось включить моторы: ' + e.message, true); }
    render();
  }
  for (const b of btns()) b.onclick = () => (ctl.connected && (off || ctl.status.state === 'Sleep') ? turnOn() : turnOff());

  // never move with released motors: sleep → ask to switch on; fallback → restore $1 first
  for (const m of ['startJob', 'jog', 'goto']) {
    const orig = ctl[m].bind(ctl);
    ctl[m] = (...a) => {
      if (off === 'sleep' || ctl.status.state === 'Sleep') { toast('Моторы выключены – нажмите «Включить моторы»', true); return m === 'startJob' ? undefined : Promise.resolve(); }
      if (off === 'idle') { off = null; ctl.setSetting(1, prevIdle).catch(() => {}); render(); }
      return orig(...a);
    };
  }
  ctl.on('status', () => { if (!render._q) render._q = requestAnimationFrame(() => { render._q = 0; render(); }); });
  ctl.on('connection', render);
  ctl.on('job', render);
  render();
})();
