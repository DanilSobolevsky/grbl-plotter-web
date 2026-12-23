/* CRM + калькулятор цены заказа.
   Плавающее окно (двигается, растягивается по ширине и высоте, запоминает геометрию):
   – Калькулятор: страницы, расход чернил, ручки, время, коэффициент, доставка тетради → цена клиенту;
   – Заказы: таблица со своими полями, статусы, автоматическая цена по числу страниц, итоги, CSV/JSON;
   – Поля: конструктор – добавить/переименовать/удалить поле любого типа. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const M = (GP.crm = {});

  /* ================================================================ чистая часть (тестируется в Node) */
  M.CALC_DEF = {
    pages: 20,        // страниц в типовом заказе
    inkMlPerPage: 0.03, // мл чернил на страницу
    inkPriceMl: 4,    // ₽ за мл
    penPrice: 150,    // ₽ за ручку
    penPages: 350,    // страниц хватает одной ручки
    minPerPage: 1.2,  // минут пишет одна страница
    ratePerHour: 400, // ₽/час работы
    coef: 1.6,        // наш коэффициент накрутки
    notebookPrice: 90,// ₽ тетрадь
    delivery: 250,    // ₽ доставка тетради клиенту
    extra: 0,         // прочие расходы, ₽
  };
  /** полная смета заказа: себестоимость + цена клиенту */
  M.price = (c) => {
    const n = (v) => Math.max(0, +v || 0);
    const pages = n(c.pages);
    const ink = pages * n(c.inkMlPerPage) * n(c.inkPriceMl);
    const pens = Math.ceil(pages / Math.max(1, n(c.penPages))) * n(c.penPrice);
    const timeH = (pages * n(c.minPerPage)) / 60;
    const work = timeH * n(c.ratePerHour);
    const cost = n(c.notebookPrice) + ink + pens + work + n(c.extra);
    const price = cost * (n(c.coef) || 1) + n(c.delivery);
    return { pages, ink, pens, timeH, work, cost, delivery: n(c.delivery), price };
  };
  M.FIELD_TYPES = { text: 'Текст', number: 'Число', date: 'Дата', select: 'Список', check: 'Галочка' };
  M.FIELDS_DEF = [
    { id: 'client', name: 'Клиент', type: 'text' },
    { id: 'phone', name: 'Телефон', type: 'text' },
    { id: 'pages', name: 'Страниц', type: 'number', role: 'pages' },
    { id: 'status', name: 'Статус', type: 'select', options: ['Новый', 'В работе', 'Готов', 'Выдан', 'Оплачен'] },
    { id: 'deadline', name: 'Сдать до', type: 'date' },
    { id: 'comment', name: 'Комментарий', type: 'text' },
  ];
  /** цена записи: число страниц берётся из поля с role 'pages', остальное – из параметров калькулятора */
  M.recordPrice = (rec, fields, calc) => {
    const pf = fields.find((f) => f.role === 'pages' && f.type === 'number');
    return M.price({ ...calc, pages: pf ? +rec[pf.id] || 0 : +calc.pages || 0 });
  };
  const round10 = (v) => Math.round(v / 10) * 10;
  M.money = (v) => round10(v).toLocaleString('ru-RU') + ' ₽';
  M.moneyExact = (v) => (v < 10 ? v.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : Math.round(v).toLocaleString('ru-RU')) + ' ₽';
  M.timeStr = (h) => { const m = Math.round(h * 60); return m < 60 ? m + ' мин' : (Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин').replace(' 0 мин', ''); };

  if (typeof document === 'undefined') return; // дальше – только браузер

  /* ================================================================ плавающие окна (драг + ресайз) */
  const W = (GP.win = {});
  const geoKey = (id) => 'gpw-win-' + id;
  const wins = new Map();
  let zTop = 100;
  const css = document.createElement('style');
  css.textContent = `
.gpw{position:fixed;display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 40px rgba(10,20,40,.25);min-width:320px;min-height:200px;overflow:hidden}
.gpw>header{display:flex;align-items:center;gap:8px;padding:7px 10px;background:var(--panel2);border-bottom:1px solid var(--line);cursor:grab;user-select:none;touch-action:none}
.gpw>header:active{cursor:grabbing}
.gpw>header b{font-size:13px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gpw>header button{border:0;background:none;color:var(--mut);cursor:pointer;font-size:15px;line-height:1;padding:2px 6px;border-radius:6px}
.gpw>header button:hover{background:var(--line);color:var(--txt)}
.gpw>.bd{flex:1;overflow:auto;padding:12px}
.gpw .rs{position:absolute;z-index:2}
.gpw .rs.se{right:-3px;bottom:-3px;width:18px;height:18px;cursor:nwse-resize}
.gpw .rs.e{right:-3px;top:0;bottom:0;width:7px;cursor:ew-resize}
.gpw .rs.s{left:0;right:0;bottom:-3px;height:7px;cursor:ns-resize}
.gpw.min>.bd,.gpw.min .rs{display:none}
.gpw.min{min-height:0!important;height:auto!important;width:220px!important}`;
  document.head.appendChild(css);

  W.create = ({ id, title, x = 80, y = 80, w = 640, h = 480, minW = 320, minH = 200, content }) => {
    if (wins.has(id)) { const o = wins.get(id); o.el.style.display = 'flex'; o.el.style.zIndex = ++zTop; return o; }
    const el = document.createElement('div');
    el.className = 'gpw'; el.dataset.win = id;
    let g = { x, y, w, h };
    try { g = { ...g, ...JSON.parse(localStorage.getItem(geoKey(id)) || '{}') }; } catch (e) {}
    el.style.cssText = `left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px;z-index:${++zTop}`;
    el.innerHTML = `<header><b>${title}</b><button data-min title="Свернуть/развернуть">–</button><button data-x title="Закрыть">×</button></header><div class="bd"></div><i class="rs e"></i><i class="rs s"></i><i class="rs se"></i>`;
    const bd = el.querySelector('.bd');
    if (typeof content === 'string') bd.innerHTML = content; else if (content) bd.appendChild(content);
    document.body.appendChild(el);
    const save = () => { try { localStorage.setItem(geoKey(id), JSON.stringify(g)); } catch (e) {} };
    el.addEventListener('pointerdown', () => { el.style.zIndex = ++zTop; });
    // драг за заголовок
    el.querySelector('header').addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const sx = e.clientX - g.x, sy = e.clientY - g.y;
      const mv = (ev) => { g.x = Math.max(-el.offsetWidth + 80, Math.min(innerWidth - 60, ev.clientX - sx)); g.y = Math.max(0, Math.min(innerHeight - 40, ev.clientY - sy)); el.style.left = g.x + 'px'; el.style.top = g.y + 'px'; };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); save(); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
    // ресайз: правый край / низ / угол
    const startResize = (e, mode) => {
      e.preventDefault(); e.stopPropagation();
      const sx = e.clientX, sy = e.clientY, sw = el.offsetWidth, sh = el.offsetHeight;
      const mv = (ev) => {
        if (mode !== 's') el.style.width = Math.max(minW, Math.min(innerWidth - g.x, sw + ev.clientX - sx)) + 'px';
        if (mode !== 'e') el.style.height = Math.max(minH, Math.min(innerHeight - g.y, sh + ev.clientY - sy)) + 'px';
      };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); g.w = el.offsetWidth; g.h = el.offsetHeight; save(); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    };
    el.querySelector('.rs.se').addEventListener('pointerdown', (e) => startResize(e, 'se'));
    el.querySelector('.rs.e').addEventListener('pointerdown', (e) => startResize(e, 'e'));
    el.querySelector('.rs.s').addEventListener('pointerdown', (e) => startResize(e, 's'));
    el.querySelector('[data-x]').onclick = () => { el.style.display = 'none'; };
    el.querySelector('[data-min]').onclick = () => el.classList.toggle('min');
    g.w = el.offsetWidth; g.h = el.offsetHeight;
    const api = { el, bd, close: () => (el.style.display = 'none') };
    wins.set(id, api);
    return api;
  };

  /* ================================================================ данные CRM */
  const KEY = 'gp-crm-v1';
  let DB;
  const load = () => { try { DB = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { DB = null; } if (!DB || !Array.isArray(DB.fields) || !Array.isArray(DB.records)) DB = null; };
  load();
  if (!DB) DB = { calc: { ...M.CALC_DEF }, fields: M.FIELDS_DEF.map((f) => ({ ...f, options: f.options ? [...f.options] : undefined })), records: [] };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ================================================================ окно CRM */
  const css2 = document.createElement('style');
  css2.textContent = `
.crm .tabs2{display:flex;gap:4px;margin-bottom:12px;border-bottom:1px solid var(--line)}
.crm .tabs2 button{border:0;background:none;color:var(--mut);padding:7px 12px;cursor:pointer;font-size:13px;border-bottom:2px solid transparent}
.crm .tabs2 button.on{color:var(--acc);border-bottom-color:var(--acc);font-weight:600}
.crm table{width:100%;border-collapse:collapse;font-size:13px}
.crm th{font-weight:500;color:var(--mut);text-align:left;padding:5px 7px;border-bottom:1px solid var(--line);white-space:nowrap}
.crm td{padding:5px 7px;border-bottom:1px solid var(--line2);vertical-align:middle}
.crm td input,.crm td select{width:100%;border:1px solid transparent;background:transparent;color:inherit;font:inherit;padding:2px 3px;border-radius:5px}
.crm td input:hover,.crm td select:hover{border-color:var(--line)}
.crm td input:focus,.crm td select:focus{border-color:var(--acc);background:var(--panel2);outline:none}
.crm tr.tot td{font-weight:650;border-bottom:0}
.crm .money{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.crm .frow{display:grid;grid-template-columns:minmax(90px,150px) 1fr;gap:6px 10px;align-items:center;margin-bottom:7px}
.crm .frow label{color:var(--mut);font-size:12px}
.crm .num{text-align:right;font-variant-numeric:tabular-nums}
.crm .pricebox{background:var(--panel2);border-radius:10px;padding:10px 14px;margin-top:10px}
.crm .pricebox b{font-size:22px}
.crm .rowbtns{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
.crm .pill{display:inline-block;padding:1px 8px;border-radius:99px;font-size:11px}
.crm .hint2{color:var(--mut);font-size:12px;margin-top:8px}`;
  document.head.appendChild(css2);

  M.open = () => {
    const win = W.create({ id: 'crm', title: 'CRM · калькулятор цены', x: 90, y: 70, w: 760, h: 560, minW: 420, minH: 300 });
    const bd = win.bd;
    bd.innerHTML = `<div class="crm">
      <div class="tabs2">
        <button data-t="orders" class="on">Заказы</button>
        <button data-t="calc">Калькулятор</button>
        <button data-t="fields">Поля (конструктор)</button>
      </div>
      <div data-p="orders"></div><div data-p="calc" style="display:none"></div><div data-p="fields" style="display:none"></div>
    </div>`;
    bd.querySelector('.tabs2').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      bd.querySelectorAll('.tabs2 button').forEach((x) => x.classList.toggle('on', x === b));
      bd.querySelectorAll('[data-p]').forEach((p) => (p.style.display = p.dataset.p === b.dataset.t ? '' : 'none'));
    };
    const P = { orders: bd.querySelector('[data-p="orders"]'), calc: bd.querySelector('[data-p="calc"]'), fields: bd.querySelector('[data-p="fields"]') };
    let editing = null; // id редактируемой записи

    /* ------------------- заказы ------------------- */
    const statusPill = (st) => { const ok = st === 'Оплачен'; return `<span class="pill" style="background:${ok ? 'var(--ok-t)' : 'var(--panel2)'};color:${ok ? 'var(--ok)' : 'inherit'}">${esc(st)}</span>`; };
    const renderOrders = () => {
      const flds = DB.fields;
      let pagesSum = 0, priceSum = 0, timeSum = 0;
      const rows = DB.records.map((r) => {
        const pr = M.recordPrice(r, flds, DB.calc);
        const pf = flds.find((f) => f.role === 'pages');
        pagesSum += pf ? +r[pf.id] || 0 : 0; priceSum += pr.price; timeSum += pr.timeH;
        return `<tr data-id="${r.id}">
          ${flds.map((f) => {
            if (f.type === 'select') return `<td><select data-f="${f.id}">${(f.options || []).map((o) => `<option${r[f.id] === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></td>`;
            const v = f.type === 'check' ? (r[f.id] ? '✓' : '') : esc(r[f.id] ?? '');
            return `<td><input data-f="${f.id}" data-t="${f.type}" value="${v}"></td>`;
          }).join('')}
          <td class="money">${M.money(pr.price)}</td>
          <td class="money" style="color:var(--mut)">${M.timeStr(pr.timeH)}</td>
          <td style="white-space:nowrap">
            <button class="sm" data-e="${r.id}">Изм.</button><button class="sm" data-d="${r.id}" title="Удалить">×</button>
          </td></tr>`;
      }).join('');
      P.orders.innerHTML = `
        <div class="rowbtns">
          <button class="pri sm" data-new>+ Новый заказ</button>
          <button class="sm" data-csv>Экспорт CSV</button>
          <button class="sm" data-json>Резервная копия</button>
          <button class="sm" data-jload>Загрузить копию…</button>
          <input type="file" data-jfile hidden accept=".json">
        </div>
        <div style="overflow:auto;max-height:52vh"><table><thead><tr>${flds.map((f) => `<th>${esc(f.name)}</th>`).join('')}<th style="text-align:right">Цена</th><th style="text-align:right">Время</th><th></th></tr></thead>
        <tbody>${rows || `<tr><td colspan="${flds.length + 3}" style="color:var(--mut)">Заказов пока нет — нажмите «+ Новый заказ».</td></tr>`}</tbody>
        ${DB.records.length ? `<tfoot><tr class="tot"><td colspan="${flds.length}">Итого: ${DB.records.length} заказ.</td><td class="money">${M.money(priceSum)}</td><td class="money" style="color:var(--mut)">${M.timeStr(timeSum)}</td><td></td></tr></tfoot>` : ''}
        </table></div>
        <div class="hint2">Цена считается автоматически: число страниц × параметры калькулятора (вкладка «Калькулятор»), коэффициент и доставка включены. Поля настраиваются на вкладке «Поля».</div>
        <div data-editor></div>`;
      // inline-редактирование ячеек
      P.orders.querySelectorAll('td input,td select').forEach((inp) => {
        inp.onchange = () => {
          const id = inp.closest('tr').dataset.id, r = DB.records.find((x) => x.id === id);
          if (!r) return;
          r[inp.dataset.f] = inp.dataset.t === 'check' ? (inp.value === '✓' || inp.value === '1') : inp.value;
          save(); renderOrders();
        };
      });
      P.orders.querySelector('[data-new]').onclick = () => { editing = null; renderEditor({}); };
      P.orders.querySelectorAll('[data-e]').forEach((b) => (b.onclick = () => { editing = b.dataset.e; renderEditor(DB.records.find((x) => x.id === editing) || {}); }));
      P.orders.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => { if (confirm('Удалить заказ?')) { DB.records = DB.records.filter((x) => x.id !== b.dataset.d); save(); renderOrders(); } }));
      P.orders.querySelector('[data-csv]').onclick = exportCSV;
      P.orders.querySelector('[data-json]').onclick = () => download('crm-backup.json', JSON.stringify(DB, null, 2), 'application/json');
      const jf = P.orders.querySelector('[data-jfile]');
      P.orders.querySelector('[data-jload]').onclick = () => jf.click();
      jf.onchange = async () => {
        try {
          const d = JSON.parse(await jf.files[0].text());
          if (!d || !Array.isArray(d.fields) || !Array.isArray(d.records)) throw new Error('не похоже на резервную копию CRM');
          DB = d; save(); renderOrders(); renderCalc(); renderFields();
          (GP.toast || alert)('Копия загружена: ' + DB.records.length + ' заказ.');
        } catch (e) { (GP.toast || alert)('Не удалось загрузить: ' + e.message, true); }
      };
      if (editing !== undefined && P.orders.querySelector('[data-editor]')) { /* редактор рисуется ниже */ }
    };

    const fieldInput = (f, v) => {
      if (f.type === 'select') return `<select data-f="${f.id}">${(f.options || []).map((o) => `<option${v === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      if (f.type === 'check') return `<input type="checkbox" data-f="${f.id}"${v ? ' checked' : ''}>`;
      if (f.type === 'date') return `<input type="date" data-f="${f.id}" value="${esc(v || '')}">`;
      if (f.type === 'number') return `<input type="number" data-f="${f.id}" value="${esc(v ?? '')}" step="any">`;
      return `<input data-f="${f.id}" value="${esc(v ?? '')}">`;
    };
    const renderEditor = (rec) => {
      const box = P.orders.querySelector('[data-editor]');
      box.innerHTML = `<div class="pricebox" style="margin-top:14px"><b>${editing ? 'Заказ' : 'Новый заказ'}</b>
        <div style="margin-top:8px">${DB.fields.map((f) => `<div class="frow"><label>${esc(f.name)}${f.role === 'pages' ? ' 📄' : ''}</label><span>${fieldInput(f, rec[f.id])}</span></div>`).join('')}</div>
        <div class="rowbtns"><button class="pri sm" data-save>Сохранить</button><button class="sm" data-cancel>Отмена</button>
        <span style="align-self:center;color:var(--mut)" data-live></span></div></div>`;
      const read = () => { const r = {}; box.querySelectorAll('[data-f]').forEach((i) => { r[i.dataset.f] = i.type === 'checkbox' ? i.checked : i.value; }); return r; };
      const live = () => { const pr = M.recordPrice(read(), DB.fields, DB.calc); box.querySelector('[data-live]').textContent = '≈ ' + M.money(pr.price) + ' · ' + M.timeStr(pr.timeH); };
      box.querySelectorAll('[data-f]').forEach((i) => (i.oninput = live));
      live();
      box.querySelector('[data-cancel]').onclick = () => (box.innerHTML = '');
      box.querySelector('[data-save]').onclick = () => {
        const r = read();
        if (editing) Object.assign(DB.records.find((x) => x.id === editing) || {}, r);
        else DB.records.push({ id: uid(), ...r });
        save(); editing = null; renderOrders();
      };
    };

    const exportCSV = () => {
      const flds = DB.fields;
      const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = [flds.map((f) => cell(f.name)).concat(['Цена, ₽', 'Время, ч']).join(';')];
      for (const r of DB.records) {
        const pr = M.recordPrice(r, flds, DB.calc);
        lines.push(flds.map((f) => cell(f.type === 'check' ? (r[f.id] ? 'да' : '') : r[f.id])).concat([Math.round(pr.price), pr.timeH.toFixed(1)]).join(';'));
      }
      download('crm-orders.csv', '﻿' + lines.join('\r\n'), 'text/csv');
    };
    const download = (name, text, mime) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: mime }));
      a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };

    /* ------------------- калькулятор ------------------- */
    const renderCalc = () => {
      const c = DB.calc;
      const row = (k, label, unit, step = 'any') => `<div class="frow"><label>${label}</label><span style="display:flex;align-items:center;gap:6px"><input type="number" data-c="${k}" value="${c[k]}" min="0" step="${step}" style="width:110px;text-align:right"><span style="color:var(--mut);font-size:12px">${unit}</span></span></div>`;
      P.calc.innerHTML = `
        <div style="display:grid;grid-template-columns:minmax(230px,320px) 1fr;gap:18px">
          <div>
            <div class="frow" style="grid-template-columns:1fr;margin-bottom:4px"><b>Заказ</b></div>
            ${row('pages', 'Страниц', 'стр.')}
            ${row('minPerPage', 'Минут на страницу', 'мин', 0.1)}
            ${row('ratePerHour', 'Ставка работы', '₽/час')}
            <div class="frow" style="grid-template-columns:1fr;margin:10px 0 4px"><b>Расходники</b></div>
            ${row('inkMlPerPage', 'Чернила на страницу', 'мл', 0.01)}
            ${row('inkPriceMl', 'Цена чернил', '₽/мл', 0.5)}
            ${row('penPrice', 'Цена ручки', '₽')}
            ${row('penPages', 'Ресурс ручки', 'стр.')}
            ${row('notebookPrice', 'Тетрадь', '₽')}
            ${row('extra', 'Прочее', '₽')}
            <div class="frow" style="grid-template-columns:1fr;margin:10px 0 4px"><b>Цена</b></div>
            ${row('coef', 'Коэффициент', '×', 0.05)}
            ${row('delivery', 'Доставка тетради', '₽')}
          </div>
          <div><div data-out></div></div>
        </div>
        <div class="hint2">Эти параметры используются и для автоматической цены в заказах (поле «Страниц»).</div>`;
      const out = P.calc.querySelector('[data-out]');
      const render = () => {
        const r = M.price(DB.calc);
        out.innerHTML = `<table>
          <tr><td>Чернила (${(r.pages * DB.calc.inkMlPerPage).toFixed(2).replace('.', ',')} мл)</td><td class="num">${M.moneyExact(r.ink)}</td></tr>
          <tr><td>Ручки (${Math.ceil(r.pages / Math.max(1, DB.calc.penPages))} шт.)</td><td class="num">${M.moneyExact(r.pens)}</td></tr>
          <tr><td>Время (${M.timeStr(r.timeH)})</td><td class="num">${M.moneyExact(r.work)}</td></tr>
          <tr><td>Тетрадь и прочее</td><td class="num">${M.moneyExact(DB.calc.notebookPrice + (+DB.calc.extra || 0))}</td></tr>
          <tr><td>Себестоимость</td><td class="num"><b>${M.moneyExact(r.cost)}</b></td></tr>
          <tr><td>× Коэффициент ${(+DB.calc.coef).toFixed(2).replace('.', ',')}</td><td class="num">${M.moneyExact(r.cost * DB.calc.coef)}</td></tr>
          <tr><td>+ Доставка</td><td class="num">${M.moneyExact(r.delivery)}</td></tr>
        </table>
        <div class="pricebox">Цена клиенту: <b>${M.money(r.price)}</b>
          <div class="hint2" style="margin-top:4px">себестоимость ${M.moneyExact(r.cost)}, прибыль ≈ ${M.moneyExact(r.price - r.cost)}</div></div>`;
      };
      P.calc.querySelectorAll('[data-c]').forEach((i) => {
        i.oninput = () => { const v = parseFloat(String(i.value).replace(',', '.')); if (isFinite(v) && v >= 0) { DB.calc[i.dataset.c] = v; save(); render(); } };
      });
      render();
    };

    /* ------------------- конструктор полей ------------------- */
    const renderFields = () => {
      P.fields.innerHTML = `
        <div class="rowbtns"><button class="pri sm" data-add>+ Добавить поле</button></div>
        <table><thead><tr><th>Название</th><th>Тип</th><th>Варианты (для списка, через запятую)</th><th>Страницы</th><th></th></tr></thead><tbody>
        ${DB.fields.map((f, i) => `<tr data-i="${i}">
          <td><input data-fn value="${esc(f.name)}"></td>
          <td><select data-ft>${Object.entries(M.FIELD_TYPES).map(([k, n]) => `<option value="${k}"${f.type === k ? ' selected' : ''}>${n}</option>`).join('')}</select></td>
          <td><input data-fo value="${esc((f.options || []).join(', '))}"${f.type === 'select' ? '' : ' disabled'}></td>
          <td style="text-align:center"><input type="radio" name="pagesrole" data-fr${f.type === 'number' ? '' : ' disabled'}${f.role === 'pages' ? ' checked' : ''}></td>
          <td><button class="sm" data-del title="Удалить поле">×</button></td>
        </tr>`).join('')}
        </tbody></table>
        <div class="hint2">Поле с отметкой «Страницы» – число страниц заказа: по нему считается цена. Данные заполненных заказов сохраняются при переименовании полей.</div>`;
      P.fields.querySelectorAll('tbody tr').forEach((tr) => {
        const f = DB.fields[+tr.dataset.i];
        tr.querySelector('[data-fn]').onchange = (e) => { f.name = e.target.value; save(); };
        tr.querySelector('[data-ft]').onchange = (e) => {
          f.type = e.target.value;
          if (f.type !== 'select') delete f.options;
          else if (!f.options) f.options = ['Вариант 1', 'Вариант 2'];
          if (f.type !== 'number' && f.role === 'pages') delete f.role;
          save(); renderFields(); renderOrders();
        };
        const fo = tr.querySelector('[data-fo]');
        fo.onchange = () => { f.options = fo.value.split(',').map((s) => s.trim()).filter(Boolean); save(); renderOrders(); };
        tr.querySelector('[data-fr]').onchange = () => { DB.fields.forEach((x) => delete x.role); f.role = 'pages'; save(); renderFields(); };
        tr.querySelector('[data-del]').onclick = () => {
          if (DB.fields.length <= 1) return alert('Нужно хотя бы одно поле.');
          if (confirm('Удалить поле «' + f.name + '»? Данные из старых заказов по нему пропадут из таблицы.')) { DB.fields.splice(+tr.dataset.i, 1); save(); renderFields(); renderOrders(); }
        };
      });
      P.fields.querySelector('[data-add]').onclick = () => {
        const base = 'field' + uid();
        DB.fields.push({ id: base, name: 'Новое поле', type: 'text' });
        save(); renderFields();
      };
    };

    renderOrders(); renderCalc(); renderFields();
    return win;
  };

  /* кнопка в шапке */
  const btn = document.getElementById('btnCrm');
  if (btn) btn.onclick = () => M.open();
})();
