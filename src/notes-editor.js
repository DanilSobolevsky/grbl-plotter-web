/* Full-screen notes editor: text with highlighting on the left, the live notebook page written by the plotter's
   handwriting on the right (click a letter → the caret jumps there), formulas, pictures & schemes, a library of notes
   by subject, find & replace, checks (missing letters, unclosed markup, formula errors, does it fit the notebook). */
(function () {
  const GP = globalThis.GP, { $, esc, debounce } = GP.ui;
  const A = GP.app, S = A.S, N = GP.notes, FN = GP.fonts, G = GP.geom, toast = GP.toast;

  /* ================================================================== styles */
  const css = document.createElement('style');
  css.textContent = `
#nxEd{position:fixed;inset:0;z-index:40;background:var(--bg);display:none;grid-template-columns:auto minmax(320px,1fr) minmax(360px,46%);grid-template-rows:46px minmax(0,1fr);color:var(--txt)}
#nxEd.on{display:grid}
#nxEd.nolib{grid-template-columns:minmax(320px,1fr) minmax(360px,46%)}
#nxEd input:not([type=checkbox]),#nxEd select{background:var(--field);border:1px solid var(--line);color:var(--txt);border-radius:var(--r);height:28px;padding:0 6px}
#nxEd button{white-space:nowrap}
.nx-top{grid-column:1/-1;display:flex;align-items:center;gap:8px;padding:0 10px;border-bottom:1px solid var(--line);background:var(--panel)}
.nx-top input.nx-title{font-size:15px;font-weight:600;background:transparent;border:1px solid transparent;color:var(--txt);width:260px;height:30px;padding:0 6px;border-radius:var(--r)}
.nx-top input.nx-title:hover,.nx-top input.nx-title:focus{border-color:var(--line);background:var(--field)}
.nx-top input.nx-subj{width:140px}
.nx-top .sp{flex:1;min-width:8px}
.nx-top>*{flex:none}
#nxEd .nx-top select{width:auto;flex:none}
.nx-top input.nx-title{flex:0 1 260px;min-width:120px}
.nx-seg{display:inline-flex;border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.nx-seg button{border:0;border-radius:0;background:transparent;height:28px;padding:0 10px;color:var(--lab)}
.nx-seg button+button{border-left:1px solid var(--line)}
.nx-seg button.on{background:var(--panel);color:var(--txt);box-shadow:0 1px 2px rgba(0,0,0,.12);font-weight:600}
.nx-lab{color:var(--mut);font-size:12px}
.nx-lib{width:240px;border-right:1px solid var(--line);background:var(--panel);display:flex;flex-direction:column;min-height:0}
.nx-lib.hide{display:none}
.nx-lib .hd{display:flex;gap:6px;padding:8px}
.nx-lib .hd input{flex:1;min-width:0}
.nx-list{flex:1;overflow:auto;padding:0 6px 8px}
.nx-subj-h{font-size:11.5px;color:var(--mut);padding:10px 6px 4px;display:flex;justify-content:space-between}
.nx-doc{padding:7px 8px;border-radius:var(--r);cursor:pointer;display:flex;flex-direction:column;gap:2px;border:1px solid transparent}
.nx-doc:hover{background:var(--panel2)}
.nx-doc.cur{background:var(--acc-t);border-color:color-mix(in srgb,var(--acc) 35%,transparent)}
.nx-doc b{font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nx-doc span{font-size:11.5px;color:var(--mut)}
.nx-doc .acts{display:none;gap:4px;margin-top:3px}
.nx-doc.cur .acts{display:flex}
.nx-doc .acts button{height:22px;font-size:11.5px;padding:0 7px}
.nx-lib .ft{display:flex;gap:6px;padding:8px;border-top:1px solid var(--line2)}
.nx-mid{display:flex;flex-direction:column;min-width:0;min-height:0}
.nx-tools{display:flex;flex-wrap:wrap;gap:4px;padding:6px 8px;border-bottom:1px solid var(--line2);background:var(--panel)}
.nx-tools .g{display:flex;gap:2px;padding-right:6px;border-right:1px solid var(--line2)}
.nx-tools .g:last-child{border-right:0}
.nx-tools button{min-width:28px;height:26px;padding:0 7px}
.nx-tools button.on{background:var(--acc-t);color:var(--acc);border-color:transparent}
.nx-find{display:none;gap:6px;align-items:center;padding:6px 8px;border-bottom:1px solid var(--line2);background:var(--panel2)}
.nx-find.on{display:flex}
.nx-find input{width:170px}
.nx-edit{position:relative;flex:1;min-height:0;background:var(--field)}
.nx-edit textarea,.nx-hl{position:absolute;top:0;left:0;bottom:0;margin:0;border:0;padding:16px 22px 40vh;font:14px/1.65 ui-monospace,Consolas,Menlo,monospace;white-space:pre-wrap;overflow-wrap:break-word;word-break:normal;tab-size:2;letter-spacing:0}
.nx-edit textarea{right:0;width:100%;background:transparent;color:transparent;caret-color:var(--acc);resize:none;outline:none;overflow-y:scroll;z-index:1}
.nx-edit textarea:focus{box-shadow:none;border:0}
.nx-edit textarea::selection{background:color-mix(in srgb,var(--acc) 28%,transparent);color:transparent}
.nx-hl{overflow:hidden;pointer-events:none;color:var(--hl-txt)}
.nx-hl>div{will-change:transform}
.nx-hl .h{color:var(--hl-h);font-weight:600}
.nx-hl .h1{color:var(--hl-h);font-weight:600;text-decoration:underline;text-decoration-color:color-mix(in srgb,var(--hl-h) 40%,transparent)}
.nx-hl .mk{color:var(--hl-mk)}
.nx-hl .b{color:var(--hl-b);font-weight:600}
.nx-hl .u{text-decoration:underline}
.nx-hl .s{text-decoration:line-through}
.nx-hl .x{outline:1px solid color-mix(in srgb,var(--hl-txt) 35%,transparent);outline-offset:-1px}
.nx-hl .li{color:var(--hl-li)}
.nx-hl .qt{color:var(--hl-q)}
.nx-hl .rl{color:var(--hl-rl)}
.nx-hl .tb{color:var(--hl-rl)}
.nx-hl .m{color:var(--hl-m);background:var(--hl-m-bg);border-radius:2px}
.nx-hl .sc{color:var(--hl-sc)}
.nx-hl .v{color:var(--hl-v)}
.nx-hl .fg{color:var(--hl-fg);background:var(--hl-fg-bg)}
.nx-hl .err,.nx-hl .fgbad{text-decoration:underline wavy var(--err);text-decoration-skip-ink:none}
.nx-hl .ms{background:var(--err-t);box-shadow:inset 0 -2px 0 var(--err);border-radius:2px}
.nx-hl .fm{background:rgba(255,200,40,.28)}
.nx-hl .fmc{background:rgba(255,160,0,.65);color:#111}
.nx-status{display:flex;gap:14px;align-items:center;padding:5px 12px;font-size:12px;color:var(--mut);border-top:1px solid var(--line2);background:var(--panel)}
.nx-status b{color:var(--lab);font-weight:600}
.nx-status .bad{color:var(--warn)}
.nx-status>span{white-space:nowrap}
.nx-right{border-left:1px solid var(--line);display:flex;flex-direction:column;min-height:0;background:var(--stage)}
.nx-ph{display:flex;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid var(--line2);background:var(--panel)}
.nx-ph b{min-width:96px;text-align:center}
.nx-page{flex:1;min-height:0;overflow:auto;position:relative}
.nx-page canvas{display:block;margin:0 auto;cursor:text}
.nx-bottom{height:190px;border-top:1px solid var(--line);display:flex;flex-direction:column;background:var(--panel)}
.nx-bottom.min{height:34px}
.nx-tabs{display:flex;gap:2px;padding:4px 6px 0;border-bottom:1px solid var(--line2)}
.nx-tabs button{border:0;background:transparent;border-radius:var(--r) var(--r) 0 0;height:28px;color:var(--mut)}
.nx-tabs button.on{background:var(--panel2);color:var(--txt)}
.nx-tabs .sp{flex:1}
.nx-pan{flex:1;overflow:auto;padding:6px 8px;display:none}
.nx-pan.on{display:block}
.nx-iss{display:flex;gap:8px;align-items:flex-start;padding:5px 6px;border-radius:var(--r);cursor:pointer;font-size:12.5px}
.nx-iss:hover{background:var(--panel2)}
.nx-iss i{font-style:normal;width:16px;flex:none;text-align:center}
.nx-iss.i-err i{color:var(--err)} .nx-iss.i-warn i{color:var(--warn)} .nx-iss.i-info i{color:var(--acc2)} .nx-iss.i-ok i{color:var(--ok)}
.nx-alpha-h{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;padding:2px 4px 4px;font-size:12.5px;border-bottom:1px solid var(--line)}
.nx-alpha-t{font-size:11px;color:var(--mut);padding:8px 4px 3px}
.nx-alpha{display:flex;flex-wrap:wrap;gap:4px;padding:0 0 4px}
.nx-a-cell{position:relative;width:46px;border:1px solid var(--line);border-radius:6px;background:#fdfcf6;display:flex;flex-direction:column;align-items:center}
.nx-a-cell.fb{border-color:#e0a800;background:#fff8e1}
.nx-a-cell.miss{border-color:#d9534f;background:#fdecea}
.nx-a-cell canvas{display:block}
.nx-a-cell span{font-size:10px;color:var(--mut);padding:0 2px 2px;line-height:1.1}
.nx-figs{display:flex;gap:8px;flex-wrap:wrap}
.nx-fig{width:120px;border:1px solid var(--line);border-radius:var(--r);padding:4px;cursor:pointer;background:var(--field)}
.nx-fig:hover{border-color:var(--acc2)}
.nx-fig canvas{width:110px;height:70px;background:#fdfcf6;border-radius:3px;display:block}
.nx-fig span{font-size:11.5px;color:var(--mut);display:block;padding-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nx-pop{position:fixed;z-index:45;background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow);padding:12px;width:430px}
.nx-pop .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
.nx-pop .grid button{height:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;line-height:1.1}
.nx-pop .grid button small{font-size:10.5px;color:var(--mut)}
.nx-pop .syms{display:flex;flex-wrap:wrap;gap:3px;margin-top:8px}
.nx-pop .syms button{min-width:30px;height:28px;padding:0}
.nx-pop .hint{margin-top:8px}
#nxFig{position:absolute;inset:0;z-index:5;background:var(--scrim);backdrop-filter:blur(2px);display:none;align-items:center;justify-content:center}
#nxFig.on{display:flex}
.nxf-box{width:min(1180px,96vw);height:min(820px,92vh);background:var(--panel);border:1px solid var(--line2);border-radius:14px;display:grid;grid-template-columns:56px 1fr 230px;grid-template-rows:44px 1fr;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.5)}
.nxf-hd{grid-column:1/-1;display:flex;align-items:center;gap:8px;padding:0 12px;border-bottom:1px solid var(--line)}
.nxf-hd .sp{flex:1}
.nxf-tools{display:flex;flex-direction:column;gap:4px;padding:8px 6px;border-right:1px solid var(--line2)}
.nxf-tools button{width:42px;height:38px;font-size:17px;padding:0}
.nxf-tools button.on{background:var(--acc-t);color:var(--acc);border-color:transparent}
.nxf-cv{position:relative;background:var(--stage);min-width:0;min-height:0}
.nxf-cv canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
.nxf-side{padding:10px;border-left:1px solid var(--line2);display:flex;flex-direction:column;gap:8px;overflow:auto}
.nxf-side .row{display:flex;align-items:center;gap:6px}
.nxf-side .row label{flex:1;color:var(--lab)}
.nxf-side input[type=number]{width:70px}
.nxf-side .btns{display:flex;flex-direction:column;gap:6px}
.nxf-side .btns button{width:100%;flex:none;height:30px}
.nxf-pens{display:flex;flex-wrap:wrap;gap:5px}
.nxf-pens button{width:30px;height:30px;padding:0;border-radius:50%;border:2px solid var(--line);position:relative}
.nxf-pens button.on{border-color:var(--panel);box-shadow:0 0 0 2px var(--acc)}
.nxf-pens button.txt{border-radius:8px;width:auto;padding:0 8px;font-size:11.5px;background:var(--panel2);color:var(--lab)}
.nxf-txt{position:absolute;z-index:3;display:none;font:15px system-ui;padding:2px 4px;min-width:120px}
`;
  document.head.appendChild(css);

  /* ================================================================== library of notes (localStorage) */
  const LIB_KEY = 'gpw-notes-lib';
  const lib = {
    docs: [],
    load() { try { const j = JSON.parse(localStorage.getItem(LIB_KEY) || '{}'); this.docs = Array.isArray(j.docs) ? j.docs : []; } catch (e) { this.docs = []; } },
    save() { try { localStorage.setItem(LIB_KEY, JSON.stringify({ v: 1, docs: this.docs })); return true; } catch (e) { toast('Не удалось сохранить библиотеку конспектов: ' + e.message, true); return false; } },
    get(id) { return this.docs.find((d) => d.id === id) || null; },
    put(doc) { doc.upd = Date.now(); const i = this.docs.findIndex((d) => d.id === doc.id); if (i >= 0) this.docs[i] = doc; else this.docs.push(doc); this.save(); },
    del(id) { this.docs = this.docs.filter((d) => d.id !== id); this.save(); },
    subjects() { return [...new Set(this.docs.map((d) => (d.subject || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru')); },
  };
  lib.load();
  const autoTitle = (text) => {
    const ln = (text || '').split('\n').map((s) => s.trim()).find((s) => s && !/^(-{3,}|!\[)/.test(s)) || 'Без названия';
    return ln.replace(/^#+\s*|^[-*•>]\s+|^\d+[.)]\s+/, '').replace(/\*\*|__|~~|==|\$/g, '').slice(0, 60) || 'Без названия';
  };
  const newId = (p) => p + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  const clone = (o) => JSON.parse(JSON.stringify(o || {}));

  /* ================================================================== DOM */
  const root = document.createElement('div');
  root.id = 'nxEd'; root.className = 'nolib';
  root.innerHTML = `
  <div class="nx-top">
    <button id="nxLibBtn" data-i="menu" title="Список конспектов">Конспекты</button>
    <input class="nx-title" id="nxTitle" placeholder="Название конспекта" title="Название (по умолчанию – первая строка)">
    <input class="nx-subj" id="nxSubj" list="nxSubjList" placeholder="Предмет" title="Предмет – конспекты группируются по нему"><datalist id="nxSubjList"></datalist>
    <span class="sp"></span>
    <span class="nx-lab">Тетрадь</span>
    <span class="nx-seg" id="nxKind"><button data-kind="grid" data-i="grid">Клетка</button><button data-kind="lines" data-i="lines">Линейка</button><button data-kind="plain" data-i="blank">Чистый</button></span>
    <select id="nxStep" title="Расстояние между линиями тетради"></select>
    <span class="nx-lab">Шрифт</span><select id="nxFont" style="width:170px !important;max-width:170px"></select>
    <button id="nxSzM" title="Мельче">A−</button><button id="nxSzP" title="Крупнее">A+</button>
    <button class="pri" id="nxClose" data-i="check" title="Вернуться к плоттеру (Esc)">Готово</button>
  </div>
  <div class="nx-lib hide" id="nxLib">
    <div class="hd"><input id="nxLibQ" placeholder="Поиск по конспектам"><button id="nxNew" title="Новый конспект">＋</button></div>
    <div class="nx-list" id="nxList"></div>
    <div class="ft"><button class="sm" id="nxExp" title="Сохранить все конспекты в файл">Экспорт</button><button class="sm" id="nxImp" title="Загрузить конспекты из файла">Импорт</button></div>
  </div>
  <div class="nx-mid">
    <div class="nx-tools" id="nxTools">
      <div class="g"><button data-a="h1" title="Заголовок">H1</button><button data-a="h2" title="Подзаголовок">H2</button><button data-a="h3" title="Мелкий заголовок">H3</button></div>
      <div class="g"><button data-a="b" title="Жирный (Ctrl+B)"><b>Ж</b></button><button data-a="u" title="Подчёркнутый (Ctrl+U)"><u>П</u></button><button data-a="s" title="Зачёркнутый"><s>З</s></button><button data-a="x" data-i="box" title="В рамке" aria-label="В рамке"></button></div>
      <div class="g"><button data-a="ul" data-i="list" title="Маркированный список" aria-label="Список"></button><button data-a="ol" data-i="olist" title="Нумерованный список" aria-label="Нумерованный список"></button><button data-a="q" data-i="quote" title="Цитата / важное" aria-label="Цитата"></button><button data-a="sup" title="Верхний индекс">x²</button><button data-a="sub" title="Нижний индекс">x₂</button></div>
      <div class="g"><button data-a="math" data-i="sigma" title="Формула: дроби, корни, системы (Ctrl+M)">Формула</button><button data-a="fig" data-i="pen" title="Нарисовать схему или график">Рисунок</button><button data-a="img" data-i="image" title="Картинка или SVG – обвести контуры">Из файла</button><button data-a="crop" data-i="frame" title="Обрезка встроенной SVG-картинки рамкой (под курсором)">Обрезка</button><button data-a="table" data-i="table" title="Таблица" aria-label="Таблица"></button><button data-a="hr" data-i="hr" title="Горизонтальная линия" aria-label="Линия"></button><button data-a="pg" data-i="pagebreak" title="Новая страница" aria-label="Новая страница"></button></div>
      <div class="g"><button data-a="undo" data-i="undo" title="Отменить (Ctrl+Z)" aria-label="Отменить"></button><button data-a="redo" data-i="redo" title="Повторить (Ctrl+Y)" aria-label="Повторить"></button><button data-a="find" data-i="search" title="Найти и заменить (Ctrl+F)" aria-label="Найти"></button><button data-a="help" data-i="help" title="Как размечать текст" aria-label="Справка"></button></div>
    </div>
    <div class="nx-find" id="nxFind">
      <input id="nxFq" placeholder="Найти"><input id="nxFr" placeholder="Заменить на">
      <button class="sm" id="nxFp" data-i="up" title="Предыдущее (Shift+Enter)" aria-label="Предыдущее"></button><button class="sm" id="nxFn" data-i="down" title="Следующее (Enter)" aria-label="Следующее"></button>
      <button class="sm" id="nxF1">Заменить</button><button class="sm" id="nxFa">Заменить все</button>
      <label class="nx-lab"><input type="checkbox" id="nxFc"> Aa</label><span class="nx-lab" id="nxFcount"></span><span style="flex:1"></span><button class="sm ghost" id="nxFx" data-i="close" aria-label="Закрыть поиск"></button>
    </div>
    <div class="nx-edit" id="nxEdit"><div class="nx-hl" id="nxHl"><div></div></div><textarea id="nxTa" spellcheck="true" lang="ru" autocomplete="off"></textarea></div>
    <div class="nx-status" id="nxStatus"></div>
  </div>
  <div class="nx-right">
    <div class="nx-ph">
      <button class="sm" id="nxPgP" data-i="prev" aria-label="Предыдущая страница"></button><b id="nxPgL"></b><button class="sm" id="nxPgN" data-i="next" aria-label="Следующая страница"></button>
      <label class="nx-lab" title="Показывать страницу, где стоит курсор"><input type="checkbox" id="nxFollow" checked> за курсором</label>
      <span style="flex:1"></span>
      <button class="sm" id="nxZm" data-i="minus" aria-label="Мельче"></button><button class="sm" id="nxZf" data-i="fit" title="Вся страница" aria-label="Вся страница"></button><button class="sm" id="nxZp" data-i="plus" aria-label="Крупнее"></button>
      <button class="sm" id="nxFix" title="Правка прямо на листе: ластик, точки входа/выхода соединений">Правка листа</button>
    </div>
    <div class="nx-page" id="nxPage">
      <div class="nx-fixbar" id="nxFixBar" style="display:none">
        <button data-t="eraser" class="on">Ластик</button>
        <button data-t="en">Точка входа</button>
        <button data-t="ex">Точка выхода</button>
        <button data-t="glyph">Буква</button>
        <span class="hint" id="nxFixHint"></span>
        <button class="sm ghost" id="nxFixClear">Вернуть всё стёртое</button>
        <button class="pri sm" id="nxFixDone">Готово</button>
      </div>
      <canvas id="nxCv"></canvas>
    </div>
    <div class="nx-bottom" id="nxBottom">
      <div class="nx-tabs"><button data-p="iss" class="on" id="nxTabIss">Проверка</button><button data-p="figs" id="nxTabFigs">Рисунки</button><span class="sp"></span><button id="nxBotMin" class="sm ghost" data-i="down" title="Свернуть" aria-label="Свернуть"></button></div>
      <div class="nx-pan on" data-pan="iss" id="nxIss"></div>
      <div class="nx-pan" data-pan="figs"><div class="nx-figs" id="nxFigs"></div></div>
    </div>
  </div>
  <div id="nxFig"></div>`;
  document.body.appendChild(root);
  const ta = $('#nxTa'), hl = $('#nxHl'), hlIn = hl.firstElementChild, cv = $('#nxCv'), pageBox = $('#nxPage');

  /* ================================================================== state */
  const ed = { open: false, page: 1, zoom: 1, marks: [], find: { q: '', list: [], cur: -1 }, follow: true, selPic: null };
  const layer = () => GP.notesUI.selNotes();
  const nt = () => { const l = layer(); return l ? l.notes : null; };
  const sidesFor = (mode) => (mode === 'left' ? ['left'] : mode === 'right' ? ['right'] : mode === 'spread' ? ['left', 'right'] : []);
  const pagesUsed = (l) => (!l._sheetMissing && GP.sheets ? sidesFor(l.notes.sheet).filter((s) => GP.sheets.get(s)) : []);

  /* ================================================================== open / close */
  function open() {
    let l = layer();
    if (!l) { const any = S.layers.find((x) => x.kind === 'notes'); if (any) { S.sel = any.id; A.renderLayers(); GP.regen(true); l = any; } else l = GP.notesUI.createNotes(); }
    ed.open = true; root.classList.add('on');
    if (!lib.docs.length || lib.docs.length === 1) {} // the list opens by the ☰ button
    ta.value = l.notes.text;
    ensureDoc();
    syncTop(); renderLib(); hlNow(); layoutHl(); refreshAll();
    setTimeout(() => { ta.focus(); ta.setSelectionRange(0, 0); ta.scrollTop = 0; }, 30);
  }
  function close() {
    saveDocNow();
    ed.open = false; root.classList.remove('on'); closePop();
    updatePicBar();
    GP.notesUI.refresh();
  }
  GP.notesEditor = { open, close, isOpen: () => ed.open, lib };
  document.addEventListener('themechange', () => { if (ed.open) drawPage(); });

  /* ================================================================== library */
  function ensureDoc() {
    const l = layer(); if (!l) return null;
    const n = l.notes;
    let d = n.docId && lib.get(n.docId);
    if (!d) { d = { id: newId('d'), title: autoTitle(n.text), titleAuto: true, subject: '', text: n.text, figs: clone(n.figs), upd: Date.now() }; n.docId = d.id; lib.put(d); }
    return d;
  }
  const saveDoc = debounce(() => saveDocNow(), 700);
  function saveDocNow() {
    const l = layer(); if (!l || !l.notes.docId) return;
    const d = lib.get(l.notes.docId); if (!d) return;
    d.text = l.notes.text; d.figs = clone(l.notes.figs);
    if (d.titleAuto) d.title = autoTitle(d.text);
    lib.put(d);
    if (ed.open) { renderLib(); if (d.titleAuto && document.activeElement !== $('#nxTitle')) $('#nxTitle').value = d.title; }
  }
  function openDoc(id) {
    const l = layer(), d = lib.get(id); if (!l || !d) return;
    if (l.notes.docId === id) return;
    saveDocNow();
    l.notes.text = d.text; l.notes.figs = clone(d.figs); l.notes.docId = d.id; l.notes.page = 0; l.notes.startLine = 0;
    l.name = 'Конспект: ' + d.title;
    ta.value = d.text; ed.page = 1; ta.setSelectionRange(0, 0); ta.scrollTop = 0;
    syncTop(); renderLib(); hlNow(); apply();
  }
  function renderLib() {
    const q = $('#nxLibQ').value.trim().toLowerCase(), cur = (nt() || {}).docId;
    const docs = lib.docs.filter((d) => !q || (d.title + ' ' + (d.subject || '') + ' ' + d.text).toLowerCase().includes(q)).sort((a, b) => b.upd - a.upd);
    const groups = new Map();
    for (const d of docs) { const k = (d.subject || '').trim() || 'Без предмета'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(d); }
    const keys = [...groups.keys()].sort((a, b) => (a === 'Без предмета') - (b === 'Без предмета') || a.localeCompare(b, 'ru'));
    const when = (t) => { const d = new Date(t), now = new Date(); return d.toDateString() === now.toDateString() ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('ru-RU'); };
    $('#nxList').innerHTML = keys.length ? keys.map((k) => `<div class="nx-subj-h"><span>${esc(k)}</span><span>${groups.get(k).length}</span></div>` + groups.get(k).map((d) => `
      <div class="nx-doc${d.id === cur ? ' cur' : ''}" data-doc="${d.id}"><b>${esc(d.title || 'Без названия')}</b><span>${when(d.upd)} · ${d.text.length} зн.${Object.keys(d.figs || {}).length ? ' · рис. ' + Object.keys(d.figs).length : ''}</span>
      <div class="acts"><button data-dup="${d.id}">Копия</button><button data-del="${d.id}" class="dng">Удалить</button></div></div>`).join('')).join('') : '<p class="hint" style="padding:8px">Ничего не найдено</p>';
    $('#nxSubjList').innerHTML = lib.subjects().map((s) => `<option value="${esc(s)}">`).join('');
  }
  $('#nxList').addEventListener('click', (e) => {
    const dup = e.target.closest('[data-dup]'), del = e.target.closest('[data-del]'), it = e.target.closest('[data-doc]');
    if (dup) { saveDocNow(); const d = lib.get(dup.dataset.dup); const c = { ...clone(d), id: newId('d'), title: d.title + ' (копия)', titleAuto: false }; lib.put(c); openDoc(c.id); return; }
    if (del) {
      const d = lib.get(del.dataset.del); if (!d || !confirm(`Удалить конспект «${d.title}» из списка?\nТекст в открытом слое останется.`)) return;
      lib.del(d.id); const n = nt(); if (n && n.docId === d.id) n.docId = null; ensureDoc(); syncTop(); renderLib(); return;
    }
    if (it) openDoc(it.dataset.doc);
  });
  $('#nxLibQ').oninput = () => renderLib();
  $('#nxLibBtn').onclick = () => { $('#nxLib').classList.toggle('hide'); root.classList.toggle('nolib', $('#nxLib').classList.contains('hide')); layoutHl(); fitCanvas(); };
  $('#nxNew').onclick = () => {
    saveDocNow();
    const subj = (lib.get((nt() || {}).docId) || {}).subject || '';
    const d = { id: newId('d'), title: 'Новый конспект', titleAuto: true, subject: subj, text: '# Тема\n\n', figs: {}, upd: Date.now() };
    lib.put(d); openDoc(d.id); ta.focus(); ta.setSelectionRange(2, 6);
  };
  $('#nxTitle').oninput = () => { const d = ensureDoc(); if (!d) return; d.title = $('#nxTitle').value; d.titleAuto = !d.title.trim(); if (d.titleAuto) d.title = autoTitle(d.text); lib.put(d); const l = layer(); l.name = 'Конспект: ' + d.title; renderLib(); };
  $('#nxTitle').onchange = () => A.renderLayers();
  $('#nxSubj').oninput = () => { const d = ensureDoc(); if (!d) return; d.subject = $('#nxSubj').value; lib.put(d); renderLib(); };
  $('#nxExp').onclick = () => {
    saveDocNow();
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, docs: lib.docs }, null, 1)], { type: 'application/json' }));
    a.download = 'konspekty-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  $('#nxImp').onclick = () => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,.txt,.md';
    i.onchange = async () => {
      const f = i.files[0]; if (!f) return; const t = await f.text();
      if (/\.json$/i.test(f.name)) {
        try { const j = JSON.parse(t); let n = 0; for (const d of j.docs || []) if (d && typeof d.text === 'string') { if (!d.id || lib.get(d.id)) d.id = newId('d'); lib.docs.push(d); n++; } lib.save(); renderLib(); toast(`Загружено конспектов: ${n}`); } catch (e) { toast('Файл не читается: ' + e.message, true); }
      } else { const d = { id: newId('d'), title: autoTitle(t), titleAuto: true, subject: '', text: t, figs: {}, upd: Date.now() }; lib.put(d); openDoc(d.id); }
    };
    i.click();
  };

  /* ================================================================== top bar: notebook, font, size */
  const STEPS = { grid: [5, 4, 6], lines: [8, 7, 9, 10, 6] };
  function kindNow() {
    const l = layer(); if (!l) return { kind: 'plain', step: 5 };
    const used = pagesUsed(l);
    if (used.length) { const r = GP.sheets.get(used[0]); return { kind: r.kind || 'plain', step: +r.step || 5, measured: true }; }
    const n = l.notes; if (n.look === 'grid' || n.look === 'lines') return { kind: n.look, step: +n.lookStep || (n.look === 'grid' ? 5 : 8) };
    if (n.rule === 'grid') return { kind: 'grid', step: +n.ruleStep || 5, drawn: true };
    return { kind: 'plain', step: 5 };
  }
  function syncTop() {
    const l = layer(); if (!l) return;
    const d = lib.get(l.notes.docId) || {};
    if (document.activeElement !== $('#nxTitle')) $('#nxTitle').value = d.titleAuto ? '' : d.title || '';
    $('#nxTitle').placeholder = d.titleAuto ? d.title || 'Название конспекта' : 'Название конспекта';
    if (document.activeElement !== $('#nxSubj')) $('#nxSubj').value = d.subject || '';
    const k = kindNow();
    $('#nxKind').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.kind === k.kind));
    const st = STEPS[k.kind];
    $('#nxStep').style.display = st ? '' : 'none';
    if (st) { const list = st.includes(k.step) ? st : [k.step, ...st]; $('#nxStep').innerHTML = list.map((v) => `<option value="${v}">${v} мм</option>`).join(''); $('#nxStep').value = k.step; }
    const fs = $('#nxFont'); fs.innerHTML = FN.list().map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join(''); fs.value = l.notes.font;
  }
  function setKind(kind, step) {
    const l = layer(); if (!l) return;
    const n = l.notes, used = pagesUsed(l);
    step = +step || (kind === 'grid' ? 5 : 8);
    if (used.length) {
      for (const s of used) S.cfg.sheets[s] = { ...GP.sheets.get(s), kind, step };
      A.saveCfg();
      if (kind !== 'plain') toast(kind === 'lines' ? `Тетрадь в линейку (${step} мм). Если строки не легли на линии – отметьте линию заново в «Замере листа» или подвиньте текст стрелками на листе.` : `Тетрадь в клетку (${step} мм).`);
    } else { n.look = kind === 'plain' ? 'none' : kind; n.lookStep = step; }
    n.lineEvery = kind === 'grid' ? 2 : kind === 'lines' ? 1 : 0;
    if (kind === 'plain') n.lineStep = Math.max(+n.lineStep || 7, 6);
    syncTop(); apply();
  }
  $('#nxKind').onclick = (e) => { const b = e.target.closest('[data-kind]'); if (b) setKind(b.dataset.kind, STEPS[b.dataset.kind] ? (kindNow().kind === b.dataset.kind ? kindNow().step : STEPS[b.dataset.kind][0]) : 0); };
  $('#nxStep').onchange = () => setKind(kindNow().kind, +$('#nxStep').value);
  $('#nxFont').onchange = () => { const n = nt(); if (!n) return; n.font = $('#nxFont').value; GP.notesUI.changed('note:font'); };
  const size = (d) => { const n = nt(); if (!n) return; n.size = Math.max(1.5, Math.min(12, +((+n.size || 3.6) + d).toFixed(1))); toast(`Высота заглавной буквы: ${n.size} мм`); apply(); };
  $('#nxSzM').onclick = () => size(-0.2); $('#nxSzP').onclick = () => size(0.2);
  $('#nxClose').onclick = close;

  /* ================================================================== text: input, highlight, helpers */
  const apply = () => GP.notesUI.changed('note:text');
  function textChanged() {
    const n = nt(); if (!n) return;
    n.text = ta.value; hlNow(); apply(); saveDoc();
    if (ed.find.q) runFind(false);
  }
  ta.addEventListener('input', textChanged);
  ta.addEventListener('scroll', () => { hlIn.style.transform = `translateY(${-ta.scrollTop}px)`; });
  function layoutHl() {
    const sb = ta.offsetWidth - ta.clientWidth;
    hl.style.right = sb + 'px';
    hlIn.style.transform = `translateY(${-ta.scrollTop}px)`;
  }
  new ResizeObserver(() => { layoutHl(); fitCanvas(); }).observe($('#nxEdit'));

  /** replace [a,b) with s keeping the browser's undo history; selects [sa,sb) relative to a afterwards */
  function insert(a, b, s, sa, sb) {
    ta.focus(); ta.setSelectionRange(a, b);
    let ok = false; try { ok = document.execCommand('insertText', false, s); } catch (e) { ok = false; }
    if (!ok) { ta.setRangeText(s, a, b, 'end'); textChanged(); }
    if (sa !== undefined) ta.setSelectionRange(a + sa, a + (sb ?? sa));
  }
  const lineStart = (pos) => ta.value.lastIndexOf('\n', pos - 1) + 1;
  const lineEnd = (pos) => { const i = ta.value.indexOf('\n', pos); return i < 0 ? ta.value.length : i; };
  function wrapSel(l, r, ph) {
    const a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b);
    if (sel && sel.startsWith(l) && sel.endsWith(r) && sel.length >= l.length + r.length) { insert(a, b, sel.slice(l.length, sel.length - r.length), 0, sel.length - l.length - r.length); return; }
    if (!sel && ta.value.slice(a - l.length, a) === l && ta.value.slice(b, b + r.length) === r) { insert(a - l.length, b + r.length, '', 0); return; }
    const t = sel || ph; insert(a, b, l + t + r, l.length, l.length + t.length);
  }
  function linePrefix(pref, re) {
    const a = ta.selectionStart, b = ta.selectionEnd, s = lineStart(a), e = lineEnd(Math.max(a, b - 1));
    const lines = ta.value.slice(s, e).split('\n');
    const all = lines.every((x) => re.test(x));
    let k = 0;
    const out = lines.map((x) => { if (all) return x.replace(re, ''); const clean = x.replace(/^(#{1,3}\s+|>\s?|\s*[-*•]\s+|\s*\d+[.)]\s+)/, ''); k++; return (typeof pref === 'function' ? pref(k) : pref) + clean; }).join('\n');
    insert(s, e, out, out.length, out.length);
  }
  function insertBlock(text, sa, sb) { // on its own line(s)
    const a = ta.selectionStart, v = ta.value, before = a > 0 && v[a - 1] !== '\n' ? '\n' : '', after = v[a] && v[a] !== '\n' ? '\n' : '';
    insert(a, ta.selectionEnd, before + text + after, before.length + (sa ?? text.length), before.length + (sb ?? sa ?? text.length));
  }
  function template(t) { // "…¦sel¦…": the part between ¦ gets selected; a selection in the text replaces it
    const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd), p = t.split('¦');
    if (p.length < 3) { insert(ta.selectionStart, ta.selectionEnd, t, t.length); return; }
    const mid = sel || p[1]; insert(ta.selectionStart, ta.selectionEnd, p[0] + mid + p[2], p[0].length, p[0].length + mid.length);
  }

  /* ----- highlighter: classes per character, then runs of spans */
  const RE_FIG = /^\s*!\[([^\]]*)\]\(\s*([\w\-.]+)\s*\)\s*$/;
  function classify(ln, info) {
    const n = ln.length, cl = new Array(n).fill('');
    const addc = (a, b, c) => { for (let i = Math.max(0, a); i < Math.min(n, b); i++) cl[i] = cl[i] ? cl[i] + ' ' + c : c; };
    const errs = [];
    let m, body = 0;
    if ((m = RE_FIG.exec(ln))) { const figs = (nt() || {}).figs || {}; addc(0, n, figs[m[2]] ? 'fg' : 'fgbad'); return { cl, errs }; }
    if (/^\s*(-{3,}|\*{3,}|_{3,}|---page---)\s*$/i.test(ln)) { addc(0, n, 'rl'); return { cl, errs }; }
    if ((m = /^(#{1,3})\s+/.exec(ln))) { addc(0, m[0].length, 'mk'); addc(m[0].length, n, m[1].length === 1 ? 'h1' : 'h'); body = m[0].length; }
    else if ((m = /^(\s*)([-*•]|\d+[.)])\s+/.exec(ln))) { addc(m[1].length, m[0].length, 'li'); body = m[0].length; }
    else if ((m = /^>\s?/.exec(ln))) { addc(0, m[0].length, 'li'); addc(m[0].length, n, 'qt'); body = m[0].length; }
    if (/^\s*\|.*\|\s*$/.test(ln)) for (let i = 0; i < n; i++) if (ln[i] === '|' && ln[i - 1] !== '\\') addc(i, i + 1, 'tb');
    const open = {};
    for (let i = body; i < n;) {
      const c = ln[i], two = ln.substr(i, 2);
      if (c === '\\' && i + 1 < n) { addc(i, i + 1, 'mk'); i += 2; continue; }
      if (c === '$') {
        let j = i + 1; while (j < n && (ln[j] !== '$' || ln[j - 1] === '\\')) j++;
        if (j < n) { addc(i, j + 1, 'm'); addc(i, i + 1, 'mk'); addc(j, j + 1, 'mk'); i = j + 1; continue; }
        addc(i, i + 1, 'err'); errs.push({ at: i, len: 1, msg: 'Формула не закрыта – нет второго $', lvl: 'err' }); i++; continue;
      }
      const tg = { '**': 'b', __: 'u', '~~': 's', '==': 'x' }[two];
      if (tg) {
        addc(i, i + 2, 'mk');
        if (open[tg] !== undefined) { addc(open[tg] + 2, i, tg); delete open[tg]; } else open[tg] = i;
        i += 2; continue;
      }
      if (two === '{{') { const mm = /^\{\{\w+\}\}/.exec(ln.slice(i)); if (mm) { addc(i, i + mm[0].length, 'v'); i += mm[0].length; continue; } }
      if ((c === '^' || c === '_') && i > 0 && ln[i - 1] !== ' ') { const mm = /^[\^_](\{[^}]*\}|[+\-−]?\d+|[A-Za-zА-Яа-яЁёα-ωΑ-Ω])/.exec(ln.slice(i)); if (mm) { addc(i, i + 1, 'mk'); addc(i + 1, i + mm[0].length, 'sc'); i += mm[0].length; continue; } }
      i++;
    }
    const NAME = { b: 'жирный **', u: 'подчёркивание __', s: 'зачёркивание ~~', x: 'рамка ==' };
    for (const [tg, at] of Object.entries(open)) { addc(at, at + 2, 'err'); errs.push({ at, len: 2, msg: `Не закрыт ${NAME[tg]} – текст до конца строки будет оформлен`, lvl: 'warn' }); }
    return { cl, errs };
  }
  let lineErrs = [];
  function hlNow() {
    const text = ta.value, l = layer(), info = l && l.info;
    const miss = new Set(info ? info.missing : []), merr = info ? info.mathErrs || [] : [];
    const fl = ed.find.list, fcur = ed.find.cur, fq = ed.find.q.length;
    const out = []; lineErrs = [];
    let off = 0, fi = 0, mi = 0;
    const merrSorted = merr.slice().sort((a, b) => a.at - b.at);
    for (const ln of text.split('\n')) {
      const { cl, errs } = classify(ln, info);
      for (const e of errs) lineErrs.push({ ...e, at: e.at + off });
      if (miss.size) for (let i = 0; i < ln.length; i++) if (miss.has(ln[i])) cl[i] += ' ms';
      while (mi < merrSorted.length && merrSorted[mi].at < off + ln.length) { const k = merrSorted[mi].at - off; if (k >= 0) cl[k] += ' err'; mi++; }
      while (fi < fl.length && fl[fi] < off + ln.length + 1) { const a = fl[fi] - off; for (let i = Math.max(0, a); i < Math.min(ln.length, a + fq); i++) cl[i] += fi === fcur ? ' fmc' : ' fm'; if (a + fq <= ln.length) fi++; else break; }
      let html = '', run = '', cur = null;
      for (let i = 0; i < ln.length; i++) { const c = cl[i]; if (c !== cur) { if (run) html += cur ? `<span class="${cur}">${esc(run)}</span>` : esc(run); run = ''; cur = c; } run += ln[i]; }
      if (run) html += cur ? `<span class="${cur}">${esc(run)}</span>` : esc(run);
      out.push(html);
      off += ln.length + 1;
    }
    hlIn.innerHTML = out.join('\n') + '\n';
  }
  /** y of a character in the highlight layer (for scrolling the textarea to it) */
  function caretY(pos) {
    const w = document.createTreeWalker(hlIn, NodeFilter.SHOW_TEXT); let n, acc = 0;
    while ((n = w.nextNode())) {
      const L = n.nodeValue.length;
      if (acc + L >= pos) { const r = document.createRange(); r.setStart(n, Math.min(L, pos - acc)); r.setEnd(n, Math.min(L, pos - acc)); const b = r.getBoundingClientRect(), hb = hlIn.getBoundingClientRect(); return b.top - hb.top; }
      acc += L;
    }
    return 0;
  }
  function revealPos(pos) {
    const y = caretY(pos);
    if (y < ta.scrollTop + 20 || y > ta.scrollTop + ta.clientHeight - 60) ta.scrollTop = Math.max(0, y - ta.clientHeight / 3);
  }

  /* ----- keyboard: shortcuts, lists continue on Enter, Tab indents list items */
  ta.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && (k === 'b' || k === 'и')) { e.preventDefault(); wrapSel('**', '**', 'текст'); return; }
    if (ctrl && (k === 'u' || k === 'г')) { e.preventDefault(); wrapSel('__', '__', 'текст'); return; }
    if (ctrl && (k === 'm' || k === 'ь')) { e.preventDefault(); openMath($('[data-a="math"]')); return; }
    if (ctrl && (k === 'f' || k === 'а' || k === 'h' || k === 'р')) { e.preventDefault(); openFind(k === 'h' || k === 'р'); return; }
    if (ctrl && (k === 's' || k === 'ы')) { e.preventDefault(); saveDocNow(); toast('Конспект сохранён'); return; }
    if (e.key === 'Enter' && !e.shiftKey && !ctrl) {
      const a = ta.selectionStart; if (a !== ta.selectionEnd) return;
      const s = lineStart(a), ln = ta.value.slice(s, a);
      const m = /^(\s*)([-*•]|\d+[.)]|>)(\s+)(.*)$/.exec(ln); if (!m) return;
      e.preventDefault();
      if (!m[4].trim()) { insert(s, a, '', 0); return; } // empty item: end the list
      let mk = m[2]; const num = /^(\d+)([.)])$/.exec(mk); if (num) mk = +num[1] + 1 + num[2];
      const ins = '\n' + m[1] + mk + m[3]; insert(a, a, ins, ins.length); return;
    }
    if (e.key === 'Tab' && !ctrl) {
      const a = ta.selectionStart, s = lineStart(a), ln = ta.value.slice(s, lineEnd(a));
      e.preventDefault();
      if (/^\s*([-*•]|\d+[.)])\s/.test(ln)) { if (e.shiftKey) { if (ln.startsWith('  ')) insert(s, s + 2, '', 0), ta.setSelectionRange(a - 2, a - 2); } else { insert(s, s, '  ', 2); ta.setSelectionRange(a + 2, a + 2); } }
      else if (!e.shiftKey) insert(a, ta.selectionEnd, '  ', 2);
      return;
    }
    if (e.key === 'Escape') { if ($('#nxCrop').classList.contains('on')) cropBox.classList.remove('on'); else if (ed.fix) setFix(false); else if ($('#nxFind').classList.contains('on')) closeFind(); else if (popEl) closePop(); }
  });
  document.addEventListener('keydown', (e) => {
    if (!ed.open || e.target === ta || $('#nxFig').classList.contains('on')) return;
    if (e.key === 'Escape' && !popEl && !$('#nxCrop').classList.contains('on') && !$('#nxFind').classList.contains('on') && !ed.fix && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) close();
  });

  /* ----- toolbar */
  $('#nxTools').addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    switch (a) {
      case 'h1': linePrefix('# ', /^#\s+/); break;
      case 'h2': linePrefix('## ', /^##\s+/); break;
      case 'h3': linePrefix('### ', /^###\s+/); break;
      case 'b': wrapSel('**', '**', 'текст'); break;
      case 'u': wrapSel('__', '__', 'текст'); break;
      case 's': wrapSel('~~', '~~', 'текст'); break;
      case 'x': wrapSel('==', '==', 'текст'); break;
      case 'ul': linePrefix('- ', /^\s*[-*•]\s+/); break;
      case 'ol': linePrefix((k) => k + '. ', /^\s*\d+[.)]\s+/); break;
      case 'q': linePrefix('> ', /^>\s?/); break;
      case 'sup': wrapSel('^{', '}', '2'); break;
      case 'sub': wrapSel('_{', '}', '2'); break;
      case 'table': insertBlock('| Термин | Определение |\n|:--|:--|\n|  |  |', 2, 8); break;
      case 'hr': insertBlock('---'); break;
      case 'pg': insertBlock('---page---'); break;
      case 'math': openMath(b); break;
      case 'fig': openFig(null); break;
      case 'img': importToFig(); break;
      case 'crop': openCrop(); break;
      case 'undo': ta.focus(); document.execCommand('undo'); break;
      case 'redo': ta.focus(); document.execCommand('redo'); break;
      case 'find': openFind(false); break;
      case 'help': help(); break;
    }
  });
  function help() {
    GP.dialog(`<h3 style="margin-top:0">Как размечать конспект</h3>
    <pre style="white-space:pre-wrap;font-size:12.5px;line-height:1.55;max-width:640px"># Заголовок   ## Подзаголовок   ### Мелкий
- пункт   (Tab – вложенный, Enter – следующий пункт)
1. нумерованный
&gt; цитата / важное
**жирный**  __подчёркнутый__  ~~зачёркнутый~~  ==в рамке==
x^2  x^{10}  H_2O  – индексы
---          линия        ---page---   новая страница
| а | б |    таблица

Формулы – между знаками $ … $:
$1/2$  $(a+b)/(c-d)$  $\\frac{a}{b}$    дроби
$\\sqrt{x}$  $\\sqrt[3]{x}$  $x^2$  $a_{n+1}$
$\\sys{x+y=5; x-y=1}$                 система
$\\sum_{i=1}^{n} i$  $\\int_0^1 x\\,dx$  $\\lim_{x\\to0}$
$\\vec{AB}$  $\\bar{x}$  \\alpha \\pi \\le \\ge \\ne \\approx \\to \\infty \\cdot

Рисунок:  ![Подпись](fig1)  – кнопка «Рисунок»</pre>
    <p class="hint">Щёлкните по букве на листе справа – курсор встанет в это место текста. Двойной щелчок по рисунку на листе открывает его для правки.</p>`);
  }

  /* ----- formula palette */
  let popEl = null;
  function closePop() { if (popEl) { popEl.remove(); popEl = null; } }
  const MATH_T = [
    ['a/b', 'дробь', '$¦a¦/b$'], ['a+b/c', 'большая дробь', '$\\frac{¦a+b¦}{c}$'], ['√x', 'корень', '$\\sqrt{¦x¦}$'], ['∛x', 'корень n', '$\\sqrt[3]{¦x¦}$'],
    ['xⁿ', 'степень', '$x^{¦2¦}$'], ['xₙ', 'индекс', '$x_{¦n¦}$'], ['{', 'система', '$\\sys{¦x+y=5¦; x-y=1}$'], ['( )', 'скобки', '$(¦a+b¦)$'],
    ['Σ', 'сумма', '$\\sum_{i=1}^{n} ¦a_i¦$'], ['∫', 'интеграл', '$\\int_{a}^{b} ¦f(x)¦\\,dx$'], ['lim', 'предел', '$\\lim_{x\\to ¦0¦} f(x)$'], ['→AB', 'вектор', '$\\vec{¦AB¦}$'],
    ['x̄', 'черта', '$\\bar{¦x¦}$'], ['sin', 'функция', '$\\sin ¦x¦$'], ['logₐ', 'логарифм', '$\\log_{¦2¦} x$'], ['|x|', 'модуль', '$|¦x¦|$'],
  ];
  const MATH_S = ['≤', '≥', '≠', '≈', '±', '·', '×', '÷', '→', '⇒', '⇔', '∞', '∈', '∪', '∩', '∠', '⊥', '∥', '°', 'α', 'β', 'γ', 'δ', 'Δ', 'π', 'λ', 'μ', 'ω', 'φ', 'Ω', 'Σ', '√'];
  function openMath(btn) {
    if (popEl) { closePop(); return; }
    popEl = document.createElement('div'); popEl.className = 'nx-pop';
    popEl.innerHTML = `<div class="grid">${MATH_T.map((t, i) => `<button data-mt="${i}"><span>${esc(t[0])}</span><small>${t[1]}</small></button>`).join('')}</div>
      <div class="syms">${MATH_S.map((s) => `<button data-ms="${s}">${s}</button>`).join('')}</div>
      <p class="hint">Формула пишется между знаками $ … $, например $x^2 + 1/2$. Внутри: 1/2 – дробь, (a+b)/(c−d) – дробь со скобками, x^2, x_1, \\sqrt{…}, \\sys{…; …}.</p>`;
    root.appendChild(popEl);
    const r = btn.getBoundingClientRect(); popEl.style.left = Math.min(r.left, innerWidth - 450) + 'px'; popEl.style.top = r.bottom + 6 + 'px';
    popEl.onclick = (e) => {
      const t = e.target.closest('[data-mt]'), s = e.target.closest('[data-ms]');
      if (t) { template(MATH_T[+t.dataset.mt][2]); closePop(); }
      else if (s) { const inMath = isInMath(ta.selectionStart); insert(ta.selectionStart, ta.selectionEnd, s.dataset.ms, s.dataset.ms.length); if (!inMath) {} }
    };
  }
  const isInMath = (pos) => { const s = lineStart(pos); let c = 0; for (let i = s; i < pos; i++) if (ta.value[i] === '$' && ta.value[i - 1] !== '\\') c++; return c % 2 === 1; };
  document.addEventListener('mousedown', (e) => { if (popEl && !popEl.contains(e.target) && !e.target.closest('[data-a="math"]')) closePop(); });

  /* ----- find & replace */
  function openFind(rep) { $('#nxFind').classList.add('on'); const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd); if (sel && !sel.includes('\n')) $('#nxFq').value = sel; (rep ? $('#nxFr') : $('#nxFq')).focus(); $('#nxFq').select(); runFind(true); }
  function closeFind() { $('#nxFind').classList.remove('on'); ed.find = { q: '', list: [], cur: -1 }; hlNow(); ta.focus(); }
  function runFind(jump) {
    const q = $('#nxFq').value, cs = $('#nxFc').checked;
    ed.find.q = q; ed.find.list = [];
    if (q) { const T = cs ? ta.value : ta.value.toLowerCase(), Q = cs ? q : q.toLowerCase(); for (let i = T.indexOf(Q); i >= 0; i = T.indexOf(Q, i + Math.max(1, Q.length))) ed.find.list.push(i); }
    const L = ed.find.list;
    if (jump || ed.find.cur >= L.length) { const p = ta.selectionStart; ed.find.cur = L.length ? Math.max(0, L.findIndex((x) => x >= p)) : -1; if (ed.find.cur < 0 && L.length) ed.find.cur = 0; }
    $('#nxFcount').textContent = q ? (L.length ? `${ed.find.cur + 1} из ${L.length}` : 'не найдено') : '';
    hlNow();
  }
  function goFind(d) {
    const L = ed.find.list; if (!L.length) return;
    ed.find.cur = (ed.find.cur + d + L.length) % L.length;
    const p = L[ed.find.cur]; ta.setSelectionRange(p, p + ed.find.q.length); revealPos(p);
    $('#nxFcount').textContent = `${ed.find.cur + 1} из ${L.length}`; hlNow(); onCaret();
  }
  $('#nxFq').oninput = () => runFind(true); $('#nxFc').onchange = () => runFind(true);
  $('#nxFq').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); goFind(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') closeFind(); };
  $('#nxFr').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#nxF1').click(); } if (e.key === 'Escape') closeFind(); };
  $('#nxFn').onclick = () => goFind(1); $('#nxFp').onclick = () => goFind(-1); $('#nxFx').onclick = closeFind;
  $('#nxF1').onclick = () => {
    const L = ed.find.list; if (!L.length) return;
    const p = L[Math.max(0, ed.find.cur)], r = $('#nxFr').value;
    insert(p, p + ed.find.q.length, r, r.length); runFind(false); if (ed.find.list.length) { ed.find.cur = Math.min(ed.find.cur, ed.find.list.length - 1); goFind(0); }
  };
  $('#nxFa').onclick = () => {
    const L = ed.find.list; if (!L.length) return;
    const r = $('#nxFr').value, q = ed.find.q.length, v = ta.value; let out = '', last = 0;
    for (const p of L) { out += v.slice(last, p) + r; last = p + q; }
    out += v.slice(last); insert(0, v.length, out, 0); toast(`Заменено: ${L.length}`); runFind(true);
  };

  /* ================================================================== live page */
  function pageGeom(p) { // look of page p (1-based): lines, margins, shift of the right page
    const l = layer(), n = l.notes, i = l.info, used = pagesUsed(l);
    const g = { W: i.PW, H: i.PH, ml: n.ml, mr: n.mr, mt: n.mt, mb: n.mb, dx: 0, dy: 0, right: false, kind: 'plain', step: 5, y0: 0, x0: 0, margin: null, spine: null };
    if (used.length) {
      const side = n.sheet === 'spread' ? (p % 2 ? 'left' : 'right') : used[0], r = GP.sheets.get(side) || GP.sheets.get(used[0]);
      g.right = side === 'right'; g.kind = r.kind || 'plain'; g.step = +r.step || 5; g.y0 = +r.gridY || 0; g.x0 = +r.gridX || 0; g.margin = r.margin != null && r.margin > 0 ? +r.margin : null; g.spine = g.right ? 'left' : 'right';
      if (g.right) { g.dx = n.mr - n.ml; g.ml = n.mr; g.mr = n.ml; const L = GP.sheets.get('left'); if (n.sheet === 'spread' && n.snap && L && L.gridY != null && r.gridY != null) { const st = +r.step || 5, d = (((r.gridY - L.gridY) % st) + st) % st; g.dy = d > st / 2 ? d - st : d; } }
    } else if (n.look === 'grid' || n.look === 'lines') { g.kind = n.look; g.step = +n.lookStep || (n.look === 'grid' ? 5 : 8); g.y0 = i.baselines && i.baselines.length ? i.baselines[0] : 0; g.x0 = n.ml; }
    return g;
  }
  let view = null; // transform of the last drawn page
  function fitCanvas() { if (ed.open) drawPage(); }
  function drawPage() {
    const l = layer(); if (!l || !l.info) return;
    const i = l.info, np = i.nPages;
    ed.page = Math.max(1, Math.min(np, ed.page));
    const g = pageGeom(ed.page), pg = i.pages[ed.page - 1];
    $('#nxPgL').textContent = `стр. ${ed.page} из ${np}`;
    const bw = pageBox.clientWidth - 28, bh = pageBox.clientHeight - 28;
    if (bw < 50 || bh < 50) return;
    const fitS = Math.min(bw / g.W, bh / g.H), s = fitS * ed.zoom, dpr = devicePixelRatio || 1;
    const W = Math.max(bw + 28, g.W * s + 28), H = Math.max(bh + 28, g.H * s + 28);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const ox = (W - g.W * s) / 2, oy = (H - g.H * s) / 2;
    view = { s, ox, oy, g };
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const X = (x) => ox + x * s, Y = (y) => oy + (g.H - y) * s;
    // paper
    ctx.save(); ctx.shadowColor = document.documentElement.dataset.theme === 'dark' ? 'rgba(0,0,0,.45)' : 'rgba(22,32,64,.16)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4; ctx.fillStyle = '#fdfcf6'; ctx.fillRect(ox, oy, g.W * s, g.H * s); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, g.W * s, g.H * s); ctx.clip();
    if (g.kind === 'grid' || g.kind === 'lines') {
      const st = g.step, y0 = ((g.y0 % st) + st) % st;
      ctx.strokeStyle = g.kind === 'grid' ? 'rgba(88,132,196,.38)' : 'rgba(88,132,196,.55)'; ctx.lineWidth = Math.max(0.6, 0.12 * s); ctx.beginPath();
      for (let y = y0; y <= g.H; y += st) { ctx.moveTo(ox, Y(y)); ctx.lineTo(ox + g.W * s, Y(y)); }
      if (g.kind === 'grid') { const x0 = ((g.x0 % st) + st) % st; for (let x = x0; x <= g.W; x += st) { ctx.moveTo(X(x), oy); ctx.lineTo(X(x), oy + g.H * s); } }
      ctx.stroke();
    }
    if (g.margin) { const mx = g.right ? g.W - g.margin : g.margin; ctx.strokeStyle = 'rgba(214,64,64,.75)'; ctx.lineWidth = Math.max(0.8, 0.22 * s); ctx.beginPath(); ctx.moveTo(X(mx), oy); ctx.lineTo(X(mx), oy + g.H * s); ctx.stroke(); }
    if (g.spine) { const r = g.spine === 'right', x = r ? ox + g.W * s : ox, gr = ctx.createLinearGradient(x, 0, x + (r ? -16 : 16), 0); gr.addColorStop(0, 'rgba(60,50,30,.22)'); gr.addColorStop(1, 'rgba(60,50,30,0)'); ctx.fillStyle = gr; ctx.fillRect(r ? x - 16 : x, oy, 16, g.H * s); }
    // margins (where the text may go)
    ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(217,138,0,.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(X(g.ml), Y(g.H - g.mt), (g.W - g.ml - g.mr) * s, (g.H - g.mt - g.mb) * s); ctx.setLineDash([]);
    // selection & caret
    const a = ta.selectionStart, b = ta.selectionEnd, mk = pg ? pg.marks : [];
    const MX = (m) => X(m.x + g.dx), MB = (m) => Y(m.b + g.dy);
    if (b > a) { ctx.fillStyle = 'rgba(59,130,246,.2)'; for (const m of mk) if (m.si < b && m.si + Math.max(1, m.n) > a) ctx.fillRect(MX(m), MB(m) - m.h * 1.05 * s, Math.max(2, m.w * s), m.h * 1.35 * s); }
    // ink
    ctx.lineCap = ctx.lineJoin = 'round';
    const pen = Math.max(0.9, (+l.notes.penW || 0.4) * s * 0.75);
    const tc = String(l.notes.textColor || '#000000').toLowerCase();
    const ink = (p) => (p.layer === 'rule' ? 'rgba(88,132,196,.8)' : p.color && String(p.color).toLowerCase() !== tc ? p.color : '#1f2a68');
    if (pg) for (const p of pg.paths) {
      if (p.pts.length < 2) { if (p.pts.length === 1) { ctx.fillStyle = ink(p); ctx.beginPath(); ctx.arc(X(p.pts[0][0] + g.dx), Y(p.pts[0][1] + g.dy), pen / 2, 0, 7); ctx.fill(); } continue; }
      ctx.strokeStyle = ink(p); ctx.lineWidth = pen; ctx.beginPath();
      p.pts.forEach((q, k) => (k ? ctx.lineTo(X(q[0] + g.dx), Y(q[1] + g.dy)) : ctx.moveTo(X(q[0] + g.dx), Y(q[1] + g.dy))));
      if (p.closed) ctx.closePath(); ctx.stroke();
    }
    if (pg && ed.fix && pg.gone && pg.gone.length) { // стёртое ластиком – розовые «призраки», клик возвращает
      ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(214,64,64,.55)'; ctx.lineWidth = pen;
      for (const p of pg.gone) { if (p.pts.length < 2) continue; ctx.beginPath(); p.pts.forEach((q, k) => (k ? ctx.lineTo(X(q[0] + g.dx), Y(q[1] + g.dy)) : ctx.moveTo(X(q[0] + g.dx), Y(q[1] + g.dy)))); if (p.closed) ctx.closePath(); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    if (b === a && document.activeElement === ta) {
      const c = caretMark(a);
      if (c && c.p === ed.page - 1) {
        const m = c.m, x = MX(m) + (c.after ? m.w * s : 0);
        ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#2d4fd7'; ctx.lineWidth = 2;
        if (m.fig) { ctx.setLineDash([5, 4]); ctx.strokeRect(MX(m) - 3, MB(m) - m.h * s - 3, m.w * s + 6, m.h * s + 6); ctx.setLineDash([]); }
        else { ctx.beginPath(); ctx.moveTo(x, MB(m) + 0.35 * m.h * s); ctx.lineTo(x, MB(m) - 1.15 * m.h * s); ctx.stroke(); }
      }
    }
    ctx.restore();
    updatePicBar();
  }
  /** all marks of all pages, by source position */
  function collectMarks() {
    const l = layer(), out = [];
    if (l && l.info) l.info.pages.forEach((pg, p) => { for (const m of pg.marks || []) out.push({ p, m }); });
    out.sort((x, y) => x.m.si - y.m.si);
    ed.marks = out;
  }
  function caretMark(pos) {
    const M = ed.marks; if (!M.length) return null;
    let lo = 0, hi = M.length - 1, best = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (M[mid].m.si <= pos) { best = mid; lo = mid + 1; } else hi = mid - 1; }
    if (best < 0) return { ...M[0], after: false };
    const e = M[best];
    // caret right after the last letter of a line → at its right edge; otherwise in front of the next mark
    const nx = M[best + 1];
    if (e.m.si === pos) return { ...e, after: false };
    if (nx && nx.m.si <= lineEnd(e.m.si) && nx.m.si > pos) return { ...nx, after: false };
    return { ...e, after: true };
  }
  function onCaret() {
    if (!ed.open) return;
    if ($('#nxFollow').checked) { const c = caretMark(ta.selectionStart); if (c && c.p + 1 !== ed.page) ed.page = c.p + 1; }
    drawPage(); status();
  }
  document.addEventListener('selectionchange', () => { if (ed.open && document.activeElement === ta) onCaretSoon(); });
  const onCaretSoon = debounce(onCaret, 40);
  ta.addEventListener('blur', () => setTimeout(drawPage, 0));
  // click on the page → caret into the text
  function hitMark(e) {
    if (!view) return null;
    const r = cv.getBoundingClientRect(), { s, ox, oy, g } = view;
    const x = (e.clientX - r.left - ox) / s - g.dx, y = g.H - (e.clientY - r.top - oy) / s - g.dy;
    const l = layer(), pg = l && l.info && l.info.pages[ed.page - 1]; if (!pg) return null;
    let best = null, bd = 1e9;
    for (const m of pg.marks) {
      const top = m.fig ? m.b + m.h : m.b + 1.1 * m.h, bot = m.fig ? m.b : m.b - 0.35 * m.h;
      const dy = y > top ? y - top : y < bot ? bot - y : 0, dxx = x < m.x ? m.x - x : x > m.x + m.w ? x - m.x - m.w : 0;
      const d = dy * 4 + dxx; if (d < bd) { bd = d; best = m; }
    }
    return best ? { m: best, x, y } : null;
  }
  cv.addEventListener('mousedown', (e) => {
    const h = hitMark(e);
    if (!h) { ed.selPic = null; updatePicBar(); return; }
    e.preventDefault();
    const m = h.m, right = h.x > m.x + m.w / 2;
    ed.selPic = m.fig ? { fig: m.fig, si: m.si, px: h.x, py: h.y } : null; // px,py – точка клика на странице (мм) – для кнопки «под текст» у фигуры
    let pos = m.n > 1 ? (right ? m.si + m.n - 1 : m.si + 1) : right ? m.si + m.n : m.si;
    if (m.fig) pos = m.si;
    pos = Math.max(0, Math.min(ta.value.length, pos));
    ta.focus(); ta.setSelectionRange(pos, pos); revealPos(pos); drawPage(); status();
  });
  /* ---------- панель кнопок под выбранной картинкой ---------- */
  const picBar = document.createElement('div');
  picBar.id = 'nxPicBar';
  picBar.dataset.kind = 'svg';
  picBar.innerHTML = `
    <button data-act="scM" data-g="svg" title="Масштаб: −10% ширины поля">−10%</button>
    <button data-act="scP" data-g="svg" title="Масштаб: +10% ширины поля">+10%</button>
    <span class="sep" data-g="svg"></span>
    <button data-act="rot0" data-g="svg" title="Повернуть картинку на 0° (как в файле)">0°</button>
    <button data-act="rot90" data-g="svg" title="Повернуть картинку на 90° по часовой">90°</button>
    <button data-act="rot180" data-g="svg" title="Перевернуть картинку на 180°">180°</button>
    <button data-act="rot270" data-g="svg" title="Повернуть картинку на 270° по часовой">270°</button>
    <b id="nxpRot" data-g="svg">0°</b>
    <span class="sep" data-g="svg"></span>
    <button data-act="capM" data-g="svg" title="Высота заглавных букв надписей внутри картинки −0.2 мм (по умолчанию – как в конспекте)">Буквы −</button>
    <b id="nxpCap" data-g="svg">3.6</b>
    <button data-act="capP" data-g="svg" title="Высота заглавных букв надписей внутри картинки +0.2 мм">Буквы +</button>
    <span class="sep" data-g="svg"></span>
    <button data-act="lsM" data-g="svg" title="Межстрочный интервал надписей −0.1 (меньше – плотнее)">Строки −</button>
    <b id="nxpLs" data-g="svg">1.0×</b>
    <button data-act="lsP" data-g="svg" title="Межстрочный интервал надписей +0.1 (больше – свободнее)">Строки +</button>
    <span class="sep"></span>
    <button data-act="alL" title="Прижать к левому полю">←</button>
    <button data-act="alC" title="По центру поля">по центру</button>
    <button data-act="alR" title="Прижать к правому полю">→</button>
    <span class="sep" data-g="svg"></span>
    <button data-act="crop" data-g="svg" title="Обрезка рисунка, точный масштаб и поворот">Обрезка…</button>
    <button data-act="edit" data-g="fig" title="Открыть редактор рисунка">Изменить…</button>`;
  pageBox.appendChild(picBar);
  /* ---------- кнопка «растянуть фигуру под текст» у кликнутой фигуры ---------- */
  const growBtn = document.createElement('button');
  growBtn.id = 'nxGrowBtn';
  growBtn.textContent = '⤢ Под текст';
  growBtn.title = 'Растянуть эту фигуру в ширину, чтобы надпись влезла (ещё раз – снять растягивание)';
  growBtn.style.display = 'none';
  pageBox.appendChild(growBtn);
  function updateGrowBtn() {
    const m = selMark();
    if (!m || !view || m.fig !== 'svg' || !ed.selPic || ed.selPic.px === undefined) { growBtn.style.display = 'none'; return; }
    const { s, ox, oy, g } = view;
    const cr = cv.getBoundingClientRect(), br = pageBox.getBoundingClientRect();
    growBtn.style.display = 'block';
    growBtn.style.left = Math.max(4, cr.left - br.left + ox + (ed.selPic.px + g.dx) * s - 40) + 'px';
    growBtn.style.top = Math.max(4, cr.top - br.top + oy + (g.H - ed.selPic.py - g.dy) * s - 30) + 'px';
  }
  growBtn.addEventListener('mousedown', (e) => e.preventDefault());
  growBtn.addEventListener('click', () => {
    const m = selMark(); if (!m || m.fig !== 'svg') return;
    const blk = svgBlockAt(m.si); if (!blk) return;
    const l = layer();
    const r = l && l.info && l.info.svgGrowAt && l.info.svgGrowAt(m.si, ed.selPic.px, ed.selPic.py);
    if (!r) return toast('Под этой точкой нет фигуры с не влезающим текстом');
    const t = svgSetAttr(blk.text, 'grow', r.val);
    if (t !== blk.text) {
      insert(blk.a, blk.b, t); apply();
      toast(r.removed ? 'Растягивание фигуры снято' : 'Фигура растянута под текст');
      setTimeout(() => { drawPage(); updatePicBar(); }, 260);
    } else updateGrowBtn();
  });
  function selMark() {
    if (!ed.selPic || !ed.open) return null;
    const l = layer(), pg = l && l.info && l.info.pages[ed.page - 1];
    const m = pg && (pg.marks || []).find((q) => q.fig === ed.selPic.fig && q.si === ed.selPic.si);
    return m || null;
  }
  function updatePicBar() {
    const m = selMark();
    if (!m || !view) { if (ed.selPic) ed.selPic = null; picBar.style.display = 'none'; growBtn.style.display = 'none'; return; }
    const { s, ox, oy, g } = view;
    const cr = cv.getBoundingClientRect(), br = pageBox.getBoundingClientRect();
    picBar.dataset.kind = m.fig === 'svg' ? 'svg' : 'fig';
    picBar.style.display = 'flex';
    let left = cr.left - br.left + ox + (m.x + g.dx) * s;
    const top = cr.top - br.top + oy + (g.H - m.b - g.dy) * s + 6;
    left = Math.max(4, Math.min(left, Math.max(4, br.width - picBar.offsetWidth - 4)));
    picBar.style.left = left + 'px'; picBar.style.top = top + 'px';
    updateGrowBtn();
    if (m.fig === 'svg') {
      const blk = svgBlockAt(m.si);
      const ls = blk ? Math.max(0.5, Math.min(3, parseSvgNum(blk.text, 'svgLineSp') || 1)) : 1;
      picBar.querySelector('#nxpLs').textContent = ls.toFixed(1) + '×';
      const rot = blk ? ((Math.round(parseSvgNum(blk.text, 'rotate') || 0) % 360) + 360) % 360 : 0;
      picBar.querySelector('#nxpRot').textContent = rot + '°';
      const defCap = +nt().size || 3.6;
      picBar.querySelector('#nxpCap').textContent = (blk ? parseSvgNum(blk.text, 'svgCap') || defCap : defCap).toFixed(1);
    }
  }
  picBar.addEventListener('mousedown', (e) => e.preventDefault()); // фокус в тексте сохраняется
  picBar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const m = selMark(); if (!m) return;
    const act = b.dataset.act;
    if (m.fig === 'svg') {
      const blk = svgBlockAt(m.si); if (!blk) return;
      let t = blk.text;
      if (act === 'scM' || act === 'scP') {
        const sc = Math.max(0.05, Math.min(4, (parseSvgNum(t, 'svgScale') || 1) * (act === 'scM' ? 0.9 : 1.1)));
        t = svgSetAttr(t, 'svgScale', Math.abs(sc - 1) > 0.005 ? +sc.toFixed(2) : null);
      } else if (act.startsWith('rot')) {
        const rot = (+act.slice(3)) % 360; // точный угол: 0 / 90 / 180 / 270
        t = svgSetAttr(t, 'rotate', rot ? rot : null);
      } else if (act === 'capM' || act === 'capP') {
        const defCap = +nt().size || 3.6; // по умолчанию – высота заглавных текста конспекта
        const cur = parseSvgNum(t, 'svgCap') || defCap;
        const cap = Math.max(0.5, Math.min(15, Math.round((cur + (act === 'capM' ? -0.2 : 0.2)) * 10) / 10));
        t = svgSetAttr(t, 'svgCap', Math.abs(cap - defCap) > 0.005 ? cap : null);
      } else if (act === 'lsM' || act === 'lsP') {
        const ls = Math.max(0.5, Math.min(3, Math.round(((parseSvgNum(t, 'svgLineSp') || 1) + (act === 'lsM' ? -0.1 : 0.1)) * 10) / 10));
        t = svgSetAttr(t, 'svgLineSp', Math.abs(ls - 1) > 0.005 ? ls : null);
      } else if (act === 'alL' || act === 'alC' || act === 'alR') {
        t = svgSetAttr(t, 'svgAlign', act === 'alC' ? null : act === 'alL' ? 'left' : 'right');
      } else if (act === 'crop') {
        ta.focus(); ta.setSelectionRange(m.si, m.si); openCrop(); return;
      } else return;
      if (t !== blk.text) { insert(blk.a, blk.b, t); apply(); setTimeout(() => { drawPage(); updatePicBar(); }, 260); }
      else updatePicBar();
    } else { // рисунок ![](id)
      if (act === 'edit') return openFig(m.fig);
      if (act !== 'alL' && act !== 'alC' && act !== 'alR') return;
      const n = nt(); if (!n || !n.figs || !n.figs[m.fig]) return;
      n.figs[m.fig].align = act === 'alL' ? 'left' : act === 'alR' ? 'right' : 'center';
      apply(); saveDoc(); updatePicBar(); setTimeout(() => { drawPage(); updatePicBar(); }, 260);
    }
  });
  cv.addEventListener('dblclick', (e) => {
    const h = hitMark(e); if (!h || !h.m.fig) return;
    if (h.m.fig === 'svg') { ta.focus(); ta.setSelectionRange(h.m.si, h.m.si); openCrop(); } // встроенный <svg>: масштаб, поворот, положение, обрезка
    else openFig(h.m.fig);
  });
  cv.addEventListener('mousemove', (e) => { const h = hitMark(e); cv.style.cursor = h && h.m.fig ? 'pointer' : 'text'; cv.title = h && h.m.fig ? (h.m.fig === 'svg' ? 'Щелчок – кнопки под рисунком · двойной – обрезка и точные настройки' : 'Щелчок – кнопки под рисунком · двойной – изменить рисунок') : ''; });
  $('#nxPgP').onclick = () => { ed.page--; if (ed.page < 1) ed.page = (layer().info || { nPages: 1 }).nPages; $('#nxFollow').checked = false; drawPage(); };
  $('#nxPgN').onclick = () => { ed.page++; if (ed.page > (layer().info || { nPages: 1 }).nPages) ed.page = 1; $('#nxFollow').checked = false; drawPage(); };
  $('#nxFollow').onchange = () => onCaret();
  $('#nxZp').onclick = () => { ed.zoom = Math.min(4, ed.zoom * 1.25); drawPage(); };
  $('#nxZm').onclick = () => { ed.zoom = Math.max(1, ed.zoom / 1.25); drawPage(); };
  $('#nxZf').onclick = () => { ed.zoom = 1; drawPage(); };
  pageBox.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); ed.zoom = Math.max(1, Math.min(4, ed.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); drawPage(); }, { passive: false });
  new ResizeObserver(() => fitCanvas()).observe(pageBox);

  /* ================================================================== checks & status */
  const BOOKS = [12, 18, 24, 48, 96];
  function issues() {
    const l = layer(), i = l && l.info, text = ta.value, out = [];
    if (!i) return out;
    const format = (text, values) => GP.i18n.format(text, values);
    if (l._lostFont) out.push({ lvl: 'warn', msg: format('Шрифт «{name}» не загружен – пока пишется встроенным. Загрузите его во вкладке «Конспект».', { name: l._lostFont }) });
    if (l._sheetMissing) {
      const side = l._sheetMissing.split(' и ').map((s) => GP.i18n.translate(s)).join(' ' + GP.i18n.translate('и') + ' ');
      out.push({ lvl: 'warn', msg: format('Не замерена {side} тетради – текст на свободном листе. Замерьте лист (вкладка «Конспект» → «Где писать»).', { side }) });
    }
    for (const ch of i.missing) {
      let c = 0, at = -1;
      for (let k = text.indexOf(ch); k >= 0; k = text.indexOf(ch, k + 1)) { if (at < 0) at = k; c++; }
      const times = c > 1 ? format(' ({count} раз)', { count: c }) : '';
      out.push({ lvl: 'err', msg: format('Нет в шрифте символа «{char}»{times} – он не будет написан. Выберите другой шрифт или замените символ.', { char: ch, times }), at, len: ch.length });
    }
    if (i.fallback.length) { const at = Math.min(...i.fallback.map((ch) => text.indexOf(ch)).filter((x) => x >= 0)); out.push({ lvl: 'info', msg: format('В выбранном почерке нет: {chars} – взяты из встроенного шрифта.', { chars: i.fallback.join(' ') }), at: isFinite(at) ? at : undefined, len: 1 }); }
    for (const e of i.mathErrs || []) out.push({ lvl: 'err', msg: 'Формула: ' + e.msg, at: e.at, len: 1 });
    for (const f of i.badFigs || []) out.push({ lvl: 'err', msg: `Нет рисунка «${f.id}» – нарисуйте его (двойной щелчок по строке не нужен: кнопка ниже) или удалите строку.`, at: f.at, len: 0, fig: f.id });
    for (const e of lineErrs) out.push(e);
    { // several pens
      const all = i.pages.flatMap((p) => p.paths.filter((q) => q.layer !== 'rule')), cols = [...new Set(all.map((q) => String(q.color).toLowerCase()))];
      if (cols.length > 1) {
        const seq = GP.gcode.groupColors(all); let ch = 0; for (let k = 1; k < seq.length; k++) if (String(seq[k].color).toLowerCase() !== String(seq[k - 1].color).toLowerCase()) ch++;
        const names = cols.map((c) => GP.gcode.colorName(c)).join(', ');
        if (S.cfg.gen.colorChange === 'none') out.push({ lvl: 'warn', msg: `Ручки разных цветов (${names}), но пауза для смены ручки выключена – всё напишется одной ручкой.`, pens: true });
        else out.push({ lvl: 'info', msg: `Ручки: ${names}. На каждой странице сначала всё одним цветом, потом другим; плоттер остановится ${ch} раз${ch % 10 >= 2 && ch % 10 <= 4 && (ch % 100 < 10 || ch % 100 > 20) ? 'а' : ''}, чтобы сменить ручку (сообщение с цветом), затем «Продолжить».` });
      }
    }
    // very long words that cannot be split
    const avail = i.PW - (l.notes.ml || 0) - (l.notes.mr || 0);
    const cap = +l.notes.size || 3.6;
    for (const m of text.matchAll(/[^\s$|]{28,}/g)) if (m[0].length * cap * 0.55 > avail) out.push({ lvl: 'warn', msg: `Очень длинное слово «${m[0].slice(0, 20)}…» может не поместиться в строку.`, at: m.index, len: m[0].length });
    out.sort((a, b) => ({ err: 0, warn: 1, info: 2 }[a.lvl] - { err: 0, warn: 1, info: 2 }[b.lvl]) || (a.at ?? 1e9) - (b.at ?? 1e9));
    return out;
  }
  /* --------------------------------------------------------------- буквы выбранного шрифта (алфавит для проверки почерка) */
  const ALPHA_ROWS = [
    ['Заглавные', 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'],
    ['Строчные', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'],
    ['Латиница', 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'],
    ['Цифры и знаки', '0123456789.,!?;:«»—-()'],
  ];
  function renderAlpha() {
    const box = $('#nxAlpha'); if (!box) return;
    const l = layer(); if (!l) { box.innerHTML = ''; return; }
    const nt = l.notes, fnt = nt.font === FN.BUILTIN ? null : FN.get(nt.font);
    const mode = nt.mode || 'skeleton';
    const fname = l._lostFont ? `«${l._lostFont}» (не загружен – показан встроенный)` : fnt ? `«${fnt.name}»` : 'встроенный однолинейный';
    const draws = [];
    let html = `<div class="nx-alpha-h">Буквы шрифта <b>${esc(fname)}</b><span class="nx-lab">форма букв без соединений и дрожания руки</span></div>`;
    for (const [title, chars] of ALPHA_ROWS) {
      html += `<div class="nx-alpha-t">${esc(title)}</div><div class="nx-alpha">`;
      for (const ch of chars) {
        const own = fnt ? FN.hasGlyph(fnt, ch) : !!FN.glyph(null, ch);
        const g = own ? FN.glyph(fnt, ch, mode) : FN.glyph(null, ch);
        html += `<div class="nx-a-cell${own ? '' : g ? ' fb' : ' miss'}" title="${own ? 'написано этим почерком' : g ? 'в выбранном почерке нет – будет написано встроенным шрифтом' : 'нет и во встроенном шрифте – не будет написано'}"><canvas></canvas><span>${esc(ch)}</span></div>`;
        draws.push(g);
      }
      html += '</div>';
    }
    box.innerHTML = html;
    const k = 30, base = 44, W = 46, H = 54; // кегля 30 px относительно базовой линии base
    box.querySelectorAll('canvas').forEach((cv, i) => {
      const g = draws[i]; cv.width = W; cv.height = H;
      const c = cv.getContext('2d');
      c.lineCap = c.lineJoin = 'round';
      if (!g) { c.strokeStyle = '#d9534f'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(12, 16); c.lineTo(W - 12, H - 18); c.moveTo(W - 12, 16); c.lineTo(12, H - 18); c.stroke(); return; }
      c.strokeStyle = '#1f2a68'; c.lineWidth = 1.3;
      const ox = (W - (g.adv || 0.6) * k) / 2;
      for (const s of g.strokes) { c.beginPath(); s.pts.forEach((p, j) => (j ? c.lineTo(ox + p[0] * k, base - p[1] * k) : c.moveTo(ox + p[0] * k, base - p[1] * k))); if (s.closed) c.closePath(); c.stroke(); }
    });
  }
  const renderAlphaD = debounce(renderAlpha, 150);

  function renderIssues() {
    const list = issues();
    const nE = list.filter((x) => x.lvl === 'err').length, nW = list.filter((x) => x.lvl === 'warn').length;
    $('#nxTabIss').textContent = 'Проверка' + (nE + nW ? ` (${nE + nW})` : '');
    const ICON = { err: GP.iconSVG('close', 15), warn: GP.iconSVG('warn', 15), info: GP.iconSVG('info', 15), ok: GP.iconSVG('check', 15) };
    $('#nxIss').innerHTML = '<div id="nxAlpha"></div>' + (list.length ? list : [{ lvl: 'ok', msg: 'Ошибок не найдено. Орфографию проверяет сам редактор – слова с ошибками подчёркнуты красным (правая кнопка – варианты).' }])
      .map((x, k) => `<div class="nx-iss i-${x.lvl}" data-k="${k}"><i>${ICON[x.lvl]}</i><span>${esc(x.msg)}${x.fig ? ` <button class="sm" data-mkfig="${esc(x.fig)}">Нарисовать</button>` : ''}${x.pens ? ' <button class="sm" data-pens>Включить паузу</button>' : ''}</span></div>`).join('');
    renderAlphaD();
    $('#nxIss').onclick = (e) => {
      const mf = e.target.closest('[data-mkfig]'); if (mf) { openFig(mf.dataset.mkfig, true); return; }
      if (e.target.closest('[data-pens]')) { S.cfg.gen.colorChange = 'pause'; A.saveCfg(); A.syncInputs(document.getElementById('paneGcode')); GP.regen(); toast('Пауза для смены ручки включена'); return; }
      const it = e.target.closest('[data-k]'); if (!it) return; const x = list[+it.dataset.k]; if (!x || x.at === undefined || x.at < 0) return;
      ta.focus(); ta.setSelectionRange(x.at, x.at + (x.len || 0)); revealPos(x.at); onCaret();
    };
  }
  function status() {
    const l = layer(), i = l && l.info; if (!i) return;
    const book = +S.cfg.notesBook || 48, pagesInBook = book * 2, spread = l.notes.sheet === 'spread';
    const leaves = spread ? Math.ceil(i.nPages / 2) : i.nPages;
    const pos = ta.selectionStart, ln = ta.value.slice(0, pos).split('\n').length;
    const fits = i.nPages <= pagesInBook;
    const format = (text, values) => GP.i18n.format(text, values);
    const pages = format('Страниц: <b>{pages}</b>', { pages: i.nPages }) + (spread ? format(' (разворотов: {pages})', { pages: Math.ceil(i.nPages / 2) }) : '');
    const capacity = fits
      ? format('– займёт {percent}%', { percent: Math.round((leaves / (spread ? book : pagesInBook)) * 100) })
      : format('– не поместится: нужно {pages} стр., в тетради {capacity}', { pages: i.nPages, capacity: pagesInBook });
    $('#nxStatus').innerHTML = `<span>${pages}</span><span>${format('Слов: <b>{words}</b>', { words: i.wordCount })}</span><span>${format('Строк на странице: <b>{rows}</b>', { rows: i.rowsPerPage })}</span>
      <span class="${fits ? '' : 'bad'}">${esc(GP.i18n.translate('Тетрадь'))} <select id="nxBook" style="height:22px;width:auto">${BOOKS.map((b) => `<option value="${b}"${b === book ? ' selected' : ''}>${esc(format('{book} л.', { book: b }))}</option>`).join('')}</select> ${capacity}</span>
      <span style="flex:1"></span>${GP.cost ? `<button class="sm ghost" id="nxCost" data-i="coin" title="Калькулятор: бумага, чернила, электричество, износ, время">${esc(GP.cost.short())}</button>` : ''}<span>${esc(format('строка {line}', { line: ln }))}</span>`;
    const cb = document.getElementById('nxCost'); if (cb) cb.onclick = () => GP.cost.open();
    $('#nxBook').onchange = (e) => { S.cfg.notesBook = +e.target.value; A.saveCfg(); status(); };
  }
  function refreshAll() { collectMarks(); hlNow(); drawPage(); renderIssues(); renderFigs(); status(); syncTop(); }
  // after every relayout of the notes layer
  const prevHook = GP.onProgramChanged;
  GP.onProgramChanged = () => { if (prevHook) prevHook(); if (ed.open) refreshAll(); else { const l = layer(); if (l && l.notes.docId && lib.get(l.notes.docId) && lib.get(l.notes.docId).text !== l.notes.text) saveDoc(); } };

  $('#nxBottom').querySelector('.nx-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]');
    if (e.target.id === 'nxBotMin') { $('#nxBottom').classList.toggle('min'); e.target.dataset.i = $('#nxBottom').classList.contains('min') ? 'up' : 'down'; fitCanvas(); return; }
    if (!b) return;
    $('#nxBottom').classList.remove('min');
    $('#nxBottom').querySelectorAll('.nx-tabs [data-p]').forEach((x) => x.classList.toggle('on', x === b));
    $('#nxBottom').querySelectorAll('.nx-pan').forEach((x) => x.classList.toggle('on', x.dataset.pan === b.dataset.p));
  });

  /* ================================================================== pictures: list, thumbnails */
  function thumb(canvas, f) {
    const c = canvas.getContext('2d'), W = canvas.width = 220, H = canvas.height = 140, k = Math.min((W - 10) / f.w, (H - 10) / f.h), ox = (W - f.w * k) / 2, oy = (H - f.h * k) / 2;
    c.fillStyle = '#fdfcf6'; c.fillRect(0, 0, W, H); c.strokeStyle = '#1f2a68'; c.lineWidth = 1.6; c.lineCap = c.lineJoin = 'round';
    for (const it of f.items || []) {
      c.strokeStyle = it.color || '#1f2a68';
      if (it.pts) { c.beginPath(); it.pts.forEach((q, i) => (i ? c.lineTo(ox + q[0] * k, oy + (f.h - q[1]) * k) : c.moveTo(ox + q[0] * k, oy + (f.h - q[1]) * k))); if (it.closed) c.closePath(); c.stroke(); }
      else if (it.text) { c.fillStyle = it.color || '#1f2a68'; c.font = `${Math.max(8, (+it.size || 3.6) * k * 1.3)}px cursive`; c.fillText(it.text, ox + it.x * k, oy + (f.h - it.y) * k); }
    }
  }
  function renderFigs() {
    const n = nt(); if (!n) return;
    const figs = n.figs || {}, ids = Object.keys(figs);
    const used = new Set([...ta.value.matchAll(/!\[[^\]]*\]\(\s*([\w\-.]+)\s*\)/g)].map((m) => m[1]));
    $('#nxTabFigs').textContent = 'Рисунки' + (ids.length ? ` (${ids.length})` : '');
    $('#nxFigs').innerHTML = (ids.length ? ids.map((id) => `<div class="nx-fig" data-fig="${esc(id)}" title="Щелчок – изменить"><canvas></canvas><span>${esc(id)} · ${Math.round(figs[id].w)}×${Math.round(figs[id].h)} мм${used.has(id) ? '' : ' · не вставлен'}</span>${used.has(id) ? '' : `<button class="sm" data-insfig="${esc(id)}" style="margin-top:3px">Вставить</button> <button class="sm ghost" data-delfig="${esc(id)}" data-i="trash" aria-label="Удалить рисунок"></button>`}</div>`).join('') : '')
      + `<div class="nx-fig" data-newfig style="display:flex;align-items:center;justify-content:center;min-height:96px;color:var(--mut)">＋ Новый рисунок</div>`;
    $('#nxFigs').querySelectorAll('[data-fig]').forEach((el) => thumb(el.querySelector('canvas'), figs[el.dataset.fig]));
  }
  $('#nxFigs').addEventListener('click', (e) => {
    const ins = e.target.closest('[data-insfig]'), del = e.target.closest('[data-delfig]'), f = e.target.closest('[data-fig]');
    if (ins) { insertBlock(`![](${ins.dataset.insfig})`); return; }
    if (del) { const n = nt(); delete n.figs[del.dataset.delfig]; apply(); saveDoc(); renderFigs(); return; }
    if (e.target.closest('[data-newfig]')) { openFig(null); return; }
    if (f) openFig(f.dataset.fig);
  });

  /* ================================================================== figure editor */
  const fx = { color: null, id: null, f: null, tool: 'pen', undo: [], redo: [], tmp: null, sel: -1, poly: null, insertNew: false, snap: 2.5 };
  const figRoot = $('#nxFig');
  figRoot.innerHTML = `<div class="nxf-box">
    <div class="nxf-hd"><b id="nxfTitle">Рисунок</b><span class="nx-lab" id="nxfHint"></span><span class="sp"></span>
      <button class="sm" id="nxfUndo" data-i="undo" title="Отменить (Ctrl+Z)" aria-label="Отменить"></button><button class="sm" id="nxfRedo" data-i="redo" title="Повторить (Ctrl+Y)" aria-label="Повторить"></button>
      <button id="nxfCancel">Отмена</button><button class="pri" id="nxfSave">Сохранить в конспект</button></div>
    <div class="nxf-tools" id="nxfTools">
      <button data-t="pen" data-i="pen" title="Карандаш – от руки" aria-label="Карандаш"></button><button data-t="line" data-i="line" title="Линия (Shift – ровно по 45°)" aria-label="Линия"></button><button data-t="arrow" data-i="arrow" title="Стрелка" aria-label="Стрелка"></button>
      <button data-t="rect" data-i="rect" title="Прямоугольник (Shift – квадрат)" aria-label="Прямоугольник"></button><button data-t="ellipse" data-i="ellipse" title="Эллипс (Shift – круг)" aria-label="Эллипс"></button><button data-t="poly" data-i="poly" title="Ломаная / многоугольник: щелчки по точкам, двойной щелчок – конец" aria-label="Ломаная"></button>
      <button data-t="axes" data-i="axes" title="Оси координат: от начала координат тяните вправо-вверх" aria-label="Оси"></button><button data-t="text" data-i="text" title="Надпись" aria-label="Надпись"></button>
      <button data-t="move" data-i="move" title="Передвинуть (Delete – удалить выбранное)" aria-label="Передвинуть"></button><button data-t="pan" data-i="hand" title="Переместить всю картинку целиком: тяните в любое место холста" aria-label="Переместить всё"></button><button data-t="erase" data-i="eraser" title="Ластик – удаляет линии целиком" aria-label="Ластик"></button>
    </div>
    <div class="nxf-cv" id="nxfCvBox"><canvas id="nxfCv"></canvas><input class="nxf-txt" id="nxfTxt" placeholder="Текст, Enter"></div>
    <div class="nxf-side">
      <div class="row"><label>Ширина, мм</label><input type="number" id="nxfW" min="10" max="300" step="5"></div>
      <div class="row"><label>Высота, мм</label><input type="number" id="nxfH" min="5" max="300" step="5"></div>
      <div class="row"><label>На листе</label><select id="nxfAlign"><option value="center">по центру</option><option value="left">слева</option></select></div>
      <div class="nx-lab" style="margin:8px 0 4px">Картинка целиком · форма сохраняется</div>
      <div class="row"><label>Масштаб</label><span class="btns" style="flex:1;flex-wrap:wrap"><button class="sm" id="nxfScM10" title="Уменьшить картинку на 10%">−10%</button><button class="sm" id="nxfScM1">−1%</button><button class="sm" id="nxfScP1">+1%</button><button class="sm" id="nxfScP10" title="Увеличить картинку на 10%">+10%</button></span></div>
      <div class="row"><label>Поворот</label><span class="btns" style="flex:1;flex-wrap:wrap"><button class="sm" id="nxfRoM5" title="Повернуть против часовой на 5°">−5°</button><button class="sm" id="nxfRoM1">−1°</button><button class="sm" id="nxfRoP1">+1°</button><button class="sm" id="nxfRoP5">+5°</button><button class="sm" id="nxfRo0" title="Ровно 0° (как было)">0°</button><button class="sm" id="nxfRo90" title="Ровно 90° по часовой">90°</button><button class="sm" id="nxfRo180" title="Ровно 180°">180°</button><button class="sm" id="nxfRo270" title="Ровно 270° по часовой">270°</button></span></div>
      <p class="hint" id="nxfMoveAllHint">«Переместить всё» на панели инструментов – тяните картинку по холсту целиком.</p>
      <div class="row"><label>Привязка</label><select id="nxfSnap"><option value="5">к клеткам 5 мм</option><option value="2.5">2.5 мм</option><option value="1">1 мм</option><option value="0">нет</option></select></div>
      <div><div class="nx-lab" style="margin-bottom:4px">Ручка (цвет)</div><div class="nxf-pens" id="nxfPens"></div></div>
      <div class="row"><label>Размер надписей, мм</label><input type="number" id="nxfTs" min="1.5" max="12" step="0.5" value="3.5"></div>
      <div class="btns"><button class="sm" id="nxfImp">Из файла (SVG, PNG, JPG)…</button><button class="sm dng" id="nxfClear">Очистить</button></div>
      <p class="hint">Рисунок вставляется строкой <code>![подпись](имя)</code> и занимает нужное число строк. Если он шире строки – уменьшится.
      Всё рисуется той же ручкой, что и текст; надписи – тем же почерком.</p>
      <p class="hint" id="nxfInfo"></p>
    </div></div>`;
  const fcv = $('#nxfCv'), fbox = $('#nxfCvBox');
  const col = (it) => (fx.color ? { ...it, color: fx.color } : it);
  const PENS = GP.gcode.PENS;
  function renderPens() {
    $('#nxfPens').innerHTML = `<button class="txt${fx.color ? '' : ' on'}" data-pen="" title="Той же ручкой, что и текст">как текст</button>` + PENS.map(([c, n]) => `<button data-pen="${c}" title="${n}" style="background:${c}"${fx.color === c ? ' class="on"' : ''}></button>`).join('');
  }
  $('#nxfPens').onclick = (e) => {
    const b = e.target.closest('[data-pen]'); if (!b) return;
    fx.color = b.dataset.pen || null; renderPens();
    if (fx.sel >= 0 && fx.f.items[fx.sel]) { pushUndo(); const it = fx.f.items[fx.sel]; if (fx.color) it.color = fx.color; else delete it.color; drawFig(); }
  };
  let fview = null;
  function openFig(id, createWithId) {
    const n = nt(); if (!n) return;
    n.figs = n.figs || {};
    const l = layer(), i = l.info, defW = i ? Math.round(i.PW - n.ml - n.mr) : 100;
    if (id && n.figs[id]) { fx.id = id; fx.f = clone(n.figs[id]); fx.insertNew = false; }
    else { let k = 1; while (n.figs['fig' + k]) k++; fx.id = createWithId && id ? id : 'fig' + k; fx.f = { w: Math.max(30, Math.min(defW, 140)), h: 40, align: 'center', items: [] }; fx.insertNew = !createWithId; }
    fx.undo = []; fx.redo = []; fx.tmp = null; fx.sel = -1; fx.poly = null;
    $('#nxfTitle').textContent = `Рисунок «${fx.id}»`;
    $('#nxfW').value = fx.f.w; $('#nxfH').value = fx.f.h; $('#nxfAlign').value = fx.f.align || 'center';
    $('#nxfSnap').value = String(fx.snap);
    const kn = kindNow(); if (kn.kind === 'grid' && fx.snap === 2.5 && !fx._snapSet) { fx.snap = kn.step; $('#nxfSnap').value = String(fx.snap); }
    renderPens(); figRoot.classList.add('on'); setTool(fx.tool); setTimeout(drawFig, 0);
  }
  function closeFig() { figRoot.classList.remove('on'); $('#nxfTxt').style.display = 'none'; ta.focus(); }
  const pushUndo = () => { fx.undo.push(JSON.stringify(fx.f.items)); if (fx.undo.length > 200) fx.undo.shift(); fx.redo = []; };
  function setTool(t) {
    fx.tool = t; fx.poly = null; fx.tmp = null;
    $('#nxfTools').querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    const H = { pen: 'Рисуйте мышью или пером планшета', line: 'Тяните от начала до конца линии', arrow: 'Тяните от начала к острию', rect: 'Тяните из угла в угол', ellipse: 'Тяните по диагонали', poly: 'Щелчки по точкам · двойной щелчок или Enter – конец · щелчок в первую точку – замкнуть', axes: 'Нажмите в начале координат и тяните вправо-вверх', text: 'Щёлкните, где начинается надпись', move: 'Тяните линию или надпись · Delete – удалить', pan: 'Тяните в любое место – сдвинется вся картинка целиком', erase: 'Проведите по линиям, которые нужно убрать' };
    $('#nxfHint').textContent = H[t] || '';
    fcv.style.cursor = t === 'move' || t === 'pan' ? 'move' : t === 'erase' ? 'cell' : 'crosshair';
    drawFig();
  }
  $('#nxfTools').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) setTool(b.dataset.t); };
  /* картинка целиком: масштаб (равномерно – форма не страдает) и поворот вокруг центра рамки */
  function figScaleAll(f) {
    const cx = fx.f.w / 2, cy = fx.f.h / 2;
    for (const it of fx.f.items) {
      if (it.pts) it.pts = it.pts.map((q) => [+((q[0] - cx) * f + cx).toFixed(2), +((q[1] - cy) * f + cy).toFixed(2)]);
      else { it.x = +((it.x - cx) * f + cx).toFixed(2); it.y = +((it.y - cy) * f + cy).toFixed(2); it.size = +((+it.size || 3.5) * f).toFixed(2); }
    }
    fx.f.w = Math.max(10, Math.min(300, fx.f.w * f)); fx.f.h = Math.max(5, Math.min(300, fx.f.h * f));
    $('#nxfW').value = Math.round(fx.f.w); $('#nxfH').value = Math.round(fx.f.h);
    drawFig();
  }
  function figRotateAll(deg) {
    const a = (deg * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a), cx = fx.f.w / 2, cy = fx.f.h / 2;
    for (const it of fx.f.items) {
      if (it.pts) it.pts = it.pts.map((q) => { const x = q[0] - cx, y = q[1] - cy; return [+(cx + x * cs - y * sn).toFixed(2), +(cy + x * sn + y * cs).toFixed(2)]; });
      else { const x = it.x - cx, y = it.y - cy; it.x = +(cx + x * cs - y * sn).toFixed(2); it.y = +(cy + x * sn + y * cs).toFixed(2); } // надпись остаётся горизонтальной, поворачивается точка привязки
    }
    // рамку подогнать под повёрнутое содержимое
    const pts = [];
    for (const it of fx.f.items) if (it.pts) for (const q of it.pts) pts.push(q); else { const s = +it.size || 3.5; pts.push([it.x, it.y], [it.x + it.text.length * s * 0.6, it.y + s]); }
    const bb = pts.length ? G.bbox([{ pts }]) : null;
    if (bb && bb.w > 0 && bb.h > 0) {
      for (const it of fx.f.items) {
        if (it.pts) it.pts = it.pts.map((q) => [+(q[0] - bb.x0 + 1).toFixed(2), +(q[1] - bb.y0 + 1).toFixed(2)]);
        else { it.x = +(it.x - bb.x0 + 1).toFixed(2); it.y = +(it.y - bb.y0 + 1).toFixed(2); }
      }
      fx.f.w = Math.min(300, Math.ceil(bb.w + 2)); fx.f.h = Math.min(300, Math.ceil(bb.h + 2));
      $('#nxfW').value = Math.round(fx.f.w); $('#nxfH').value = Math.round(fx.f.h);
    }
    drawFig();
  }
  const figScaleBtn = (f) => { if (!fx.f || !fx.f.items.length) return toast('Картинка пустая – нечего масштабировать', true); pushUndo(); figScaleAll(f); };
  $('#nxfScM10').onclick = () => figScaleBtn(0.9); $('#nxfScM1').onclick = () => figScaleBtn(0.99);
  $('#nxfScP1').onclick = () => figScaleBtn(1.01); $('#nxfScP10').onclick = () => figScaleBtn(1.1);
  const figRotBtn = (d) => { if (!fx.f || !fx.f.items.length) return toast('Картинка пустая – нечего поворачивать', true); pushUndo(); figRotateAll(d); };
  $('#nxfRoM5').onclick = () => figRotBtn(-5); $('#nxfRoM1').onclick = () => figRotBtn(-1);
  $('#nxfRoP1').onclick = () => figRotBtn(1); $('#nxfRoP5').onclick = () => figRotBtn(5);
  $('#nxfRo0').onclick = () => figRotBtn(0); $('#nxfRo90').onclick = () => figRotBtn(90);
  $('#nxfRo180').onclick = () => figRotBtn(180); $('#nxfRo270').onclick = () => figRotBtn(270);
  function drawFig() {
    if (!figRoot.classList.contains('on')) return;
    const f = fx.f, W = fbox.clientWidth, H = fbox.clientHeight, dpr = devicePixelRatio || 1;
    fcv.width = W * dpr; fcv.height = H * dpr;
    const k = Math.min((W - 60) / f.w, (H - 60) / f.h), ox = (W - f.w * k) / 2, oy = (H - f.h * k) / 2;
    fview = { k, ox, oy };
    const c = fcv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const X = (x) => ox + x * k, Y = (y) => oy + (f.h - y) * k;
    c.fillStyle = '#fdfcf6'; c.fillRect(ox - 20, oy - 20, f.w * k + 40, f.h * k + 40);
    c.lineWidth = 1; c.strokeStyle = 'rgba(88,132,196,.18)'; c.beginPath();
    for (let x = -4 * 5; x <= f.w + 20; x += 5) { c.moveTo(X(x), oy - 20); c.lineTo(X(x), oy + f.h * k + 20); }
    for (let y = -4 * 5; y <= f.h + 20; y += 5) { c.moveTo(ox - 20, Y(y)); c.lineTo(ox + f.w * k + 20, Y(y)); }
    c.stroke();
    c.setLineDash([6, 4]); c.strokeStyle = 'rgba(217,138,0,.7)'; c.strokeRect(X(0), Y(f.h), f.w * k, f.h * k); c.setLineDash([]);
    c.lineCap = c.lineJoin = 'round';
    const drawIt = (it, col, w) => {
      if (it.pts) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); it.pts.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); if (it.closed) c.closePath(); c.stroke(); }
      else if (it.text) { c.fillStyle = col; c.font = `${(+it.size || 3.5) * k * 1.35}px "Segoe Script","Comic Sans MS",cursive`; c.textBaseline = 'alphabetic'; c.fillText(it.text, X(it.x), Y(it.y)); }
    };
    const icol = (it) => it.color || '#1f2a68';
    f.items.forEach((it, i) => { if (i === fx.sel) drawIt(it, 'rgba(255,122,26,.55)', Math.max(5, 1.4 * k)); drawIt(it, icol(it), Math.max(1.4, 0.45 * k)); });
    if (fx.tmp) (Array.isArray(fx.tmp) ? fx.tmp : [fx.tmp]).forEach((it) => drawIt(it, fx.color || '#3b82f6', Math.max(1.4, 0.45 * k)));
    if (fx.poly && fx.poly.length) { drawIt({ pts: fx.poly.concat(fx.hover ? [fx.hover] : []) }, '#3b82f6', Math.max(1.4, 0.45 * k)); c.fillStyle = '#3b82f6'; for (const q of fx.poly) { c.beginPath(); c.arc(X(q[0]), Y(q[1]), 3, 0, 7); c.fill(); } }
    $('#nxfInfo').textContent = `Элементов: ${f.items.length}. Разные цвета – разные ручки: плоттер остановится и попросит поставить нужную.`;
  }
  new ResizeObserver(() => drawFig()).observe(fbox);
  const fpt = (e, raw) => { const r = fcv.getBoundingClientRect(), { k, ox, oy } = fview; let x = (e.clientX - r.left - ox) / k, y = fx.f.h - (e.clientY - r.top - oy) / k; const sn = +fx.snap; if (!raw && sn > 0) { x = Math.round(x / sn) * sn; y = Math.round(y / sn) * sn; } x = Math.max(0, Math.min(fx.f.w, x)); y = Math.max(0, Math.min(fx.f.h, y)); return [+x.toFixed(2), +y.toFixed(2)]; };
  const ellipse = (a, b, sq) => { let rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2; if (sq) rx = ry = Math.max(rx, ry); const cx = a[0] + Math.sign(b[0] - a[0]) * rx, cy = a[1] + Math.sign(b[1] - a[1]) * ry, n = Math.max(24, Math.min(96, Math.round((rx + ry) * 1.5))), pts = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; pts.push([+(cx + rx * Math.cos(t)).toFixed(2), +(cy + ry * Math.sin(t)).toFixed(2)]); } return { pts, closed: true }; };
  const constrain = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), L = Math.hypot(dx, dy); return [+(a[0] + L * Math.cos(ang)).toFixed(2), +(a[1] + L * Math.sin(ang)).toFixed(2)]; };
  const arrowHead = (a, b, L = 2.6) => { const ang = Math.atan2(b[1] - a[1], b[0] - a[0]); return { pts: [[b[0] - L * Math.cos(ang - 0.42), b[1] - L * Math.sin(ang - 0.42)], b, [b[0] - L * Math.cos(ang + 0.42), b[1] - L * Math.sin(ang + 0.42)]] }; };
  function shapeFor(t, a, b, shift) {
    if (t === 'line') return { pts: [a, shift ? constrain(a, b) : b] };
    if (t === 'arrow') { const e = shift ? constrain(a, b) : b; return [{ pts: [a, e] }, arrowHead(a, e)]; }
    if (t === 'rect') { let w = b[0] - a[0], h = b[1] - a[1]; if (shift) { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; } return { pts: [a, [a[0] + w, a[1]], [a[0] + w, a[1] + h], [a[0], a[1] + h]], closed: true }; }
    if (t === 'ellipse') return ellipse(a, b, shift);
    if (t === 'axes') {
      const ts = +$('#nxfTs').value || 3.5; a = [Math.max(a[0], ts * 1.3), Math.max(a[1], ts * 1.5)];
      const ex = Math.max(b[0], a[0] + 5), ey = Math.max(b[1], a[1] + 5), m = 4;
      return [{ pts: [[Math.max(0, a[0] - m), a[1]], [ex, a[1]]] }, arrowHead([a[0], a[1]], [ex, a[1]]), { pts: [[a[0], Math.max(0, a[1] - m)], [a[0], ey]] }, arrowHead([a[0], a[1]], [a[0], ey]),
        { text: 'x', x: ex - ts * 0.6, y: a[1] - ts * 1.25, size: ts }, { text: 'y', x: a[0] - ts * 1.0, y: ey - ts * 0.9, size: ts }, { text: '0', x: a[0] - ts * 0.9, y: a[1] - ts * 1.25, size: ts }];
    }
    return null;
  }
  const distSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  const itemDist = (it, p) => {
    if (it.text) { const w = it.text.length * (+it.size || 3.5) * 0.6, h = +it.size || 3.5; const dx = p[0] < it.x ? it.x - p[0] : p[0] > it.x + w ? p[0] - it.x - w : 0, dy = p[1] < it.y ? it.y - p[1] : p[1] > it.y + h ? p[1] - it.y - h : 0; return Math.hypot(dx, dy); }
    let d = 1e9; const P = it.pts; for (let i = 1; i < P.length; i++) d = Math.min(d, distSeg(p, P[i - 1], P[i])); if (it.closed && P.length > 2) d = Math.min(d, distSeg(p, P[P.length - 1], P[0])); if (P.length === 1) d = Math.hypot(p[0] - P[0][0], p[1] - P[0][1]); return d;
  };
  let drag = null;
  fcv.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    fcv.setPointerCapture(e.pointerId);
    const t = fx.tool, p = fpt(e, t === 'pen' || t === 'erase' || t === 'move' || t === 'pan');
    if (t === 'pen') { drag = { t }; fx.tmp = { pts: [p] }; }
    else if (t === 'poly') {
      if (!fx.poly) fx.poly = [p];
      else { const f0 = fx.poly[0]; if (fx.poly.length > 2 && Math.hypot(p[0] - f0[0], p[1] - f0[1]) < Math.max(1.5, +fx.snap)) { pushUndo(); fx.f.items.push(col({ pts: fx.poly, closed: true })); fx.poly = null; } else fx.poly.push(p); }
    } else if (t === 'text') { placeTextInput(e, fpt(e)); return; }
    else if (t === 'erase') { drag = { t, done: false }; eraseAt(p); }
    else if (t === 'move') { let bi = -1, bd = 2.5; fx.f.items.forEach((it, i) => { const d = itemDist(it, p); if (d < bd) { bd = d; bi = i; } }); fx.sel = bi; if (bi >= 0) { pushUndo(); drag = { t, last: p }; } }
    else if (t === 'pan') { if (!fx.f.items.length) return; fx.sel = -1; pushUndo(); drag = { t, last: p }; }
    else drag = { t, a: p };
    drawFig();
  });
  fcv.addEventListener('pointermove', (e) => {
    const t = fx.tool;
    if (t === 'poly' && fx.poly) { fx.hover = fpt(e); drawFig(); return; }
    if (!drag) return;
    const p = fpt(e, t === 'pen' || t === 'erase' || t === 'move');
    if (t === 'pen') { const P = fx.tmp.pts, q = P[P.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.25) P.push(p); }
    else if (t === 'erase') eraseAt(p);
    else if (t === 'move') { const d = [p[0] - drag.last[0], p[1] - drag.last[1]], sn = +fx.snap; drag.last = p; const it = fx.f.items[fx.sel]; if (it.pts) it.pts = it.pts.map((q) => [+(q[0] + d[0]).toFixed(2), +(q[1] + d[1]).toFixed(2)]); else { it.x += d[0]; it.y += d[1]; } }
    else if (t === 'pan') { const d = [p[0] - drag.last[0], p[1] - drag.last[1]]; drag.last = p; for (const it of fx.f.items) { if (it.pts) it.pts = it.pts.map((q) => [+(q[0] + d[0]).toFixed(2), +(q[1] + d[1]).toFixed(2)]); else { it.x = +(it.x + d[0]).toFixed(2); it.y = +(it.y + d[1]).toFixed(2); } } }
    else fx.tmp = shapeFor(t, drag.a, p, e.shiftKey);
    drawFig();
  });
  fcv.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const t = drag.t;
    if (t === 'pen' && fx.tmp && fx.tmp.pts.length) { pushUndo(); const P = fx.tmp.pts.length > 2 ? G.simplifyPts(fx.tmp.pts, 0.12) : fx.tmp.pts; fx.f.items.push(col({ pts: P.map((q) => [+q[0].toFixed(2), +q[1].toFixed(2)]) })); }
    else if (t === 'move' && fx.sel >= 0 && fx.f.items[fx.sel] && +fx.snap > 0) { /* keep free move */ }
    else if (fx.tmp && t !== 'erase' && t !== 'move') {
      const list = (Array.isArray(fx.tmp) ? fx.tmp : [fx.tmp]).filter((it) => it.text || (it.pts && (it.pts.length > 2 || Math.hypot(it.pts[1][0] - it.pts[0][0], it.pts[1][1] - it.pts[0][1]) > 0.5)));
      if (list.length) { pushUndo(); fx.f.items.push(...list.map(col)); }
    }
    fx.tmp = null; drag = null; drawFig();
  });
  fcv.addEventListener('dblclick', () => { if (fx.tool === 'poly' && fx.poly) finishPoly(); });
  function finishPoly() { if (fx.poly && fx.poly.length > 1) { const P = fx.poly.filter((q, i, a) => !i || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]); if (P.length > 1) { pushUndo(); fx.f.items.push(col({ pts: P })); } } fx.poly = null; fx.hover = null; drawFig(); }
  function eraseAt(p) { const r = Math.max(1.2, 6 / fview.k); const before = fx.f.items.length; const keep = fx.f.items.filter((it) => itemDist(it, p) > r); if (keep.length !== before) { if (!drag.done) { pushUndo(); drag.done = true; } fx.f.items = keep; } }
  function placeTextInput(e, p) {
    const inp = $('#nxfTxt'), r = fbox.getBoundingClientRect();
    inp.style.display = 'block'; inp.style.left = e.clientX - r.left + 'px'; inp.style.top = e.clientY - r.top - 30 + 'px'; inp.value = ''; inp.focus();
    inp.onkeydown = (ev) => {
      if (ev.key === 'Enter') { const v = inp.value.trim(); if (v) { pushUndo(); fx.f.items.push(col({ text: v, x: p[0], y: p[1], size: +$('#nxfTs').value || 3.5 })); } inp.style.display = 'none'; drawFig(); }
      if (ev.key === 'Escape') { inp.style.display = 'none'; }
      ev.stopPropagation();
    };
    inp.onblur = () => { setTimeout(() => { inp.style.display = 'none'; }, 100); };
  }
  document.addEventListener('keydown', (e) => {
    if (!figRoot.classList.contains('on') || e.target === $('#nxfTxt') || /INPUT|SELECT/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && (k === 'z' || k === 'я')) { e.preventDefault(); figUndo(); }
    else if (ctrl && (k === 'y' || k === 'н')) { e.preventDefault(); figRedo(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && fx.sel >= 0) { pushUndo(); fx.f.items.splice(fx.sel, 1); fx.sel = -1; drawFig(); }
    else if (e.key === 'Enter' && fx.poly) finishPoly();
    else if (e.key === 'Escape') { if (fx.poly) { fx.poly = null; drawFig(); } else closeFig(); }
  });
  function figUndo() { if (!fx.undo.length) return; fx.redo.push(JSON.stringify(fx.f.items)); fx.f.items = JSON.parse(fx.undo.pop()); fx.sel = -1; drawFig(); }
  function figRedo() { if (!fx.redo.length) return; fx.undo.push(JSON.stringify(fx.f.items)); fx.f.items = JSON.parse(fx.redo.pop()); drawFig(); }
  $('#nxfUndo').onclick = figUndo; $('#nxfRedo').onclick = figRedo;
  $('#nxfW').onchange = () => { fx.f.w = Math.max(10, Math.min(300, +$('#nxfW').value || fx.f.w)); drawFig(); };
  $('#nxfH').onchange = () => { fx.f.h = Math.max(5, Math.min(300, +$('#nxfH').value || fx.f.h)); drawFig(); };
  $('#nxfAlign').onchange = () => { fx.f.align = $('#nxfAlign').value; };
  $('#nxfSnap').onchange = () => { fx.snap = +$('#nxfSnap').value; fx._snapSet = true; };
  $('#nxfClear').onclick = () => { if (!fx.f.items.length) return; pushUndo(); fx.f.items = []; drawFig(); };
  $('#nxfCancel').onclick = closeFig;
  $('#nxfSave').onclick = () => {
    const n = nt(); if (!n) return;
    if (fx.poly) finishPoly();
    n.figs = n.figs || {}; n.figs[fx.id] = clone(fx.f);
    const tc = String(n.textColor || '#000000').toLowerCase();
    if (fx.f.items.some((it) => it.color && it.color.toLowerCase() !== tc) && S.cfg.gen.colorChange === 'none') {
      S.cfg.gen.colorChange = 'pause'; A.saveCfg(); A.syncInputs && A.syncInputs(document.getElementById('paneGcode'));
      toast('В рисунке несколько цветов – включена пауза для смены ручки (G-код → «Смена цвета»).');
    }
    const has = new RegExp('!\\[[^\\]]*\\]\\(\\s*' + fx.id.replace(/[.\-]/g, '\\$&') + '\\s*\\)').test(ta.value);
    closeFig();
    if (!has) insertBlock(`![](${fx.id})`, 2, 2); else { apply(); }
    saveDoc(); renderFigs();
  };
  // pictures from files → contours that the pen can draw
  function fitItems(paths, f) {
    const bb = G.bbox(paths); if (!isFinite(bb.w) || bb.w <= 0 && bb.h <= 0) return [];
    const k = Math.min((f.w * 0.96) / (bb.w || 1), (f.h * 0.96) / (bb.h || 1)), ox = (f.w - bb.w * k) / 2 - bb.x0 * k, oy = (f.h - bb.h * k) / 2 - bb.y0 * k;
    return paths.filter((p) => p.pts.length > 1).map((p) => ({ pts: G.simplifyPts(p.pts, 0.08 / Math.max(0.05, k)).map((q) => [+(q[0] * k + ox).toFixed(2), +(q[1] * k + oy).toFixed(2)]), closed: !!p.closed }));
  }
  async function readFigFile(file, f) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'svg') { const r = GP.importSVG(await file.text()); return fitItems(r.paths, f); }
    const img = await GP.image.decode(file, 900);
    const m = GP.image.toDark(img);
    const asp = img.height / img.width; if (asp > 0) f.h = Math.round(Math.min(160, Math.max(15, f.w * asp)));
    const paths = GP.image.trace(m, { widthMm: f.w, threshold: 0.5, simplify: 0.08, minLen: 1.2 });
    return fitItems(paths, f);
  }
  function pickFile(cb) { const i = document.createElement('input'); i.type = 'file'; i.accept = '.svg,.png,.jpg,.jpeg,.webp,.bmp,.gif'; i.onchange = () => i.files[0] && cb(i.files[0]); i.click(); }
  $('#nxfImp').onclick = () => pickFile(async (file) => { try { const items = await readFigFile(file, fx.f); if (!items.length) return toast('В файле не нашлось линий', true); pushUndo(); fx.f.items.push(...items.map(col)); $('#nxfH').value = fx.f.h; drawFig(); toast(`Добавлено линий: ${items.length}`); } catch (e) { toast('Не удалось прочитать: ' + e.message, true); } });
  function importToFig() { openFig(null); setTimeout(() => $('#nxfImp').click(), 50); }

  // any job with several colours: remind to turn on the pause for changing the pen
  GP.warnHooks = (GP.warnHooks || []).concat([(w) => {
    if (S.cfg.gen.colorChange !== 'none') return;
    const cols = new Set();
    for (const l of S.layers) if (l.visible !== false) for (const p of l.paths || []) if (p.layer !== 'rule') cols.add(String(p.color || '#000000').toLowerCase());
    if (cols.size > 1) w.push(`В задании ${cols.size} цвета (${[...cols].map((c) => GP.gcode.colorName(c)).join(', ')}) – чтобы менять ручку, включите G-код → «Смена цвета: Пауза M0»`);
  }]);

  /* ================================================================== entry points */
  // the "Конспект" tab gets a big button; the textarea there opens the editor on double click
  const nb = document.createElement('div'); nb.className = 'btns';
  nb.innerHTML = '<button class="pri" id="nOpenEd" data-i="pen" title="Большой редактор: текст и живой лист рядом, формулы, рисунки, список конспектов">Открыть редактор конспекта</button>';
  const body = $('#nBody'); if (body) body.insertBefore(nb, body.firstChild);
  $('#nOpenEd').onclick = open;
  const empty = $('#nEmpty .btns'); if (empty) { const b = document.createElement('button'); b.dataset.i = 'book'; b.textContent = 'Редактор и список конспектов'; b.onclick = open; empty.appendChild(b); }
  const smallTa = $('#nText'); if (smallTa) smallTa.addEventListener('dblclick', (e) => { if (e.ctrlKey) open(); });

  /* ================================================================== обрезка встроенной SVG-картинки (рамкой как в фоторедакторе) */
  const cropCss = document.createElement('style');
  cropCss.textContent = `
#nxCrop{position:fixed;z-index:44;left:50%;top:50%;transform:translate(-50%,-50%);background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow);display:none;flex-direction:column;width:min(760px,94vw)}
#nxCrop.on{display:flex}
#nxCrop .hd{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--line)}
#nxCrop .hd .sp{flex:1}
#nxCrop .cv{background:#3a3f4a;padding:10px;display:flex;justify-content:center}
#nxCrop canvas{border-radius:4px;cursor:crosshair;touch-action:none;max-width:100%}
#nxCrop .ft{display:flex;align-items:center;gap:6px;padding:8px 12px;border-top:1px solid var(--line);flex-wrap:wrap}
#nxCrop .ft .sp{flex:1}
#nxCrop input[type=number]{width:58px}
#nxCrop select,#nxCrop input[type=number]{background:var(--field);border:1px solid var(--line);color:var(--txt);border-radius:var(--r);height:26px;padding:0 6px}
#nxCrop label{font-size:12px;color:var(--lab)}
.nx-page{position:relative}
.nx-fixbar{position:absolute;top:8px;left:50%;transform:translateX(-50%);display:flex;gap:6px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:5px 8px;box-shadow:var(--shadow);z-index:3;max-width:96%;flex-wrap:wrap}
.nx-fixbar button{height:26px;padding:0 10px;border-radius:var(--r);border:1px solid var(--line);background:transparent;color:var(--txt)}
.nx-fixbar button.on{background:var(--acc);color:var(--on-acc);border-color:transparent}
.nx-fixbar .hint{font-size:11.5px;color:var(--mut);max-width:300px}
#nxPicBar{position:absolute;display:none;gap:4px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:5px 8px;box-shadow:var(--shadow);z-index:4;flex-wrap:wrap;max-width:96%}
#nxPicBar button{height:24px;padding:0 8px;border-radius:var(--r);border:1px solid var(--line);background:transparent;color:var(--txt);font-size:12px;white-space:nowrap;cursor:pointer}
#nxPicBar button:hover{border-color:var(--acc)}
#nxPicBar .sep{width:1px;height:16px;background:var(--line);flex:none}
#nxPicBar b{font-size:12px;color:var(--lab);min-width:36px;text-align:center;font-weight:600}
#nxPicBar[data-kind="svg"] [data-g="fig"],#nxPicBar[data-kind="fig"] [data-g="svg"]{display:none}
#nxGrowBtn{position:absolute;display:none;z-index:5;height:24px;padding:0 8px;border-radius:var(--r);border:1px solid var(--acc);background:var(--panel);color:var(--txt);font-size:12px;white-space:nowrap;cursor:pointer;box-shadow:var(--shadow)}
#nxGrowBtn:hover{background:var(--acc);color:#fff}
#nxFix.on{background:var(--acc-t);color:var(--acc)}`;
  document.head.appendChild(cropCss);
  const cropBox = document.createElement('div');
  cropBox.id = 'nxCrop';
  cropBox.innerHTML = `
    <div class="hd"><b>Картинка SVG</b><span class="hint" id="nxCropInfo"></span><span class="sp"></span><button class="sm ghost" id="nxCropNo">Отмена</button></div>
    <div class="cv"><canvas id="nxCropCv" width="700" height="400"></canvas></div>
    <div class="ft">
      <label>Масштаб</label><input id="nxCropScale" type="number" min="5" max="400" step="5" title="Процент ширины поля: 100% – вписано в поле листа"><small>%</small>
      <label>Поворот</label><input id="nxCropRot" type="number" step="5" title="Градусы по часовой"><small>°</small>
      <label>Строки</label><input id="nxCropLineSp" type="number" min="0.5" max="3" step="0.1" title="Межстрочный интервал многострочных надписей внутри картинки: 1 – как в файле"><small>×</small>
      <label>Заглавные</label><input id="nxCropCap" type="number" min="0.5" max="15" step="0.1" title="Высота заглавных букв надписей внутри картинки, мм; пусто – как в конспекте"><small>мм</small>
      <label>Положение</label><select id="nxCropAlign"><option value="center">по центру</option><option value="left">слева</option><option value="right">справа</option></select>
      <span class="sp" style="flex-basis:100%"></span>
      <label>Обрезка:</label>
      <label>Пропорция</label><select id="nxCropAsp"><option value="free">Свободно</option><option value="sq">Квадрат</option><option value="orig">Как у рисунка</option></select>
      <label>Ширина</label><input id="nxCropW" type="number" min="3" step="1">
      <label>Высота</label><input id="nxCropH" type="number" min="3" step="1"><small>мм</small>
      <span class="sp"></span>
      <button class="sm ghost" id="nxCropNone">Убрать обрезку</button>
      <button class="pri sm" id="nxCropOk">Применить</button>
    </div>`;
  document.body.appendChild(cropBox);
  const crCv = cropBox.querySelector('#nxCropCv'), crCtx = crCv.getContext('2d');
  const cr = { paths: [], bb: null, r: null, k: 1, ox: 0, oy: 0, asp: 'free', a: 0, b: 0, had: false, drag: null };
  const P2 = (p) => [cr.ox + p[0] * cr.k, cr.oy + (cr.bb.y1 - p[1]) * cr.k]; // мм (y вверх) → px на канвасе
  const px2mm = (x, y) => [(x - cr.ox) / cr.k, cr.bb.y1 - (y - cr.oy) / cr.k];
  function svgBlockAt(pos) {
    const re = /<svg[\s>][\s\S]*?<\/svg>/gi; let m, best = null;
    while ((m = re.exec(ta.value))) { const blk = { a: m.index, b: m.index + m[0].length, text: m[0] }; if (pos >= blk.a && pos <= blk.b) return blk; if (blk.b <= pos) best = blk; }
    return best;
  }
  const parseCrop = (t) => { const m = /<svg[^>]*?\bcrop\s*=\s*["']([^"']+)["']?/i.exec(t); if (!m) return null; const v = m[1].split(/[,\s]+/).filter(Boolean).map(Number); return v.length === 4 && v.every(isFinite) ? v : null; };
  const parseSvgNum = (t, name) => { const m = new RegExp('<svg[^>]*?\\b' + name + '\\s*=\\s*["\']?(-?[\\d.]+)', 'i').exec(t); return m ? parseFloat(m[1]) : null; };
  const parseSvgAlign = (t) => { const m = /<svg[^>]*?\bsvgAlign\s*=\s*["']?(left|right|center)/i.exec(t); return m ? m[1].toLowerCase() : 'center'; };
  // запись/замена/удаление атрибута в открывающем теге <svg …>
  function svgSetAttr(t, name, val) {
    const m = /<svg\b[^>]*>/.exec(t); if (!m) return t;
    const tag = m[0].replace(new RegExp('\\s*\\b' + name + '\\s*=\\s*["\'][^"\']*["\']?', 'i'), '');
    const nt = val === null || val === undefined ? tag : tag.replace(/<svg\b/i, `<svg ${name}="${val}"`);
    return t.slice(0, m.index) + nt + t.slice(m.index + m[0].length);
  }
  function openCrop() {
    const blk = svgBlockAt(ta.selectionStart ?? 0);
    if (!blk) return toast('Над курсором нет <svg>…</svg> – встаньте в рисунок, который нужно обрезать', true);
    const n = nt(); if (!n) return;
    let rot = 0; { const m = /<svg[^>]*?\brotate\s*=\s*["']?(-?\d+)/i.exec(blk.text); if (m) rot = parseInt(m[1], 10); }
    const lineSp = (() => { const m = /<svg[^>]*?\bsvgLineSp\s*=\s*["']?([\d.]+)/i.exec(blk.text); return m ? Math.max(0.5, Math.min(3, parseFloat(m[1]) || 1)) : 1; })();
    let domFS = 0; for (const mm of blk.text.matchAll(/font-size\s*[=:]\s*["']?([\d.]+)/gi)) domFS = Math.max(domFS, parseFloat(mm[1]) || 0);
    const svgGlyph = (ch) => { const g = GP.fonts.glyph(GP.fonts.get(n.font), ch, n.mode || 'skeleton') || GP.fonts.glyph(null, ch); return g ? { w: g.adv * 8, strokes: g.strokes.map((s) => ({ pts: s.pts.map((p) => [p[0] * 8, p[1] * 8]), closed: s.closed })) } : null; };
    let r;
    const capH = Math.max(0.5, Math.min(15, parseSvgNum(blk.text, 'svgCap') || 0)) || (+n.size || 3.6); // svgCap: своя высота заглавных для этой картинки
    const lsC = +n.letterSp || 0, lsL = n.latinSep ? +n.latinSp || 0 : lsC; // интервалы – как в тексте конспекта
    try { r = GP.importSVG(blk.text, { glyph: svgGlyph, normTextH: capH, normFS: domFS, rotate: rot, lineSp, keepGeom: true, spCyr: lsC, spLat: lsL, spNoteCap: +n.size || 3.6 }); } catch (e) { return toast('SVG не читается: ' + (e && e.message || e), true); }
    const gpts = GP.growPtsOf(blk.text); // растянутые вручную фигуры – чтобы предпросмотр совпадал с листом
    if (gpts.length) GP.growTextAt(r.paths, gpts);
    const ps = (r.paths || []).filter((p) => p.pts && p.pts.length > 1);
    const bb = GP.geom.bbox(ps);
    if (!bb || !(bb.w > 0) || !(bb.h > 0)) return toast('Рисунок пустой', true);
    cr.paths = ps; cr.bb = bb; cr.a = blk.a; cr.b = blk.b;
    const had = parseCrop(blk.text);
    cr.had = !!had;
    cr.r = had ? { x0: Math.min(had[0], had[2]), y0: Math.min(had[1], had[3]), x1: Math.max(had[0], had[2]), y1: Math.max(had[1], had[3]) } : { x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1 };
    cropBox.querySelector('#nxCropAsp').value = 'free';
    cr.asp = 'free';
    cropBox.querySelector('#nxCropScale').value = Math.round((parseSvgNum(blk.text, 'svgScale') || 1) * 100);
    cropBox.querySelector('#nxCropRot').value = parseSvgNum(blk.text, 'rotate') || 0;
    cropBox.querySelector('#nxCropLineSp').value = lineSp;
    cropBox.querySelector('#nxCropCap').value = parseSvgNum(blk.text, 'svgCap') || '';
    cropBox.querySelector('#nxCropAlign').value = parseSvgAlign(blk.text);
    cropBox.querySelector('#nxCropInfo').textContent = `рисунок ${bb.w.toFixed(0)}×${bb.h.toFixed(0)} мм` + (had ? ' · обрезка уже задана' : '');
    cropBox.classList.add('on'); crDraw();
  }
  function crSyncInputs() { cropBox.querySelector('#nxCropW').value = Math.round(cr.r.x1 - cr.r.x0); cropBox.querySelector('#nxCropH').value = Math.round(cr.r.y1 - cr.r.y0); }
  function crDraw() {
    const W = crCv.width, H = crCv.height;
    crCtx.clearRect(0, 0, W, H);
    crCtx.fillStyle = '#fdfcf6'; crCtx.fillRect(0, 0, W, H);
    cr.k = Math.min((W - 20) / cr.bb.w, (H - 20) / cr.bb.h);
    cr.ox = (W - cr.bb.w * cr.k) / 2; cr.oy = (H - cr.bb.h * cr.k) / 2;
    crCtx.lineCap = crCtx.lineJoin = 'round';
    for (const p of cr.paths) { crCtx.strokeStyle = /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#20263f'; crCtx.lineWidth = 1.1; crCtx.beginPath(); p.pts.forEach((q, j) => { const s = P2(q); j ? crCtx.lineTo(s[0], s[1]) : crCtx.moveTo(s[0], s[1]); }); if (p.closed) { const s = P2(p.pts[0]); crCtx.lineTo(s[0], s[1]); } crCtx.stroke(); }
    const A = P2([cr.r.x0, cr.r.y1]), B = P2([cr.r.x1, cr.r.y0]);
    // затемнение снаружи
    crCtx.fillStyle = 'rgba(20,24,38,.45)';
    crCtx.fillRect(0, 0, W, A[1]); crCtx.fillRect(0, B[1], W, H - B[1]); crCtx.fillRect(0, A[1], A[0], B[1] - A[1]); crCtx.fillRect(B[0], A[1], W - B[0], B[1] - A[1]);
    // рамка и сетка третей
    crCtx.strokeStyle = '#fff'; crCtx.lineWidth = 2; crCtx.strokeRect(A[0], A[1], B[0] - A[0], B[1] - A[1]);
    crCtx.strokeStyle = 'rgba(255,255,255,.55)'; crCtx.lineWidth = 1;
    for (let i = 1; i < 3; i++) { const x = A[0] + ((B[0] - A[0]) * i) / 3, y = A[1] + ((B[1] - A[1]) * i) / 3; crCtx.beginPath(); crCtx.moveTo(x, A[1]); crCtx.lineTo(x, B[1]); crCtx.moveTo(A[0], y); crCtx.lineTo(B[0], y); crCtx.stroke(); }
    // уголки
    crCtx.fillStyle = '#fff';
    for (const q of [[A[0], A[1]], [B[0], A[1]], [A[0], B[1]], [B[0], B[1]]]) { crCtx.beginPath(); crCtx.arc(q[0], q[1], 7, 0, 7); crCtx.fill(); }
    crSyncInputs();
  }
  const crClamp = () => { const r = cr.r, bb = cr.bb; r.x0 = Math.max(bb.x0 - 5, Math.min(r.x0, r.x1 - 3)); r.y0 = Math.max(bb.y0 - 5, Math.min(r.y0, r.y1 - 3)); r.x1 = Math.min(bb.x1 + 5, Math.max(r.x1, r.x0 + 3)); r.y1 = Math.min(bb.y1 + 5, Math.max(r.y1, r.y0 + 3)); };
  crCv.addEventListener('pointerdown', (e) => {
    if (!cr.r) return;
    const rect = crCv.getBoundingClientRect(), mx = (e.clientX - rect.left) * (crCv.width / rect.width), my = (e.clientY - rect.top) * (crCv.height / rect.height);
    const A = P2([cr.r.x0, cr.r.y1]), B = P2([cr.r.x1, cr.r.y0]);
    let zone = 'in';
    for (const q of [[A[0], A[1], 'nw'], [B[0], A[1], 'ne'], [A[0], B[1], 'sw'], [B[0], B[1], 'se']]) if (Math.hypot(mx - q[0], my - q[1]) < 14) zone = q[2];
    cr.drag = { zone, mx, my, r: { ...cr.r } };
    crCv.setPointerCapture(e.pointerId);
  });
  crCv.addEventListener('pointermove', (e) => {
    if (!cr.drag) return;
    const rect = crCv.getBoundingClientRect(), mx = (e.clientX - rect.left) * (crCv.width / rect.width), my = (e.clientY - rect.top) * (crCv.height / rect.height);
    const dmm = [(mx - cr.drag.mx) / cr.k, -(my - cr.drag.my) / cr.k], r0 = cr.drag.r, r = cr.r;
    const keepAsp = cr.asp === 'sq' ? 1 : cr.asp === 'orig' ? cr.bb.h / cr.bb.w : 0;
    const fixAsp = (fixX) => { if (!keepAsp) return; if (fixX) { const h = (r.x1 - r.x0) * keepAsp; r.y1 = r.y0 + h; } else { const w = (r.y1 - r.y0) / keepAsp; r.x1 = r.x0 + w; } };
    if (cr.drag.zone === 'in') { const dx = dmm[0], dy = dmm[1]; r.x0 = r0.x0 + dx; r.x1 = r0.x1 + dx; r.y0 = r0.y0 + dy; r.y1 = r0.y1 + dy; }
    else {
      if (cr.drag.zone.includes('w')) r.x0 = r0.x0 + dmm[0];
      if (cr.drag.zone.includes('e')) r.x1 = r0.x1 + dmm[0];
      if (cr.drag.zone.includes('s')) r.y0 = r0.y0 + dmm[1];
      if (cr.drag.zone.includes('n')) r.y1 = r0.y1 + dmm[1];
      fixAsp(cr.drag.zone.includes('w') || cr.drag.zone.includes('e'));
    }
    crClamp(); crDraw();
  });
  crCv.addEventListener('pointerup', () => { cr.drag = null; });
  cropBox.querySelector('#nxCropAsp').onchange = (e) => {
    cr.asp = e.target.value;
    if (cr.asp === 'sq') { const cx = (cr.r.x0 + cr.r.x1) / 2, cy = (cr.r.y0 + cr.r.y1) / 2, h = Math.max(cr.r.x1 - cr.r.x0, cr.r.y1 - cr.r.y0); cr.r = { x0: cx - h / 2, y0: cy - h / 2, x1: cx + h / 2, y1: cy + h / 2 }; }
    else if (cr.asp === 'orig') { const cx = (cr.r.x0 + cr.r.x1) / 2, cy = (cr.r.y0 + cr.r.y1) / 2, asp = cr.bb.h / cr.bb.w, w = Math.max(cr.r.x1 - cr.r.x0, (cr.r.y1 - cr.r.y0) / asp); cr.r = { x0: cx - w / 2, y0: cy - (w * asp) / 2, x1: cx + w / 2, y1: cy + (w * asp) / 2 }; }
    crClamp(); crDraw();
  };
  const crResizeInput = (isW) => { const v = +((isW ? cropBox.querySelector('#nxCropW') : cropBox.querySelector('#nxCropH')).value); if (!(v >= 3)) return; const cx = (cr.r.x0 + cr.r.x1) / 2, cy = (cr.r.y0 + cr.r.y1) / 2; if (isW) cr.r = { x0: cx - v / 2, x1: cx + v / 2, y0: cy - (cr.r.y1 - cr.r.y0) / 2, y1: cy + (cr.r.y1 - cr.r.y0) / 2 }; else cr.r = { x0: cx - (cr.r.x1 - cr.r.x0) / 2, x1: cx + (cr.r.x1 - cr.r.x0) / 2, y0: cy - v / 2, y1: cy + v / 2 }; crClamp(); crDraw(); };
  cropBox.querySelector('#nxCropW').onchange = () => crResizeInput(true);
  cropBox.querySelector('#nxCropH').onchange = () => crResizeInput(false);
  cropBox.querySelector('#nxCropNo').onclick = () => cropBox.classList.remove('on');
  cropBox.querySelector('#nxCropNone').onclick = () => {
    if (!cr.had) return toast('Обрезка не задана');
    writeCrop(null); toast('Обрезка убрана');
  };
  cropBox.querySelector('#nxCropOk').onclick = () => {
    const bb = cr.bb, r = cr.r;
    const full = Math.abs(r.x0 - bb.x0) < 0.05 && Math.abs(r.y0 - bb.y0) < 0.05 && Math.abs(r.x1 - bb.x1) < 0.05 && Math.abs(r.y1 - bb.y1) < 0.05;
    writeCrop(full ? null : [r.x0, r.y0, r.x1, r.y1]);
  };
  function writeCrop(vals) {
    const old = ta.value.slice(cr.a, cr.b);
    let t = old;
    if (vals) { const attr = `crop="${vals.map((v) => +v.toFixed(1)).join(' ')}"`; t = /\bcrop\s*=/i.test(t) ? t.replace(/<svg([^>]*?)\s*\bcrop\s*=\s*["'][^"']*["']?/i, `<svg$1 ${attr}`) : t.replace(/<svg\b/i, `<svg ${attr}`); }
    else if (/\bcrop\s*=/i.test(t)) t = t.replace(/\s*\bcrop\s*=\s*["'][^"']*["']?/i, '');
    // масштаб / поворот / положение из панели (по умолчанию 100% / 0° / по центру – атрибуты убираем)
    const sc = Math.max(5, Math.min(400, Math.round(+cropBox.querySelector('#nxCropScale').value || 100)));
    const rot = ((Math.round(+cropBox.querySelector('#nxCropRot').value || 0) % 360) + 360) % 360;
    const ls = Math.max(0.5, Math.min(3, Math.round((+cropBox.querySelector('#nxCropLineSp').value || 1) * 10) / 10));
    const defCap = +nt().size || 3.6;
    const cap = Math.max(0.5, Math.min(15, +cropBox.querySelector('#nxCropCap').value || 0)); // 0/пусто = как в конспекте
    const al = cropBox.querySelector('#nxCropAlign').value;
    t = svgSetAttr(t, 'svgScale', sc !== 100 ? (sc / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '') : null);
    t = svgSetAttr(t, 'rotate', rot !== 0 ? rot : null);
    t = svgSetAttr(t, 'svgLineSp', ls !== 1 ? ls : null);
    t = svgSetAttr(t, 'svgCap', cap && Math.abs(cap - defCap) > 0.005 ? cap : null);
    t = svgSetAttr(t, 'svgAlign', al !== 'center' ? al : null);
    cropBox.classList.remove('on');
    if (t !== old) insert(cr.a, cr.b, t);
  }

  /* ================================================================== правка прямо на листе: ластик + точки стыка */
  const FIX_HINTS = {
    eraser: 'Ведите по штриху – он исчезнет. Клик по розовому призраку – вернуть его.',
    en: 'Кликните по букве – задать, куда входит соединение от предыдущей буквы (свой почерк).',
    ex: 'Кликните по букве – задать, откуда соединение уходит к следующей букве (свой почерк).',
    glyph: 'Кликните по букве – откроется редактор её штрихов; «Готово» пишет правку в шрифт.',
  };
  ed.fix = false; ed.tool = 'eraser';
  const nxFix = $('#nxFix'), nxFixBar = $('#nxFixBar');
  function setFix(on) {
    ed.fix = on;
    nxFix.classList.toggle('on', on);
    nxFixBar.style.display = on ? 'flex' : 'none';
    cv.style.cursor = on ? 'crosshair' : '';
    $('#nxFixHint').textContent = FIX_HINTS[ed.tool];
    drawPage();
  }
  nxFix.onclick = () => setFix(!ed.fix);
  nxFixBar.onclick = (e) => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    ed.tool = b.dataset.t;
    nxFixBar.querySelectorAll('[data-t]').forEach((q) => q.classList.toggle('on', q === b));
    $('#nxFixHint').textContent = FIX_HINTS[ed.tool];
  };
  $('#nxFixDone').onclick = () => setFix(false);
  $('#nxFixClear').onclick = () => { const n = nt(); if (n && n.erased && n.erased.length) { n.erased = []; apply(); drawPage(); toast('Все стёртые штрихи возвращены'); } };
  /** событие → точка листа в мм (с учётом сдвига листа g.dx/g.dy) */
  function fixPoint(e) {
    const r2 = cv.getBoundingClientRect(), g = view.g;
    const cx = e.clientX - r2.left, cy = e.clientY - r2.top;
    return [(cx - view.ox) / view.s - (g.dx || 0), g.H - (cy - view.oy) / view.s - (g.dy || 0)];
  }
  const segDistMM = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)); };
  const hitPath = (pt, paths, rad) => { for (const p of paths || []) for (let i = 1; i < p.pts.length; i++) if (segDistMM(pt, p.pts[i - 1], p.pts[i]) < rad) return p; return null; };
  const applySoonFix = debounce(() => { apply(); drawPage(); }, 260);
  let erasePad = false;
  function eraseAt(pt) {
    const l = layer(), pg = l && l.info && l.info.pages[ed.page - 1]; if (!pg) return;
    const p = hitPath(pt, pg.paths, 1.2); if (!p) return;
    const n = nt(); if (!n) return;
    const h = GP.notes.pathHash(p);
    n.erased = n.erased || [];
    if (n.erased.includes(h)) return;
    n.erased.push(h);
    applySoonFix();
  }
  /** буква под точкой листа: метка + символ из текста */
  function letterAt(pt) {
    const l = layer(), pg = l && l.info && l.info.pages[ed.page - 1]; if (!pg) return { err: 'Страница пуста' };
    const m = (pg.marks || []).find((q) => !q.fig && pt[0] >= q.x - 1 && pt[0] <= q.x + Math.max(q.w, 0.1) + 1 && pt[1] >= q.b - 1.4 * q.h && pt[1] <= q.b + 0.6 * q.h);
    if (!m) return { err: 'Здесь нет буквы – кликните точнее по букве' };
    const nn = Math.max(1, m.n || 1), idx = Math.min(nn - 1, Math.max(0, Math.floor(((pt[0] - m.x) / Math.max(0.1, m.w)) * nn)));
    const ch = ta.value[(m.si || 0) + idx];
    if (!ch || !/\p{L}/u.test(ch)) return { err: 'Это не буква' };
    return { m, ch };
  }
  const needMyFont = (n, what) => {
    if (!n.font || !String(n.font).startsWith('my:')) { toast(`${what} правится в своём почерке («Мой почерк»), а этот текст другим шрифтом`, true); return false; }
    return true;
  };
  function joinAt(pt) {
    const n = nt(); if (!n) return;
    const r = letterAt(pt); if (r.err) return toast(r.err, true);
    if (!needMyFont(n, 'Точка стыка')) return;
    const k = r.m.h || 3, local = [+((pt[0] - r.m.x) / k).toFixed(3), +((pt[1] - r.m.b) / k).toFixed(3)];
    if (GP.myFont.setJoin(String(n.font).slice(3), r.ch, ed.tool === 'en' ? { en: local } : { ex: local })) {
      toast(`«${r.ch}»: точка ${ed.tool === 'en' ? 'входа' : 'выхода'} задана (во всех образцах буквы)`);
      apply(); drawPage();
    }
  }
  function glyphAt(pt) {
    const n = nt(); if (!n) return;
    const r = letterAt(pt); if (r.err) return toast(r.err, true);
    if (!needMyFont(n, 'Буква')) return;
    const id = String(n.font).slice(3), M = GP.myFont;
    const cell = M.sampleCell(id, r.ch, 0);
    if (!cell) return toast(`Буква «${r.ch}» не найдена в наборе`, true);
    const variants = (M.list().find((x) => x.id === id).glyphs[r.ch] || []).length;
    M.editCell(cell, [cell], (c2) => {
      if (M.editGlyph(c2.fontId, c2.ch, c2.variant, { adv: c2.adv, strokes: c2.strokes, j: c2.j })) toast(`«${c2.ch}» обновлена в шрифте` + (variants > 1 ? ` (образец 1 из ${variants})` : ''));
      apply(); drawPage();
    });
  }
  cv.addEventListener('pointerdown', (e) => {
    if (!ed.fix || !view) return;
    e.preventDefault();
    const pt = fixPoint(e), l = layer(), pg = l && l.info && l.info.pages[ed.page - 1]; if (!pg) return;
    if (ed.tool === 'eraser') {
      const gp = hitPath(pt, pg.gone, 1.4); // клик по призраку – вернуть
      if (gp) { const n = nt(); const h = GP.notes.pathHash(gp); if (n) { n.erased = (n.erased || []).filter((x) => x !== h); apply(); drawPage(); } return; }
      erasePad = true; eraseAt(pt); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* синтетические события */ }
    } else if (ed.tool === 'glyph') glyphAt(pt);
    else joinAt(pt);
  });
  cv.addEventListener('pointermove', (e) => { if (ed.fix && erasePad) eraseAt(fixPoint(e)); });
  cv.addEventListener('pointerup', () => { erasePad = false; });
})();
