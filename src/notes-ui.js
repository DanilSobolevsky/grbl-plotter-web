/* "Конспект" tab: notes text editor, fonts (upload / IndexedDB), paper & layout settings, page navigation. */
(function () {
  const GP = globalThis.GP, G = GP.geom, N = GP.notes, FN = GP.fonts;
  const { $, $$, esc, N: NUM, T, CK, SEL, SH, syncInputs, getv, setv, debounce } = Object.assign({}, GP.ui, { syncInputs: GP.syncInputs });
  const S = GP.S, toast = GP.toast, A = GP.app;

  const selNotes = () => { const l = A.selLayer(); return l && l.kind === 'notes' ? l : null; };
  const NUMS = (k, l, st) => NUM('note:' + k, l, st), SELS = (k, l, o) => SEL('note:' + k, l, o), CKS = (k, l) => CK('note:' + k, l);

  /* ------------------------------------------------------------------ pane */
  $('#paneNotes').innerHTML = `
    <div id="nEmpty">
      <p class="hint">Конспект – это слой с текстом, который разбивается на страницы нужного формата и пишется выбранным шрифтом: поля, абзацы, списки, таблицы, формулы, нумерация, разлиновка листа.</p>
      <div class="btns"><button class="pri" id="nCreate">＋ Новый конспект</button><button id="nOpenTxt0">Из файла .txt / .md…</button></div>
      <div id="nOther" class="hint"></div>
    </div>
    <div id="nBody" style="display:none">
      <div class="btns" id="nTools">
        <button class="sm" data-ins="#¦# ¦">H1</button><button class="sm" data-ins="#¦## ¦">H2</button>
        <button class="sm" data-ins="#¦- ¦" title="Маркированный список" data-i="list">Список</button><button class="sm" data-ins="#¦1. ¦" title="Нумерованный список" data-i="olist">Нумерация</button>
        <button class="sm" data-ins="#¦> ¦" data-i="quote" title="Цитата">Цитата</button><button class="sm" data-ins="@¦| Столбец 1 | Столбец 2 |\\n|:--|:--|\\n|  |  |¦" data-i="table" title="Таблица">Таблица</button>
        <button class="sm" data-i="hr" data-ins="@¦\\n---\\n¦">Линия</button><button class="sm" data-ins="@¦\\n---page---\\n¦" data-i="pagebreak" title="Принудительная новая страница">Страница</button>
        <button class="sm" data-ins="¦**¦**¦текст" data-i="bold" title="Жирный" aria-label="Жирный"></button><button class="sm" data-ins="¦__¦__¦текст" data-i="underline" title="Подчёркнутый" aria-label="Подчёркнутый"></button><button class="sm" data-ins="¦~~¦~~¦текст" data-i="strike" title="Зачёркнутый" aria-label="Зачёркнутый"></button><button class="sm" data-ins="¦==¦==¦текст" data-i="box" title="Рамка вокруг текста" aria-label="Рамка"></button>
        <button class="sm" data-ins="¦^{¦}¦2" title="Верхний индекс: x^2 или x^{10}">x²</button><button class="sm" data-ins="¦_{¦}¦2" title="Нижний индекс: H_2O или H_{12}">x₂</button>
        <button class="sm" data-ins="@¦{{date}}¦">дата</button>
      </div>
      <div class="btns" id="nSyms">${['α', 'β', 'γ', 'Δ', 'π', 'Σ', 'λ', 'μ', 'ω', '√', '∞', '≈', '≠', '≤', '≥', '→', '⇒', '±', '°', '·', '×', '÷', '²', '³'].map((s) => `<button class="sm sym" data-ins="@¦${s}¦">${s}</button>`).join('')}</div>
      <textarea id="nText" data-k="note:text" rows="14" spellcheck="false" style="width:100%;font-family:ui-monospace,Consolas,monospace;font-size:12.5px"></textarea>
      <div class="btns"><button class="sm" id="nOpenTxt">Открыть…</button><button class="sm" id="nSaveTxt">Сохранить</button><button class="sm" id="nSavePdf" title="Сохранить конспект как PDF — векторный файл, точно то, что напишет плоттер (по страницам, цвета пера)">Сохранить PDF</button><button class="sm" id="nCleanLines" title="Удалить все пустые строки (включая строки из пробелов и невидимых символов) и пробелы в конце строк">Убрать пустые строки</button><button class="sm" id="nOcr" title="Распознать текст с фото или скана. Можно проще: скопируйте картинку и вставьте прямо в поле текста (Ctrl+V)">Фото → текст…</button><button class="sm" id="nHelp">Как размечать</button></div>
      <div class="row" style="gap:6px;flex-wrap:wrap" title="Чем распознавать фото">
        <label style="min-width:36px">OCR</label>
        <select id="nOcrEng" style="flex:1;min-width:150px">
          <option value="tesseract">На устройстве – печатный текст, бесплатно</option>
          <option value="yandex">Yandex OCR – рукопись (нужен ключ)</option>
          <option value="mws">Gemma (MWS) – рукопись, читает фото (нужен ключ)</option>
        </select>
      </div>
      <div id="nYaRow" class="row" style="gap:6px;flex-wrap:wrap;display:none">
        <input id="nYaKey" placeholder="Api‑Key Yandex Cloud" style="flex:1;min-width:120px">
        <input id="nYaFolder" placeholder="Folder ID" style="width:110px" title="ID каталога Yandex Cloud">
        <button class="sm" id="nYaTest" title="Проверить, что ключ и каталог подходят">Проверить</button>
      </div>
      <div id="nMwsRow" class="row" style="gap:6px;flex-wrap:wrap;display:none">
        <input id="nMwsKey" placeholder="API‑ключ MWS (роль gpt.inferencer)" style="flex:1;min-width:150px">
        <input id="nMwsModel" placeholder="gemma-4-31b-it" style="width:150px" title="Идентификатор модели в MWS GPT Model Hub">
        <button class="sm" id="nMwsTest" title="Проверить, что ключ и модель подходят">Проверить</button>
      </div>
      <div id="nPhotosRow" style="display:none">
        <div class="hint" id="nPhotosCap" style="margin:2px 0 4px"></div>
        <div id="nPhotos" style="display:flex;flex-wrap:wrap;gap:6px"></div>
      </div>
      <div id="nStat" class="hint"></div>
      <div id="nWarn"></div>
      <div class="btns"><button id="nPrev" class="sm" data-i="prev" aria-label="Предыдущая страница"></button><b id="nPageLbl" style="min-width:90px;text-align:center"></b><button id="nNext" class="sm" data-i="next" aria-label="Следующая страница"></button><button id="nAll" class="sm" title="Все страницы подряд (с паузой M0 для смены листа)">Все</button></div>

      <details open><summary>Шрифт</summary>
        <div class="row"><label>Шрифт</label><select data-k="note:font" id="nFont"></select></div>
        <div class="btns"><button class="sm" id="nFontAdd">＋ Загрузить шрифт…</button><button class="sm dng" id="nFontDel">Удалить</button></div>
        <div id="nConnRow">${CKS('connect', 'Соединять буквы в слове (без отрыва пера)')}${SH('note:connect', `<span class="btns">${CKS('connectCyr', 'Кириллица')}${CKS('connectLat', 'Латиница')}</span>`)}</div>
        <div class="hint">Рукописные встроенные – в начале списка. Свои: TTF · OTF · WOFF · SVG-шрифт · Hershey (.jhf); они остаются в программе и доступны в следующий раз.</div>
        ${SH('note:_fk=outline', SELS('mode', 'Как рисовать буквы', [['skeleton', 'Центральная линия (как ручкой)'], ['outline', 'Только контур'], ['hatch', 'Контур + штриховка']]) + SH('note:mode=hatch', NUMS('penW', 'Ширина пера, мм', 0.05)))}
        <canvas id="nSample" width="300" height="58" style="width:100%;background:#fff;border-radius:4px;margin-top:4px"></canvas>
        <div class="row"><label title="Как у живого почерка: буквы чуть разные по размеру и наклону, строка слегка плавает, линии не идеально ровные. 0 – как напечатано">Естественность почерка <b id="nHumanV"></b></label><input type="range" min="0" max="1" step="0.05" data-k="note:human"></div>
        ${NUMS('size', 'Высота заглавной буквы, мм', 0.1)}${NUMS('slant', 'Наклон, °', 1)}${NUMS('letterSp', 'Межбуквенный, мм', 0.05)}${NUMS('wordSp', 'Пробел ×', 0.05)}${NUMS('bold', 'Смещение «жирного», мм', 0.05)}
        ${CKS('latinSep', 'Свой межбуквенный интервал для латиницы')}${SH('note:latinSep', NUMS('latinSp', 'Латиница: межбуквенный, мм', 0.05))}
        ${T('note:textColor', 'Цвет текста (#rrggbb)')}
        ${CKS('mono', 'Весь конспект одним цветом (одна ручка: текст, разлиновка и рисунки – цветом текста)')}
      </details>
      <details><summary>Бумага и поля</summary>
        ${SELS('paper', 'Формат', [['A4', 'A4'], ['A5', 'A5'], ['A6', 'A6'], ['B5', 'B5'], ['B6', 'B6'], ['Letter', 'Letter'], ['Notebook12', 'Тетрадь 12 л. (165×203)'], ['custom', 'Свой размер']])}
        ${SH('note:paper=custom', NUMS('pw', 'Ширина, мм') + NUMS('ph', 'Высота, мм'))}
        ${SELS('orient', 'Ориентация', [['portrait', 'Книжная'], ['landscape', 'Альбомная']])}
        <div class="btns"><button class="sm" id="nFitField" title="Сделать лист равным рабочему полю станка">Лист = рабочее поле</button></div>
        ${NUMS('ml', 'Поле слева, мм')}${NUMS('mr', 'Поле справа, мм')}${NUMS('mt', 'Поле сверху, мм')}${NUMS('mb', 'Поле снизу, мм')}
        ${NUM('layer:x', 'Положение листа X, мм')}${NUM('layer:y', 'Положение листа Y, мм')}
        <div class="hint">Положение – куда на столе станка ложится левый нижний угол листа. Лист рисуется на превью пунктиром.</div>
      </details>
      <details><summary>Строки и абзацы</summary>
        <div class="row"><label>Строки на линиях</label><select data-k="note:lineEvery"><option value="0">свой шаг</option><option value="1">на каждой линии</option><option value="2">через одну</option><option value="3">через две</option></select></div>
        <div class="hint" id="nRowsInfo"></div>
        ${NUMS('lineStep', 'Шаг строк, мм (от 0.5)', 0.5)}
        ${NUMS('tableStep', 'Интервал в таблицах, мм (0 = как шаг строк)', 0.5)}
        ${CKS('snap', 'Привязать строки к разлиновке тетради')}${SH('note:snap', NUMS('gridY', 'Высота первой линии от низа листа, мм', 0.1))}
        ${SELS('align', 'Выравнивание', [['left', 'По левому краю'], ['center', 'По центру'], ['right', 'По правому'], ['justify', 'По ширине']])}
        ${NUMS('indent', 'Красная строка, мм')}${NUMS('paraSp', 'Доп. строк после абзаца', 1)}
        ${CKS('hyphen', 'Переносить слова по слогам (с дефисом)')}
        ${CKS('keepBreaks', 'Сохранять переносы строк как в тексте')}
        ${NUMS('h1', 'Размер H1 (×)', 0.05)}${NUMS('h2', 'Размер H2 (×)', 0.05)}${NUMS('h3', 'Размер H3 (×)', 0.05)}
        ${CKS('h1Underline', 'Подчёркивать H1')}${CKS('h1Center', 'H1 по центру')}
      </details>
      <details><summary>Рукописность</summary>
        <div class="hint">Лёгкая неровность делает текст похожим на написанный от руки. Все значения повторяемы по «зерну».</div>
        ${NUMS('jitter', 'Смещение букв по X, мм', 0.05)}${NUMS('baseJitter', 'Дрожание по высоте, мм', 0.05)}${NUMS('rotJitter', 'Поворот букв, °', 0.5)}${NUMS('sizeJitter', 'Разброс размера, %', 1)}${NUMS('drift', 'Плавание строки, мм', 0.05)}
        ${NUMS('seed', 'Зерно случайности', 1)}<div class="btns"><button class="sm" id="nReseed" data-i="shuffle">Другой вариант</button></div>
      </details>
      <details><summary>Разлиновка и страницы</summary>
        ${SELS('rule', 'Нарисовать разлиновку', [['none', 'Нет'], ['lines', 'Линейка'], ['grid', 'Клетка']])}
        ${SH('note:rule=grid', NUMS('ruleStep', 'Шаг клетки, мм', 0.5))}
        ${CKS('marginLine', 'Линия полей')}${T('note:ruleColor', 'Цвет разлиновки (#rrggbb)')}
        ${SELS('pageNum', 'Номер страницы', [['none', 'Нет'], ['bottom-center', 'Снизу по центру'], ['bottom-right', 'Снизу справа'], ['top-right', 'Сверху справа']])}
        ${NUMS('pageNumStart', 'Первый номер', 1)}${T('note:header', 'Колонтитул ({{date}} {{page}} {{pages}})')}
      </details>
      <details><summary>Печать по частям</summary>
        ${NUMS('page', 'Страница (0 = все)', 1)}
        ${CKS('inOrder', 'Писать по порядку – с первой буквы, строка за строкой')}
        ${CKS('pausePages', 'Пауза M0 между страницами (смена листа)')}
        ${SH('cfg:gen.mode=z', CK('cfg:gen.pausePowerOff', 'На паузе смены листа отключать моторы'))}
        <div class="hint">Свободная каретка: после страницы переверните тетрадь, передвиньте перо рукой в нужный угол и нажмите «Ноль XY». Затем «Продолжить» — моторы включатся автоматически.</div>
        ${NUMS('pauseEvery', 'Пауза M0 каждые N строк (макнуть перо), 0 = нет', 1)}
        ${NUMS('startLine', 'Начать со строки (продолжить после сбоя)', 1)}
        <div class="hint">«Начать со строки» пропускает уже написанные строки (счёт сверху вниз по всему тексту). Разлиновка при этом не рисуется повторно.</div>
      </details>
    </div>`;

  /* ------------------------------------------------------------------ layer lifecycle */
  function fontKind(l) { const f = l.notes.font === FN.BUILTIN ? null : FN.get(l.notes.font); return f ? f.kind : 'stroke'; }
  function updateNotesLayer(l) {
    const nt = l.notes;
    const fnt = nt.font === FN.BUILTIN ? null : FN.get(nt.font), usable = fnt && !fnt.unloaded;
    // A language placeholder is expected while its offline binary loads; it is not a lost user font.
    if (nt.font !== FN.BUILTIN && !fnt) l._lostFont = nt.fontName || nt.font; else l._lostFont = null;
    nt._fk = fnt ? fnt.kind : 'stroke';
    if (nt.font !== FN.BUILTIN) nt.fontName = fnt ? fnt.name : nt.fontName;
    const effective = Object.assign({}, nt, usable || nt.font === FN.BUILTIN ? {} : { font: FN.BUILTIN });
    const onSheet = GP.sheetPrepare ? GP.sheetPrepare(l, effective) : false;
    if (GP.notesRows) GP.notesRows(l, effective);
    const r = N.pathsFor(effective);
    l.paths = r.paths; l.paper = { w: r.info.PW, h: r.info.PH }; l.info = r.info;
    if (onSheet) GP.sheetPlace(l);
    saveTpl(l);
    if (nt.page > r.info.nPages) nt.page = r.info.nPages;
    if (nt.page < 0) nt.page = 0;
  }
  // the settings of the notes layer are remembered: a new notes layer starts exactly like the last one
  const TPL_SKIP = new Set(['text', 'page', 'startLine', '_fk', 'fontName', 'docId', 'figs']);
  let tplT = 0;
  function saveTpl(l) {
    clearTimeout(tplT);
    tplT = setTimeout(() => { const t = {}; for (const [k, v] of Object.entries(l.notes)) if (!TPL_SKIP.has(k)) t[k] = v; t._x = l.x; t._y = l.y; S.cfg.notesTpl = t; A.saveCfg(); }, 400);
  }
  function createNotes(text) {
    const l = { ...GP.layerDefaults(), id: S.uid++, name: 'Конспект', kind: 'notes', kindLabel: 'Конспект', paths: [], notes: N.defaults(), fill: { ...GP.layerDefaults().fill } };
    const tpl = S.cfg.notesTpl;
    if (tpl) { const { _x, _y, ...t } = tpl; Object.assign(l.notes, t); if (t.font && t.font !== FN.BUILTIN && !FN.get(t.font)) l.notes.font = FN.get('hand:propis') ? 'hand:propis' : FN.BUILTIN; }
    else {
      if (FN.get('hand:propis')) l.notes.font = 'hand:propis';
      const sh = S.cfg.sheets || {}; // measured notebook pages exist: write on them straight away
      if (sh.left || sh.right) { l.notes.sheet = sh.left && sh.right ? 'spread' : sh.left ? 'left' : 'right'; const r = sh.left || sh.right; l.notes.lineEvery = r.kind === 'lines' ? 1 : r.kind === 'grid' ? 2 : 0; }
    }
    if (text !== undefined) l.notes.text = text;
    const v = S.cfg.view; // sheet goes into the machine field by default
    const [pw, ph] = N.paperSize(l.notes);
    const fit = (n, m) => Math.min(n, m - 2 * (+v.margin || 0));
    if (pw > v.workW - 2 * (+v.margin || 0) + 0.01 || ph > v.workH - 2 * (+v.margin || 0) + 0.01) { l.notes.paper = 'custom'; l.notes.pw = fit(pw, v.workW); l.notes.ph = fit(ph, v.workH); }
    { const sa = GP.safeArea(); l.x = +sa.x0.toFixed(2); l.y = +sa.y0.toFixed(2); } // inside the safety margin – nothing gets clipped
    if (tpl && tpl._x !== undefined && (l.notes.sheet || 'none') === 'none') { l.x = tpl._x; l.y = tpl._y; }
    S.layers.push(l); S.sel = l.id; S.manual = false;
    updateNotesLayer(l);
    A.renderLayers(); GP.regen(true); refreshPane();
    return l;
  }

  /* ------------------------------------------------------------------ fonts */
  function refreshFontSelect() {
    const l = selNotes(), sel = $('#nFont'); if (!sel) return;
    const items = FN.list();
    let html = items.map((f) => `<option value="${esc(f.id)}">${esc(f.name)}${f.builtin || f.mine ? '' : f.kind === 'stroke' ? ' · одноштриховый' : ' · контурный'}</option>`).join('');
    if (l && l.notes.font !== FN.BUILTIN && !FN.get(l.notes.font)) html += `<option value="${esc(l.notes.font)}">Нет шрифта «${esc(l.notes.fontName || l.notes.font)}» – замена на встроенный</option>`;
    sel.innerHTML = html;
    if (l) sel.value = l.notes.font;
    $('#nFontDel').disabled = !l || l.notes.font === FN.BUILTIN || !!(FN.get(l.notes.font) || {}).builtin;
    const cf = l && FN.get(l.notes.font);
    // У встроенного «Печатного от руки» font.connect=false, но настройка должна быть доступна.
    $('#nConnRow').style.display = cf && (cf.hand || cf.format === 'встроенный рукописный') ? '' : 'none';
  }
  const idb = (mode, fn) => new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('IndexedDB недоступен'));
    const rq = indexedDB.open('grblplotter-fonts', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('fonts', { keyPath: 'id' });
    rq.onerror = () => rej(rq.error);
    rq.onsuccess = () => {
      const db = rq.result, tx = db.transaction('fonts', mode), r = fn(tx.objectStore('fonts'));
      tx.oncomplete = () => { db.close(); res(r && r.result); };
      tx.onerror = () => { db.close(); rej(tx.error); };
    };
  });
  async function addFontFile(file) {
    const buf = await file.arrayBuffer();
    const font = await FN.parse(buf.slice(0), file.name);
    const id = 'f:' + font.name;
    FN.add(id, font);
    let saved = true;
    try { await idb('readwrite', (st) => st.put({ id, name: font.name, file: file.name, data: buf })); } catch (e) { saved = false; }
    toast(`Шрифт «${font.name}» загружен: ${font.numGlyphs} глифов, ${font.kind === 'stroke' ? 'одноштриховый' : 'контурный'}` + (saved ? '' : ' (в этот раз без сохранения – хранилище недоступно)'));
    let l = selNotes();
    if (!l && S.layers.some((x) => x.kind === 'notes')) l = S.layers.find((x) => x.kind === 'notes');
    if (l) { l.notes.font = id; l.notes.fontName = font.name; if (font.kind === 'outline') l.notes.mode = 'skeleton'; }
    for (const x of S.layers) if (x.kind === 'notes') updateNotesLayer(x);
    A.renderLayers(); GP.regen(); refreshPane();
    return font;
  }
  $('#nFontAdd').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.ttf,.otf,.woff,.jhf,.svg,.ttc'; i.multiple = true; i.onchange = async () => { for (const f of i.files) { try { await addFontFile(f); } catch (e) { toast(`«${f.name}»: ${e.message}`, true); } } }; i.click(); };
  $('#nFontDel').onclick = async () => {
    const l = selNotes(); if (!l || l.notes.font === FN.BUILTIN) return;
    const id = l.notes.font, f = FN.get(id);
    if (f && f.builtin) return toast('Встроенный шрифт удалить нельзя', true);
    if (id.startsWith('my:')) { if (!confirm(`Удалить свой шрифт «${f ? f.name : id}»?`)) return; GP.myFont.remove(id.slice(3)); for (const x of S.layers) if (x.kind === 'notes' && x.notes.font === id) x.notes.font = 'hand:propis'; GP.notesUI.relayoutAll(); return; }
    if (!confirm(`Удалить шрифт «${f ? f.name : id}» из программы?`)) return;
    FN.remove(id); try { await idb('readwrite', (st) => st.delete(id)); } catch (e) {}
    for (const x of S.layers) if (x.kind === 'notes' && x.notes.font === id) x.notes.font = FN.BUILTIN;
    for (const x of S.layers) if (x.kind === 'notes') updateNotesLayer(x);
    A.renderLayers(); GP.regen(); refreshPane();
  };
  async function loadSavedFonts() {
    try {
      const rows = await idb('readonly', (st) => st.getAll());
      for (const r of rows || []) { try { FN.add(r.id, await FN.parse(r.data.slice(0), r.file)); } catch (e) { console.warn('font', r.id, e); } }
    } catch (e) { /* no storage – fine */ }
    const ids = new Set(S.layers.filter((x) => x.kind === 'notes').map((x) => x.notes.font));
    if (S.cfg.notesTpl && S.cfg.notesTpl.font) ids.add(S.cfg.notesTpl.font);
    await Promise.all([...ids].filter((id) => GP.languageFonts && GP.languageFonts.is(id)).map(async (id) => {
      try { await GP.languageFonts.load(id); } catch (e) { console.warn('language font', id, e); }
    }));
    for (const x of S.layers) if (x.kind === 'notes') updateNotesLayer(x);
    A.renderLayers(); GP.regen(); refreshPane();
  }

  /* ------------------------------------------------------------------ sample preview of the font */
  const drawSample = debounce(() => {
    const cv = $('#nSample'), l = selNotes(); if (!cv || !l) return;
    const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, cv.width, cv.height);
    const nt = l.notes, fnt = nt.font === FN.BUILTIN ? null : FN.get(nt.font), usable = fnt && !fnt.unloaded;
    const sample = GP.languageFonts ? GP.languageFonts.sample(nt.font) : 'Съешь ещё этих мягких булок, Abc 123';
    const cfg = { ...N.defaults(), font: usable || nt.font === FN.BUILTIN ? nt.font : FN.BUILTIN, mode: nt.mode, penW: nt.penW, size: 4.2, lineStep: 9, ml: 2, mr: 2, mt: 2.5, mb: 1, paper: 'custom', pw: 100, ph: 20, text: sample, rule: 'none', slant: nt.slant, letterSp: nt.letterSp, wordSp: nt.wordSp, latinSep: nt.latinSep, latinSp: nt.latinSp, h1: 1, jitter: nt.jitter, baseJitter: nt.baseJitter, rotJitter: nt.rotJitter, seed: nt.seed, human: nt.human, connect: nt.connect, connectCyr: nt.connectCyr, connectLat: nt.connectLat };
    let r; try { r = N.layout(cfg); } catch (e) { return; }
    const k = cv.width / 100, h = cv.height;
    ctx.strokeStyle = '#111'; ctx.lineWidth = 1.1; ctx.lineCap = ctx.lineJoin = 'round';
    for (const p of r.pages[0].paths) { ctx.beginPath(); p.pts.forEach((q, i) => (i ? ctx.lineTo(q[0] * k, h - q[1] * k * 1.5 + 2) : ctx.moveTo(q[0] * k, h - q[1] * k * 1.5 + 2))); if (p.closed) ctx.closePath(); ctx.stroke(); }
  }, 120);

  /* ------------------------------------------------------------------ pane refresh */
  function refreshPane() {
    const l = selNotes();
    $('#nEmpty').style.display = l ? 'none' : '';
    $('#nBody').style.display = l ? '' : 'none';
    const others = S.layers.filter((x) => x.kind === 'notes');
    $('#nOther').innerHTML = !l && others.length ? `Есть конспекты: ${others.map((x) => `<a href="#" data-pick="${x.id}">${esc(x.name)}</a>`).join(', ')}` : '';
    if (!l) return;
    refreshFontSelect();
    syncInputs($('#paneNotes'));
    const i = l.info;
    if (i) {
      const format = (text, values) => GP.i18n.format(text, values);
      $('#nStat').textContent = format('Страниц: {pages} · строк: {lines} · слов: {words} · строк на странице: {rows} · лист {width}×{height} мм', {
        pages: i.nPages, lines: i.lineCount, words: i.wordCount, rows: i.rowsPerPage, width: i.PW, height: i.PH,
      });
      const w = [];
      if (l._lostFont) w.push(format('Шрифт «{name}» не загружен – временно используется встроенный. Загрузите его снова.', { name: l._lostFont }));
      if (i.missing.length) w.push(format('Нет в шрифте (пропущены): {chars}', { chars: i.missing.join(' ') }));
      if (i.fallback.length) w.push(format('Нет в выбранном шрифте, взяты из встроенного: {chars}', { chars: i.fallback.join(' ') }));
      const v = S.cfg.view;
      if (i.PW > v.workW + 0.01 || i.PH > v.workH + 0.01) w.push(format('Лист {width}×{height} больше рабочего поля {workWidth}×{workHeight} мм – часть будет обрезана. Нажмите «Лист = рабочее поле».', {
        width: i.PW, height: i.PH, workWidth: v.workW, workHeight: v.workH,
      }));
      $('#nWarn').innerHTML = w.map((t) => `<div class="warn">${esc(t)}</div>`).join('');
      const sel = +l.notes.page || 0;
      $('#nPageLbl').textContent = sel ? format('стр. {page} из {pages}', { page: sel, pages: i.nPages }) : format('все ({pages})', { pages: i.nPages });
      $('#nPrev').disabled = $('#nNext').disabled = i.nPages < 2 && !sel;
    }
    { const hv = $('#nHumanV'); if (hv) hv.textContent = Math.round((+l.notes.human || 0) * 100) + '%'; }
    { const ri = $('#nRowsInfo'), b = GP.notesBase && GP.notesBase(l); if (ri) ri.textContent = b ? `Линии: ${b.from}, шаг ${b.step} мм.` + (+l.notes.lineEvery ? ` Строки текста – ровно на линиях, шаг ${l.notes.lineStep} мм.` : ' Выберите «на каждой линии» или «через одну», чтобы текст лёг на линии.') + (b.gridY === undefined || (b.gridY === null && b.from !== 'нарисованная клетка') ? ' Внимание: положение линий на бумаге не замерено – в замере отметьте пересечение линий (пункт 4).' : '') : 'Нет линий для привязки: замерьте тетрадь (клетка/линейка) или включите разлиновку «Клетка».'; }
    drawSample();
  }

  const apply = debounce(() => { const l = selNotes(); if (!l) return; updateNotesLayer(l); A.renderLayers(); GP.regen(); refreshPane(); }, 200);
  GP.notesUI = {
    relayoutAll: () => { for (const x of S.layers) if (x.kind === 'notes') updateNotesLayer(x); A.renderLayers(); GP.regen(); refreshPane(); },
    async changed(key) {
      const l = selNotes(); if (!l) return;
      const nt = l.notes;
      if (key === 'note:lineStep') nt.lineEvery = 0; // an own step typed in by hand
      if (key === 'note:paper' && nt.paper !== 'custom') { const [w, h] = N.PAPERS[nt.paper] || [nt.pw, nt.ph]; nt.pw = w; nt.ph = h; }
      if (key === 'note:font') {
        const id = nt.font, f = FN.get(id);
        nt.fontName = f ? f.name : nt.fontName;
        if (f && f.kind === 'outline' && nt.mode === 'outline') nt.mode = 'skeleton';
        if (GP.languageFonts && GP.languageFonts.is(id)) {
          try {
            const loaded = await GP.languageFonts.load(id);
            if (nt.font === id) nt.fontName = loaded.name;
            for (const x of S.layers) if (x.kind === 'notes') updateNotesLayer(x);
            A.renderLayers(); GP.regen(); refreshPane();
          } catch (e) {
            toast(GP.i18n.format('Не удалось загрузить шрифт «{name}»: {error}', { name: nt.fontName || id, error: e.message }), true);
            apply();
          }
          return;
        }
      }
      apply();
    },
    selNotes, createNotes, updateNotesLayer, refresh: refreshPane,
    /** drag & drop / open: returns true if the file was handled here */
    async openFile(f) {
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      if (['ttf', 'otf', 'woff', 'ttc', 'jhf'].includes(ext)) { await addFontFile(f); return true; }
      if (ext === 'svg') { const t = await f.text(); if (/<font[\s>]/i.test(t) && /<glyph[\s]/i.test(t)) { await addFontFile(f); return true; } return false; }
      if (['txt', 'md', 'markdown'].includes(ext)) { await loadText(await f.text()); return true; }
      if (ext === 'doc') { A.toast('Старый формат .doc не поддерживается – сохраните файл как .docx (Файл → Сохранить как)', true); return true; }
      if (ext === 'docx') {
        const r = await GP.docx.toNotes(await f.arrayBuffer());
        await loadText(r.text);
        const info = GP.docx.quickInfo(r.stats);
        if (info) A.toast('Word → конспект: ' + info);
        return true;
      }
      return false;
    },
  };
  async function loadText(text) {
    const l = selNotes();
    if (l) { if (l.notes.text.trim() && !confirm('Заменить текст конспекта текстом из файла?')) return; l.notes.text = text; apply(); refreshPane(); toast('Текст загружен'); }
    else { createNotes(text); A.toast('Конспект создан из файла'); }
    GP.openLeft('paneNotes');
  }

  /* ------------------------------------------------------------------ buttons */
  $('#nCreate').onclick = () => createNotes();
  const pickText = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.txt,.md,.markdown,.docx,text/plain'; i.onchange = async () => { const f = i.files[0]; if (!f) return; if (/\.docx$/i.test(f.name)) GP.notesUI.openFile(f); else loadText(await f.text()); }; i.click(); };
  $('#nOpenTxt0').onclick = pickText; $('#nOpenTxt').onclick = pickText;
  /* фото/скан → текст (OCR): кнопка «Фото → текст…» и вставка картинки из буфера прямо в поле текста */
  const ocrInsert = async (blob) => {
    if (!GP.ocr) return toast('OCR недоступен', true);
    const b = $('#nOcr'), ta = $('#nText'), st = $('#nStat'), old = st.textContent;
    b.disabled = true;
    let photoId = null;
    try { // фото запоминаем в галерее (IndexedDB), чтобы потом можно было посмотреть/пере-распознать
      const l = selNotes(), L = GP.notesEditor && GP.notesEditor.lib;
      const d0 = l && l.notes.docId && L && L.get(l.notes.docId);
      photoId = (await GP.photos.add(blob, { name: blob.name || '', docId: (l && l.notes.docId) || '', docTitle: d0 ? d0.title || '' : '' })).id;
      renderPhotos();
    } catch (e) { /* хранилище фото – необязательно, OCR не ломаем */ }
    try {
      const r = await GP.ocr.recognize(blob, (m) => { st.textContent = 'OCR: ' + m; });
      if (!r.text) { toast('Текст на фото не распознан – попробуйте снимок сверху, при свете', true); return; }
      const at = ta.selectionStart ?? ta.value.length;
      const before = ta.value.slice(0, at), after = ta.value.slice(at);
      const sepB = before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
      const sepA = after && !after.startsWith('\n') ? '\n' : '';
      ta.value = before + sepB + r.text + sepA + after;
      const l0 = selNotes(); if (l0) l0.notes.text = ta.value;
      ta.dispatchEvent(new Event('input', { bubbles: true })); // bubbles — иначе document-обработчик data-k его не увидит
      try { if (photoId) await GP.photos.setText(photoId, r.text); } catch (e) { /* текст у фото – необязательно */ }
      renderPhotos(); // текст появился – перерисовать кнопки «Копировать» на миниатюре
      toast(`Распознано ~${r.text.length} знаков` + (r.confidence ? ` (уверенность ${Math.round(r.confidence)}%)` : ''));
    } catch (e) { toast('OCR: ' + e.message, true); }
    finally { b.disabled = false; if (st.textContent.indexOf('OCR') === 0) st.textContent = old; }
  };
  $('#nOcr').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => i.files[0] && ocrInsert(i.files[0]); i.click(); };
  /* настройки OCR: движок + ключи Yandex / MWS */
  {
    const eng = $('#nOcrEng'), ya = $('#nYaRow'), key = $('#nYaKey'), fld = $('#nYaFolder');
    const mws = $('#nMwsRow'), mkey = $('#nMwsKey'), mmodel = $('#nMwsModel');
    const apply = () => {
      GP.ocr.setCfg({ provider: eng.value, key: key.value.trim(), folder: fld.value.trim(), mwsKey: mkey.value.trim(), mwsModel: mmodel.value.trim() || 'gemma-4-31b-it' });
      ya.style.display = eng.value === 'yandex' ? '' : 'none';
      mws.style.display = eng.value === 'mws' ? '' : 'none';
    };
    const c0 = GP.ocr.cfg();
    eng.value = c0.provider; key.value = c0.key; fld.value = c0.folder; mkey.value = c0.mwsKey; mmodel.value = c0.mwsModel;
    ya.style.display = c0.provider === 'yandex' ? '' : 'none';
    mws.style.display = c0.provider === 'mws' ? '' : 'none';
    eng.onchange = apply;
    key.onchange = apply;
    fld.onchange = apply;
    mkey.onchange = apply;
    mmodel.onchange = apply;
    $('#nYaTest').onclick = async () => {
      apply();
      const st = $('#nYaTest'); st.disabled = true;
      try { const r = await GP.ocr.test(); toast(r.msg, !r.ok); }
      catch (e) { toast('OCR: ' + (e.message || e), true); }
      finally { st.disabled = false; }
    };
    $('#nMwsTest').onclick = async () => {
      apply();
      const st = $('#nMwsTest'); st.disabled = true;
      try { const r = await GP.ocr.test(); toast(r.msg, !r.ok); }
      catch (e) { toast('OCR: ' + (e.message || e), true); }
      finally { st.disabled = false; }
    };
  }
  /* галерея загруженных для OCR фото (IndexedDB): миниатюры, просмотр, повторное распознавание, удаление */
  GP.i18n.add({
    'Загруженные фото': ['Uploaded photos', '已上傳照片', '已上传照片', 'अपलोड की गई फ़ोटो', 'Fotos subidas', 'الصور المرفوعة', 'Photos téléversées', 'আপলোড করা ছবি', 'Fotos enviadas', 'Foto yang diunggah'],
    'щёлкните, чтобы посмотреть': ['click to view', '點擊檢視', '点击查看', 'देखने के लिए क्लिक करें', 'haga clic para ver', 'انقر للعرض', 'cliquez pour voir', 'দেখতে ক্লিক করুন', 'clique para ver', 'klik untuk melihat'],
  });
  const photoCaption = (n) => `${GP.i18n.translate('Загруженные фото')}: ${n} — ${GP.i18n.translate('щёлкните, чтобы посмотреть')}`;
  const renderPhotos = async () => {
    const row = $('#nPhotosRow'), box = $('#nPhotos'), cap = $('#nPhotosCap');
    if (!row || !GP.photos) return;
    let list = [];
    try { list = await GP.photos.list(); } catch (e) { list = []; }
    row.style.display = list.length ? '' : 'none';
    cap.textContent = photoCaption(list.length);
    box.innerHTML = '';
    for (const m of list.slice(0, 24)) {
      const rec = await GP.photos.get(m.id).catch(() => null);
      if (!rec) continue;
      const cell = document.createElement('div');
      cell.style.cssText = 'position:relative;width:64px;height:64px';
      const img = document.createElement('img');
      img.src = await GP.photos.thumb(rec.blob, 96);
      img.title = (m.docTitle ? 'Конспект «' + m.docTitle + '» · ' : '') + new Date(m.ts).toLocaleString('ru-RU');
      img.style.cssText = 'width:64px;height:64px;object-fit:cover;border-radius:6px;border:1px solid var(--line);cursor:zoom-in';
      img.onclick = () => GP.photos.view(rec, { again: (blob) => ocrInsert(blob), del: () => renderPhotos() });
      cell.appendChild(img);
      if (rec.text) { // кнопки «копировать текст» прямо на миниатюре
        const doCopy = async (e) => {
          e.stopPropagation();
          try { await navigator.clipboard.writeText(rec.text); toast('Текст фото скопирован: ' + rec.text.length + ' знаков'); }
          catch (err) { toast('Не удалось скопировать – буфер обмена недоступен', true); }
        };
        const cp = document.createElement('button');
        cp.textContent = '⧉';
        cp.title = 'Скопировать распознанный текст (' + rec.text.length + ' знаков)';
        cp.style.cssText = 'position:absolute;top:1px;left:1px;width:22px;height:22px;border-radius:6px;border:1px solid rgba(255,255,255,.85);background:#1b7a3d;color:#eafff0;font-size:13px;line-height:1;cursor:pointer;padding:0';
        cp.onclick = doCopy;
        cell.appendChild(cp);
        const bar = document.createElement('button');
        bar.textContent = 'Копировать';
        bar.title = 'Скопировать распознанный текст (' + rec.text.length + ' знаков)';
        bar.style.cssText = 'position:absolute;left:0;right:0;bottom:0;height:16px;border:0;border-radius:0 0 6px 6px;background:rgba(27,122,61,.92);color:#eafff0;font-size:10px;line-height:16px;cursor:pointer;padding:0';
        bar.onclick = doCopy;
        cell.appendChild(bar);
      }
      box.appendChild(cell);
    }
  };
  document.addEventListener('gp:language', () => { const box = $('#nPhotos'), cap = $('#nPhotosCap'); if (box && cap) cap.textContent = photoCaption(box.children.length); });
  renderPhotos();
  $('#nText').addEventListener('paste', (e) => {
    const item = e.clipboardData && [...e.clipboardData.items].find((q) => q.type.indexOf('image/') === 0);
    if (item) { e.preventDefault(); ocrInsert(item.getAsFile()); }
  });
  $('#nSaveTxt').onclick = () => { const l = selNotes(); if (!l) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([l.notes.text], { type: 'text/plain;charset=utf-8' })); a.download = 'konspekt.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  /* экспорт конспекта в PDF: вёрстка пересчитывается так же, как для слоя (запасной шрифт, строки листа), каждая страница — своя PDF-страница */
  $('#nSavePdf').onclick = () => {
    const l = selNotes(); if (!l) return;
    const fnt = l.notes.font !== FN.BUILTIN ? FN.get(l.notes.font) : null;
    const eff = Object.assign({}, l.notes, fnt || l.notes.font === FN.BUILTIN ? {} : { font: FN.BUILTIN });
    if (GP.sheetPrepare) GP.sheetPrepare(l, eff);
    if (GP.notesRows) GP.notesRows(l, eff);
    const r = N.pathsFor(eff).info;
    if (!r || !r.pages || !r.pages.length) { toast('Нет страниц для экспорта', true); return; }
    const bytes = GP.pdf.build(r.pages.map((p) => ({ w: r.PW, h: r.PH, paths: p.paths })), { penW: +l.notes.penW || 0.4 });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    a.download = 'konspekt.pdf';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(`PDF сохранён: ${r.nPages} стр.`);
  };
  /* чистка текста: удалить ВСЕ пустые строки (в т.ч. из пробелов/невидимых символов OCR), убрать хвостовые пробелы */
  $('#nCleanLines').onclick = () => {
    const ta = $('#nText');
    const lines = ta.value.split(/\r\n|\r|\n/).map((s) => s.replace(/[\s\u200B\uFEFF]+$/g, ''));
    const out = lines.filter((s) => s !== '');
    const res = out.join('\n');
    const removed = lines.length - out.length;
    if (res === ta.value) return toast('Пустых строк не нашлось – текст чистый');
    ta.value = res;
    const l = selNotes(); if (l) l.notes.text = res; // надёжно, независимо от всплытия события
    ta.dispatchEvent(new Event('input', { bubbles: true })); // bubbles — иначе document-обработчик data-k его не увидит
    toast(removed ? 'Убрано пустых строк: ' + removed : 'Хвостовые пробелы убраны');
  };
  $('#nHelp').onclick = () => GP.dialog(`<h3 style="margin-top:0">Разметка конспекта</h3>
    <pre style="white-space:pre-wrap;font-size:12.5px;line-height:1.5"># Заголовок   ## Подзаголовок   ### Мелкий
- пункт · * пункт · (два пробела = вложенный)
1. нумерованный
&gt; цитата
---          горизонтальная линия
---page---   новая страница
| а | б |    таблица; вторая строка |:--|:-:|--:| задаёт выравнивание
**жирный**  __подчёркнутый__  ~~зачёркнутый~~  ==в рамке==
x^2  x^{10}  H_2O  H_{12}   индексы
{{date}}  дата;  в колонтитуле ещё {{page}} {{pages}}
\\* \\_ \\^  экранирование спецсимволов</pre>
    <p class="hint">Формулы ($1/2$, $\\sqrt{x}$, $\\sys{…; …}$), рисунки и список конспектов – в большом редакторе: кнопка «Открыть редактор конспекта». Греческие буквы и математические знаки есть во встроенном шрифте; если их нет в почерке, они берутся оттуда.</p>`);
  $('#nReseed').onclick = () => { const l = selNotes(); if (!l) return; l.notes.seed = Math.floor(Math.random() * 99999); apply(); syncInputs($('#paneNotes')); };
  $('#nFitField').onclick = () => { const l = selNotes(); if (!l) return; const v = S.cfg.view; l.notes.paper = 'custom'; l.notes.orient = 'portrait'; l.notes.pw = v.workW; l.notes.ph = v.workH; l.x = v.workX0 || 0; l.y = v.workY0 || 0; apply(); };
  const goPage = (d) => { const l = selNotes(); if (!l || !l.info) return; const n = l.info.nPages; let p = (+l.notes.page || 0) + d; if (d === 0) p = 0; if (p < 0) p = n; if (p > n) p = 0; l.notes.page = p; apply(); };
  $('#nPrev').onclick = () => goPage(-1); $('#nNext').onclick = () => goPage(1); $('#nAll').onclick = () => goPage(0);
  $('#nOther').addEventListener('click', (e) => { const a = e.target.closest('[data-pick]'); if (!a) return; e.preventDefault(); S.sel = +a.dataset.pick; A.renderLayers(); GP.regen(); refreshPane(); });

  $('#paneNotes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ins]'); if (!b) return;
    const ta = $('#nText'), l = selNotes(); if (!l) return;
    let [mode, a, c, ph] = b.dataset.ins.split('¦');
    const unesc = (s) => (s || '').replace(/\\n/g, '\n');
    a = unesc(a); c = unesc(c); ph = unesc(ph);
    const s0 = ta.selectionStart, s1 = ta.selectionEnd, v = ta.value, sel = v.slice(s0, s1);
    let out, caret;
    if (mode === '#') { const ls = v.lastIndexOf('\n', s0 - 1) + 1; ta.value = v.slice(0, ls) + a + v.slice(ls); caret = s0 + a.length; ta.setSelectionRange(caret, caret); }
    else if (mode === '@') { ta.value = v.slice(0, s0) + a + v.slice(s1); caret = s0 + a.length; ta.setSelectionRange(caret, caret); }
    else { out = a + (sel || ph || '') + c; ta.value = v.slice(0, s0) + out + v.slice(s1); ta.setSelectionRange(s0 + a.length, s0 + a.length + (sel || ph || '').length); }
    l.notes.text = ta.value; ta.focus(); apply();
  });

  /* selecting the tab with a non-notes layer selected: jump to the first notes layer */
  $('#leftTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.dataset.t !== 'paneNotes') return;
    if (!selNotes()) { const l = S.layers.find((x) => x.kind === 'notes'); if (l) { S.sel = l.id; A.renderLayers(); GP.regen(); } }
    refreshPane();
  });

  /* paper overlay on the preview + pane refresh after each (re)generation */
  const prevHook = GP.onProgramChanged;
  GP.onProgramChanged = () => {
    if (prevHook) prevHook();
    const l = selNotes(), pv = GP.preview;
    pv.setPaper(l && l.visible && l.info && GP.sheetFrames ? GP.sheetFrames(l) : null);
    if (GP.sheetSync) GP.sheetSync();
    if (!$('#paneNotes').contains(document.activeElement) || document.activeElement.id !== 'nText') refreshPane();
  };
  GP.warnHooks = (GP.warnHooks || []).concat([(w) => {
    for (const l of S.layers) if (l.kind === 'notes' && l.visible && l.info) {
      const v = S.cfg.view;
      if (l.info.PW > v.workW + 0.01 || l.info.PH > v.workH + 0.01) w.push(`Лист конспекта «${l.name}» (${l.info.PW}×${l.info.PH} мм) больше рабочего поля – см. вкладку «Конспект»`);
      if (l.info.missing.length) w.push(`Конспект «${l.name}»: в шрифте нет символов ${l.info.missing.join(' ')}`);
    }
  }]);

  refreshPane();
  loadSavedFonts();
})();
