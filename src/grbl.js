/* GRBL controller: transports, character-counting streamer, status, jog, overrides, settings, probing. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});

  /* ---------------- transports ---------------- */
  class WebSerialTransport {
    constructor(port, baud = 115200) { this.port = port; this.baud = baud; this.onData = null; this.onClose = null; this._q = Promise.resolve(); this.open_ = false; }
    async open() {
      try {
        await this.port.open({ baudRate: this.baud, bufferSize: 4096 });
      } catch (e) {
        // порт мог остаться открытым после прошлой попытки в этой вкладке – закрыть и повторить
        if (e && e.name === 'InvalidStateError') {
          try { await this.port.close(); } catch (_) {}
          await this.port.open({ baudRate: this.baud, bufferSize: 4096 });
        } else if (e && e.name === 'NetworkError') {
          // часто помогает короткая пауза (драйвер/ОС ещё не освободили порт) – одна повторная попытка
          await new Promise((r) => setTimeout(r, 400));
          await this.port.open({ baudRate: this.baud, bufferSize: 4096 });
        } else throw e;
      }
      try { await this.port.setSignals({ dataTerminalReady: true, requestToSend: true }); } catch (e) {}
      this.writer = this.port.writable.getWriter();
      this.open_ = true;
      this._read();
    }
    async _read() {
      const dec = new TextDecoder();
      try {
        while (this.open_ && this.port.readable) {
          this.reader = this.port.readable.getReader();
          try {
            for (;;) { const { value, done } = await this.reader.read(); if (done) break; if (value && this.onData) this.onData(dec.decode(value, { stream: true })); }
          } finally { this.reader.releaseLock(); }
          if (!this.open_) break;
        }
      } catch (e) { if (this.open_ && this.onClose) this.onClose(e); }
    }
    write(data) {
      const bytes = typeof data === 'string' ? Uint8Array.from([...data].map((c) => c.charCodeAt(0) & 0xff)) : data;
      this._q = this._q.then(() => this.writer.write(bytes)).catch((e) => { if (this.onClose) this.onClose(e); });
      return this._q;
    }
    async close() {
      this.open_ = false;
      try { await this.reader?.cancel(); } catch (e) {}
      try { this.writer?.releaseLock(); } catch (e) {}
      try { await this.port.close(); } catch (e) {}
    }
  }

  /** Диагностика: открыть порт на каждой скорости, послушать и поспрашивать, вернуть что пришло.
   *  port должен быть закрыт. Возвращает [{baud, bytes, text, hex, score}] */
  WebSerialTransport.probe = async function (port, bauds = [115200, 9600, 250000, 57600, 38400, 19200, 230400, 460800], onStep) {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const res = [];
    for (const baud of bauds) {
      if (onStep) onStep(baud);
      let got = [];
      try {
        await port.open({ baudRate: baud, bufferSize: 4096 });
        try { await port.setSignals({ dataTerminalReady: true, requestToSend: true }); } catch (e) {}
        const w = port.writable.getWriter(), rd = port.readable.getReader();
        const reading = (async () => { try { for (;;) { const { value, done } = await rd.read(); if (done) break; if (value) got.push(...value); } } catch (e) {} })();
        const tx = (d) => w.write(typeof d === 'string' ? new TextEncoder().encode(d) : Uint8Array.of(d)).catch(() => {});
        await sleep(2000);          // плата Arduino перезагружается при открытии порта
        await tx(0x18); await sleep(900);   // мягкий сброс GRBL -> приветствие "Grbl 1.1x"
        await tx('?\n'); await sleep(500);
        await tx('$I\n'); await sleep(700);
        await tx('\n'); await sleep(300);
        try { await rd.cancel(); } catch (e) {}
        await reading.catch(() => {});
        try { rd.releaseLock(); } catch (e) {} try { w.releaseLock(); } catch (e) {}
        await port.close();
      } catch (e) {
        res.push({ baud, bytes: 0, text: '', hex: '', score: 0, error: e.name + ': ' + e.message });
        try { await port.close(); } catch (_) {}
        if (e.name === 'NetworkError' || e.name === 'InvalidStateError') break; // порт занят – перебирать бессмысленно
        continue;
      }
      const text = got.map((b) => (b >= 32 && b < 127) || b === 10 || b === 13 ? String.fromCharCode(b) : '·').join('');
      const printable = got.length ? (got.filter((b) => (b >= 32 && b < 127) || b === 10 || b === 13).length / got.length) : 0;
      let score = 0;
      if (/grbl/i.test(text)) score = 100; else if (/<(Idle|Run|Hold|Alarm|Jog|Home|Door|Check|Sleep)[|>]/.test(text)) score = 90;
      else if (/\bok\b/.test(text) || /\[(VER|OPT|MSG)/.test(text)) score = 70;
      else if (got.length) score = Math.round(printable * 30);
      res.push({ baud, bytes: got.length, text, hex: got.slice(0, 24).map((b) => b.toString(16).padStart(2, '0')).join(' '), score });
      if (score >= 90) break; // нашли GRBL – дальше не ищем
    }
    return res;
  };
  class SimTransport {
    constructor(opts = {}) { this.sim = new GP.SimGrbl(opts); this.onData = null; this.onClose = null; this.name = 'Simulator'; }
    async open() { this.sim.onData = (d) => this.onData && setTimeout(() => this.onData(d), 0); this.sim.start(); }
    write(d) { this.sim.write(d); return Promise.resolve(); }
    async close() { this.sim.stop(); }
  }
  GP.WebSerialTransport = WebSerialTransport;
  GP.SimTransport = SimTransport;

  /* ---------------- controller ---------------- */
  const ALARMS = { 1: 'Hard limit triggered', 2: 'G-code motion target exceeds machine travel', 3: 'Reset while in motion – position lost, re-home', 4: 'Probe fail: not in expected initial state', 5: 'Probe fail: no contact', 6: 'Homing fail: reset during cycle', 7: 'Homing fail: safety door', 8: 'Homing fail: pull-off failed', 9: 'Homing fail: could not find limit switch' };
  const ERRORS = { 1: 'Expected command letter', 2: 'Bad number format', 3: 'Invalid $ command', 5: 'Homing not enabled', 8: 'Not idle', 9: 'G-code locked out during alarm/jog', 15: 'Jog target exceeds machine travel', 20: 'Unsupported/invalid G-code command', 21: 'Value missing', 22: 'Feed rate not set', 23: 'Value must be integer', 24: 'Two G-code commands need the same axis words', 33: 'Invalid target (e.g. arc)' };
  GP.GRBL_ALARMS = ALARMS; GP.GRBL_ERRORS = ERRORS;

  class GrblController {
    constructor(o = {}) {
      this.rxSize = o.rxSize || 120; // GRBL buffer is 127/128 – keep a margin
      this.pollMs = o.pollMs || 150;
      this.handlers = {};
      this.t = null; this.connected = false;
      this.status = { state: 'Disconnected', mpos: { x: 0, y: 0, z: 0 }, wpos: { x: 0, y: 0, z: 0 }, wco: { x: 0, y: 0, z: 0 }, buf: null, feed: 0, spindle: 0, ov: { f: 100, r: 100, s: 100 }, pins: '' };
      this.settings = {}; this.info = {};
      this.pending = []; this.pendingChars = 0; this.cmdQ = []; this.job = null; this.rxBuf = '';
      this.lastPrb = null; this.stopOnError = o.stopOnError !== false;
      this.invert = { x: false, y: false, z: false }; // software axis inversion (when $3 can't be used)
      this._raw = { mpos: { x: 0, y: 0, z: 0 }, wco: { x: 0, y: 0, z: 0 } };
    }
    on(ev, fn) { (this.handlers[ev] ||= []).push(fn); return this; }
    off(ev, fn) { this.handlers[ev] = (this.handlers[ev] || []).filter((f) => f !== fn); }
    emit(ev, ...a) { for (const f of this.handlers[ev] || []) { try { f(...a); } catch (e) { console.error(e); } } }

    async connect(transport) {
      this.t = transport;
      transport.onData = (d) => this._onData(d);
      transport.onClose = (e) => { this.emit('log', 'err', 'Connection lost: ' + (e && e.message ? e.message : e)); this._lost(); };
      await transport.open();
      this.connected = true; this.rxBuf = ''; this.rxBytes = 0; this.rawTail = ''; this._warned = false;
      this.status.state = 'Connecting';
      this.emit('connection', true);
      this._timer = setInterval(() => this._poll(), this.pollMs);
      this.lastStatusAt = Date.now(); this.gotStatus = false;
      setTimeout(() => this.write('\n'), 50);
      // плата Arduino перезагружается при открытии порта (DTR) – если за 2 с ничего не пришло, послать мягкий сброс, чтобы GRBL поздоровался
      setTimeout(() => { if (this.connected && !this.rxBytes && !(this.t instanceof SimTransport)) { this.emit('log', 'sys', 'Нет ответа – отправляю мягкий сброс (Ctrl‑X)'); this.rt(0x18); } }, 2000);
      setTimeout(() => { this.write('?'); this.cmd('$I').catch(() => {}); this.cmd('$$').catch(() => {}); this.cmd('$G').catch(() => {}); this.cmd('$#').catch(() => {}); }, 300);
    }
    async disconnect() {
      clearInterval(this._timer);
      if (this.job) this.abortJob('disconnect');
      try { await this.t?.close(); } catch (e) {}
      this._lost(true);
    }
    _lost(quiet) {
      clearInterval(this._timer);
      if (!this.connected && !quiet) return;
      this.connected = false;
      if (this.job) { this.job.state = 'aborted'; this.emit('job', this.job); this.job = null; }
      this.cmdQ.forEach((c) => c.reject && c.reject(new Error('disconnected')));
      this.cmdQ = []; this.pending = []; this.pendingChars = 0;
      this.status.state = 'Disconnected';
      this.emit('status', this.status);
      this.emit('connection', false);
    }
    _poll() {
      if (!this.connected) return;
      this.write('?');
      if (this.status.state !== 'Disconnected' && Date.now() - this.lastStatusAt > 4000 && !this._warned) { this._warned = true; {
        const raw = (this.rawTail || '').replace(/[^\x20-\x7e]/g, '·');
        this.emit('log', 'err', 'No status reply for 4 s – принято байт: ' + (this.rxBytes || 0) + (raw ? ', последнее: «' + raw + '»' : '') + '. ' + (this.rxBytes ? 'Похоже на неверную скорость порта или не‑GRBL прошивку.' : 'Тишина: неверная скорость, не тот порт/кабель или прошивка не отвечает на «?».') + ' Вкладка «Консоль» → «Диагностика связи».');
      } }
    }
    write(d) { if (this.connected && this.t) return this.t.write(d); }
    rt(code) { this.write(Uint8Array.of(code)); } // realtime byte

    /* ---------- receiving ---------- */
    _onData(chunk) {
      this.rxBytes = (this.rxBytes || 0) + chunk.length;
      this.rawTail = ((this.rawTail || '') + chunk).slice(-60);
      this.rxBuf += chunk;
      let i;
      while ((i = this.rxBuf.search(/\r?\n/)) >= 0) {
        const line = this.rxBuf.slice(0, i).trim();
        this.rxBuf = this.rxBuf.slice(this.rxBuf.indexOf('\n', i) + 1);
        if (line) this._onLine(line);
      }
    }
    _onLine(line) {
      if (line[0] === '<') return this._status(line);
      if (line === 'ok') { this.emit('log', 'rx', line, true); return this._ack(null); }
      let m;
      if ((m = /^error:(\d+)/.exec(line))) { const n = +m[1]; this.emit('log', 'err', `${line} – ${ERRORS[n] || 'see GRBL docs'}`); return this._ack(n); }
      if ((m = /^ALARM:(\d+)/.exec(line))) { const n = +m[1]; this.status.alarm = n; this.emit('log', 'err', `${line} – ${ALARMS[n] || ''}`); this.emit('alarm', n); if (this.job) this.abortJob('alarm'); this._flush(); return; }
      if (/^Grbl\s/i.test(line)) {
        this.emit('log', 'rx', line); this.info.welcome = line; this.status.alarm = 0; this._flush();
        if (this.job) this.abortJob('reset');
        this.emit('boot', { soft: Date.now() - (this._softAt || 0) < 3000 });
        // board (re)started – read version / settings / parser state again
        setTimeout(() => { if (this.connected) { this.cmd('$I').catch(() => {}); this.cmd('$$').catch(() => {}); this.cmd('$G').catch(() => {}); this.cmd('$#').catch(() => {}); } }, 150);
        return;
      }
      if ((m = /^\$(\d+)=(.*)$/.exec(line))) { this.settings[+m[1]] = parseFloat(m[2]); this.emit('log', 'rx', line, true); this.emit('settings', this.settings); return; }
      if ((m = /^\[PRB:([-\d.]+),([-\d.]+),([-\d.]+):(\d)\]/.exec(line))) { this.lastPrb = { ...this._inv({ x: +m[1], y: +m[2], z: +m[3] }), ok: m[4] === '1' }; this.emit('prb', this.lastPrb); }
      else if ((m = /^\[VER:(.*)\]/.exec(line))) this.info.ver = m[1];
      else if ((m = /^\[OPT:(.*)\]/.exec(line))) this.info.opt = m[1];
      else if ((m = /^\[GC:(.*)\]/.exec(line))) { this.info.gc = m[1]; this.emit('gc', m[1]); }
      else if ((m = /^\[(G5\d|G28|G30|G92):([-\d.,]+)\]/.exec(line))) {
        (this.info.params ||= {})[m[1]] = m[2];
        if (m[1] === 'G54') { const [x, y, z] = m[2].split(',').map(Number); this._raw.wco = { x, y, z }; this.status.wco = this._inv({ x, y, z }); }
      }
      this.emit('log', 'rx', line);
    }
    /** machine → user coordinates (axis inversion) */
    _inv(p) { const v = this.invert; return { x: v.x && p.x ? -p.x : p.x, y: v.y && p.y ? -p.y : p.y, z: v.z && p.z ? -p.z : p.z }; }
    /** user → machine: flip the sign of inverted axes in a G-code line; arcs get G2/G3 swapped (one mirrored axis) and I/J flipped */
    _xf(text) {
      const v = this.invert;
      if (!v || !(v.x || v.y || v.z)) return text;
      if (/^[$?!~]/.test(text) && !/^\$J=/i.test(text)) return text;
      const flip = (n) => (n.startsWith('-') ? n.slice(1) : n === '0' || /^0*\.?0*$/.test(n) ? n : '-' + n);
      const swap = (v.x ? 1 : 0) + (v.y ? 1 : 0) === 1;
      return text.replace(/\([^)]*\)|;.*$|[^();]+/g, (seg) => {
        if (seg[0] === '(' || seg[0] === ';') return seg;
        let t = seg.replace(/([XYZIJ])\s*([+-]?)(\d*\.?\d+)/gi, (m, a, sg, num) => {
          const A = a.toUpperCase(), on = A === 'X' || A === 'I' ? v.x : A === 'Y' || A === 'J' ? v.y : A === 'Z' ? v.z : false;
          if (!on) return m;
          return a + flip((sg === '-' ? '-' : '') + num);
        });
        if (swap) t = t.replace(/\bG0?([23])(?!\d)/gi, (m, d) => 'G' + (d === '2' ? '3' : '2'));
        return t;
      });
    }
    _status(line) {
      const body = line.replace(/^</, '').replace(/>$/, '').split('|');
      const [st, sub] = body[0].split(':');
      const S = this.status;
      S.state = st; S.sub = sub || '';
      this.lastStatusAt = Date.now(); this._warned = false; this.gotStatus = true;
      let hasM = false;
      const triple = (s) => { const [x, y, z] = s.split(',').map(Number); return { x, y, z }; };
      const R = this._raw;
      for (const f of body.slice(1)) {
        const [k, v] = [f.slice(0, f.indexOf(':')), f.slice(f.indexOf(':') + 1)];
        if (k === 'MPos') { R.mpos = triple(v); hasM = true; }
        else if (k === 'WPos') { const w = triple(v); R.mpos = { x: w.x + R.wco.x, y: w.y + R.wco.y, z: w.z + R.wco.z }; }
        else if (k === 'WCO') R.wco = triple(v);
        else if (k === 'Bf') { const [a, b] = v.split(',').map(Number); S.buf = { planner: a, rx: b }; }
        else if (k === 'FS') { const [a, b] = v.split(',').map(Number); S.feed = a; S.spindle = b; }
        else if (k === 'F') S.feed = +v;
        else if (k === 'Ov') { const [a, b, c] = v.split(',').map(Number); S.ov = { f: a, r: b, s: c }; }
        else if (k === 'Pn') S.pins = v;
      }
      S.mpos = this._inv(R.mpos); S.wco = this._inv(R.wco);
      S.wpos = this._inv({ x: R.mpos.x - R.wco.x, y: R.mpos.y - R.wco.y, z: R.mpos.z - R.wco.z });
      if (!body.some((f) => f.startsWith('Pn:'))) S.pins = '';
      this.emit('status', S);
      this._checkJobDone();
      this._pump();
    }

    /* ---------- sending ---------- */
    _ack(err) {
      const p = this.pending.shift();
      if (!p) return;
      this.pendingChars -= p.len;
      if (p.kind === 'cmd') {
        if (err === null) p.resolve && p.resolve(); else p.reject && p.reject(new Error('error:' + err));
      } else if (p.kind === 'job' && this.job) {
        this.job.acked++;
        this.job.ackedSrc = p.src;
        this.job.lastAck = Date.now();
        if (err !== null) {
          this.job.errors.push({ line: p.src, text: p.text, code: err });
          if (this.stopOnError) { this.job.paused = true; this.job.state = 'error'; this.emit('job', this.job); this.emit('jobError', { line: p.text, code: err }); }
        }
        this.emit('progress', this.job);
      }
      this._pump();
    }
    _flush() { // after reset/alarm: planner & buffer are empty
      this.cmdQ.forEach((c) => c.reject && c.reject(new Error('reset')));
      this.cmdQ = []; this.pending = []; this.pendingChars = 0;
    }
    _pump() {
      if (!this.connected) return;
      for (;;) {
        let item = null, from = null;
        if (this.cmdQ.length) { item = this.cmdQ[0]; from = 'cmd'; }
        else if (this.job && !this.job.paused && this.job.state === 'running' && this.job.sent < this.job.lines.length) { item = { text: this.job.lines[this.job.sent] }; from = 'job'; }
        if (!item) break;
        const txt = this._xf(item.text), len = txt.length + 1;
        if (this.pendingChars + len > this.rxSize && this.pending.length) break;
        if (from === 'cmd') { this.cmdQ.shift(); this.pending.push({ kind: 'cmd', len, resolve: item.resolve, reject: item.reject, text: item.text }); }
        else { const idx = this.job.sent++; this.pending.push({ kind: 'job', len, src: this.job.map ? this.job.map[idx] : idx, text: item.text }); this.job.sentTick = Date.now(); }
        this.pendingChars += len;
        this.write(txt + '\n');
        this.emit('log', 'tx', item.text, from === 'job');
        if (this.job && this.job.sent >= this.job.lines.length) this.job.allSent = true;
      }
    }
    /** send a single line and resolve when GRBL answers ok */
    cmd(text) {
      return new Promise((resolve, reject) => {
        if (!this.connected) return reject(new Error('not connected'));
        this.cmdQ.push({ text, resolve, reject });
        this._pump();
      });
    }
    async cmds(lines) { for (const l of lines) await this.cmd(l); }

    /* ---------- job ---------- */
    startJob(lines, map) {
      if (!this.connected) throw new Error('Not connected');
      if (this.job && this.job.state !== 'done' && this.job.state !== 'aborted') throw new Error('A job is already running');
      this.job = { lines, map, sent: 0, acked: 0, allSent: false, paused: false, state: 'running', t0: Date.now(), errors: [], total: lines.length, ackedSrc: 0 };
      this.emit('job', this.job);
      this._pump();
      return this.job;
    }
    pause() { if (this.job && this.job.state === 'running') { this.rt(0x21); this.job.paused = true; this.job.state = 'paused'; this.emit('job', this.job); } else this.rt(0x21); }
    resume() {
      this.rt(0x7e);
      if (this.job && (this.job.state === 'paused' || this.job.state === 'error')) { this.job.paused = false; this.job.state = 'running'; this.emit('job', this.job); this._pump(); }
    }
    abortJob(why = 'user') {
      if (!this.job) return;
      if (why === 'user') { this.rt(0x21); setTimeout(() => this.rt(0x18), 150); }
      this.job.state = 'aborted'; this.job.reason = why;
      this.emit('job', this.job);
      this.job = null;
      this.cmdQ = this.cmdQ.filter(() => false);
      this.pending = this.pending.filter((p) => p.kind === 'cmd'); this.pendingChars = this.pending.reduce((a, p) => a + p.len, 0);
    }
    _checkJobDone() {
      const j = this.job;
      // an 'Idle' report is only trusted if it was received well after the last ack (a stale report may predate the first move)
      if (j && j.state === 'running' && j.allSent && !this.pending.length && this.status.state === 'Idle' && Date.now() - (j.lastAck || 0) > this.pollMs * 2) {
        j.state = 'done'; j.t1 = Date.now();
        this.emit('job', j); this.emit('jobDone', j);
        this.job = null;
      }
    }
    get running() { return !!(this.job && (this.job.state === 'running' || this.job.state === 'paused' || this.job.state === 'error')); }

    /* ---------- machine commands ---------- */
    home() { return this.cmd('$H'); }
    unlock() { return this.cmd('$X'); }
    softReset() { this._softAt = Date.now(); this.rt(0x18); }
    jog(dx, dy, dz, feed = 1000) {
      const w = [];
      if (dx) w.push('X' + +dx.toFixed(3)); if (dy) w.push('Y' + +dy.toFixed(3)); if (dz) w.push('Z' + +dz.toFixed(3));
      if (!w.length) return Promise.resolve();
      return this.cmd(`$J=G91 G21 ${w.join(' ')} F${feed}`);
    }
    jogCancel() { this.rt(0x85); }
    goto(x, y, z, feed = 3000) {
      const w = [];
      if (x !== undefined && x !== null) w.push('X' + +x.toFixed(3)); if (y !== undefined && y !== null) w.push('Y' + +y.toFixed(3)); if (z !== undefined && z !== null) w.push('Z' + +z.toFixed(3));
      return this.cmd(`$J=G90 G21 ${w.join(' ')} F${feed}`);
    }
    setZero(axes = 'XYZ') { return this.cmd('G10 L20 P1 ' + [...axes].map((a) => a + '0').join(' ')).then(() => this.cmd('$#')); }
    gotoZero() { return this.cmd('G0 X0 Y0'); }
    setSetting(n, v) { return this.cmd(`$${n}=${v}`).then(() => (this.settings[n] = +v)); }
    readSettings() { return this.cmd('$$'); }
    // overrides: kind 'f' | 'r' | 's' ; action 'reset' | 'inc10' | 'dec10' | 'inc1' | 'dec1' | 'half' | 'quarter'
    override(kind, action) {
      const codes = {
        f: { reset: 0x90, inc10: 0x91, dec10: 0x92, inc1: 0x93, dec1: 0x94 },
        r: { reset: 0x95, half: 0x96, quarter: 0x97 },
        s: { reset: 0x99, inc10: 0x9a, dec10: 0x9b, inc1: 0x9c, dec1: 0x9d, toggle: 0x9e },
      };
      const c = codes[kind] && codes[kind][action];
      if (c) this.rt(c);
    }

    /* ---------- probing / height map ---------- */
    async probeZ(zMax = -10, feed = 60) {
      this.lastPrb = null;
      await this.cmd(`G38.2 Z${zMax} F${feed}`);
      const p = this.lastPrb;
      if (!p || !p.ok) throw new Error('Probe: no contact');
      return p.z - this.status.wco.z; // work coordinates
    }
    async probeHeightMap(hm, o = {}, onProgress) {
      const { zSafe = 5, zMax = -10, feed = 60, travel = 3000 } = o;
      this._probeCancel = false;
      await this.cmd('G90');
      const order = hm.order();
      let n = 0;
      for (const [i, j] of order) {
        if (this._probeCancel) throw new Error('cancelled');
        const [x, y] = hm.point(i, j);
        await this.cmd(`G0 Z${zSafe}`);
        await this.cmd(`G0 X${+x.toFixed(3)} Y${+y.toFixed(3)}`);
        const z = await this.probeZ(zMax, feed);
        hm.set(i, j, z);
        await this.cmd(`G0 Z${zSafe}`);
        n++;
        if (onProgress) onProgress(n, order.length, hm);
      }
      // make map relative to the first point so Z0 stays the pen height at the start of the map
      const ref = hm.z[0][0];
      hm.z = hm.z.map((r) => r.map((v) => v - ref));
      return hm;
    }
    cancelProbe() { this._probeCancel = true; }
  }
  GP.GrblController = GrblController;
})();
