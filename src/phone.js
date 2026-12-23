/* «📱 Телефон»: the phone opens a page in its browser over Wi‑Fi (desktop app only – it runs a small server on the
   local network, protected by a random key in the QR code). From the phone: read and write notes, photograph a sheet
   for «Мой почерк», watch the plotter and pause / continue / stop it.
   Here: the requests from the phone (forwarded by the desktop app) and the dialog with the QR code. */
(function () {
  const GP = globalThis.GP, { $, esc } = GP.ui;
  const A = GP.app, S = A.S, toast = GP.toast;
  const DK = () => globalThis.desktop;
  const P = (GP.phone = {});

  /* ================================================================== API for the phone */
  const lib = () => GP.notesEditor && GP.notesEditor.lib;
  const json = (o, status = 200) => ({ status, type: 'application/json; charset=utf-8', body: JSON.stringify(o) });
  function plotter() {
    const c = GP.ctl, j = c && c.job;
    const st = { connected: !!(c && c.connected), state: c ? c.status.state : 'Disconnected', pos: c ? c.status.wpos : null, job: null };
    if (j) {
      let msg = '';
      if (/Hold/.test(st.state)) for (let i = Math.min(j.sent, j.lines.length) - 1; i >= 0; i--) { const m = /^M0\s*\((.*)\)/.exec(j.lines[i]); if (m) { msg = m[1]; break; } }
      st.job = { state: j.state, acked: j.acked, total: j.total, pct: j.total ? Math.round((j.acked / j.total) * 1000) / 10 : 0, elapsed: Math.round(((j.t1 || Date.now()) - j.t0) / 1000), errors: j.errors ? j.errors.length : 0, m0: msg };
    }
    st.ready = !!(c && c.connected && !c.running && S.lines && S.lines.length);
    st.lines = S.lines ? S.lines.length : 0;
    return st;
  }
  function docMeta(d) { return { id: d.id, title: d.title || 'Без названия', subject: d.subject || '', upd: d.upd, len: (d.text || '').length }; }
  /** a note changed on the phone: library + every notes layer that shows it + the open editor */
  function docChanged(d) {
    for (const l of S.layers) if (l.kind === 'notes' && l.notes.docId === d.id) { l.notes.text = d.text; GP.notesUI.updateNotesLayer(l); }
    A.renderLayers(); GP.regen(); GP.notesUI.refresh();
    const ta = document.getElementById('nxTa'), l = GP.notesUI.selNotes();
    if (ta && GP.notesEditor.isOpen() && l && l.notes.docId === d.id && ta.value !== d.text) { const p = ta.selectionStart; ta.value = d.text; ta.setSelectionRange(Math.min(p, d.text.length), Math.min(p, d.text.length)); ta.dispatchEvent(new Event('input')); }
  }
  P.handle = async (req) => {
    const L = lib(), path = req.path, q = req.query || {};
    const body = () => { try { return JSON.parse(typeof req.body === 'string' ? req.body : new TextDecoder().decode(req.body)); } catch (e) { return {}; } };
    try {
      if (path === '/api/state' && L) for (const l of S.layers) { // notes that were never opened in the editor get a place in the list too
        if (l.kind !== 'notes' || (l.notes.docId && L.get(l.notes.docId)) || !(l.notes.text || '').trim()) continue;
        const d = { id: 'd' + Date.now().toString(36) + l.id, title: ((l.notes.text.split('\n').map((x) => x.trim()).find(Boolean) || 'Без названия').replace(/^#+\s*/, '')).slice(0, 60), titleAuto: true, subject: '', text: l.notes.text, figs: l.notes.figs || {}, upd: Date.now() };
        L.put(d); l.notes.docId = d.id;
      }
      if (path === '/api/i18n') {
        const lang = GP.i18n.languages.some(([code]) => code === q.lang) ? q.lang : 'ru';
        return json({ lang, strings: GP.i18n.dict(lang) });
      }
      if (path === '/api/state') return json({ app: 'GRBL Plotter', lang: GP.i18n.language, notes: L ? L.docs.slice().sort((a, b) => b.upd - a.upd).map(docMeta) : [], plotter: plotter(), fonts: GP.myFont ? GP.myFont.list().map((f) => ({ id: f.id, name: f.name, n: Object.keys(f.glyphs).length })) : [] });
      if (path === '/api/doc' && req.method === 'GET') { const d = L.get(q.id); return d ? json({ ...docMeta(d), text: d.text }) : json({ error: 'нет такого конспекта' }, 404); }
      if (path === '/api/doc' && req.method === 'PUT') {
        const b = body(); let d = b.id && L.get(b.id);
        if (!d) { d = { id: 'd' + Date.now().toString(36), title: '', titleAuto: true, subject: '', text: '', figs: {}, upd: Date.now() }; }
        if (typeof b.text === 'string') d.text = b.text;
        if (typeof b.title === 'string' && b.title.trim()) { d.title = b.title.trim(); d.titleAuto = false; }
        if (typeof b.subject === 'string') d.subject = b.subject;
        if (d.titleAuto) d.title = ((d.text.split('\n').map((s) => s.trim()).find(Boolean) || 'Без названия').replace(/^#+\s*/, '')).slice(0, 60);
        L.put(d); docChanged(d);
        return json({ ok: true, doc: docMeta(d) });
      }
      if (path === '/api/ocr' && req.method === 'POST') {
        if (!GP.ocr) return json({ error: 'OCR недоступен' }, 500);
        const blob = new Blob([req.body], { type: req.type || 'image/jpeg' });
        const r = await GP.ocr.recognize(blob);
        if (!r.text) return json({ error: 'Текст не распознан – снимите сверху, при свете' }, 422);
        const d = { id: 'd' + Date.now().toString(36), title: ((r.text.split('\n').map((s) => s.trim()).find(Boolean) || 'Фото конспекта').replace(/^#+\s*/, '')).slice(0, 60), titleAuto: true, subject: '', text: r.text, figs: {}, upd: Date.now() };
        L.put(d); docChanged(d);
        if (GP.photos) GP.photos.add(blob, { name: 'фото с телефона', docId: d.id, docTitle: d.title, text: r.text }).catch(() => {});
        if (DK() && DK().phone) DK().phone.show();
        toast(`С телефона распознан конспект «${d.title}» (~${r.text.length} знаков)`);
        return json({ ok: true, title: d.title, len: r.text.length });
      }
      if (path === '/api/scan' && req.method === 'POST') {
        const blob = new Blob([req.body], { type: req.type || 'image/jpeg' });
        await GP.myFont.openScan(blob);
        if (DK() && DK().phone) DK().phone.show();
        toast('С телефона пришло фото листа почерка – проверьте точки на кружках и нажмите «Распознать»');
        return json({ ok: true, found: !!document.getElementById('mfScanInfo') && /найдены/.test(document.getElementById('mfScanInfo').textContent) });
      }
      if (path === '/api/penscan' && req.method === 'POST') {
        const blob = new Blob([req.body], { type: req.type || 'image/jpeg' });
        const r = await GP.penFind.openScan(blob);
        if (DK() && DK().phone) DK().phone.show();
        toast(r.solid >= 0 ? `С телефона пришло фото карточки: низ Z ${r.z}. Проверьте и нажмите «Поставить низ».` : 'С телефона пришло фото карточки, но ровная черточка не нашлась – посмотрите на компьютере', r.solid < 0);
        return json(r);
      }
      if (path === '/api/template') { const p = Math.max(0, Math.min(2, +q.p || 0)); return { status: 200, type: 'image/svg+xml', body: GP.myFont.templateSVG(p) }; }
      if (path === '/api/job' && req.method === 'POST') {
        const c = GP.ctl, a = body().action;
        if (!c || !c.connected) return json({ error: 'Плоттер не подключён' }, 409);
        if (a === 'pause') c.pause();
        else if (a === 'resume') c.resume();
        else if (a === 'stop') { if (c.running) c.abortJob('phone'); else { c.rt(0x21); setTimeout(() => c.softReset(), 120); } toast('Задание остановлено с телефона', true); }
        else return json({ error: 'неизвестная команда' }, 400);
        return json({ ok: true, plotter: plotter() });
      }
      return json({ error: 'не найдено' }, 404);
    } catch (e) { return json({ error: e.message }, 500); }
  };
  { const D = DK(); if (D && D.phone) D.phone.onRequest(async (req) => D.phone.respond(req.id, await P.handle(req))); }

  /* ================================================================== dialog with the QR code */
  function qrSVG(text) {
    const q = GP.qr(text, 'M'), n = q.size, m = 4, s = n + 2 * m;
    let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.modules[y][x]) d += `M${x + m} ${y + m}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="230" height="230" shape-rendering="crispEdges"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }
  P.open = async () => {
    const D = DK();
    if (!D || !D.phone) {
      GP.dialog(`<h3 style="margin-top:0">Телефон</h3><p>Связь с телефоном работает в программе для Windows (папка <code>desktop</code>): она поднимает небольшой сервер в вашей Wi‑Fi сети, а телефон открывает страницу по QR‑коду – ничего устанавливать на телефон не нужно.</p><p class="hint">В обычном браузере такой сервер запустить нельзя.</p>`);
      return;
    }
    let info;
    try { info = await D.phone.start(); } catch (e) { return toast('Не удалось запустить связь с телефоном: ' + e.message, true); }
    const urls = info.urls || [];
    if (!urls.length) return GP.dialog('<h3>Телефон</h3><p>Компьютер не подключён к сети (Wi‑Fi или кабель). Подключитесь к той же сети, что и телефон.</p>');
    const url = urls[0];
    const d = GP.dialog(`<h3 style="margin-top:0">Телефон</h3>
      <div style="display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap">
        <div style="background:#fff;padding:6px;border-radius:8px;line-height:0">${qrSVG(url)}</div>
        <div style="max-width:330px">
          <p>Наведите камеру телефона на QR‑код и откройте ссылку. Телефон и компьютер должны быть в одной Wi‑Fi сети.</p>
          <p class="hint">С телефона можно: писать и править конспекты, сфотографировать лист для «Моего почерка», смотреть, как идёт печать, и нажимать Пауза / Продолжить / Стоп.</p>
          <p class="hint">Адрес: <code style="user-select:all">${esc(url)}</code>${urls.length > 1 ? `<br>Другие сети: ${urls.slice(1).map((u) => `<code>${esc(u.replace(/\?k=.*/, ''))}</code>`).join(', ')}` : ''}</p>
          <p class="hint">Windows может спросить разрешение для сети – нажмите «Разрешить» (частная сеть).</p>
          <div class="btns"><button class="dng" id="phStop">Отключить телефон</button></div>
        </div></div>`);
    d.querySelector('#phStop').onclick = async () => { await D.phone.stop(); d.close(); toast('Связь с телефоном выключена'); };
  };
  // button in the top bar
  const hb = document.createElement('button');
  hb.textContent = 'Телефон'; hb.dataset.i = 'phone'; hb.title = 'Конспекты, фото листа почерка и пульт плоттера на телефоне (Wi‑Fi)';
  hb.onclick = P.open;
  const connBtn = document.getElementById('btnConnect');
  if (connBtn && connBtn.parentNode) connBtn.parentNode.insertBefore(hb, connBtn);
})();
