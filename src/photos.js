/* Загруженные для OCR фотографии: хранилище в IndexedDB (localStorage для картинок не подходит)
   и просмотрщик. К каждому фото помним: когда загружено, имя файла, к какому конспекту привязано.
   Заполнение – из notes-ui.js (кнопка «Фото → текст…» и Ctrl+V) и phone.js (фото с телефона). */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const P = (GP.photos = {});
  const DB = 'gpw-photos', STORE = 'photos';
  let dbp = null;

  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => { const d = rq.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' }); };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error || new Error('IndexedDB недоступна'));
    });
    return dbp;
  }
  const run = (mode, op) =>
    new Promise((res, rej) => {
      db().then((d) => {
        const t = d.transaction(STORE, mode), s = t.objectStore(STORE);
        const rq = op(s);
        t.oncomplete = () => res(rq ? rq.result : undefined);
        t.onerror = () => rej(t.error);
      }).catch(rej);
    });

  /** сохранить фото; meta: { name, docId, docTitle, text } → запись без blob */
  P.add = async (blob, meta) => {
    const rec = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), blob, ts: Date.now(), name: (meta && meta.name) || '', docId: (meta && meta.docId) || '', docTitle: (meta && meta.docTitle) || '', text: (meta && meta.text) || '' };
    await run('readwrite', (s) => s.put(rec));
    const { blob: _b, ...m } = rec;
    return m;
  };
  /** дописать распознанный текст к сохранённому фото */
  P.setText = async (id, text) => {
    const rec = await P.get(id);
    if (!rec) return;
    rec.text = text || '';
    await run('readwrite', (s) => s.put(rec));
  };
  P.get = (id) => run('readonly', (s) => s.get(id));
  P.del = (id) => run('readwrite', (s) => s.delete(id));
  /** все фото, новые первыми; записи без blob (для списков) */
  P.list = async () => ((await run('readonly', (s) => s.getAll())) || []).sort((a, b) => b.ts - a.ts).map(({ blob, ...m }) => m);

  /** миниатюра data URL (max – большая сторона, px) */
  P.thumb = (blob, max = 168) =>
    new Promise((res) => {
      createImageBitmap(blob)
        .then((bmp) => {
          const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
          const cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(bmp.width * k));
          cv.height = Math.max(1, Math.round(bmp.height * k));
          cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
          res(cv.toDataURL('image/jpeg', 0.85));
        })
        .catch(() => res(''));
    });

  /** просмотр фото во весь экран; actions: { again(blob), del(id) } – обе необязательны */
  P.view = (rec, actions) => {
    const old = document.getElementById('phView');
    if (old) old.remove();
    const v = document.createElement('div');
    v.id = 'phView';
    v.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(12,14,18,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:18px';
    const url = URL.createObjectURL(rec.blob);
    const cap = ((rec.docTitle ? 'Конспект: «' + rec.docTitle + '» · ' : '') + new Date(rec.ts).toLocaleString('ru-RU') + (rec.name ? ' · ' + rec.name : '')).replace(/</g, '&lt;');
    v.innerHTML =
      `<img src="${url}" style="max-width:96%;max-height:78vh;object-fit:contain;border-radius:8px;box-shadow:0 8px 40px rgba(0,0,0,.5)">` +
      `<div style="color:#cfd6e4;font-size:12.5px">${cap}</div>` +
      `<div style="display:flex;gap:8px">` +
      (rec.text ? '<button id="phCopy" style="padding:6px 16px;border-radius:8px;border:1px solid #3a5a3a;background:#1e3320;color:#d9ffd9;cursor:pointer" title="Скопировать распознанный текст в буфер обмена">Скопировать текст</button>' : '') +
      (actions && actions.again ? '<button id="phAgain" style="padding:6px 16px;border-radius:8px;border:1px solid #4a5878;background:#22304a;color:#eaf0ff;cursor:pointer">Распознать ещё раз</button>' : '') +
      (actions && actions.del ? '<button id="phDel" style="padding:6px 16px;border-radius:8px;border:1px solid #6e3a3a;background:#3a2222;color:#ffd9d9;cursor:pointer">Удалить фото</button>' : '') +
      '<button id="phClose" style="padding:6px 16px;border-radius:8px;border:1px solid #444;background:#22242a;color:#dfe5f0;cursor:pointer">Закрыть</button></div>';
    document.body.appendChild(v);
    const close = () => { URL.revokeObjectURL(url); v.remove(); };
    v.querySelector('#phClose').onclick = close;
    v.onclick = (e) => { if (e.target === v) close(); };
    if (rec.text && v.querySelector('#phCopy'))
      v.querySelector('#phCopy').onclick = async (e) => {
        try {
          await navigator.clipboard.writeText(rec.text);
          const bt = e.target; const old = bt.textContent;
          bt.textContent = 'Скопировано ✓';
          setTimeout(() => { bt.textContent = old; }, 1500);
        } catch (err) { /* буфер недоступен – не критично */ }
      };
    if (actions && actions.again) v.querySelector('#phAgain').onclick = () => { const b = rec.blob; close(); actions.again(b); };
    if (actions && actions.del)
      v.querySelector('#phDel').onclick = async () => {
        await P.del(rec.id).catch(() => {});
        close();
        actions.del(rec.id);
      };
  };
})();
