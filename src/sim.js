/* Virtual GRBL 1.1 controller for testing / demo without hardware.
 * Implements: 128-byte RX buffer semantics, 16-block planner, ok/error replies, '?' status,
 * realtime commands (! ~ 0x18 0x85 overrides), $$, $H, $X, $J=, G38.2 probing, G10 L20, M0 hold. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});

  class SimGrbl {
    constructor(o = {}) {
      this.speed = o.speed || 10; // time acceleration
      this.rxSize = 128; this.plannerSize = 16;
      this.probeSurface = o.probeSurface ?? -2; // machine Z where the "workpiece" is
      this.onData = null;
      this.settings = { 0: 10, 1: 25, 3: 0, 4: 0, 5: 0, 6: 0, 10: 1, 11: 0.01, 12: 0.002, 13: 0, 20: 0, 21: 0, 22: 0, 23: 0, 24: 25, 25: 500, 26: 250, 27: 1, 30: 1000, 31: 0, 32: 0, 100: 250, 101: 250, 102: 250, 110: 6000, 111: 6000, 112: 1000, 120: 200, 121: 200, 122: 100, 130: 300, 131: 200, 132: 50 };
      this.reset(true);
      this._timer = null;
    }
    start() {
      if (this._timer) return;
      let last = Date.now();
      this._timer = setInterval(() => { const n = Date.now(); this.tick((n - last) / 1000); last = n; }, 20);
      if (this._timer.unref) this._timer.unref();
      this._emit("\r\nGrbl 1.1h ['$' for help]\r\n");
    }
    stop() { clearInterval(this._timer); this._timer = null; }
    reset(hard) {
      this.m = hard ? { x: 0, y: 0, z: 0 } : this.m;
      this.wco = hard ? { x: 0, y: 0, z: 0 } : this.wco;
      this.rx = ''; this.waitProbe = false; this.lines = []; this.blocks = []; this.cur = null;
      this.state = 'Idle'; this.hold = false; this.alarm = 0; this.sleep = false;
      this.feed = 0; this.s = 0; this.spOn = false; this.abs = true; this.inch = false; this.motion = 0;
      this.ov = { f: 100, r: 100, s: 100 };
      this.statusCount = 0; this.pending = '';
      this.parseState = { x: this.m ? this.m.x : 0, y: this.m ? this.m.y : 0, z: this.m ? this.m.z : 0 };
    }
    _emit(s) { if (this.onData) this.onData(s); }
    _used() { return this.lines.reduce((a, l) => a + l.length + 1, 0) + this.pending.length; }
    write(data) {
      const bytes = typeof data === 'string' ? [...data].map((c) => c.charCodeAt(0)) : [...data];
      for (const b of bytes) {
        const c = String.fromCharCode(b);
        if (b === 0x3f) { this._status(); continue; }
        if (c === '!') { if (this.state === 'Run' || this.state === 'Jog') { this.hold = true; this.state = 'Hold:1'; } continue; }
        if (c === '~') { if (this.hold || this.state.startsWith('Hold')) { this.hold = false; this.state = this.cur || this.blocks.length ? 'Run' : 'Idle'; } continue; }
        if (b === 0x18) { this.reset(false); this._emit("\r\nGrbl 1.1h ['$' for help]\r\n"); continue; }
        if (b === 0x85) { this.blocks = this.blocks.filter((k) => !k.jog); if (this.cur && this.cur.jog) this.cur = null; if (!this.cur && !this.blocks.length) this.state = 'Idle'; continue; }
        if (b >= 0x90 && b <= 0x9e) { this._override(b); continue; }
        if (c === '\r') continue;
        if (c === '\n') { this.lines.push(this.pending.trim()); this.pending = ''; continue; }
        this.pending += c;
      }
    }
    _override(b) {
      const o = this.ov;
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      if (b === 0x90) o.f = 100; else if (b === 0x91) o.f = clamp(o.f + 10, 10, 200); else if (b === 0x92) o.f = clamp(o.f - 10, 10, 200); else if (b === 0x93) o.f = clamp(o.f + 1, 10, 200); else if (b === 0x94) o.f = clamp(o.f - 1, 10, 200);
      else if (b === 0x95) o.r = 100; else if (b === 0x96) o.r = 50; else if (b === 0x97) o.r = 25;
      else if (b === 0x99) o.s = 100; else if (b === 0x9a) o.s = clamp(o.s + 10, 10, 200); else if (b === 0x9b) o.s = clamp(o.s - 10, 10, 200); else if (b === 0x9c) o.s = clamp(o.s + 1, 10, 200); else if (b === 0x9d) o.s = clamp(o.s - 1, 10, 200);
    }
    _status() {
      const f = (n) => n.toFixed(3);
      let st = this.alarm ? 'Alarm' : this.state;
      const bf = `${this.plannerSize - this.blocks.length - (this.cur ? 1 : 0)},${Math.max(0, this.rxSize - 1 - this._used())}`;
      let s = `<${st}|MPos:${f(this.m.x)},${f(this.m.y)},${f(this.m.z)}|Bf:${bf}|FS:${Math.round(this.curFeed || 0)},${this.spOn ? Math.round(this.s) : 0}`;
      if (this.statusCount % 10 === 0 || this.statusCount < 2) s += `|WCO:${f(this.wco.x)},${f(this.wco.y)},${f(this.wco.z)}`;
      if (this.statusCount % 5 === 0) s += `|Ov:${this.ov.f},${this.ov.r},${this.ov.s}`;
      this.statusCount++;
      this._emit(s + '>\r\n');
    }
    _err(n) { this._emit(`error:${n}\r\n`); }
    tick(dt) {
      // execute current / queued blocks
      let budget = dt * this.speed;
      while (budget > 0) {
        if (this.hold || this.alarm) break;
        if (!this.cur) {
          if (!this.blocks.length) { if (this.state === 'Run' || this.state === 'Jog') this.state = 'Idle'; break; }
          this.cur = this.blocks.shift();
          this.cur.t = 0;
          if (this.cur.ev) this.cur.ev();
          this.state = this.cur.jog ? 'Jog' : 'Run';
          if (this.cur.hold) { this.cur = null; this.hold = true; this.state = 'Hold:0'; continue; }
        }
        const b = this.cur;
        const dur = b.dur / (b.rapid ? this.ov.r / 100 : this.ov.f / 100);
        this.curFeed = b.rapid ? this.settings[110] : b.feed * (this.ov.f / 100);
        const need = Math.max(0, dur - b.t);
        const step = Math.min(need, budget);
        const t0 = b.t; b.t += step; budget -= step;
        if (b.to) {
          const k = dur > 0 ? b.t / dur : 1, k0 = dur > 0 ? t0 / dur : 1;
          // linear interpolation from block start (stored on first run)
          if (!b.from) b.from = { ...this.m };
          this.m = { x: b.from.x + (b.to.x - b.from.x) * k, y: b.from.y + (b.to.y - b.from.y) * k, z: b.from.z + (b.to.z - b.from.z) * k };
        }
        if (b.t >= dur - 1e-12) { if (b.to) this.m = { ...b.to }; if (b.done) b.done(); this.cur = null; this.curFeed = 0; }
      }
      this._parse();
    }
    _parse() {
      while (this.lines.length && !this.waitProbe) {
        const raw = this.lines[0];
        const line = raw.replace(/\([^)]*\)/g, '').replace(/;.*$/, '').replace(/\s+/g, '').toUpperCase();
        const motionLike = /[GXYZMS]/.test(line) && !line.startsWith('$') ;
        if (motionLike && this.blocks.length >= this.plannerSize - 1) break; // planner full → block (no ok)
        this.lines.shift();
        this._exec(line, raw);
      }
    }
    _exec(line, raw) {
      if (!line) { this._emit('ok\r\n'); return; }
      if (this.sleep && !/^\$(\$|I|G|#)$/.test(line)) { this._err(8); return; } // в режиме сна – только сброс
      if (line[0] === '$') {
        if (line === '$$') { for (const k of Object.keys(this.settings).map(Number).sort((a, b) => a - b)) this._emit(`$${k}=${this.settings[k]}\r\n`); this._emit('ok\r\n'); return; }
        if (line === '$I') { this._emit('[VER:1.1h.20260101:Simulator]\r\n[OPT:V,15,128]\r\nok\r\n'); return; }
        if (line === '$G') { this._emit(`[GC:G${this.motion} G54 G17 G21 ${this.abs ? 'G90' : 'G91'} G94 M${this.spOn ? 3 : 5} M9 T0 F${this.feed} S${this.s}]\r\nok\r\n`); return; }
        if (line === '$#') { this._emit(`[G54:${this.wco.x.toFixed(3)},${this.wco.y.toFixed(3)},${this.wco.z.toFixed(3)}]\r\nok\r\n`); return; }
        if (line === '$SLP') { this.blocks = []; this.cur = null; this.sleep = true; this.state = 'Sleep'; this._emit('ok\r\n[MSG:Sleeping]\r\n'); return; }
        if (line === '$X') { this.alarm = 0; this.state = 'Idle'; this._emit('[MSG:Caution: Unlocked]\r\nok\r\n'); return; }
        if (line === '$H') { this.blocks.push({ to: { x: 0, y: 0, z: 0 }, rapid: true, dur: 1, done: () => {} }); this.parseState = { x: 0, y: 0, z: 0 }; this._emit('ok\r\n'); return; }
        const set = /^\$(\d+)=(-?[\d.]+)$/.exec(line);
        if (set) { this.settings[+set[1]] = parseFloat(set[2]); this._emit('ok\r\n'); return; }
        const jog = /^\$J=(.*)$/.exec(line);
        if (jog) {
          if (this.alarm) { this._err(9); return; }
          const w = this._words(jog[1]);
          const rel = /G91/.test(jog[1]);
          const to = { x: this.parseState.x, y: this.parseState.y, z: this.parseState.z };
          for (const a of ['x', 'y', 'z']) if (w[a.toUpperCase()] !== undefined) to[a] = rel ? to[a] + w[a.toUpperCase()] : w[a.toUpperCase()] + this.wco[a];
          this._queueMove(to, false, w.F || 1000, true);
          this._emit('ok\r\n'); return;
        }
        this._err(3); return;
      }
      if (this.alarm) { this._err(9); return; }
      const w = this._words(line);
      // modal groups
      const gs = [...line.matchAll(/G(\d+\.?\d*)/g)].map((m) => parseFloat(m[1]));
      for (const g of gs) { if (g === 90) this.abs = true; else if (g === 91) this.abs = false; else if ([0, 1, 2, 3].includes(g)) this.motion = g; else if (g === 20) this.inch = true; else if (g === 21) this.inch = false; }
      if (/G10L20P1/.test(line)) {
        for (const a of ['x', 'y', 'z']) if (w[a.toUpperCase()] !== undefined) this.wco[a] = this.parseState[a] - w[a.toUpperCase()];
        this._emit('ok\r\n'); return;
      }
      if (w.F !== undefined) this.feed = w.F;
      if (w.S !== undefined) this.s = w.S;
      const ms = [...line.matchAll(/M(\d+)/g)].map((m) => +m[1]);
      for (const m of ms) {
        if (m === 3 || m === 4) this.blocks.push({ dur: 0, ev: () => (this.spOn = true), s: w.S });
        else if (m === 5) this.blocks.push({ dur: 0, ev: () => (this.spOn = false) });
        else if (m === 0 || m === 1) this.blocks.push({ dur: 0, hold: true });
      }
      if (gs.includes(4)) { this.blocks.push({ dur: (w.P || 0) / this.speed * this.speed, rapid: false, feed: 1 }); }
      if (gs.includes(38.2)) {
        const to = { ...this.parseState };
        for (const a of ['x', 'y', 'z']) if (w[a.toUpperCase()] !== undefined) to[a] = this.abs ? w[a.toUpperCase()] + this.wco[a] : to[a] + w[a.toUpperCase()];
        const hitZ = Math.max(to.z, this.probeSurface);
        const target = { ...to, z: hitZ };
        this.parseState = { ...target };
        this.waitProbe = true; // real GRBL blocks the parser until the probe cycle ends; PRB comes before ok
        this._queueMove(target, false, w.F || 50, false, () => {
          this._emit(`[PRB:${target.x.toFixed(3)},${target.y.toFixed(3)},${target.z.toFixed(3)}:${to.z <= this.probeSurface ? 1 : 0}]\r\nok\r\n`);
          this.waitProbe = false;
        });
        return;
      }
      const hasAxis = w.X !== undefined || w.Y !== undefined || w.Z !== undefined;
      if (hasAxis && !gs.some((g) => [28, 30, 53, 92].includes(g))) {
        const to = { ...this.parseState };
        for (const a of ['x', 'y', 'z']) {
          const v = w[a.toUpperCase()];
          if (v !== undefined) to[a] = this.abs ? v * (this.inch ? 25.4 : 1) + this.wco[a] : to[a] + v * (this.inch ? 25.4 : 1);
        }
        if (to.x < -1e-6 || to.y < -1e-6 || to.x > this.settings[130] + this.wco.x * 0 + 1e-6 && false) { }
        if (this.motion === 0) this._queueMove(to, true, 0, false);
        else if (this.feed <= 0) { this._err(22); return; }
        else this._queueMove(to, false, this.feed, false);
      }
      this._emit('ok\r\n');
    }
    _words(line) { const o = {}; for (const m of line.matchAll(/([XYZFSPIJR])(-?\d*\.?\d+)/g)) o[m[1]] = parseFloat(m[2]); return o; }
    _queueMove(to, rapid, feed, jog, done) {
      const from = { ...this.parseState };
      const len = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
      const rate = rapid ? this.settings[110] : feed;
      this.blocks.push({ to: { ...to }, from: undefined, rapid, feed: rate, dur: rate > 0 ? (len / rate) * 60 : 0, jog, done });
      this.parseState = { ...to };
    }
  }
  GP.SimGrbl = SimGrbl;
})();
