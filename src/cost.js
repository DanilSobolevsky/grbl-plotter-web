/* Calculator: what one sheet of a notebook (and the whole set of notes) costs and how long the plotter writes it.
   Paper + ink (metres of line ÷ what a refill writes) + electricity + wear of the plotter; time from the same
   estimate as the G-code (pen speed, travel speed, pen lifts). With a selling price – profit per sheet and per hour. */
(function () {
  const GP = globalThis.GP, { $, esc } = GP.ui;
  const A = GP.app, S = A.S;
  const C = (GP.cost = {});
  const tr = (text) => GP.i18n.translate(text);
  const format = (text, values) => GP.i18n.format(text, values);
  const locale = () => GP.i18n.language || 'ru';
  const num = (value, options) => value.toLocaleString(locale(), options);

  C.DEF = { bookPrice: 80, bookSheets: 48, refillPrice: 15, refillKm: 2, plotPrice: 5000, plotSheets: 3000, watts: 15, kwh: 6.5, sell: 0 };
  const cfg = () => {
    const old = S.cfg.cost || {};
    // старое значение по умолчанию (7000 ₽) меняем на цену Neo-2.0 — 5000 ₽
    if (!old.v && old.plotPrice === 7000) old.plotPrice = 5000;
    return (S.cfg.cost = { ...C.DEF, ...old, v: 2 });
  };
  const money = (v) => (v < 10
    ? num(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : num(Math.round(v), { maximumFractionDigits: 0 })) + ' ₽';
  const mins = (s) => {
    s = Math.round(s);
    if (s < 60) return format('{n} с', { n: num(s) });
    const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
    return h
      ? format('{h} ч {m} мин', { h: num(h), m: num(m) })
      : format('{m} мин', { m: num(m) });
  };
  const plen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };

  /** per page: metres of ink, travel, pen lifts and time – from the notes layout (all pages, whatever page is selected to plot) */
  function pagesOfNotes(l) {
    const g = S.cfg.gen || {}, feed = +g.feedDraw || 2000, rapid = +g.rapidFeed || 6000, lift = g.mode === 'z' ? 0.4 : 0.25;
    return l.info.pages.map((pg) => {
      let draw = 0, travel = 0, pens = 0, last = null;
      for (const p of pg.paths) {
        if (!p.pts.length) continue;
        draw += plen(p.pts); pens++;
        if (last) travel += Math.hypot(p.pts[0][0] - last[0], p.pts[0][1] - last[1]);
        last = p.pts[p.pts.length - 1];
      }
      return { draw, travel, pens, time: (draw / feed + travel / rapid) * 60 + pens * lift };
    });
  }
  /** the job as it is: one «sheet» = the whole G-code */
  function pagesOfJob() {
    const p = S.parsed, st = S.stats;
    if (!p || !st || !st.lines) return [];
    if (p.pg && p.n) { // notes G-code has page marks: split by them
      const by = new Map();
      for (let i = 0; i < p.n; i++) {
        const k = p.pg[i] || 0, l = Math.hypot(p.xy[i * 4 + 2] - p.xy[i * 4], p.xy[i * 4 + 3] - p.xy[i * 4 + 1]);
        const e = by.get(k) || { draw: 0, travel: 0, pens: 0, t0: i ? p.t[i - 1] : 0, t1: 0 };
        if (p.flag[i] & 2) e.draw += l; else if (p.flag[i] & 1) e.travel += l;
        if ((p.flag[i] & 2) && !(i && p.flag[i - 1] & 2)) e.pens++;
        e.t1 = p.t[i]; by.set(k, e);
      }
      const keys = [...by.keys()].sort((a, b) => a - b);
      if (keys.length > 1 || keys[0]) return keys.map((k) => { const e = by.get(k); return { draw: e.draw, travel: e.travel, pens: e.pens, time: e.t1 - e.t0 }; });
    }
    return [{ draw: st.draw, travel: st.travel, pens: 0, time: st.time }];
  }
  /** everything the calculator shows */
  C.estimate = () => {
    const c = cfg(), l = GP.notesUI && GP.notesUI.selNotes();
    let pages, src, notebook = true, name;
    if (l && l.info && l.info.pages.length) { pages = pagesOfNotes(l); src = 'notes'; name = l.name; notebook = l.notes.sheet !== 'none' || l.notes.look === 'grid' || l.notes.look === 'lines' || l.notes.rule !== 'none'; }
    else { pages = pagesOfJob(); src = 'job'; name = tr('Текущее задание'); notebook = false; }
    if (!pages.length) return null;
    const perSheet = notebook ? 2 : 1, sheets = Math.max(1, Math.ceil(pages.length / perSheet));
    const sum = (k) => pages.reduce((s, p) => s + p[k], 0);
    const draw = sum('draw'), time = sum('time'), travel = sum('travel');
    const paper = sheets * (c.bookPrice / Math.max(1, c.bookSheets));
    const ink = (draw / 1e6 / Math.max(0.01, c.refillKm)) * c.refillPrice;
    const power = (c.watts * time) / 3600 / 1000 * c.kwh;
    const wear = sheets * (c.plotPrice / Math.max(1, c.plotSheets));
    const total = paper + ink + power + wear;
    const r = { src, name, notebook, pages: pages.length, sheets, draw, travel, time, paper, ink, power, wear, total, per: { total: total / sheets, paper: paper / sheets, ink: ink / sheets, power: power / sheets, wear: wear / sheets, time: time / sheets, draw: draw / sheets }, refills: draw / 1e6 / Math.max(0.01, c.refillKm), books: notebook ? sheets / Math.max(1, c.bookSheets) : 0 };
    if (c.sell > 0) { r.revenue = c.sell * sheets; r.profit = r.revenue - total; r.perHour = time > 0 ? (r.profit / time) * 3600 : 0; }
    return r;
  };
  C.short = () => {
    const r = C.estimate();
    return r ? format('≈ {money} и {time} за лист', { money: money(r.per.total), time: mins(r.per.time) }) : '';
  };

  /* ================================================================== dialog */
  const css = document.createElement('style');
  css.textContent = `
.cost{display:grid;grid-template-columns:270px 1fr;gap:22px;min-width:min(780px,86vw)}
.cost fieldset{border:0;margin:0 0 12px;padding:0}
.cost legend{font-weight:600;margin-bottom:6px;padding:0}
.cost .row{--ctl:110px}
.cost .unit{color:var(--mut);font-size:12px;margin-left:6px;width:54px;flex:none}
.cost .row{grid-template-columns:minmax(0,1fr) 170px}
.cost .big{font-size:34px;font-weight:650;letter-spacing:-.6px;font-variant-numeric:tabular-nums;line-height:1.1}
.cost .sub{color:var(--mut);margin:2px 0 14px}
.cost table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.cost th{font-weight:500;color:var(--mut);text-align:right;padding:6px 8px;border-bottom:1px solid var(--line)}
.cost th:first-child,.cost td:first-child{text-align:left}
.cost td{padding:7px 8px;border-bottom:1px solid var(--line2);text-align:right}
.cost tr.tot td{font-weight:650;border-bottom:0;padding-top:10px}
.cost .bar{display:flex;height:8px;border-radius:99px;overflow:hidden;background:var(--panel2);margin:14px 0 6px}
.cost .bar i{display:block;height:100%}
.cost .legend{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--mut)}
.cost .legend span::before{content:"";display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:5px;background:var(--c)}
.cost .profit{margin-top:14px;padding:10px 12px;border-radius:10px;background:var(--ok-t)}
.cost .profit.neg{background:var(--err-t)}
@media (max-width:760px){.cost{grid-template-columns:1fr}}`;
  document.head.appendChild(css);
  const COL = { paper: '#5b8def', ink: '#2d4fd7', power: '#e5b341', wear: '#8b94a7' };

  C.open = () => {
    const c = cfg();
    const field = (k, label, unit, step = 1) => `<div class="row"><label for="cost-${k}">${label}</label><span style="display:flex;align-items:center"><input type="number" id="cost-${k}" data-cost="${k}" value="${c[k]}" min="0" step="${step}"><span class="unit">${unit}</span></span></div>`;
    const d = GP.dialog(`<h3>Сколько стоит лист</h3>
      <div class="cost">
        <div>
          <fieldset><legend>Тетрадь</legend>${field('bookPrice', 'Цена', '₽')}${field('bookSheets', 'Листов', 'л.')}</fieldset>
          <fieldset><legend>Стержень ручки</legend>${field('refillPrice', 'Цена', '₽')}${field('refillKm', 'Пишет', 'км', 0.1)}</fieldset>
          <fieldset><legend>Плоттер</legend>${field('plotPrice', 'Цена', '₽', 100)}${field('plotSheets', 'Прослужит', 'листов', 100)}${field('watts', 'Мощность', 'Вт')}${field('kwh', 'Электричество', '₽/кВт·ч', 0.1)}</fieldset>
          <fieldset><legend>Если продаёте</legend>${field('sell', 'Цена листа', '₽', 5)}</fieldset>
          <p class="hint">Шариковый стержень обычно пишет 1,5–3 км линии. Износ – цена плоттера, разложенная на число листов, которое он напишет.</p>
        </div>
        <div id="costOut"></div>
      </div>`);
    const out = d.querySelector('#costOut');
    const render = () => {
      const r = C.estimate();
      if (!r) { out.innerHTML = '<p class="hint">Нет задания: создайте конспект или откройте рисунок – и здесь появится расчёт.</p>'; return; }
      const parts = [['paper', tr('Бумага')], ['ink', tr('Чернила')], ['power', tr('Электричество')], ['wear', tr('Износ плоттера')]];
      const tot = Math.max(1e-9, r.per.total);
      const unit = tr(r.notebook ? 'лист тетради' : r.src === 'job' ? 'задание' : 'лист');
      const sheetUnit = tr(r.notebook ? 'л. тетради (с двух сторон)' : 'л.');
      const books = r.notebook ? format(', это {books} тетради', { books: num(r.books, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }) : '';
      const refills = r.refills < 0.01
        ? format('меньше {n}', { n: num(0.01, { maximumFractionDigits: 2 }) })
        : num(r.refills, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const summary = format('{name}: {pages} стр. = {sheets} {sheetUnit}{books}; стержней уйдёт {refills}.', {
        name: r.name, pages: num(r.pages), sheets: num(r.sheets), sheetUnit, books, refills,
      });
      out.innerHTML = `
        <div class="big">${money(r.per.total)}</div>
        <div class="sub">${format('за {unit} · пишет {time} · {distance} м линии', { unit, time: mins(r.per.time), distance: num(r.per.draw / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</div>
        <div class="bar">${parts.map(([k]) => `<i style="width:${(r.per[k] / tot) * 100}%;background:${COL[k]}"></i>`).join('')}</div>
        <div class="legend">${parts.map(([k, n]) => `<span style="--c:${COL[k]}">${n}</span>`).join('')}</div>
        <table style="margin-top:14px">
          <tr><th></th><th>${format('За {unit}', { unit: tr('лист') })}</th><th>${esc(tr(r.src === 'notes' ? 'Весь конспект' : 'Всё задание'))}</th></tr>
          ${parts.map(([k, n]) => `<tr><td>${n}</td><td>${money(r.per[k])}</td><td>${money(r[k])}</td></tr>`).join('')}
          <tr><td>${tr('Время')}</td><td>${mins(r.per.time)}</td><td>${mins(r.time)}</td></tr>
          <tr class="tot"><td>${tr('Итого')}</td><td>${money(r.per.total)}</td><td>${money(r.total)}</td></tr>
        </table>
        <p class="hint" style="margin-top:10px">${esc(summary)}</p>
        ${r.revenue !== undefined ? `<div class="profit${r.profit < 0 ? ' neg' : ''}">${format('Выручка {revenue}, прибыль {profit} – это {perSheet} с листа и около {perHour} за час работы плоттера.', { revenue: money(r.revenue), profit: money(r.profit), perSheet: money(r.profit / r.sheets), perHour: money(r.perHour) })}</div>` : ''}`;
    };
    const languageChanged = () => render();
    document.addEventListener('gp:language', languageChanged);
    d.addEventListener('close', () => document.removeEventListener('gp:language', languageChanged), { once: true });
    d.querySelectorAll('[data-cost]').forEach((inp) => (inp.oninput = () => { const v = parseFloat(String(inp.value).replace(',', '.')); if (isFinite(v) && v >= 0) { S.cfg.cost[inp.dataset.cost] = v; A.saveCfg(); render(); } }));
    render();
  };

  /* entry points: the G-code bar and the notes editor status line */
  const bar = document.querySelector('#gcodeBar .bar'), sp = bar && bar.querySelector('.sp');
  if (sp) { const b = document.createElement('button'); b.className = 'sm'; b.id = 'btnCost'; b.dataset.i = 'coin'; b.textContent = 'Стоимость'; b.title = 'Сколько стоит лист: бумага, чернила, электричество, износ, время'; b.onclick = C.open; sp.after(b); }
})();
