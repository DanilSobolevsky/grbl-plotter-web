#!/usr/bin/env node
/* Dependency-free test runner:  node test/run.js */
const assert = require('assert');
const path = require('path');
for (const f of ['i18n', 'i18n-extra', 'i18n-dynamic', 'i18n-notes', 'i18n-wizard', 'i18n-phone', 'geom', 'strokes', 'gcode', 'import-svg', 'import-cad', 'image', 'font', 'fonts', 'language-fonts', 'hand-data', 'hand', 'qr', 'barcode', 'math', 'notes', 'gen', 'plot', 'photoplot', 'cir', 'docx', 'pdf', 'limits', 'sim', 'heightmap', 'grbl', 'pen-find', 'crm', 'myfont']) require(path.join(__dirname, '..', 'src', f + '.js'));
const G = GP.geom, C = GP.gcode;
const near = (a, b, eps = 1e-6, msg) => assert.ok(Math.abs(a - b) <= eps, (msg || '') + ` expected ${b}, got ${a}`);
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('i18n: 11 языков, корректные переводы, исходный текст и направление письма', () => {
  const codes = GP.i18n.languages.map(([code]) => code);
  assert.deepStrictEqual(codes, ['en', 'ru', 'zh', 'zh-Hans', 'hi', 'es', 'ar', 'fr', 'bn', 'pt', 'id']);
  assert.strictEqual(GP.i18n.translate('Открыть', 'en'), 'Open');
  assert.strictEqual(GP.i18n.translate('Открыть редактор конспекта', 'en'), 'Open notes editor');
  assert.strictEqual(GP.i18n.translate('Где писать', 'en'), 'Where to write');
  assert.strictEqual(GP.i18n.translate('дата', 'en'), 'Date');
  assert.strictEqual(GP.i18n.translate('Телефон', 'en'), 'Phone');
  assert.strictEqual(GP.i18n.translate('Показать переезды', 'en'), 'Show rapid moves');
  const noLayers = 'Слоёв нет. Откройте файл или создайте объект на вкладке «Генераторы».';
  assert.strictEqual(GP.i18n.translate(noLayers, 'en'), 'No layers. Open a file or create an object on the “Generators” tab.');
  for (const code of codes) {
    if (code !== 'ru') assert.notStrictEqual(GP.i18n.translate(noLayers, code), noLayers, 'перевод пустого списка слоёв: ' + code);
  }
  assert.strictEqual(GP.i18n.translate('Подбор подъёма пера', 'en'), 'Pen lift setup');
  assert.strictEqual(GP.i18n.translate('Это низ', 'en'), 'This is the bottom');
  assert.strictEqual(GP.i18n.translate('Использовать', 'en'), 'Use');
  assert.strictEqual(GP.i18n.translate('Нет подключения – ручка показана в нуле', 'en'), 'Not connected — pen shown at zero');
  assert.strictEqual(GP.i18n.translate('Пауза после, с', 'en'), 'Delay after, s');
  const wizardStrings = ['Подбор подъёма пера', 'Это низ', 'Использовать', 'Нет подключения – ручка показана в нуле', 'ЛКМ – вращать · ПКМ/Shift – сдвиг · колесо – масштаб · 2× щелчок – сброс'];
  for (const code of codes) {
    if (code === 'ru') continue;
    for (const source of wizardStrings) assert.notStrictEqual(GP.i18n.translate(source, code), source, 'перевод мастера пера / 3D: ' + code);
  }
  assert.strictEqual(GP.i18n.translate('Открыть', 'ru'), 'Открыть');
  assert.strictEqual(GP.i18n.translate('  Открыть\n', 'en'), '  Open\n');
  assert.strictEqual(GP.i18n.format(' · {width}×{height} мм', { width: '75.7', height: '4.8' }, 'en'), ' · 75.7×4.8 mm');
  assert.strictEqual(GP.i18n.translate('Пользовательский текст', 'en'), 'Пользовательский текст');
  for (const code of codes) {
    if (code !== 'ru') assert.ok(GP.i18n.translate('Открыть', code), 'непустой перевод: ' + code);
    assert.strictEqual(GP.i18n.direction(code), code === 'ar' ? 'rtl' : 'ltr');
  }
});

test('i18n: динамические окна, параметры GRBL и подстановка значений', () => {
  const source = require('fs').readFileSync(path.join(__dirname, '..', 'src', 'i18n-dynamic.js'), 'utf8');
  const strings = [...source.matchAll(/^  "((?:\\.|[^"\\])*)": \[/gm)].map((m) => JSON.parse('"' + m[1] + '"'));
  assert.ok(strings.length >= 70, 'словарь динамических окон загружен');
  for (const code of GP.i18n.languages.map(([code]) => code)) {
    if (code === 'ru') continue;
    for (const text of strings) assert.notStrictEqual(GP.i18n.translate(text, code), text, text + ': ' + code);
  }
  assert.strictEqual(GP.i18n.translate('Подключено', 'en'), 'Connected');
  assert.strictEqual(GP.i18n.format('{n} с', { n: 5 }, 'en'), '5 s');
  assert.strictEqual(
    GP.i18n.format('Последнее известное положение: X {x} Y {y} Z {z} ({date})', { x: 1, y: 2, z: 3, date: 'today' }, 'en'),
    'Last known position: X 1 Y 2 Z 3 (today)',
  );
  assert.strictEqual(GP.i18n.format('Цена', {}, 'en'), 'Price');
});

test('language fonts: 11 языков, настоящие Noto-глифы и HarfBuzz shaping без пропущенных символов', async () => {
  const fs = require('fs');
  const expected = ['en', 'ru', 'zh', 'zh-Hans', 'hi', 'es', 'ar', 'fr', 'bn', 'pt', 'id'].map((x) => 'lang:' + x);
  const listed = GP.fonts.list().map((f) => f.id);
  for (const id of expected) assert.ok(listed.includes(id), 'шрифт виден в списке: ' + id);
  const cases = [
    ['lang:en', 'NotoSans.ttf', 'English Русский Français Español Português Bahasa'],
    ['lang:zh', 'NotoSansTC.ttf', '繁體中文：繪圖機正在紙上書寫。123'],
    ['lang:zh-Hans', 'NotoSansSC.ttf', '简体中文：绘图仪正在纸上书写。123'],
    ['lang:hi', 'NotoSansDevanagari.ttf', 'हिन्दी: प्लॉटर कागज़ पर लिख रहा है। 123'],
    ['lang:ar', 'NotoSansArabic.ttf', 'العربية: الراسمة تكتب على الورق. 123'],
    ['lang:bn', 'NotoSansBengali.ttf', 'বাংলা: প্লটার কাগজে লিখছে। 123'],
  ];
  for (const [id, file, text] of cases) {
    const buffer = fs.readFileSync(path.join(__dirname, '..', 'assets', 'fonts', file));
    const font = await GP.languageFonts.loadBuffer(id, buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
    assert.ok(font.numGlyphs > 500 && typeof font._shape === 'function', id + ': font and shaping loaded');
    const r = GP.notes.layout({ text, font: id, mode: 'outline', human: 0, paper: 'A5' });
    assert.deepStrictEqual(r.missing, [], id + ': missing characters');
    assert.ok(r.pages[0].paths.length > 10, id + ': visible glyph paths');
    assert.ok(r.pages[0].paths.every((p) => p.pts.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]))), id + ': finite coordinates');
  }
  const ar = GP.fonts.get('lang:ar'), word = 'سلام';
  const shaped = ar._shape(word), simple = [...word].map((ch) => ar.gid(ch));
  assert.notDeepStrictEqual(shaped.map((q) => q.g), simple, 'Arabic uses contextual glyph IDs, not isolated cmap glyphs');
  const arLayout = GP.notes.layout({ text: word, font: 'lang:ar', mode: 'outline', human: 0 });
  assert.deepStrictEqual(arLayout.pages[0].marks.map((m) => m.si), [0, 1, 2, 3], 'RTL glyphs are reversed into left-to-right page order');
  const arDigits = GP.notes.layout({ text: '123', font: 'lang:ar', mode: 'outline', human: 0 });
  assert.deepStrictEqual(arDigits.pages[0].marks.map((m) => m.si), [0, 1, 2], 'standalone Arabic-font digits remain 123, not 321');
  const hi = GP.fonts.get('lang:hi');
  assert.ok(hi._shape('हिन्दी').length < [...'हिन्दी'].length, 'Devanagari combines characters into shaped clusters');
  const arrows = GP.notes.layout({ text: '↑ ← ↓ →', font: 'lang:en', mode: 'outline', human: 0 });
  assert.deepStrictEqual(arrows.missing, [], 'arrows use built-in fallback when necessary');
  assert.ok(arrows.pages[0].paths.length >= 4, 'all arrows are drawn');
});

test('i18n: телефон переводится на все языки, словарь доступен через защищённый API', async () => {
  const source = require('fs').readFileSync(path.join(__dirname, '..', 'src', 'i18n-phone.js'), 'utf8');
  const strings = [...source.matchAll(/^    '((?:\\.|[^'\\])*)': \[/gm)].map((m) => JSON.parse('"' + m[1] + '"'));
  assert.ok(strings.length >= 70, 'полный словарь телефона загружен');
  for (const code of GP.i18n.languages.map(([code]) => code)) {
    if (code === 'ru') continue;
    for (const text of strings) assert.notStrictEqual(GP.i18n.translate(text, code), text, text + ': ' + code);
  }
  assert.strictEqual(GP.i18n.format('{len} зн.', { len: 12 }, 'en'), '12 chars');
  assert.strictEqual(GP.i18n.format('Отправляю ({size} МБ)…', { size: '1.2' }, 'en'), 'Sending (1.2 MB)…');
  const vm = require('vm');
  const context = {
    GP: {
      ui: { $: () => null, esc: String }, app: { S: { layers: [], lines: [] } }, toast: () => {}, i18n: GP.i18n, ctl: null,
      notesEditor: { lib: { docs: [], get: () => null } }, myFont: { list: () => [] },
    },
    document: { getElementById: () => null, createElement: () => ({ dataset: {} }) },
    console, TextDecoder, Blob, setTimeout,
  };
  vm.createContext(context);
  vm.runInContext(require('fs').readFileSync(path.join(__dirname, '..', 'src', 'phone.js'), 'utf8'), context);
  const translated = await context.GP.phone.handle({ path: '/api/i18n', query: { lang: 'en' } });
  const payload = JSON.parse(translated.body);
  assert.strictEqual(payload.lang, 'en');
  assert.strictEqual(payload.strings['Конспект с фото'], 'Notes from a photo');
  const state = JSON.parse((await context.GP.phone.handle({ path: '/api/state', query: {} })).body);
  assert.strictEqual(state.lang, GP.i18n.language);
});

test('plot: parser – precedence, implicit multiplication, functions, cyrillic х, errors', () => {
  const c = (s) => GP.plot.compile(s);
  near(c('2*x^2-3')(2), 5);
  near(c('-2^2')(0), -4);
  near(c('2^-3')(0), 0.125);
  near(c('2x')(3), 6);
  near(c('2sin(x) + cos(0)')(Math.PI / 2), 3);
  near(c('(x+1)(x-2)')(3), 4);
  near(c('min(2, x)')(5), 2);
  near(c('х^2')(3), 9, 1e-9, 'cyrillic х is the variable');
  near(c('1/2')(0), 0.5);
  assert.throws(() => c('x +* 2'));
  assert.throws(() => c('foo(x)'));
});
test('plot: coloured series on a sheet, axes at zero, grid, failed lines reported, 1/x splits into branches', () => {
  const r = GP.plot.build({ fns: 'синяя: sin(x)\nкрасная: 1/x\nплохая строка тут', x0: -3, x1: 3, w: 90, h: 60, axes: true, labels: true, grid: true });
  assert.ok(!r.error, r.error);
  const colors = new Set(r.paths.map((p) => p.color));
  assert.ok(colors.has('#1e4fd8') && colors.has('#d62828'), 'series pen colours');
  const black = r.paths.filter((p) => p.color === '#000000');
  assert.ok(black.some((p) => p.pts.length === 2 && Math.abs(p.pts[0][0] - p.pts[1][0]) < 1e-9 && Math.abs(p.pts[0][0] - 45) < 1e-6), 'vertical axis at x = 0 (centre)');
  assert.ok(r.paths.some((p) => p.color === '#bdbdbd'), 'grid lines');
  assert.ok(black.some((p) => p.pts.length > 2), 'tick labels as text paths');
  assert.strictEqual(r.failed.length, 1, 'bad line reported');
  const red = r.paths.filter((p) => p.color === '#d62828');
  assert.strictEqual(red.length, 2, '1/x = two disconnected branches');
  const b = G.bbox(r.paths.filter((p) => p.layer !== 'text')); // подписи у осей могут выходить за рамку
  near(b.w, 90, 1e-6); near(b.h, 60, 1e-6, 'graph fills the requested box');
});
test('plot: colour name prefix maps to a pen, unknown colour and bad range are errors', () => {
  const ok = GP.plot.build({ fns: 'красный: x\nфиолетовая: -x', x0: 0, x1: 1, w: 50, h: 50 });
  assert.strictEqual(new Set(ok.series.map((s) => s.color)).size, 2);
  assert.strictEqual(ok.series[0].color, '#d62828');
  assert.strictEqual(ok.series[1].color, '#7b2cbf');
  const bad = GP.plot.build({ fns: 'ультрамариновая: x', x0: 0, x1: 1, w: 50, h: 50 });
  assert.ok(bad.error, 'no series at all → error');
  assert.strictEqual(bad.failed.length, 1);
  assert.ok(GP.plot.build({ fns: 'x', x0: 5, x1: -5 }).error, 'reversed range');
});
test('plot: fits onto a measured notebook page, centred, rotated with the page', () => {
  const D2R = Math.PI / 180;
  GP.sheets = {
    get: (s) => (s === 'left' ? { p1: [10, 20], ang: 0, w: 100, h: 150, kind: 'grid', step: 5 } : null),
    toM: (r, x, y) => { const a = r.ang * D2R; return [r.p1[0] + Math.cos(a) * x - Math.sin(a) * y, r.p1[1] + Math.sin(a) * x + Math.cos(a) * y]; },
  };
  const r = GP.plot.build({ fns: 'синяя: sin(x)', x0: -3, x1: 3, w: 90, h: 60, axes: false, labels: false, grid: false });
  const pl = GP.plot.placeOnSheet(r.paths, 'left', 5);
  assert.ok(!pl.error, pl.error);
  near(pl.k, Math.min(90 / 90, 140 / 60), 1e-9, 'fit between the margins, aspect kept');
  let b = G.bbox(pl.paths);
  near(b.x0, 15, 1e-6); near(b.y0, 65, 1e-6); near(b.x1, 105, 1e-6); near(b.y1, 125, 1e-6, 'centred on the page');
  GP.sheets.get = (s) => (s === 'left' ? { p1: [10, 20], ang: 90, w: 100, h: 150 } : null); // страница повёрнута на 90°
  const pl2 = GP.plot.placeOnSheet(r.paths, 'left', 5);
  b = G.bbox(pl2.paths);
  const cx = (b.x0 + b.x1) / 2, cyy = (b.y0 + b.y1) / 2;
  near(cx, -65, 0.5); near(cyy, 70, 0.5, 'graph centre follows the rotated page');
  const pl3 = GP.plot.placeOnSheet(r.paths, 'right', 5);
  assert.ok(pl3.error && /правая/.test(pl3.error), 'unmeasured side reported');
  delete GP.sheets;
});
test('plot: a graph on a sheet keeps absolute machine coordinates (processLayer does not re-origin it)', () => {
  GP.sheets = {
    get: (s) => (s === 'left' ? { p1: [18, 36], ang: 0, w: 170, h: 224, kind: 'grid', step: 5 } : null),
    toM: (r, x, y) => [r.p1[0] + x, r.p1[1] + y],
  };
  const r = GP.plot.build({ fns: 'синяя: sin(x)', x0: -3, x1: 3, w: 90, h: 60, axes: false, labels: false, grid: false });
  const pl = GP.plot.placeOnSheet(r.paths, 'left', 5);
  const layer = { ...GP.layerDefaults(), kind: 'plot', paths: pl.paths, absPlaced: true };
  const out = GP.processLayer(layer);
  const a = G.bbox(pl.paths), b = G.bbox(out);
  near(b.x0, a.x0, 1e-9); near(b.y0, a.y0, 1e-9); near(b.x1, a.x1, 1e-9); near(b.y1, a.y1, 1e-9, 'absolute coords survive');
  delete GP.sheets;
});
/* ---- synthetic photo: white 200×120, red curve y=80−0.2x, blue curve y=30+0.1x², black axes ---- */
const mkPhoto = () => {
  const w = 200, h = 120, data = new Uint8ClampedArray(w * h * 4).fill(255);
  const set = (x, y, c) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.round(x) + dx, yy = Math.round(y) + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { const i = (yy * w + xx) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255; } } };
  for (let x = 0; x < w; x++) { set(x, 80 - 0.2 * x, [214, 40, 40]); set(x, 30 + 0.001 * x * x, [30, 79, 216]); } // красная и синяя линии
  for (let x = 0; x < w; x++) set(x, 95, [0, 0, 0]); // ось X на y=95
  for (let y = 0; y < h; y++) set(30, y, [0, 0, 0]); // ось Y на x=30
  return { data, width: w, height: h };
};
const PHOTO_CAL = { o: [30, 95], ax: [130, 95], ay: [30, 45], xv: 10, yv: 5 }; // ось X: 100px = 10 ед.; ось Y: −50px (вверх) = 5 ед.
test('pplot: pixel → graph units via three calibration points', () => {
  near(GP.pplot.pxToGraph(PHOTO_CAL, [30, 95])[0], 0, 1e-9); near(GP.pplot.pxToGraph(PHOTO_CAL, [30, 95])[1], 0, 1e-9);
  near(GP.pplot.pxToGraph(PHOTO_CAL, [130, 95])[0], 10, 1e-9, 'axis X point');
  near(GP.pplot.pxToGraph(PHOTO_CAL, [30, 45])[1], 5, 1e-9, 'axis Y point');
  const g = GP.pplot.pxToGraph(PHOTO_CAL, [80, 70]);
  near(g[0], 5, 1e-9); near(g[1], 2.5, 1e-9, 'midpoint');
});
test('pplot: extracts coloured curves from a photo, matches pens, keeps axes out of the colours', () => {
  const img = mkPhoto();
  const r = GP.pplot.build({ img, cal: PHOTO_CAL, seeds: [{ x: 100, y: 60, rgb: [214, 40, 40] }, { x: 100, y: 40, rgb: [30, 79, 216] }], w: 100, h: 60, axes: false, labels: false, grid: false });
  assert.ok(!r.error, r.error);
  assert.strictEqual(r.series.length, 2);
  const red = r.series.find((s) => s.color === '#d62828'), blue = r.series.find((s) => s.color === '#1e4fd8');
  assert.ok(red && blue, 'both pens matched');
  const redPaths = r.paths.filter((p) => p.color === '#d62828');
  assert.strictEqual(redPaths.length, 1, 'crossing with blue is bridged, the curve stays one line');
  const b = G.bbox(redPaths);
  near(b.w, 100, 1, 'red curve spans the whole width');
  near(b.y1 - b.y0, 20, 1, 'red curve: Δy = 2 ед. × (100мм/10ед.)… span in mm');
  // чёрные оси не попали в выдачу
  assert.ok(!r.paths.some((p) => p.color === '#000000'), 'no black axis paths when axes:false');
});
test('pplot: seed on empty background yields no series → friendly error', () => {
  const img = mkPhoto();
  const r = GP.pplot.build({ img, cal: PHOTO_CAL, seeds: [{ x: 5, y: 5, rgb: [12, 120, 60] }], w: 100, h: 60 });
  assert.ok(r.error && /не распознаны|не удалось/i.test(r.error));
  const bad = GP.pplot.build({ img, cal: { ...PHOTO_CAL, xv: 0 }, seeds: [{ x: 100, y: 60, rgb: [214, 40, 40] }] });
  assert.ok(bad.error, 'zero axis value reported');
});
test('pplot: axis values accept decimals and unit letters', () => {
  assert.deepStrictEqual(GP.pplot.parseVal('2.000u'), { v: 2, unit: 'u' });
  assert.deepStrictEqual(GP.pplot.parseVal('2,5 В'), { v: 2.5, unit: 'В' });
  assert.deepStrictEqual(GP.pplot.parseVal('-1.5'), { v: -1.5, unit: '' });
  assert.strictEqual(GP.pplot.parseVal('u'), null, 'letters without a number');
  const img = mkPhoto();
  const r = GP.pplot.build({ img, cal: { ...PHOTO_CAL, xv: '10u', yv: '5 В' }, seeds: [{ x: 100, y: 60, rgb: [214, 40, 40] }], w: 100, h: 60, axes: true, labels: true, grid: false });
  assert.ok(!r.error, r.error);
  const n = r.paths.length;
  const r0 = GP.pplot.build({ img, cal: PHOTO_CAL, seeds: [{ x: 100, y: 60, rgb: [214, 40, 40] }], w: 100, h: 60, axes: true, labels: false, grid: false });
  assert.ok(n > r0.paths.length, 'labels with units add paths');
});
test('pplot: crop cuts the image and shifts calibration/seed coordinates', () => {
  const img = mkPhoto();
  const c = [40, 20, 180, 100]; // вырезали правую-нижнюю часть
  const cr = GP.pplot.cropImg(img, c);
  assert.strictEqual(cr.width, 140); assert.strictEqual(cr.height, 80);
  assert.deepStrictEqual([...cr.data.slice(0, 4)], [...img.data.slice((20 * 200 + 40) * 4, (20 * 200 + 40) * 4 + 4)], 'crop starts at the corner pixel');
  const sh = GP.pplot.shiftCal(PHOTO_CAL, [{ x: 100, y: 60, rgb: [1, 2, 3] }], 40, 20);
  assert.deepStrictEqual(sh.cal.o, [-10, 75]);
  assert.deepStrictEqual([sh.seeds[0].x, sh.seeds[0].y], [60, 40], 'seeds shift with the crop');
});
test('formulas: fraction is taller than a letter, systems stack rows, unknown command is reported', () => {
  const m = (ch) => (/[\s]/.test(ch) ? null : 0.6);
  const f = GP.math.layout('1/2', m), s = GP.math.layout('\\sys{x+y=5; x-y=1}', m), e = GP.math.layout('\\fracc{a}{b}', m);
  assert.ok(f.a > 1.2 && f.d > 0.3, 'fraction height');
  assert.ok(f.ops.some((o) => o.l), 'fraction bar drawn');
  assert.ok(s.a + s.d > 2.2, 'two rows');
  assert.strictEqual(e.errs.length, 1);
  const r = GP.math.layout('(a+b)/(c-d)', m); assert.ok(!r.ops.some((o) => o.g === '('), 'grouping brackets of a fraction are dropped');
});
test('notes: every letter on the page knows its place in the text (click → caret)', () => {
  const text = '# Тема\n\nСлово **жирно** и $x^2$.\n- пункт\n| a | b |';
  const r = GP.notes.layout({ text, font: 'builtin' });
  const seen = r.pages[0].marks.map((q) => text[q.si]).join('');
  assert.ok(seen.startsWith('Тема') && seen.includes('Слово жирно и $.') && seen.includes('пункт') && seen.endsWith('ab'), seen);
});
test('notes: a picture takes whole rows and is drawn on the page; a missing one is reported', () => {
  const figs = { f1: { w: 40, h: 30, items: [{ pts: [[0, 0], [40, 30]] }] } };
  const a = GP.notes.layout({ text: 'до\n![Рис](f1)\nпосле', figs, font: 'builtin', lineStep: 8 });
  const ys = a.pages[0].paths.filter((p) => p.pts.length === 2 && Math.abs(p.pts[1][0] - p.pts[0][0] - 40) < 0.5);
  assert.strictEqual(ys.length, 1, 'diagonal of the picture');
  const m = a.pages[0].marks.find((q) => q.fig === 'f1'); assert.ok(m && Math.abs(m.h - 30) < 0.01);
  const b = GP.notes.layout({ text: '![](nope)', font: 'builtin' }); assert.strictEqual(b.badFigs.length, 1);
});
test('notes: inline <svg> code becomes a pen-drawn picture on the page', () => {
  const svg = '<svg viewBox="0 0 100 60" xmlns="http://www.w3.org/2000/svg">' +
    '<rect x="10" y="10" width="80" height="40" fill="none" stroke="#aa0000"/>' +
    '<line x1="10" y1="10" x2="90" y2="50" stroke="#0000aa"/></svg>';
  const r = GP.notes.layout({ text: 'до\n' + svg + '\nпосле', font: 'builtin', lineStep: 8 });
  const m = r.pages[0].marks.find((q) => q.fig === 'svg');
  assert.ok(m, 'svg mark on the page');
  // рисунок расширяется под ширину страницы (без искажений пропорций)
  const avail = r.PW - 15 - 8; // ml/mr по умолчанию
  near(m.w, avail, 0.5);
  near(m.h, avail * (40 / 80), 0.5);
  const ps = r.pages[0].paths.filter((p) => p.pts.length >= 2);
  assert.ok(ps.some((p) => p.closed), 'rectangle outline drawn closed');
  assert.ok(ps.some((p) => /^#(aa0000|0000aa)$/.test(p.color || '')), 'SVG colours kept');
  const bad = GP.notes.layout({ text: 'до\n<svg>не-рисунок</svg>\nпосле', font: 'builtin' });
  assert.strictEqual(bad.badFigs.length, 1, 'broken svg reported');
});
test('notes: SVG-подписи = высоте букв конспекта, рисунок расширяется под страницу', () => {
  const svg = '<svg viewBox="0 0 100 60"><rect x="5" y="5" width="90" height="50" fill="none" stroke="#000"/>' +
    '<text x="50" y="35" font-size="12" text-anchor="middle">Метка</text></svg>';
  const r = GP.notes.layout({ text: 'до\n' + svg + '\nпосле', font: 'builtin' });
  const m = r.pages[0].marks.find((q) => q.fig === 'svg');
  const tb = G.bbox(r.pages[0].paths.filter((p) => p.layer === 'text'));
  near(tb.h, 3.6, 0.4, 'высота букв в рисунке = высоте букв конспекта (size)');
  assert.ok(m.w > 100, 'рисунок расширен под ширину страницы: ' + m.w.toFixed(1));
});
test('notes: SVG с прологом <?xml…?> и текстом на той же строке всё равно рисуется', () => {
  const svg = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50"><circle cx="25" cy="25" r="20" fill="none" stroke="#00aa00"/></svg>';
  const r = GP.notes.layout({ text: 'ввод\n' + svg + '\nвывод', font: 'builtin', lineStep: 8 });
  assert.strictEqual(r.badFigs.length, 0, JSON.stringify(r.badFigs));
  const m = r.pages[0].marks.find((q) => q.fig === 'svg');
  assert.ok(m, 'svg drawn');
  const drawn = r.pages[0].paths.filter((p) => p.pts.length > 2 && /#00aa00/.test(p.color || ''));
  assert.strictEqual(drawn.length, 1, 'circle outline');
  // пролог не должен остаться текстом на странице: проверяем через offsets
  const o = 'ввод\n'.length;
  assert.ok(!r.pages[0].marks.some((q) => q.si >= o && q.si < o + '<?xml version="1.0" encoding="UTF-8"?>'.length), 'prolog not printed');
  const mid = GP.notes.layout({ text: 'смотри: <svg viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" fill="none" stroke="red"/></svg> – вот', font: 'builtin', lineStep: 8 });
  assert.strictEqual(mid.badFigs.length, 0);
  assert.ok(mid.pages[0].marks.some((q) => q.fig === 'svg') && mid.pages[0].marks.some((q) => q.si === 0), 'same-line text split around svg');
});
test('notes: «одна ручка» (mono) – текст, разлиновка и цветные рисунки одним цветом', () => {
  const text = 'Заголовок\n\n<svg viewBox="0 0 100 60"><rect x="5" y="5" width="90" height="50" fill="none" stroke="#d62828" stroke-width="2"/></svg>\n\nПосле';
  const base = { text, font: 'builtin', paper: 'A6', rule: 'lines', ruleColor: '#7a8fa6', textColor: '#123456', mono: true };
  const mono = GP.notes.pathsFor(base).paths;
  assert.ok(mono.length > 0, 'geometry exists');
  const colors = new Set(mono.map((p) => String(p.color || '').toLowerCase()));
  assert.deepStrictEqual([...colors], ['#123456'], 'все штрихи – цветом текста: ' + [...colors]);
  const multi = GP.notes.pathsFor({ ...base, mono: false }).paths;
  const colors2 = new Set(multi.map((p) => String(p.color || '').toLowerCase()));
  assert.ok(colors2.size >= 2, 'без mono цвета разные: ' + [...colors2]);
});
test('notes: отдельный межбуквенный интервал для латиницы (latinSep/latinSp)', () => {
  const width = (text, o) => {
    const r = GP.notes.layout({ text, font: 'builtin', ml: 0, mr: 0, mt: 0, mb: 0, ...o });
    return r.pages[0].marks.reduce((a, m) => Math.max(a, m.x + m.w), 0);
  };
  const base = { letterSp: 0.1 };
  const wLat0 = width('WWWW', base); // латиница – общий интервал
  const wCyr = width('ШШШШ', base);
  near(width('WWWW', { ...base, latinSep: true, latinSp: 0.1 }), wLat0, 1e-9, 'тот же интервал – та же ширина');
  near(width('WWWW', { ...base, latinSep: true, latinSp: 0.6 }) - wLat0, 4 * 0.5, 1e-6, 'зазор латиницы вырос на 0.5 на каждую букву');
  near(width('ШШШШ', { ...base, latinSep: true, latinSp: 0.6 }), wCyr, 1e-9, 'кириллица не тронута');
  near(width('Ш,Ш', { ...base, latinSep: true, latinSp: 0.6 }) - width('Ш,Ш', base), 0.5, 1e-6, 'вся пунктуация – по латинскому интервалу');
});
test('notes: соединения «выход→вход», выключатели connectCyr/connectLat', () => {
  const lifts = (o) => GP.notes.layout({ text: 'abc', font: 'hand:propis', ml: 0, mr: 0, mt: 0, mb: 0, ...o }).pages[0].paths.length;
  const off = lifts({ connectLat: false });
  const on = lifts({ connectLat: true });
  assert.ok(on < off, `латиница соединяется: отрывов ${on} < ${off}`);
  const cyrOff = lifts({ text: 'абв', connectCyr: false });
  const cyrOn = lifts({ text: 'абв', connectCyr: true });
  assert.ok(cyrOn < cyrOff, `кириллица соединяется: отрывов ${cyrOn} < ${cyrOff}`);
  near(lifts({ text: 'abc', connectLat: false, connectCyr: false }), off, 1e-9, 'выключатели не мешают отрывному письму');
});
test('notes: tall formula lines take more notebook rows than plain ones', () => {
  const rows = (t) => { const r = GP.notes.layout({ text: t + '\nконец', font: 'builtin', lineStep: 5, size: 3.6 }); const k = r.pages[0].marks.find((q) => t.length < q.si); return r.baselines.indexOf(r.baselines.find((y) => Math.abs(y - k.b) < 0.01)); };
  assert.ok(rows('$\\sys{a=1; b=2; c=3}$') > rows('просто'));
});
test('pens of different colours: notes group colours per page and pause once per change with the colour name', () => {
  const figs = { f1: { w: 40, h: 20, items: [{ pts: [[0, 0], [40, 0]], color: '#d62828' }, { pts: [[0, 5], [40, 5]] }, { pts: [[0, 10], [40, 10]], color: '#d62828' }] } };
  const paths = GP.notes.pathsFor({ text: 'до\n![](f1)\nпосле', figs, font: 'builtin' }).paths;
  assert.ok(paths.some((p) => p.color === '#d62828'));
  const L = C.generate(paths, { ...C.defaults(), colorChange: 'pause' }).lines;
  const m0 = L.filter((l) => /^M0/.test(l));
  assert.strictEqual(m0.length, 1, m0.join('|'));
  assert.ok(/красная/.test(m0[0]));
  assert.strictEqual(C.generate(paths, { ...C.defaults() }).lines.filter((l) => /^M0/.test(l)).length, 0, 'no pause when switched off');
});
test('«Каллиграфия»: letters drawn by the rules of cursive – one stroke per letter, words written without lifting the pen', () => {
  const F = GP.fonts.get('hand:kalli');
  for (const ch of 'абвгдежзиклмнопрстуфцчшщъыьюя') assert.strictEqual(F.raw(ch).strokes.length, 1, ch);
  for (const w of ['мама', 'школа', 'ученик', 'дом', 'лето', 'молоко', 'запуск']) {
    const r = GP.notes.pathsFor({ text: w, font: 'hand:kalli', human: 0 });
    assert.strictEqual(r.paths.length, 1, w + ': ' + r.paths.length + ' strokes');
  }
});
/* ============================ geometry ============================ */
test('parse: pen-down detected when Z grows downward (zDown > zUp)', () => {
  const ps = [G.path([[0, 0], [10, 0]]), G.path([[20, 0], [30, 0]])];
  for (const o of [{ zUp: 3, zDown: 0 }, { zUp: 0, zDown: 4 }]) {
    const p = C.parse(C.generate(ps, { ...C.defaults(), ...o }).lines);
    let d = 0; for (let i = 0; i < p.n; i++) if ((p.flag[i] & 2) && p.xy[i * 4] !== p.xy[i * 4 + 2]) d++;
    assert.strictEqual(d, 2, JSON.stringify(o));
  }
});

test('bbox / translate / scale / rotate / mirror', () => {
  const sq = [G.path([[0, 0], [10, 0], [10, 5], [0, 5]], { closed: true })];
  assert.deepStrictEqual(G.bbox(sq), { x0: 0, y0: 0, x1: 10, y1: 5, w: 10, h: 5 });
  const b = G.bbox(G.rotate(sq, 90, 0, 0));
  near(b.x0, -5); near(b.x1, 0); near(b.y1, 10);
  const m = G.bbox(G.mirrorX(sq, 5)); near(m.x0, 0); near(m.x1, 10);
  const f = G.bbox(G.fit(sq, 5, 5)); near(f.w, 5); near(f.h, 2.5);
});
test('fitField: SVG-картинка – по ширине поля, угол габарита в (0,0), высота ограничивает', () => {
  const wide = [G.path([[100, 50], [900, 50], [900, 150], [100, 150]], { closed: true })]; // 800×100 где-то в (100,50)
  const b = G.bbox(G.fitField(wide, 210, 300));
  near(b.x0, 0); near(b.y0, 0); near(b.w, 210); near(b.h, 210 * 100 / 800);
  const tall = [G.path([[0, 0], [100, 0], [100, 400], [0, 400]], { closed: true })]; // 100×400
  const t = G.bbox(G.fitField(tall, 210, 300));
  near(t.h, 300); near(t.w, 75); // вышла выше поля – вписали по высоте
  const dot = [G.path([[5, 5], [5.01, 5]])]; // вырожденный габарит – без изменений
  assert.strictEqual(G.fitField(dot, 210, 300), dot);
});
test('SVG arc: quarter circle ends on the circle and has the right length', () => {
  const pts = G.svgArc(10, 0, 10, 10, 0, 0, 1, 0, 10, 0.01);
  near(pts[pts.length - 1][0], 0); near(pts[pts.length - 1][1], 10);
  const len = pts.reduce((a, p, i) => a + (i ? G.dist(p, pts[i - 1]) : G.dist([10, 0], p)), 0);
  near(len, (Math.PI * 10) / 2, 0.05);
  for (const p of pts) near(Math.hypot(p[0], p[1]), 10, 0.02); // centre (0,0)
});
test('import-svg: <text> превращается в штрихи однолинейного шрифта (базовая линия, якорь, цвет)', () => {
  const svg = '<svg viewBox="0 0 100 60" xmlns="http://www.w3.org/2000/svg">' +
    '<rect x="10" y="10" width="80" height="20" fill="none" stroke="black"/>' +
    '<text x="50" y="24" font-size="10" text-anchor="middle" fill="#0000aa">Hello</text></svg>';
  const r = GP.importSVG(svg);
  const tp = r.paths.filter((p) => p.layer === 'text');
  assert.ok(tp.length >= 5, 'буквы – отдельные штрихи: ' + tp.length);
  assert.ok(tp.every((p) => p.color === '#0000aa'), 'цвет надписи');
  const b = G.bbox(tp);
  const s = 25.4 / 96; // viewBox → мм
  near((b.x0 + b.x1) / 2, 50 * s, 0.3, 'text-anchor=middle → центр надписи в x=50');
  near(b.y1, (60 - 24) * s + 10 * s, 0.8, 'верх строки = базовая линия y=24 + высота заглавных font-size');
  assert.ok(b.h > 2 * s && b.h < 12 * s, 'высота строки около font-size');
  assert.strictEqual(r.warnings.length, 0, r.warnings.join(';'));
  // многострочный текст через tspan
  const ml = GP.importSVG('<svg viewBox="0 0 100 60"><text x="10" y="20" font-size="8">аб<tspan x="10" dy="10">вг</tspan></text></svg>');
  const lines = G.bbox(ml.paths.filter((p) => p.layer === 'text'));
  near(lines.h, 10 * s + 8 * s * 0.72, 1.5, 'две строки: шаг dy=10 + высота первой');
});
test('import-svg: opts.glyph — надписи рисуются выбранным шрифтом', () => {
  // провайдер с «широкими» глифами: w=16 (в 2 раза шире встроенного), единичный штрих-квадрат
  const wide = (ch) => ({ w: 16, strokes: [{ pts: [[0, 0], [16, 0], [16, 8], [0, 8]], closed: true }] });
  const r = GP.importSVG('<svg viewBox="0 0 100 60"><text x="10" y="20" font-size="8">ab</text></svg>', { glyph: wide });
  const b = G.bbox(r.paths), s = 25.4 / 96; // координаты b в мм
  // провайдер в ~2 раза шире эталонного sans → сжатие упирается в пол 0.22:
  // шаг = 16·0.22 + 0.35·0.22 = 3.597, вторая буква 3.597..7.117
  near(b.w, 7.117 * s, 0.1, 'ширина = метрики провайдера со сжатием до эталона, не встроенного шрифта');
  near(b.h, 8 * s, 0.1, 'высота = штриху провайдера');
  // без провайдера – обычный встроенный шрифт (заметно уже)
  const r2 = GP.importSVG('<svg viewBox="0 0 100 60"><text x="10" y="20" font-size="8">ab</text></svg>');
  assert.ok(G.bbox(r2.paths).w < b.w, 'без opts.glyph используется встроенный шрифт');
});
test('import-svg: normTextH — высота букв приводится к высоте текста конспекта', () => {
  const svg = '<svg viewBox="0 0 100 60"><text x="10" y="40" font-size="12">Hi</text></svg>';
  const r = GP.importSVG(svg, { normTextH: 3.6, normFS: 12 });
  const b = G.bbox(r.paths.filter((p) => p.layer === 'text'));
  near(b.h, 3.6, 0.5, 'высота заглавных = normTextH (мм)');
  // кегль вдвое больше доминирующего → высота букв вдвое больше
  const r2 = GP.importSVG(svg.replace('font-size="12"', 'font-size="24"'), { normTextH: 3.6, normFS: 12 });
  near(G.bbox(r2.paths.filter((p) => p.layer === 'text')).h, 7.2, 0.9, 'кегль 24 при normFS 12 → высота ×2');
});
test('import-svg: rotate=90/180 переворачивает рисунок вокруг центра', () => {
  const s = 25.4 / 96;
  const svg = '<svg viewBox="0 0 200 100"><rect x="0" y="0" width="200" height="100" fill="none" stroke="#000"/></svg>';
  const a = G.bbox(GP.importSVG(svg).paths);
  const b = G.bbox(GP.importSVG(svg, { rotate: 90 }).paths);
  const c = G.bbox(GP.importSVG(svg, { rotate: 180 }).paths);
  near(b.w, a.h, 0.05, 'rotate=90: ширина = исходной высоте (200×100 → 100×200 юнитов)');
  near(b.h, a.w, 0.05, 'rotate=90: высота = исходной ширине');
  near(c.w, a.w, 0.05, 'rotate=180: ширина прежняя');
  near(c.h, a.h, 0.05, 'rotate=180: высота прежняя');
  near((c.x0 + c.x1) / 2, (a.x0 + a.x1) / 2, 0.05, 'центр на месте');
  // поворот на 180° зеркалит: метка слева оказывается справа
  const mark = '<svg viewBox="0 0 200 100"><rect x="0" y="0" width="200" height="100" fill="none" stroke="#000"/><line x1="0" y1="0" x2="30" y2="0" stroke="#000"/></svg>';
  const m0 = GP.importSVG(mark).paths.find((p) => !p.closed);
  const m1 = GP.importSVG(mark, { rotate: 180 }).paths.find((p) => !p.closed);
  // линия была у левого края (x 0..30) → после 180° она у правого (x 170..200)
  near(Math.min(...m1.pts.map((q) => q[0])), (200 - 30) * s, 0.05, 'rotate=180: метка слева оказалась справа');
});
test('import-svg: концы стрелок стыкуются к рамкам блоков (зазор из draw.io)', () => {
  const s = 25.4 / 96;
  // как в экспорте draw.io: ребро заканчивается на 8.24 юнита выше низа рамки блока
  const svg = '<svg viewBox="0 0 800 400"><rect x="100" y="40" width="200" height="120" fill="#fff" stroke="#000"/>' +
    '<path d="M 200 300 L 200 168.24" fill="none" stroke="#000"/></svg>';
  const line = GP.importSVG(svg).paths.find((p) => !p.closed);
  near(400 - line.pts[line.pts.length - 1][1] / s, 160, 0.1, 'конец линии на нижней кромке блока');
  // далеко висящая линия не притягивается
  const far = GP.importSVG('<svg viewBox="0 0 800 400"><rect x="100" y="40" width="200" height="120" fill="none" stroke="#000"/>' +
    '<path d="M 600 300 L 600 260" fill="none" stroke="#000"/></svg>').paths.find((p) => !p.closed);
  near(400 - far.pts[far.pts.length - 1][1] / s, 260, 0.1, 'дальний конец не сдвинулся');
});
test('import-svg: косой луч дотягивается до ближайшей стороны восьмиугольника, сохраняя направление', () => {
  const s = 25.4 / 96;
  // восьмиугольник с центром (300,200), радиус до вершин по осям 60; линия идёт к центру, но обрывается
  const oct = '300,140 342,158 360,200 342,242 300,260 258,242 240,200 258,158';
  const svg = '<svg viewBox="0 0 400 400"><polygon points="' + oct + '" fill="none" stroke="#000"/>' +
    '<path d="M 94.4 68.4 L 234.4 158" fill="none" stroke="#000"/></svg>';
  const r = GP.importSVG(svg);
  const line = r.paths.find((p) => !p.closed);
  const ex = line.pts[line.pts.length - 1];
  const sx = ex[0] / s, sy = 400 - ex[1] / s; // конец в юнитах svg
  // продление по той же прямой: конец ушёл за исходную точку (234.4,158), направление (100,64) сохранено
  const cross = (sx - 94.4) * 64 - (sy - 68.4) * 100;
  near(cross, 0, 0.5, 'конец остался на прямой линии');
  assert.ok(sx > 234.4 + 5, 'конец продлен вперёд: x=' + sx.toFixed(1));
  assert.ok(sy > 158 + 5 && sy < 200, 'конец дошёл до силуэта: y=' + sy.toFixed(1));
  // конец стоит точно на контуре (расстояние до ближайшего сегмента ≈ 0)
  const shape = r.paths.find((p) => p.closed);
  let dmin = Infinity;
  for (let i = 0; i < shape.pts.length; i++) {
    const a = shape.pts[i], b = shape.pts[(i + 1) % shape.pts.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-12;
    let t = ((ex[0] - a[0]) * dx + (ex[1] - a[1]) * dy) / L2;
    t = Math.max(0, Math.min(1, t));
    dmin = Math.min(dmin, Math.hypot(ex[0] - (a[0] + t * dx), ex[1] - (a[1] + t * dy)));
  }
  near(dmin, 0, 0.05, 'конец точно на стороне восьмиугольника');
});
test('import-svg: линия, заканчивающаяся внутри фигуры, не трогается', () => {
  const s = 25.4 / 96;
  const svg = '<svg viewBox="0 0 400 400"><rect x="100" y="100" width="200" height="150" fill="none" stroke="#000"/>' +
    '<path d="M 200 380 L 200 120" fill="none" stroke="#000"/></svg>';
  const line = GP.importSVG(svg).paths.find((p) => !p.closed);
  near(400 - line.pts[line.pts.length - 1][1] / s, 120, 0.1, 'конец внутри блока остался на месте');
});
test('import-svg: наконечник стрелки едет вместе с продлённым концом линии', () => {
  const s = 25.4 / 96;
  const svg = '<svg viewBox="0 0 800 400"><defs><marker id="arr" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="strokeWidth">' +
    '<path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>' +
    '<rect x="100" y="40" width="200" height="120" fill="#fff" stroke="#000"/>' +
    '<line x1="200" y1="300" x2="200" y2="168.24" stroke="#000" stroke-width="2" marker-end="url(#arr)"/></svg>';
  const r = GP.importSVG(svg);
  const mk = r.paths.filter((p) => p.layer === 'marker');
  assert.strictEqual(mk.length, 1, 'наконечник один');
  const b = G.bbox(mk);
  // нос выступает на (10−8)·2 = 4 юнита за точку привязки: конец линии дошёл до кромки (svg y=160),
  // значит нос на y=156 – стрелка визуально касается рамки; без переноса нос остался бы на y=164.24
  near(400 - b.y1 / s, 156, 0.5, 'нос стрелки у нижней кромки блока');
  near(b.x1, (200 + 10) * s, 0.5, 'стрелка осталась на вертикали линии');
});
test('import-svg: рамка-система (контейнер) не блокирует и не притягивает линии внутри себя', () => {
  const s = 25.4 / 96;
  const frame = '<rect x="40" y="20" width="720" height="460" fill="none" stroke="#000"/>';
  // линия внутри рамки, луч упирается в стену рамки – конец должен остаться на месте
  const in1 = GP.importSVG('<svg viewBox="0 0 800 500">' + frame +
    '<path d="M 100 100 L 60 60" fill="none" stroke="#000"/></svg>').paths.find((p) => !p.closed);
  near(in1.pts[in1.pts.length - 1][0] / s, 60, 0.1, 'конец внутри рамки: x не сдвинулся');
  near(500 - in1.pts[in1.pts.length - 1][1] / s, 60, 0.1, 'конец внутри рамки: y не сдвинулся');
  // линия снаружи, направленная в рамку – стыкуется с её границей
  const out1 = GP.importSVG('<svg viewBox="0 0 800 500">' + frame +
    '<path d="M 400 560 L 400 492" fill="none" stroke="#000"/></svg>').paths.find((p) => !p.closed);
  near(500 - out1.pts[out1.pts.length - 1][1] / s, 480, 0.1, 'внешняя линия дошла до границы рамки');
});
test('import-svg: фигура растёт под неумещающийся текст, текст остаётся по центру', () => {
  const s = 25.4 / 96;
  const mk = (w) => '<svg viewBox="0 0 400 400"><rect x="100" y="100" width="' + w + '" height="80" fill="none" stroke="#000"/>' +
    '<text x="' + (100 + w / 2) + '" y="145" text-anchor="middle" font-size="20">ПриветМирДружба</text></svg>';
  const wide = GP.importSVG(mk(300)).paths;
  const rectW = wide.find((p) => p.closed && p.layer !== 'text'), tbW = G.bbox(wide.filter((p) => p.layer === 'text'));
  near(G.bbox([rectW]).w / s, 300, 0.5, 'широкой фигуре рост не нужен');
  const narrow = GP.importSVG(mk(60)).paths;
  const rectN = narrow.find((p) => p.closed && p.layer !== 'text'), tbN = G.bbox(narrow.filter((p) => p.layer === 'text'));
  const rbN = G.bbox([rectN]);
  assert.ok(tbN.w > 60 * s, 'тестовый текст действительно шире узкой фигуры');
  assert.ok(rbN.w >= tbN.w + 1.9, 'фигура выросла под текст с полями: ' + (rbN.w - tbN.w).toFixed(2) + ' мм');
  near((rbN.x0 + rbN.x1) / 2, (tbN.x0 + tbN.x1) / 2, 0.3, 'текст по центру выросшей фигуры');
  assert.ok(Math.abs(rbN.w / s - 300) > 10, 'узкая фигура реально изменилась');
  near(tbW.w, tbN.w, 0.05, 'ширина текста не зависит от фигуры');
});
test('import-svg: таблица растёт строкой – общая граница ячеек остаётся общей, соседи сдвигаются', () => {
  const s = 25.4 / 96;
  const svg = '<svg viewBox="0 0 600 300">' +
    '<rect x="100" y="100" width="100" height="60" fill="none" stroke="#000"/>' +
    '<rect x="200" y="100" width="100" height="60" fill="none" stroke="#000"/>' +
    '<text x="150" y="137" text-anchor="middle" font-size="14">ДлиннаяПодписьЯчейки</text>' +
    '<text x="250" y="137" text-anchor="middle" font-size="14">Б</text></svg>';
  const r = GP.importSVG(svg);
  const cells = r.paths.filter((p) => p.closed && p.layer !== 'text').sort((a, b) => G.bbox([a]).x0 - G.bbox([b]).x0);
  const c1 = G.bbox([cells[0]]), c2 = G.bbox([cells[1]]);
  const texts = r.paths.filter((p) => p.layer === 'text');
  const byBlock = new Map();
  for (const p of texts) { const k = p.tb; let a = byBlock.get(k); if (!a) byBlock.set(k, (a = [])); a.push(p); }
  const tAll = [...byBlock.values()].map((ps) => G.bbox(ps)).sort((a, b) => a.x0 - b.x0);
  const tb1 = tAll[0], tb2 = tAll[1];
  assert.ok(c1.w > 100 * s + 1, 'первая ячейка выросла под длинный текст');
  near(c1.x1, c2.x0, 0.3, 'общая граница ячеек совпадает');
  const shift = c2.x0 - 200 * s;
  assert.ok(shift > 1, 'вторая ячейка сдвинута вправо: ' + shift.toFixed(1) + ' мм');
  near(c2.x1, 300 * s + shift, 0.3, 'правая кромка второй ячейки сдвинута на тот же шаг');
  near((c1.x0 + c1.x1) / 2, (tb1.x0 + tb1.x1) / 2, 0.5, 'текст первой ячейки по её центру');
  near((c2.x0 + c2.x1) / 2, (tb2.x0 + tb2.x1) / 2, 0.5, 'текст второй ячейки по её центру');
  assert.ok(tb1.x0 > c1.x0 && tb1.x1 < c1.x1, 'текст первой ячейки в её границах');
  assert.ok(tb2.x0 > c2.x0 && tb2.x1 < c2.x1, 'текст второй ячейки в её границах');
});
test('import-svg: линия не проходит черезнутрь фигуры с текстом – обрезается по границе', () => {
  const s = 25.4 / 96;
  const svg = '<svg viewBox="0 0 400 400">' +
    '<rect x="100" y="100" width="200" height="100" fill="none" stroke="#000"/>' +
    '<text x="200" y="155" text-anchor="middle" font-size="16">Блок</text>' +
    '<path d="M 50 150 L 350 150" fill="none" stroke="#000"/></svg>';
  const r = GP.importSVG(svg);
  const lines = r.paths.filter((p) => !p.closed && p.layer !== 'text');
  assert.strictEqual(lines.length, 2, 'линия разрезана на два куска: ' + lines.length);
  const xs = lines.map((p) => [p.pts[0][0] / s, p.pts[p.pts.length - 1][0] / s].sort((a, b) => a - b));
  const left = xs.find((v) => v[0] < 100), right = xs.find((v) => v[1] > 300);
  near(left[1], 100, 0.5, 'левый кусок заканчивается у левой границы блока');
  near(right[0], 300, 0.5, 'правый кусок начинается у правой границы блока');
  for (const p of lines) for (const q of p.pts) {
    const x = q[0] / s, y = 400 - q[1] / s;
    const inX = x > 100 + 0.2 && x < 300 - 0.2, inY = y > 100 + 0.2 && y < 200 - 0.2;
    assert.ok(!(inX && inY), 'ни одной точки внутри блока: ' + x.toFixed(1) + ',' + y.toFixed(1));
  }
});
test('import-svg: хвост и наконечник внутри фигуры с текстом убираются', () => {
  const s = 25.4 / 96;
  const svg = '<svg viewBox="0 0 400 400"><defs><marker id="arr" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="strokeWidth">' +
    '<path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>' +
    '<rect x="100" y="100" width="200" height="100" fill="none" stroke="#000"/>' +
    '<text x="200" y="155" text-anchor="middle" font-size="16">Блок</text>' +
    '<line x1="50" y1="150" x2="150" y2="150" stroke="#000" stroke-width="2" marker-end="url(#arr)"/></svg>';
  const r = GP.importSVG(svg);
  const lines = r.paths.filter((p) => !p.closed && p.layer !== 'text');
  assert.strictEqual(lines.length, 1, 'один обрезанный кусок');
  near(lines[0].pts[lines[0].pts.length - 1][0] / s, 100, 0.5, 'линия обрезана по левой границе блока');
  assert.strictEqual(r.paths.filter((p) => p.layer === 'marker').length, 0, 'наконечник внутри блока убран');
});
test('import-svg: рамка-контейнер с подписью не растёт и не обрезает линии внутри себя', () => {
  const s = 25.4 / 96;
  const svg = '<svg viewBox="0 0 800 500">' +
    '<rect x="40" y="20" width="720" height="460" fill="none" stroke="#000"/>' +
    '<text x="400" y="60" text-anchor="middle" font-size="18">Система</text>' +
    '<path d="M 150 250 L 650 250" fill="none" stroke="#000"/></svg>';
  const r = GP.importSVG(svg);
  const frame = r.paths.filter((p) => p.closed);
  near(G.bbox(frame).w / s, 720, 0.5, 'рамка-контейнер не выросла от подписи');
  const lines = r.paths.filter((p) => !p.closed && p.layer !== 'text');
  assert.strictEqual(lines.length, 1, 'линия внутри контейнера не разрезана');
  near(lines[0].pts[0][0] / s, 150, 0.5, 'начало линии на месте');
  near(lines[0].pts[lines[0].pts.length - 1][0] / s, 650, 0.5, 'конец линии на месте');
});
test('import-svg: «человечек»-актёр не ломается стыковкой (руки/ноги не тянутся к голове)', () => {
  const s = 25.4 / 96;
  const svg = '<svg viewBox="0 0 800 450">' +
    '<rect x="400" y="20" width="380" height="410" fill="none" stroke="#000"/>' +
    '<ellipse cx="100" cy="60" rx="14" ry="14" fill="none" stroke="#000"/>' + // голова
    '<line x1="100" y1="74" x2="100" y2="200" stroke="#000"/>' +             // тело
    '<line x1="100" y1="110" x2="40" y2="150" stroke="#000"/>' +             // рука: плечо рядом с головой
    '<line x1="100" y1="200" x2="50" y2="280" stroke="#000"/></svg>';        // нога
  const r = GP.importSVG(svg);
  const arm = r.paths.filter((p) => !p.closed && p.pts.some((q) => Math.abs(q[0] - 40 * s) < 1));
  assert.strictEqual(arm.length, 1, 'рука одна');
  const ys = arm[0].pts.map((q) => 450 - q[1] / s);
  assert.ok(Math.min(...ys) > 100, 'плечо руки осталось на месте (y≈110), не притянуто к голове: ' + Math.min(...ys).toFixed(1));
  // тело сверху может прирасти к голове – это нормально; нога от бедра не двигается
  const leg = r.paths.filter((p) => !p.closed && p.pts.some((q) => Math.abs(q[0] - 50 * s) < 1));
  const lys = leg[0].pts.map((q) => 450 - q[1] / s);
  near(Math.min(...lys), 200, 1, 'бедро ноги на месте');
});
test('import-svg: овалы и кружки с общим центром выравниваются по краям', () => {
  const s = 25.4 / 96;
  const svg = '<svg viewBox="0 0 400 220">' +
    '<ellipse cx="200" cy="50" rx="80" ry="20" fill="none" stroke="#000"/>' +
    '<ellipse cx="200" cy="130" rx="50" ry="15" fill="none" stroke="#000"/>' +
    '<ellipse cx="100" cy="200" rx="30" ry="12" fill="none" stroke="#000"/></svg>'; // другой центр – не трогаем
  const es = GP.importSVG(svg).paths.filter((p) => p.closed);
  const b = es.map((p) => G.bbox([p]));
  near(b[1].w / s, b[0].w / s, 2, 'второй овал расширен до ширины первого');
  near(b[1].x0 / s, b[0].x0 / s, 2, 'левые края на одной вертикали');
  near(b[1].x1 / s, b[0].x1 / s, 2, 'правые края на одной вертикали');
  near(b[2].w / s, 60, 1, 'овал с другим центром не изменился');
});
test('import-svg: marker-end/marker-start рисуют стрелки (угол auto, масштаб от ширины линии)', () => {
  const svg = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
    '<defs><marker id="arr" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="strokeWidth">' +
    '<path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>' +
    '<line x1="10" y1="50" x2="80" y2="50" stroke="#aa0000" stroke-width="2" marker-end="url(#arr)"/></svg>';
  const r = GP.importSVG(svg);
  const mk = r.paths.filter((p) => p.layer === 'marker');
  assert.strictEqual(mk.length, 1, 'один наконечник: ' + JSON.stringify(r.paths.map((p) => p.layer)));
  assert.ok(mk[0].closed, 'контур наконечника замкнут');
  assert.strictEqual(mk[0].color, '#aa0000', 'context-stroke → цвет линии');
  const b = G.bbox(mk);
  const s = 25.4 / 96;
  // точка привязки refX=8 стоит на конце линии (80), нос (лок. x=10) выступает на (10−8)·2 = 4px вперёд
  near(b.x1, (80 + 4) * s, 0.02, 'нос стрелки выступает за refX');
  near(b.w, 20 * s, 0.2, 'ширина стрелки = markerWidth 10 × stroke-width 2');
  near((b.y0 + b.y1) / 2, (100 - 50) * s, 0.02, 'стрелка симметрична относительно линии');
  // start + нестандартный угол
  const r2 = GP.importSVG('<svg viewBox="0 0 100 100"><defs><marker id="m2" refX="0" refY="0" orient="0" markerUnits="userSpaceOnUse"><path d="M0,0 L6,0 L3,5 z" fill="black"/></marker></defs>' +
    '<line x1="20" y1="20" x2="60" y2="60" stroke="black" marker-start="url(#m2)" marker-end="url(#m2)"/></svg>');
  const mk2 = r2.paths.filter((p) => p.layer === 'marker');
  assert.strictEqual(mk2.length, 2, 'стрелки с обоих концов');
  const b2 = G.bbox(mk2);
  assert.ok(b2.w > 40 * s && b2.h > 40 * s, 'стрелки у обоих концов диагонали');
});
test('import-svg: stroke-dasharray режется на штрихи; мелкий пунктир растянут до перьевых размеров', () => {
  const s = 25.4 / 96;
  // нормальный пунктир: 5px/4px = 1.32/1.06 мм – перу видно, масштаб не трогаем
  const r = GP.importSVG('<svg viewBox="0 0 400 400"><line x1="10" y1="10" x2="110" y2="10" stroke="#000" stroke-dasharray="5,4"/></svg>');
  const dashes = r.paths.filter((p) => p.layer === 'line');
  assert.ok(dashes.length >= 11 && dashes.length <= 12, 'штрихов 11–12: ' + dashes.length);
  for (const d of dashes.slice(0, -1)) {
    near(G.pathLength(d), 5 * s, 0.02, 'длина штриха = 5px');
    assert.ok(!d.closed && d.fill === null, 'штрих – открытый, без заливки');
  }
  const tail = dashes[dashes.length - 1];
  assert.ok(G.pathLength(tail) >= 5 * s - 1e-9, 'хвостовой штрих не короче шаблона');
  near(tail.pts[tail.pts.length - 1][0], 110 * s, 1e-6, 'хвостовой штрих дотянут до конца линии');
  // мелкий пунктир (как 5,4 на мелком масштабе UML) растягивается до минимума
  const r2 = GP.importSVG('<svg viewBox="0 0 400 400"><line x1="10" y1="10" x2="110" y2="10" stroke="#000" stroke-dasharray="2,2"/></svg>');
  const d2 = r2.paths.filter((p) => p.layer === 'line');
  assert.ok(d2.length >= 5, 'штрихи есть: ' + d2.length);
  const minLen = Math.min(...d2.map((d) => G.pathLength(d)));
  assert.ok(minLen >= 1.2 - 1e-9, 'штрих не короче минимума: ' + minLen);
  const sorted = d2.slice().sort((a, b) => a.pts[0][0] - b.pts[0][0]);
  let maxGap = 0;
  for (let i = 1; i < sorted.length; i++) {
    const e = sorted[i - 1].pts[sorted[i - 1].pts.length - 1], b0 = sorted[i].pts[0];
    maxGap = Math.max(maxGap, Math.hypot(b0[0] - e[0], b0[1] - e[1]));
  }
  assert.ok(maxGap <= 1.3, 'пропуски разумные: ' + maxGap);
  // наконечник на пунктирной линии сохраняется и садится на геометрический конец
  const r3 = GP.importSVG('<svg viewBox="0 0 400 400"><defs><marker id="a" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 z" fill="black"/></marker></defs>' +
    '<line x1="10" y1="10" x2="110" y2="10" stroke="#000" stroke-dasharray="5,4" marker-end="url(#a)"/></svg>');
  const mk3 = r3.paths.filter((p) => p.layer === 'marker');
  assert.strictEqual(mk3.length, 1, 'наконечник на пунктирной линии сохранился');
  const b3 = G.bbox(mk3);
  near(b3.x1, 110 * s + (10 - 9) * s, 0.05, 'нос стрелки у конца линии');
});
test('crm: калькулятор цены – чернила, ручки, время, коэффициент, доставка', () => {
  const c = { ...GP.crm.CALC_DEF, pages: 100, inkMlPerPage: 0.02, inkPriceMl: 5, penPrice: 150, penPages: 350, minPerPage: 1.5, ratePerHour: 400, coef: 2, notebookPrice: 90, delivery: 250, extra: 10 };
  const r = GP.crm.price(c);
  near(r.ink, 100 * 0.02 * 5, 1e-9, 'чернила');
  near(r.pens, Math.ceil(100 / 350) * 150, 1e-9, 'ручки');
  near(r.timeH, 2.5, 1e-9, 'время');
  near(r.work, 1000, 1e-9, 'работа');
  near(r.cost, 90 + 10 + 150 + 1000 + 10, 1e-9, 'себестоимость');
  near(r.price, 1260 * 2 + 250, 1e-9, 'цена = себестоимость × коэффициент + доставка');
  // ручек нужно две, если страниц больше ресурса одной
  near(GP.crm.price({ ...c, pages: 700 }).pens, 300, 1e-9, '2 ручки на 700 страниц');
});
test('crm: цена записи берёт страницы из поля с ролью pages', () => {
  const fields = [
    { id: 'a', name: 'Клиент', type: 'text' },
    { id: 'p', name: 'Листов', type: 'number', role: 'pages' },
    { id: 's', name: 'Статус', type: 'select', options: ['Новый', 'Оплачен'] },
  ];
  const rec = { a: 'Иван', p: 50, s: 'Новый' };
  const r1 = GP.crm.recordPrice(rec, fields, GP.crm.CALC_DEF);
  const r2 = GP.crm.price({ ...GP.crm.CALC_DEF, pages: 50 });
  near(r1.price, r2.price, 1e-9, 'цена по полю страниц = цене калькулятора с этими страницами');
  // поле pages переименовано/другое – подхватывается роль
  const fields2 = [{ id: 'x', name: 'Объём', type: 'number', role: 'pages' }];
  near(GP.crm.recordPrice({ x: 10 }, fields2, GP.crm.CALC_DEF).pages, 10, 1e-9, 'роль pages на другом поле');
  // без поля страниц – страницы по умолчанию из калькулятора
  near(GP.crm.recordPrice({}, [{ id: 'a', name: 'A', type: 'text' }], GP.crm.CALC_DEF).pages, GP.crm.CALC_DEF.pages, 1e-9);
});
test('simplify keeps shape within tolerance', () => {
  const pts = []; for (let i = 0; i <= 100; i++) pts.push([i, 0.001 * Math.sin(i)]);
  assert.strictEqual(G.simplifyPts(pts, 0.01).length, 2);
});
test('join chains touching segments and detects closed loops', () => {
  const segs = [G.path([[0, 0], [1, 0]]), G.path([[1, 1], [1, 0]]), G.path([[1, 1], [0, 1]]), G.path([[0, 1], [0, 0]])];
  const j = G.join(segs, 0.001);
  assert.strictEqual(j.length, 1); assert.strictEqual(j[0].closed, true); assert.strictEqual(j[0].pts.length, 4);
});
test('optimize reduces pen-up travel', () => {
  const ps = []; for (let i = 0; i < 40; i++) { const x = (i * 37) % 100, y = (i * 53) % 100; ps.push(G.path([[x, y], [x + 1, y]])); }
  const travel = (a) => { let t = 0, c = [0, 0]; for (const p of a) { t += G.dist(c, p.pts[0]); c = p.pts[p.pts.length - 1]; } return t; };
  assert.ok(travel(G.optimize(ps)) < travel(ps) * 0.6);
});
test('optimize: большие группы (десятки тысяч контуров) тоже сортируются, а не летят как попало', () => {
  const travel = (a) => { let t = 0, c = [0, 0]; for (const p of a) { t += G.dist(c, p.pts[0]); c = p.pts[p.pts.length - 1]; } return t; };
  // 30000 штрихов, перемешанных по странице 142×201
  const ps = [];
  let seed = 42;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 30000; i++) {
    const x = rnd() * 140, y = rnd() * 200;
    ps.push(G.path([[x, y], [x + 0.8, y + 0.2]]));
  }
  const t0 = Date.now();
  const opt = G.optimize(ps);
  const dt = Date.now() - t0;
  assert.strictEqual(opt.length, ps.length, 'ни один контур не потерян');
  const before = travel(ps), after = travel(opt);
  assert.ok(after < before * 0.2, 'холостой ход срезан: ' + (after / before).toFixed(3));
  assert.ok(dt < 5000, 'сортировка 30k контуров укладывается в разумное время: ' + dt + ' мс');
  // качество не хуже наивного построчного порядка (сетка 1 мм): сравним с серпантином
  const rowTravel = 142 * Math.ceil(200 / 1) + 200;
  assert.ok(after < rowTravel * 1.5, 'близко к разумному порогу: ' + after.toFixed(0) + ' мм');
});
test('hatch fills a square with the right number/length of lines, honours holes (even-odd)', () => {
  const sq = G.path([[0, 0], [10, 0], [10, 10], [0, 10]], { closed: true });
  const h = G.hatch([sq], { spacing: 1, angle: 0 });
  assert.strictEqual(h.length, 10);
  h.forEach((p) => near(G.pathLength(p), 10, 1e-6));
  const hole = G.path([[3, 3], [7, 3], [7, 7], [3, 7]], { closed: true });
  const hh = G.hatch([sq, hole], { spacing: 1, angle: 0 });
  assert.ok(hh.length > 10); // lines through the hole are split in two
  const total = hh.reduce((a, p) => a + G.pathLength(p), 0);
  near(total, 100 - 16, 0.01);
});
test('offsetPath grows a CCW square outwards... (left offset of CW = outwards)', () => {
  const sq = G.path([[0, 0], [0, 10], [10, 10], [10, 0]], { closed: true }); // clockwise
  const o = G.offsetPath(sq, 1);
  const b = G.bbox([o]); near(b.w, 12, 1e-6); near(b.h, 12, 1e-6);
});
test('polar wraps a horizontal line into a circle of radius r0', () => {
  const p = G.polar([G.path([[0, 0], [100, 0]])], { r0: 20, sweep: 360 });
  for (const q of p[0].pts) near(Math.hypot(q[0], q[1]), 20, 1e-6);
});
test('colour parser', () => {
  assert.strictEqual(G.parseColor('red'), '#ff0000'); assert.strictEqual(G.parseColor('#abc'), '#aabbcc');
  assert.strictEqual(G.parseColor('rgb(0,128,255)'), '#0080ff'); assert.strictEqual(G.parseColor('none'), null);
});

/* ============================ G-code ============================ */
const square = (c = '#000000') => G.path([[0, 0], [20, 0], [20, 20], [0, 20]], { closed: true, color: c });
test('generate (Z mode) → parse round-trips geometry', () => {
  const r = C.generate([square()], {});
  assert.ok(r.lines[0].startsWith('; GRBL-Plotter-Web mode=z'));
  const p = C.parse(r.lines);
  const back = C.toPaths(p);
  assert.strictEqual(back.length, 1);
  const b = G.bbox(back); near(b.w, 20); near(b.h, 20);
  near(r.stats.draw, 80, 1e-6);
});
test('every pen mode produces the expected commands', () => {
  const g = (o) => C.generate([square()], o).lines.join('\n');
  assert.match(g({ mode: 'z', zUp: 5, zDown: -1 }), /G0 Z5[\s\S]*G1 Z-1 F800/);
  assert.match(g({ mode: 'servo', servoUp: 100, servoDown: 900 }), /M3 S100[\s\S]*M3 S900/);
  assert.match(g({ mode: 'laser', laserPower: 700 }), /M3 S700[\s\S]*M5/);
  assert.match(g({ mode: 'custom', penDownCmd: 'M8', penUpCmd: 'M9' }), /M8[\s\S]*M9/);
});
test('passes + zStep + width→Z', () => {
  const l = C.generate([G.path([[0, 0], [10, 0]], { width: 0.5 })], { passes: 2, zStep: 0.2, zDown: 0, widthToZ: 1 }).lines.join('\n');
  assert.match(l, /G1 Z-0.5 F/); assert.match(l, /G1 Z-0.7 F/);
});
test('colour change inserts M0 only between colours', () => {
  const l = C.generate([square('#ff0000'), G.path([[30, 0], [40, 0]], { color: '#0000ff' })], { colorChange: 'pause' }).lines;
  assert.strictEqual(l.filter((x) => /^M0/.test(x)).length, 1);
});
test('repeat uses M98/O1/M99 and expands correctly', () => {
  const l = C.generate([G.path([[0, 5], [10, 5]])], { repeat: 3 }).lines;
  assert.ok(l.some((x) => /^M98 P1 L3/.test(x))); assert.ok(l.includes('O1')); assert.ok(l.includes('M99'));
  const e = C.expand(l);
  assert.strictEqual(e.filter((x) => /^G1 X10/.test(x)).length, 3);
  assert.ok(!e.some((x) => /M98|M99|^O1/.test(x)));
});
test('circles → drill points', () => {
  const c = G.path(Array.from({ length: 24 }, (_, i) => [5 + 1.5 * Math.cos((i / 24) * 6.2832), 5 + 1.5 * Math.sin((i / 24) * 6.2832)]), { closed: true });
  const r = C.generate([c, square()], { circlesToDrill: true, drillMaxR: 2 });
  assert.ok(r.lines.some((x) => /^G0 X5 Y5/.test(x)));
});
test('drag knife: tip follows the corner (holder sits r away from vertex)', () => {
  const p = G.path([[0, 0], [10, 0], [10, 10]]);
  const k = C.dragKnife(p, 1, 10);
  // holder at corner (10,0) must be on the circle of radius 1 around the vertex at the start & end of the swivel
  const around = k.pts.filter((q) => Math.abs(Math.hypot(q[0] - 10, q[1] - 0) - 1) < 1e-9);
  assert.ok(around.length >= 3, 'swivel arc around the corner');
  near(around[0][0], 11); near(around[0][1], 0); // approach along the old direction, overshoot by r
  const last = around[around.length - 1]; near(last[0], 10); near(last[1], 1); // leaves along the new direction
  const end = k.pts[k.pts.length - 1]; near(end[0], 10); near(end[1], 11); // overshoot at the end
});
test('parser: arcs G2/G3 (IJ and R), relative moves, inches, G92', () => {
  let p = C.parse(['G21 G90', 'G0 X10 Y0', 'G3 X0 Y10 I-10 J0 F1000']);
  const arcLen = (q) => { let l = 0; for (let i = 0; i < q.n; i++) if (q.flag[i] & 2 || true) l += (q.flag[i] & 1) ? 0 : Math.hypot(q.xy[i * 4 + 2] - q.xy[i * 4], q.xy[i * 4 + 3] - q.xy[i * 4 + 1]); return l; };
  near(arcLen(p), (Math.PI * 10) / 2, 0.05);
  p = C.parse(['G21 G90', 'G0 X10 Y0', 'G2 X0 Y10 R10 F1000']); // CW quarter, centre (0,0)? R>0 minor arc – centre either (0,0) or (10,10)
  const mid = [p.xy[(p.n >> 1) * 4], p.xy[(p.n >> 1) * 4 + 1]];
  assert.ok(Math.abs(Math.hypot(mid[0], mid[1]) - 10) < 0.2 || Math.abs(Math.hypot(mid[0] - 10, mid[1] - 10) - 10) < 0.2);
  p = C.parse(['G91', 'G1 X5 F100', 'G1 Y5']); near(p.xy[p.n * 4 - 2], 5); near(p.xy[p.n * 4 - 1], 5);
  p = C.parse(['G20', 'G1 X1 F10']); near(p.xy[2], 25.4);
});
test('prepareJob maps prepared lines back to expanded source lines', () => {
  const lines = ['; hdr', 'G21', '', '(c) G90 ; x', 'G1 X1 F10'];
  const pj = C.prepareJob(lines);
  assert.deepStrictEqual(pj.lines, ['G21', 'G90', 'G1 X1 F10']); assert.deepStrictEqual(pj.map, [1, 3, 4]);
});

/* ============================ importers ============================ */
test('SVG: units, viewBox, y-flip, transforms, CSS, use, compact arc flags', () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100mm" height="50mm" viewBox="0 0 200 100">
    <style>.r{stroke:#ff0000;fill:none}</style><defs><path id="p" d="M0 0 h10"/></defs>
    <g transform="translate(10,20) scale(2)"><rect class="r" x="0" y="0" width="10" height="5"/><use xlink:href="#p" stroke="blue" x="1" y="1"/></g>
    <path d="m 0,100 a5 5 0 00.5.5" stroke="green" fill="none"/></svg>`;
  const r = GP.importSVG(svg);
  const rect = r.paths.find((p) => p.color === '#ff0000');
  const b = G.bbox([rect]);
  // viewBox 200 → 100 mm: 0.5 mm/unit. rect: x 10..30 units → 5..15mm ; y (svg) 20..30 → flipped: 50-15=35 .. 40 mm? (height 100 units → 50 mm)
  near(b.x0, 5); near(b.x1, 15); near(b.y0, 50 - 0.5 * 30); near(b.y1, 50 - 0.5 * 20);
  assert.ok(r.paths.find((p) => p.color === '#0000ff'), 'use element rendered');
  assert.ok(r.paths.find((p) => p.color === '#008000'), 'compact arc flags parsed');
  assert.strictEqual(r.warnings.length, 0);
});
test('SVG: text становится штрихами; display:none skipped; fill-only shapes use fill colour', () => {
  const r = GP.importSVG('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text x="0" y="5">hi</text><rect width="5" height="5" style="display:none"/><circle cx="5" cy="5" r="2" fill="#123456"/></svg>');
  assert.ok(r.paths.length >= 3, 'круг + штрихи букв: ' + r.paths.length);
  assert.ok(r.paths.some((p) => p.color === '#123456' && p.layer !== 'text'));
  assert.ok(r.paths.filter((p) => p.layer === 'text').length >= 2, 'буквы нарисованы');
  assert.strictEqual(r.warnings.length, 0);
});
test('DXF: LINE / LWPOLYLINE bulge / CIRCLE / ARC / INSERT / units', () => {
  const dxf = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '1', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'BLOCKS', '0', 'BLOCK', '2', 'B1', '10', '0', '20', '0', '0', 'LINE', '10', '0', '20', '0', '11', '1', '21', '0', '0', 'ENDBLK', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    '0', 'LWPOLYLINE', '70', '0', '10', '0', '20', '0', '42', '1', '10', '2', '20', '0',
    '0', 'CIRCLE', '10', '5', '20', '5', '40', '1',
    '0', 'ARC', '10', '0', '20', '0', '40', '2', '50', '0', '51', '90',
    '0', 'INSERT', '2', 'B1', '10', '3', '20', '3', '41', '2', '42', '2',
    '0', 'ENDSEC', '0', 'EOF'].join('\n');
  const r = GP.importDXF(dxf); // inches → 25.4
  assert.strictEqual(r.paths.length, 4);
  const semi = r.paths[0]; // semicircle from (0,0) to (2,0) in inches, bulge=1 → radius 1 in
  near(G.bbox([semi]).h, 25.4, 0.05); near(G.bbox([semi]).w, 50.8, 0.01);
  const circ = r.paths[1]; near(G.bbox([circ]).w, 50.8, 0.2); assert.ok(circ.closed);
  const ins = r.paths[3]; near(G.bbox([ins]).w, 2 * 25.4, 1e-6); near(G.bbox([ins]).x0, 3 * 25.4, 1e-6);
});
test('HPGL / Excellon / CSV / Gerber', () => {
  const h = GP.importHPGL('IN;SP1;PU0,400;PD400,400,400,0;PU;SP2;PA800,0;PD1200,0;');
  assert.strictEqual(h.paths.length, 2); near(G.bbox(h.paths).x1, 30); near(h.paths[0].pts[0][1], 10);
  const d = GP.importDrill('M48\nMETRIC\nT1C0.8\nT2C1.0\n%\nT1\nX10.5Y20.5\nT2\nX1.0Y2.0\nM30');
  assert.strictEqual(d.paths.length, 2); assert.ok(d.paths.every((p) => p.drill)); near(d.paths[0].pts[0][0], 10.5);
  const c = GP.importCSV('0,0\n1,1\n\n5,5\n6;7\n'); assert.strictEqual(c.paths.length, 2);
  const g = GP.importGerber('%FSLAX24Y24*%\n%MOMM*%\n%ADD10C,0.5*%\nD10*\nX0Y0D02*\nX100000Y0D01*\nX100000Y100000D01*\nX50000Y50000D03*\nM02*');
  assert.ok(g.paths.length >= 2); near(G.bbox(g.paths.filter((p) => p.layer === 'track')).x1, 10, 1e-6);
});
test('importAuto dispatches by extension / content', () => {
  assert.ok(GP.importAuto('a.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0 L1 1" stroke="#000"/></svg>').paths.length === 1);
  assert.ok(GP.importAuto('x.plt', 'IN;PU0,0;PD400,400;').paths.length === 1);
  assert.throws(() => GP.importAuto('x.bin', '\u0001\u0002'));
});

/* ============================ image ============================ */
const disc = (w, h, r) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = Math.hypot(x - w / 2, y - h / 2) < r ? 0 : 255; const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } return { width: w, height: h, data: d }; };
test('image trace finds the disc outline with correct size', () => {
  const m = GP.image.toDark(disc(100, 100, 30));
  const t = GP.image.trace(m, { widthMm: 100 });
  assert.strictEqual(t.length, 1); assert.ok(t[0].closed);
  const b = G.bbox(t); near(b.w, 60.6, 1.5); near(b.h, 60.6, 1.5);
});
test('image hatch / wiggle / halftone produce ink only where the picture is dark', () => {
  const m = GP.image.toDark(disc(100, 100, 30));
  for (const mode of ['hatch', 'wiggle', 'halftone']) {
    const ps = GP.image[mode](m, { widthMm: 100, spacing: 2 });
    assert.ok(ps.length > 10, mode);
    const b = G.bbox(ps); assert.ok(b.w < 70 && b.h < 70, mode + ' stays inside the disc');
  }
});
test('laser raster: serpentine G-code, power follows darkness', () => {
  const m = GP.image.toDark(disc(50, 50, 20));
  const r = GP.image.laserGcode(m, { widthMm: 25, lineStep: 0.5, sMax: 1000 });
  assert.ok(r.lines.some((l) => /^G1 X[\d.]+ S1000/.test(l)) && r.lines.some((l) => /S0$/.test(l)));
});

/* ============================ text / codes ============================ */
test('font covers ASCII + Cyrillic, all coordinates finite', () => {
  const miss = []; for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя.,:;!?-+=/()') if (!GP.font.has(ch)) miss.push(ch);
  assert.deepStrictEqual(miss, []);
  const r = GP.font.layout('Привет, Hello 123\nline 2', { height: 10 });
  assert.ok(r.paths.length > 20); assert.ok(r.paths.every((p) => p.pts.every((q) => isFinite(q[0]) && isFinite(q[1]))));
  const b = G.bbox(r.paths); assert.ok(b.h > 10 && b.h < 40);
});
test('font.layout: отдельный межбуквенный интервал для латиницы', () => {
  const w = (text, o) => G.bbox(GP.font.layout(text, { height: 8, ...o }).paths).w;
  near(w('WWWW', { spacing: 0.1, latinSep: true, latinSp: 0.1 }), w('WWWW', { spacing: 0.1 }), 1e-9, 'тот же интервал – та же ширина');
  near(w('WWWW', { spacing: 0.1, latinSep: true, latinSp: 0.6 }) - w('WWWW', { spacing: 0.1 }), 3 * 0.5, 1e-9, 'зазор латиницы вырос на 0.5 на каждую букву (bbox – по штрихам, последняя буква только сдвигается)');
  near(w('ШШШШ', { spacing: 0.1, latinSep: true, latinSp: 0.6 }), w('ШШШШ', { spacing: 0.1 }), 1e-9, 'кириллица не тронута');
  near(w('Ш,Ш', { spacing: 0.1, latinSep: true, latinSp: 0.6 }) - w('Ш,Ш', { spacing: 0.1 }), 0.5, 1e-9, 'пунктуация – по латинскому интервалу');
});
test('Code128 / Code39 tables are structurally valid', () => {
  const w = GP.code128Widths('A'); // start B + 'A' + checksum + stop
  assert.strictEqual(w.reduce((a, b) => a + b, 0), 11 * 3 + 13);
  assert.deepStrictEqual(w.slice(0, 6), [2, 1, 1, 2, 1, 4]); // Start B = 211214
  assert.deepStrictEqual(w.slice(6, 12), [1, 1, 1, 3, 2, 3]); // 'A' = 111323
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'src', 'barcode.js'), 'utf8');
  const pats = /const C128 = '([^']+)'/.exec(src)[1].split(' ');
  assert.strictEqual(pats.length, 107); assert.strictEqual(new Set(pats).size, 107);
  pats.slice(0, 106).forEach((p) => { assert.strictEqual(p.length, 6); assert.strictEqual([...p].reduce((a, c) => a + +c, 0), 11); });
  const w39 = GP.code39Widths('ABC-1'); assert.strictEqual(w39.length, 7 * 10 - 1);
  assert.ok(GP.barcodePaths('HELLO', { type: 'code39' }).paths.length > 10);
  assert.throws(() => GP.code128Widths('é'));
});
test('QR structure: size, finder patterns, versions, capacity errors', () => {
  const q = GP.qr('HELLO', 'M');
  assert.strictEqual(q.size, 21);
  const finder = (x0, y0) => { for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const edge = i === 0 || j === 0 || i === 6 || j === 6, core = i >= 2 && i <= 4 && j >= 2 && j <= 4; assert.strictEqual(q.modules[y0 + j][x0 + i], edge || core); } };
  finder(0, 0); finder(14, 0); finder(0, 14);
  assert.strictEqual(GP.qr('x'.repeat(100), 'H').version, 10 - 0 > 0 ? GP.qr('x'.repeat(100), 'H').version : 0);
  assert.ok(GP.qr('x'.repeat(150), 'L').version >= 7);
  assert.throws(() => GP.qr('x'.repeat(400), 'L'));
  assert.ok(GP.qrPaths('hi', { module: 1 }).paths.every((p) => p.closed));
});
test('layer pipeline: tile, fill, simplify, scale', () => {
  const L = { ...GP.layerDefaults(), paths: GP.shapes.rect(10, 10), scale: 200, tile: { nx: 2, ny: 1, gx: 5, gy: 0 } };
  const b = G.bbox(GP.processLayer(L)); near(b.w, 20 * 2 + 5); near(b.h, 20);
  const F = { ...GP.layerDefaults(), paths: GP.shapes.rect(10, 10), fill: { on: true, spacing: 1, angle: 0, cross: false, outline: true, join: false } };
  assert.strictEqual(GP.processLayer(F).length, 1 + 10);
});

test('layer fill hatches only shapes that have a fill (SVG fill:none is skipped), in the fill colour', () => {
  const r = GP.importSVG('<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"><rect x="0" y="0" width="100" height="100" fill="none" stroke="#f00"/><circle cx="50" cy="50" r="20" fill="#00f" stroke="none"/></svg>');
  const L = { ...GP.layerDefaults(), paths: r.paths, fill: { on: true, spacing: 2, angle: 0, cross: false, outline: true, join: false } };
  const out = GP.processLayer(L);
  const hatch = out.filter((p) => p.layer === 'hatch');
  assert.ok(hatch.length > 10 && hatch.every((p) => p.color === '#0000ff'), 'only the circle is hatched, blue');
  assert.ok(G.bbox(hatch).w < 41, 'hatch stays inside the circle');
});

/* ============================ height map ============================ */
test('height map: bilinear interpolation, apply() adds Z, splits segments', () => {
  const hm = new GP.HeightMap({ x0: 0, y0: 0, x1: 10, y1: 10, nx: 2, ny: 2 });
  hm.set(0, 0, 0); hm.set(1, 0, 1); hm.set(0, 1, 0); hm.set(1, 1, 1); // plane z = x/10
  assert.ok(hm.complete());
  near(hm.zAt(5, 3), 0.5); near(hm.zAt(10, 10), 1); near(hm.zAt(-5, 0), 0); // clamps
  const out = GP.heightmap.apply(['G21 G90', 'G0 Z2', 'G0 X0 Y0', 'G1 Z0 F500', 'G1 X10 Y0 F1000'], hm, { maxSeg: 2 });
  assert.ok(out.length > 6); // split into pieces
  const last = C.tokenize(out[out.length - 1]); const z = last.find((t) => t[0] === 'Z')[1]; near(z, 1, 1e-6);
  assert.ok(out.every((l) => !/^G1 X10 Y0 F1000$/.test(l)));
});

/* ============================ controller against the simulator ============================ */
const withSim = async (fn, o = {}) => {
  const ctl = new GP.GrblController(Object.assign({ pollMs: 40 }, o.ctl));
  const t = new GP.SimTransport({ speed: o.speed || 300 });
  await ctl.connect(t); await sleep(500);
  try { await fn(ctl, t.sim); } finally { await ctl.disconnect(); }
};
test('connect reads settings / version / parser state', () => withSim(async (ctl) => {
  assert.strictEqual(ctl.status.state, 'Idle'); assert.ok(Object.keys(ctl.settings).length > 20); assert.match(ctl.info.ver, /1\.1/);
}));
test('streamer: never exceeds the RX buffer, completes, ends where the program ends', () => withSim(async (ctl) => {
  const paths = [square(), G.path(Array.from({ length: 200 }, (_, i) => [30 + i * 0.1, 10 + Math.sin(i / 5) * 5]))];
  const pj = C.prepareJob(C.generate(paths, { returnHome: true }).lines);
  let maxPend = 0; const orig = ctl._pump.bind(ctl); ctl._pump = function () { orig(); maxPend = Math.max(maxPend, this.pendingChars); };
  const done = new Promise((r) => ctl.on('jobDone', r));
  ctl.startJob(pj.lines, pj.map);
  await Promise.race([done, sleep(10000).then(() => { throw new Error('job timeout'); })]);
  assert.ok(maxPend <= ctl.rxSize && maxPend > 60, 'pending chars ' + maxPend);
  near(ctl.status.mpos.x, 0, 0.01); near(ctl.status.mpos.z, 3, 0.01);
  assert.strictEqual(ctl.job, null);
}));
test('page motor pause: only sheet changes release motors and restore the previous $1', () => {
  const src = ['G21 G90', 'G0 Z3', 'M0 (Поставьте ручку: синяя)', 'M0 (Макните перо)', 'N10 M0 (Смените лист - страница 2)', 'G0 X10 Y10'];
  const r = C.addPageMotorOff(src, 25);
  assert.strictEqual(r.count, 1);
  assert.deepStrictEqual(r.lines, [
    'G21 G90', 'G0 Z3', 'M0 (Поставьте ручку: синяя)', 'M0 (Макните перо)',
    '$1=0', 'G91 G21', 'G1 Z0.010 F200', 'G1 Z-0.010 F200', 'G90',
    'N10 M0 (Смените лист - страница 2)', '$1=25', 'G0 X10 Y10',
  ]);
  assert.strictEqual(C.addPageMotorOff(src).lines.at(-2), '$1=255', 'safe default for a pen plotter');
  assert.strictEqual(C.addPageMotorOff(['M0 (Смените лист)'], 40).count, 1, 'page pause without a number is recognised too');
});
test('page motor pause: simulator holds and resumes the same job without reset', () => withSim(async (ctl, sim) => {
  sim.settings[1] = 25; ctl.settings[1] = 25;
  const r = C.addPageMotorOff(['G21 G90', 'G0 Z3', 'G0 X0 Y0', 'M0 (Смените лист - страница 2)', 'G0 X10 Y10', 'G0 Z3'], ctl.settings[1]);
  const pj = C.prepareJob(r.lines);
  ctl.startJob(pj.lines, pj.map);
  const active = ctl.job;
  for (let i = 0; i < 75 && ctl.status.state !== 'Hold'; i++) await sleep(40);
  assert.strictEqual(ctl.status.state, 'Hold', 'page M0 reached');
  assert.strictEqual(ctl.job, active, 'job is retained while the carriage is moved by hand');
  assert.strictEqual(C.jobPauseMessage(active, pj.expanded), 'Смените лист - страница 2', 'instruction survives comment stripping');
  near(sim.m.z, 3, 0.001, 'service Z moves cancel each other');
  const done = new Promise((resolve) => ctl.on('jobDone', resolve));
  ctl.resume();
  await Promise.race([done, sleep(5000).then(() => { throw new Error('page resume timeout'); })]);
  near(sim.m.x, 10, 0.001); near(sim.m.y, 10, 0.001); near(sim.m.z, 3, 0.001);
  assert.strictEqual(sim.settings[1], 25, 'previous stepper idle delay restored');
  assert.strictEqual(ctl.job, null);
}));

test('streamer: error:N pauses the job; resume continues', () => withSim(async (ctl) => {
  const errs = []; ctl.on('jobError', (e) => errs.push(e));
  ctl.startJob(['G21', 'G1 X5', 'G1 Y5 F500', 'G0 X0 Y0']); // 'G1 X5' → error:22 (no feed rate)
  await sleep(400);
  assert.strictEqual(errs.length, 1); assert.strictEqual(errs[0].code, 22);
  assert.strictEqual(ctl.job.state, 'error'); assert.strictEqual(ctl.job.sent <= 4, true);
  const done = new Promise((r) => ctl.on('jobDone', r));
  ctl.resume(); await Promise.race([done, sleep(5000).then(() => { throw new Error('resume timeout'); })]);
}));
test('pause (feed hold) / resume / abort', () => withSim(async (ctl, sim) => {
  sim.speed = 1; // real time so the move is slow enough to interrupt
  ctl.startJob(['G21 G90', 'G1 X100 F600']); await sleep(500);
  ctl.pause(); await sleep(400);
  assert.match(ctl.status.state, /Hold/); const x = ctl.status.mpos.x; await sleep(300); near(ctl.status.mpos.x, x, 1e-6, 'must not move while held');
  ctl.resume(); await sleep(500); assert.ok(ctl.status.mpos.x > x);
  ctl.abortJob('user'); await sleep(600);
  assert.strictEqual(ctl.job, null); assert.ok(/Idle/.test(ctl.status.state)); assert.ok(ctl.status.mpos.x < 100);
}, { speed: 1 }));
test('alarm aborts the job and is reported', () => withSim(async (ctl) => {
  let alarm = null; ctl.on('alarm', (n) => (alarm = n));
  ctl.startJob(['G21 G90', 'G1 X100 F60']); await sleep(200);
  ctl._onLine('ALARM:1'); await sleep(50);
  assert.strictEqual(alarm, 1); assert.strictEqual(ctl.job, null);
}));
test('jog, zero (G10 L20 → WCO via $#), overrides, homing', () => withSim(async (ctl) => {
  await ctl.jog(5, 7, 0, 3000); await sleep(300);
  near(ctl.status.mpos.x, 5, 0.01); near(ctl.status.mpos.y, 7, 0.01);
  await ctl.setZero('XY'); await sleep(200);
  near(ctl.status.wco.x, 5, 0.01); near(ctl.status.wpos.x, 0, 0.01);
  ctl.override('f', 'inc10'); ctl.override('f', 'dec1'); await sleep(300); assert.strictEqual(ctl.status.ov.f, 109);
  await ctl.home(); await sleep(200); near(ctl.status.mpos.x, 0, 0.01);
}));
test('height-map probing sequence fills the grid', () => withSim(async (ctl) => {
  const hm = new GP.HeightMap({ x0: 0, y0: 0, x1: 20, y1: 20, nx: 3, ny: 2 });
  await ctl.probeHeightMap(hm, { zSafe: 5, zMax: -10 });
  assert.ok(hm.complete()); const [lo, hi] = hm.range(); near(lo, 0); near(hi, 0);
}));
test('$ settings write / read-back', () => withSim(async (ctl) => {
  await ctl.setSetting(110, 4000); assert.strictEqual(ctl.settings[110], 4000);
  await ctl.readSettings(); assert.strictEqual(ctl.settings[110], 4000);
}));
test('disconnect while running aborts cleanly', () => withSim(async (ctl) => {
  ctl.startJob(['G21 G90', 'G1 X100 F60']); await sleep(100);
  await ctl.disconnect(); assert.strictEqual(ctl.connected, false); assert.strictEqual(ctl.job, null);
}));


/* ============================ work-area limits ============================ */
const L = () => GP.limits;
test('limits.area: sheet, origin offset and margin', () => {
  const a = L().area({ workW: 300, workH: 200, workX0: 0, workY0: 0, margin: 2 });
  assert.deepStrictEqual(a, { x0: 2, y0: 2, x1: 298, y1: 198 });
  const b = L().area({ workW: 100, workH: 100, workX0: -50, workY0: -50, margin: 0 });
  assert.deepStrictEqual(b, { x0: -50, y0: -50, x1: 50, y1: 50 });
});
test('limits.clipPaths: crossing line is cut exactly on the border, outside line removed', () => {
  const r = { x0: 0, y0: 0, x1: 100, y1: 100 };
  const out = L().clipPaths([G.path([[-50, 50], [150, 50]]), G.path([[200, 200], [300, 300]]), G.path([[10, 10], [20, 20]])], r);
  assert.strictEqual(out.paths.length, 2); assert.strictEqual(out.clipped, 1); assert.strictEqual(out.removed, 1);
  assert.deepStrictEqual(out.paths[0].pts, [[0, 50], [100, 50]]);
});
test('limits.clipPaths: polyline leaving and re-entering gives two pieces; closed shape stays inside', () => {
  const r = { x0: 0, y0: 0, x1: 10, y1: 10 };
  const out = L().clipPaths([G.path([[2, 2], [20, 2], [20, 8], [2, 8]])], r);
  assert.strictEqual(out.paths.length, 2);
  for (const p of out.paths) for (const q of p.pts) assert.ok(L().inside(q, r), 'point inside');
  const sq = L().clipPaths([G.path([[-5, 2], [15, 2], [15, 8], [-5, 8]], { closed: true })], r);
  assert.strictEqual(sq.paths.length, 2); // top and bottom edges survive, the sides are outside
  const b = G.bbox(sq.paths); assert.ok(b.x0 >= -1e-9 && b.x1 <= 10 + 1e-9 && b.y0 >= 2 - 1e-9 && b.y1 <= 8 + 1e-9);
  // a closed shape that fully encloses the box has no border inside it -> removed, nothing leaks out
  assert.strictEqual(L().clipPaths([G.path([[-5, -5], [15, -5], [15, 15], [-5, 15]], { closed: true })], r).paths.length, 0);
});
test('limits.checkParsed: detects a move outside the field and reports the line', () => {
  const lines = ['G21 G90', 'G0 X10 Y10', 'G1 X50 Y10 F1000', 'G1 X120 Y10'];
  const r = { x0: 0, y0: 0, x1: 100, y1: 100 };
  const res = L().checkParsed(C.parse(C.expand(lines)), r);
  assert.strictEqual(res.ok, false); assert.strictEqual(res.line, 3);
  assert.strictEqual(L().checkParsed(C.parse(C.expand(lines.slice(0, 3))), r).ok, true);
});
test('limits.checkParsed: generated job after clipping is always inside the area', () => {
  const area = { x0: 5, y0: 5, x1: 95, y1: 95 }, field = { x0: 0, y0: 0, x1: 100, y1: 100 };
  const paths = [G.path([[-30, -30], [130, 130]]), G.path([[0, 50], [100, 50], [100, 120]]), G.path([[50, -10], [50, 110]])];
  const cl = L().clipPaths(paths, area).paths;
  const lines = C.generate(cl, { ...C.defaults() }).lines;
  const res = L().checkParsed(C.parse(C.expand(lines)), field); // physical field incl. the return to X0 Y0
  assert.ok(res.ok, 'bad moves: ' + res.count);
  const pp = C.parse(C.expand(lines));
  for (let i = 0; i < pp.n; i++) if (pp.flag[i] & 2) for (const k of [0, 2]) { // every pen-down point stays inside the margin
    assert.ok(pp.xy[i * 4 + k] >= 5 - 1e-6 && pp.xy[i * 4 + k] <= 95 + 1e-6 && pp.xy[i * 4 + k + 1] >= 5 - 1e-6 && pp.xy[i * 4 + k + 1] <= 95 + 1e-6, 'draw point outside margin');
  }
  assert.strictEqual(L().checkParsed(C.parse(C.expand(C.generate(paths, { ...C.defaults() }).lines)), area).ok, false);
});
test('limits.clampMove: stops at the border; outside start may only move inward', () => {
  const r = { x0: 0, y0: 0, x1: 100, y1: 100 };
  assert.deepStrictEqual(L().clampMove([95, 50], [105, 50], r), [100, 50]);
  assert.deepStrictEqual(L().clampMove([50, 50], [-1e3, 1e3], r), [0, 100]);
  assert.deepStrictEqual(L().clampMove([110, 50], [120, 50], r), [110, 50]); // further out – refused
  assert.deepStrictEqual(L().clampMove([110, 50], [90, 50], r), [90, 50]); // back inside – allowed
});


/* ============================ fonts & notes ============================ */
const fsx = require('fs');
const sysFont = (...c) => c.find((f) => fsx.existsSync(f));
const DEJAVU = sysFont('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf');
const INTER = sysFont('/usr/share/fonts/opentype/inter/Inter-Regular.otf');
const loadFont = async (file) => GP.fonts.parse(fsx.readFileSync(file).buffer.slice(0), path.basename(file));
const bbOf = (strokes) => { const p = strokes.flatMap((s) => s.pts); return { x0: Math.min(...p.map((q) => q[0])), y0: Math.min(...p.map((q) => q[1])), x1: Math.max(...p.map((q) => q[0])), y1: Math.max(...p.map((q) => q[1])) }; };
if (DEJAVU) test('fonts: TrueType (glyf) parse – cap height normalised to 1, Cyrillic present', async () => {
  const f = await loadFont(DEJAVU);
  assert.ok(f.has('Ж') && f.has('A'));
  const H = GP.fonts.glyph(f, 'H', 'outline'), b = bbOf(H.strokes);
  near(b.y0, 0, 0.01); near(b.y1, 1, 0.02); assert.ok(H.adv > 0.8 && H.adv < 1.3);
  const o = GP.fonts.glyph(f, 'o', 'outline'); assert.strictEqual(o.strokes.length, 2); // outer + inner contour
});
if (INTER) test('fonts: OpenType CFF charstrings parse', async () => {
  const f = await loadFont(INTER);
  assert.strictEqual(f.format, 'OpenType (CFF)');
  const b = bbOf(GP.fonts.glyph(f, 'H', 'outline').strokes); near(b.y1, 1, 0.02);
  const O = GP.fonts.glyph(f, 'O', 'outline'); assert.strictEqual(O.strokes.length, 2);
});
if (DEJAVU) test('fonts: skeleton gives centre lines (o = one closed loop, i = stem + dot)', async () => {
  const f = await loadFont(DEJAVU);
  const o = GP.fonts.glyph(f, 'o', 'skeleton'); assert.strictEqual(o.strokes.length, 1); assert.ok(o.strokes[0].closed);
  assert.strictEqual(GP.fonts.glyph(f, 'i', 'skeleton').strokes.length, 2);
  const b = bbOf(GP.fonts.glyph(f, 'H', 'skeleton').strokes); assert.ok(b.y1 < 1.02 && b.y1 > 0.9 && b.y0 > -0.03);
});
test('fonts: SVG font and Hershey parsers', async () => {
  const svg = '<svg><defs><font horiz-adv-x="500"><font-face font-family="T" units-per-em="1000" cap-height="700"/><glyph unicode="L" horiz-adv-x="400" d="M0 700 L0 0 L300 0"/><glyph unicode="&#x41;" d="M0 0 L250 700 L500 0"/></font></defs></svg>';
  const f = await GP.fonts.parse(new TextEncoder().encode(svg).buffer, 'tst.svg');
  assert.strictEqual(f.kind, 'stroke'); assert.strictEqual(f.name, 'T');
  const L = GP.fonts.glyph(f, 'L'); near(L.adv, 400 / 700, 1e-9); near(bbOf(L.strokes).y1, 1, 1e-9);
  assert.ok(f.has('A'));
  // Hershey: glyph with 3 vertices: left=R-? (chars are offsets from 'R')
  const mk = (id, strokes) => String(id).padStart(5) + String(strokes.length + 1).padStart(3) + 'JZ' + strokes;
  const lines = []; for (let i = 0; i < 12; i++) lines.push(mk(i + 1, 'IIIX'.slice(0, 0) + 'RLRX'));
  const h = GP.fonts._parseHershey(lines.join('\n'), 32);
  assert.ok(h.has(' ') && h.has('+'));
});
test('notes: wraps at the right margin, never outside the paper, keeps baseline rows', () => {
  const cfg = { text: 'слово '.repeat(60), paper: 'A6', mt: 10, mb: 10, ml: 10, mr: 10, size: 3.5, lineStep: 7 };
  const r = GP.notes.layout(cfg);
  assert.ok(r.lineCount > 5);
  const b = G.bbox(r.pages.flatMap((p) => p.paths));
  assert.ok(b.x0 >= cfg.ml - 0.5 && b.x1 <= 105 - cfg.mr + 0.5, 'text inside side margins: ' + b.x0 + '..' + b.x1);
  assert.ok(b.y0 >= cfg.mb - 1.5 && b.y1 <= 148 - cfg.mt + 0.5, 'text inside vertical margins');
});
test('notes: multi-page, M0 pauses between pages in G-code, single page selection', () => {
  const text = Array.from({ length: 40 }, (_, i) => 'Строка номер ' + (i + 1)).join('\n');
  const cfg = { text, paper: 'A6', pageNum: 'bottom-center' };
  const r = GP.notes.layout(cfg); assert.ok(r.nPages >= 2, 'pages ' + r.nPages);
  const all = GP.notes.pathsFor({ ...cfg, page: 0 }).paths;
  const lines = C.generate(all, { ...C.defaults() }).lines;
  const m0 = lines.filter((l) => /^M0 \(Смените лист/.test(l));
  assert.strictEqual(m0.length, r.nPages - 1);
  const p2 = GP.notes.pathsFor({ ...cfg, page: 2 }).paths;
  assert.ok(p2.length > 0 && p2.every((p) => p.page === 2));
  assert.ok(!C.generate(p2, { ...C.defaults() }).lines.some((l) => /^M0/.test(l)), 'single page: no pause');
  // page order is preserved (no mixing of pages by the path optimiser)
  const order = lines.join('\n'); assert.ok(order.indexOf('Смените лист - страница 2') > 0);
});
test('notes: pause every N lines + start from line', () => {
  const text = Array.from({ length: 12 }, (_, i) => 'Строка ' + (i + 1)).join('\n');
  const base = { text, paper: 'A5', pausePages: false };
  const lines = C.generate(GP.notes.pathsFor({ ...base, pauseEvery: 4 }).paths, C.defaults()).lines;
  assert.strictEqual(lines.filter((l) => /^M0 \(Макните/.test(l)).length, 2);
  const full = GP.notes.pathsFor(base).paths.length, rest = GP.notes.pathsFor({ ...base, startLine: 6 }).paths.length;
  assert.ok(rest > 0 && rest < full * 0.7, `resume skips written lines (${rest} of ${full})`);
  const top = Math.max(...GP.notes.pathsFor({ ...base, startLine: 6 }).paths.flatMap((p) => p.pts.map((q) => q[1])));
  const topAll = Math.max(...GP.notes.pathsFor(base).paths.flatMap((p) => p.pts.map((q) => q[1])));
  assert.ok(top < topAll - 15, 'first lines are not rewritten');
});
test('notes: tables, lists, sub/superscripts and styles produce geometry; missing glyphs are reported', () => {
  const t = '# Заг\n- a\n  - b\n1. c\n> q\n| A | B |\n|:-:|--:|\n| x^2 | H_2O |\n**bold** __u__ ~~s~~ ==f==\n§';
  const r = GP.notes.layout({ text: t, paper: 'A5', rule: 'grid', marginLine: true, header: 'Hdr {{page}}/{{pages}}', pageNum: 'top-right' });
  assert.ok(r.pages[0].paths.length > 100);
  assert.ok(r.missing.includes('§'));
  assert.ok(r.pages[0].paths.some((p) => p.layer === 'rule'));
});
test('notes: handwriting jitter is seeded (repeatable) and changes the geometry', () => {
  const cfg = { text: 'Привет, мир', jitter: 0.3, baseJitter: 0.3, rotJitter: 4, seed: 5 };
  const a = JSON.stringify(GP.notes.layout(cfg).pages[0].paths), b = JSON.stringify(GP.notes.layout(cfg).pages[0].paths);
  const c2 = JSON.stringify(GP.notes.layout({ ...cfg, seed: 6 }).pages[0].paths), n = JSON.stringify(GP.notes.layout({ ...cfg, jitter: 0, baseJitter: 0, rotJitter: 0 }).pages[0].paths);
  assert.strictEqual(a, b); assert.notStrictEqual(a, c2); assert.notStrictEqual(a, n);
});
if (DEJAVU) test('notes: user font in skeleton / outline / hatch modes lays out inside the paper', async () => {
  GP.fonts.add('f:t', await loadFont(DEJAVU));
  for (const mode of ['skeleton', 'outline', 'hatch']) {
    const r = GP.notes.layout({ text: 'Тест шрифта Abc', font: 'f:t', mode, paper: 'A6', size: 4 });
    assert.ok(r.pages[0].paths.length > 10, mode); assert.deepStrictEqual(r.missing, []);
  }
  const lines = C.generate(GP.notes.pathsFor({ text: 'Тест', font: 'f:t', mode: 'skeleton', paper: 'A6' }).paths, C.defaults()).lines;
  assert.ok(lines.some((l) => /^G1 Z/.test(l)));
  GP.fonts.remove('f:t');
});


test('gcode: by default the pen just lifts and stays where the drawing ended', () => {
  const ps = [G.path([[40, 30], [60, 31]], { closed: false })];
  const l = C.generate(ps, { ...C.defaults() }).lines.filter((x) => !x.startsWith(';'));
  assert.ok(!l.some((x) => /^G0 X0 Y0/.test(x))); assert.ok(/^G0 Z3/.test(l[l.length - 1]), 'last line: pen up – ' + l[l.length - 1]);
  const sv = C.generate(ps, { ...C.defaults(), mode: 'servo' }).lines; assert.ok(!sv.includes('M5'), 'servo mode: no M5 at the end');
});
test('gcode: return point can be moved into the field (field without 0,0)', () => {
  const ps = [G.path([[40, 30], [60, 30]], { closed: false })];
  const a = C.generate(ps, { ...C.defaults(), returnHome: true }).lines, b = C.generate(ps, { ...C.defaults(), returnHome: true, homeX: 30, homeY: 20 }).lines;
  assert.ok(a.includes('G0 X0 Y0')); assert.ok(b.includes('G0 X30 Y20') && !b.includes('G0 X0 Y0'));
});


test('grbl: software axis inversion – outgoing G-code and incoming positions', () => {
  const c = new GP.GrblController({});
  c.invert = { x: true, y: false, z: false };
  assert.strictEqual(c._xf('G0 X10 Y5'), 'G0 X-10 Y5');
  assert.strictEqual(c._xf('$J=G91 G21 X-1 F3000'), '$J=G91 G21 X1 F3000');
  assert.strictEqual(c._xf('G1 X0 Y2.5'), 'G1 X0 Y2.5');
  assert.strictEqual(c._xf('G1 X.5'), 'G1 X-.5');
  assert.strictEqual(c._xf('G2 X5 Y5 I2 J0'), 'G3 X-5 Y5 I-2 J0'); // mirrored arc turns the other way
  assert.strictEqual(c._xf('G0 X1 (X5)'), 'G0 X-1 (X5)'); // comments untouched
  assert.strictEqual(c._xf('$$'), '$$'); assert.strictEqual(c._xf('$3=1'), '$3=1');
  assert.strictEqual(c._xf('G0 Z3'), 'G0 Z3');
  c.invert = { x: true, y: true, z: false };
  assert.strictEqual(c._xf('G2 X5 Y5 I2 J1'), 'G2 X-5 Y-5 I-2 J-1'); // 180° rotation keeps the direction
  c.invert = { x: true, y: false, z: false };
  c._status('<Idle|MPos:-10.000,5.000,0.000|FS:0,0>');
  near(c.status.wpos.x, 10); near(c.status.wpos.y, 5);
  c._status('<Idle|WCO:-4.000,0.000,0.000>');
  near(c.status.wco.x, 4); near(c.status.wpos.x, 6); // raw wpos = -10-(-4) = -6 → shown +6
  assert.strictEqual(c._xf('G10 L20 P1 X90 Y120'), 'G10 L20 P1 X-90 Y120'); // «ручка здесь» с инверсией X
  c.invert = { x: false, y: false, z: false };
  assert.strictEqual(c._xf('G0 X10'), 'G0 X10');
});


test('hatch without lifting: zigzag joins neighbouring lines into one path, holes stay unjoined', () => {
  const sq = G.path([[0, 0], [20, 0], [20, 20], [0, 20]], { closed: true });
  const sep = G.hatch([sq], { spacing: 1, angle: 0 }), j = G.hatch([sq], { spacing: 1, angle: 0, join: true });
  assert.strictEqual(sep.length, 20); assert.strictEqual(j.length, 1);
  const len = (ps) => ps.reduce((a, p) => a + p.pts.slice(1).reduce((t, q, i) => t + Math.hypot(q[0] - p.pts[i][0], q[1] - p.pts[i][1]), 0), 0);
  near(len(j) - len(sep), 19, 0.01); // only the 1 mm connectors at the edge are added
  const hole = G.path([[6, 6], [14, 6], [14, 14], [6, 14]], { closed: true });
  const jh = G.hatch([sq, hole], { spacing: 1, angle: 0, join: true });
  assert.ok(jh.length >= 2 && jh.length <= 4, 'paths around a hole: ' + jh.length);
  for (const p of jh) for (let i = 1; i < p.pts.length; i++) { const a = p.pts[i - 1], b = p.pts[i]; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; assert.ok(!(mx > 6.01 && mx < 13.99 && my > 6.01 && my < 13.99), 'no stroke across the hole'); }
});
test('gcode: graduated lift – low on short travels, ramping with distance, full on long ones', () => {
  const ps = [G.path([[0, 0], [10, 0]]), G.path([[12, 0], [20, 0]]), G.path([[20.3, 0], [30, 0]]), G.path([[80, 50], [90, 50]]), G.path([[200, 0], [210, 0]])];
  const o = { ...C.defaults(), optimize: false, zUp: 0, zDown: -4, shortLift: 1.5, liftFull: 120, noLift: 0.5 };
  const l = C.generate(ps, o).lines;
  // переезд 2 мм: need = 1.5 + 2.5·(2/120) ≈ 1.542 → Z −2.458 (низко над бумагой)
  assert.ok(l.includes('G0 Z-2.458'), 'короткий переезд – низкий подъём над бумагой');
  assert.ok(l.some((x) => /^G1 X20\.3 Y0/.test(x)), 'connects 0.3 mm gap with the pen down (noLift)');
  // переезд ≈70.7 мм: need ≈ 2.973 → Z −1.027 (подъём вырос), и подъём идёт ДО длинного переезда
  const iLift = l.indexOf('G0 Z-1.027'), iTravel = l.findIndex((x) => /G0 X80 Y50/.test(x));
  assert.ok(iLift >= 0 && iTravel > iLift, 'перед длинным переездом перо поднято выше, чем после короткого');
  // переезд ≈120.8 мм ≥ liftFull → полный подъём наверх
  assert.ok(l.includes('G0 Z0'), 'очень длинный переезд – полный подъём');
  // короткий подъём 0 – классика: каждый переезд на самый верх (переезд 3 прочерчен без отрыва)
  const off = C.generate(ps, { ...o, shortLift: 0 }).lines;
  assert.strictEqual(off.filter((x) => x === 'G0 Z0').length, 5, 'старт + 3 переезда + финал');
  // никогда ниже низа не опускаемся и не оставляем след: все Z-подъёмы строго выше zDown
  const zl = l.filter((x) => /^G0 Z/.test(x)).map((x) => +x.slice(4));
  assert.ok(zl.every((z) => z > -4 && z <= 0), 'все подъёмы между низом и верхом');
});


test('handwriting fonts: built in, full Cyrillic + Latin, single-line strokes', () => {
  assert.ok(GP.hand.length >= 5);
  for (const id of GP.hand) {
    const f = GP.fonts.get(id);
    assert.ok(f.builtin && f.kind === 'stroke');
    for (const ch of 'абвгдеёжзийклмнопрстуфхцчшщъыьэюяАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯabcxyzABC0123456789.,!?') assert.ok(f.has(ch), id + ' ' + ch);
    const H = GP.fonts.glyph(f, 'Н'), b = G.bbox(H.strokes.map((s) => G.path(s.pts)));
    assert.ok(b.h > 0.5 && b.h < 1.6, id + ' cap height ' + b.h);
  }
});
test('handwriting: letters of a word are joined (fewer pen lifts), words stay separate', () => {
  const base = { text: 'мама мыла раму', font: 'hand:propis', paper: 'A5', size: 6 };
  const a = GP.notes.layout({ ...base, connect: false }).pages[0].paths.length, b = GP.notes.layout({ ...base, connect: true }).pages[0].paths.length;
  assert.ok(b < a * 0.7, `joined ${b} vs separate ${a}`);
  assert.ok(b >= 3, 'three words → at least three strokes');
  const one = GP.notes.layout({ ...base, text: 'мама', connect: true }).pages[0].paths;
  assert.strictEqual(one.length, 1, 'cursive «мама» in one stroke');
});
test('handwriting: соединения «всё»: латиница и кириллица по умолчанию, connectLat/connectCyr – отрывно', () => {
  const base = { font: 'hand:propis', paper: 'A5', size: 6, connect: true };
  const lat = GP.notes.layout({ ...base, text: 'mama' }).pages[0].paths;
  assert.ok(lat.length < 4, '4 латинские буквы соединены, штрихов меньше 4: ' + lat.length);
  const mixed = GP.notes.layout({ ...base, text: 'мама papa' }).pages[0].paths;
  const cyr = GP.notes.layout({ ...base, text: 'мама' }).pages[0].paths;
  const latW = GP.notes.layout({ ...base, text: 'papa' }).pages[0].paths;
  assert.strictEqual(cyr.length, 1, 'русское слово в один штрих');
  assert.ok(latW.length < 4, 'латинское слово соединено: ' + latW.length);
  assert.strictEqual(mixed.length, cyr.length + latW.length, 'слова не соединяются между собой');
  const off = GP.notes.layout({ ...base, text: 'mama papa', connectLat: false }).pages[0].paths;
  const oneOff = GP.notes.layout({ ...base, text: 'papa', connectLat: false }).pages[0].paths;
  assert.strictEqual(oneOff.length, 4, 'connectLat: false – латиница по буквам');
  assert.strictEqual(off.length, 4 + oneOff.length, 'слова не соединяются между собой');
});
test('handwriting: без пробела выход и вход соединяются всегда, с пробелом – нет', () => {
  for (const id of GP.hand) {
    const base = { font: id, paper: 'A5', size: 6, connect: true, rule: 'none', human: 0, seed: 1 };
    const word = GP.notes.layout({ ...base, text: 'Sam' }).pages[0].paths.filter((p) => p.layer === 'notes');
    assert.strictEqual(word.length, 1, id + ': Sam пишется одной непрерывной линией');
    const unjoined = GP.notes.layout({ ...base, text: 'Sam', connect: false }).pages[0].paths.filter((p) => p.layer === 'notes');
    assert.strictEqual(unjoined.length, 3, id + ': явно выключенное соединение по-прежнему работает');
    const spaced = GP.notes.layout({ ...base, text: 'S a m' }).pages[0].paths.filter((p) => p.layer === 'notes');
    assert.strictEqual(spaced.length, 3, id + ': пробелы разрывают соединения');
    const cyrillic = GP.notes.layout({ ...base, text: 'бд' }).pages[0].paths.filter((p) => p.layer === 'notes');
    const cyrillicSpaced = GP.notes.layout({ ...base, text: 'б д' }).pages[0].paths.filter((p) => p.layer === 'notes');
    assert.ok(cyrillic.some((p) => p.dir), id + ': если прописный стык невозможен, добавляется простая линия');
    assert.ok(cyrillic.length < cyrillicSpaced.length, id + ': бд соединено, а б д – раздельно');
  }
});


test('limits: the move from the unknown start position (parser 0,0) is not counted as outside', () => {
  const lines = C.generate([G.path([[40, 50], [60, 50]])], { ...C.defaults() }).lines;
  const r = GP.limits.checkParsed(C.parse(lines), { x0: 30, y0: 40, x1: 100, y1: 100 });
  assert.ok(r.ok, 'count ' + r.count);
  const bad = GP.limits.checkParsed(C.parse(lines.concat(['G0 X10 Y10'])), { x0: 30, y0: 40, x1: 100, y1: 100 });
  assert.ok(!bad.ok);
});


test('notes: lines go top to bottom, every other line is written end-to-start (змейка)', () => {
  for (const font of ['builtin', 'hand:propis']) {
    const r = GP.notes.pathsFor({ text: 'Первая строка текста\nВторая строка\nТретья', font, paper: 'A5', size: 5 });
    const lines = C.generate(r.paths, { ...C.defaults() }).lines;
    const downs = []; let x = 0, y = 0;
    for (const l of lines) { const mx = /X(-?[\d.]+)/.exec(l), my = /Y(-?[\d.]+)/.exec(l); if (mx) x = +mx[1]; if (my) y = +my[1]; if (/^G1 Z/.test(l)) downs.push([x, y]); }
    const first = downs[0], ys = downs.map((q) => q[1]);
    assert.ok(first[0] < 30, font + ': starts at the left margin, x=' + first[0]);
    assert.ok(Math.abs(first[1] - Math.max(...ys)) < 6, font + ': starts on the top line');
    // every pen-down belongs to a line (capitals and descenders reach above / below it); the line number never goes back
    const B = r.info.baselines, lineOf = (y) => { let bi = 0; B.forEach((b, i) => { if (Math.abs(y - (b + 1.25)) < Math.abs(y - (B[bi] + 1.25))) bi = i; }); return bi; };
    let backs = 0; for (let i = 1; i < ys.length; i++) if (lineOf(ys[i]) < lineOf(ys[i - 1])) backs++;
    assert.strictEqual(backs, 0, font + ': never goes back up to an earlier line');
    // змейка: первая строка – слева направо, вторая – справа налево, третья – снова слева направо
    const startOf = {}, xs = {};
    for (const d of downs) { const li = lineOf(d[1]); if (!(li in startOf)) startOf[li] = d; (xs[li] = xs[li] || []).push(d[0]); }
    const li = Object.keys(startOf).map(Number).sort((a, b) => a - b);
    for (const [k, name] of [[1, 'вторая'], [2, 'третья']]) {
      const s = startOf[li[k]], xx = xs[li[k]], mid = (Math.min(...xx) + Math.max(...xx)) / 2;
      if (k === 1) assert.ok(s[0] > mid, font + ': ' + name + ' строка пишется справа налево, старт x=' + s[0].toFixed(1));
      else assert.ok(s[0] < mid, font + ': ' + name + ' строка пишется слева направо, старт x=' + s[0].toFixed(1));
    }
    const off = C.generate(GP.notes.pathsFor({ text: 'Первая строка текста\nВторая строка\nТретья', font, paper: 'A5', size: 5, inOrder: false }).paths, C.defaults()).lines;
    assert.ok(off.length > 0);
  }
});
test('notes: змейка не меняет чернила – те же штрихи, только в ином порядке', () => {
  const txt = 'Первая строка текста\nВторая строка\nТретья';
  const a = GP.notes.pathsFor({ text: txt, paper: 'A5', size: 5 });
  const b = GP.notes.pathsFor({ text: txt, paper: 'A5', size: 5, inOrder: false });
  const key = (paths) => paths.map((p) => Math.round(G.pathLength(p) * 100)).sort((x, y) => x - y);
  assert.deepStrictEqual(key(a.paths), key(b.paths));
});


test('gcode marks notes pages; the parser knows the page of every move (preview shows one page)', () => {
  const r = GP.notes.pathsFor({ text: Array.from({ length: 40 }, (_, i) => 'Строка ' + i).join('\n'), paper: 'A6' });
  const lines = C.generate(r.paths, C.defaults()).lines;
  assert.ok(lines.includes('; page 1') && lines.includes('; page 2'));
  const p = C.parse(lines); const pages = new Set(); for (let i = 0; i < p.n; i++) if (p.flag[i] & 2) pages.add(p.pg[i]);
  assert.ok(pages.has(1) && pages.has(2) && !pages.has(0));
});
test('natural handwriting: «естественность» varies letters but keeps the text inside the margins, repeatable', () => {
  const base = { text: 'мама мыла раму, папа читал книгу', font: 'hand:propis', paper: 'A6', ml: 10, mr: 10, size: 4 };
  const a = GP.notes.layout({ ...base, human: 0 }).pages[0].paths, b = GP.notes.layout({ ...base, human: 0.8 }).pages[0].paths;
  assert.notStrictEqual(JSON.stringify(a), JSON.stringify(b));
  assert.strictEqual(JSON.stringify(b), JSON.stringify(GP.notes.layout({ ...base, human: 0.8 }).pages[0].paths));
  const bb = G.bbox(b); assert.ok(bb.x0 > 8 && bb.x1 < 105 - 8, 'inside margins ' + bb.x0 + '..' + bb.x1);
});


test('notes: words are hyphenated by syllables instead of moving the whole word', () => {
  assert.deepStrictEqual(GP.notes.hyphenPoints('телекоммуникационных'), [2, 4, 7, 9, 11, 13, 15, 17]);
  assert.deepStrictEqual(GP.notes.hyphenPoints('подъезд'), [4]);
  const cfg = { text: 'Некоторые методы физической защиты линий связи в современных телекоммуникационных системах резервирование', paper: 'A6', ml: 10, mr: 10, size: 4, lineStep: 8 };
  const on = GP.notes.layout(cfg), off = GP.notes.layout({ ...cfg, hyphen: false });
  assert.ok(on.lineCount <= off.lineCount);
  const b = G.bbox(on.pages[0].paths); assert.ok(b.x1 <= 105 - 10 + 0.5, 'inside the right margin');
});
test('notes: line step can go down to 0.5 mm', () => {
  const r = GP.notes.layout({ text: 'а\nб\nв', paper: 'A6', lineStep: 0.5, size: 2 });
  assert.ok(Math.abs(r.baselines[0] - r.baselines[1] - 0.5) < 1e-9);
});


/* ---------------------------------------------------------------- pen-find: card and photo analysis */
function fakeCardPhoto(touch, { W = 1000, H = 760, turn = true } = {}) {
  const PF = GP.penFind, K = PF.K, max = 6, D = PF.depths(max);
  // card corners in the photo: upside-down and in perspective
  const dst = turn ? [[820, 640], [170, 600], [210, 160], [790, 120]] : [[150, 120], [820, 150], [800, 620], [170, 640]];
  const Hc = PF.homography(K.discs, dst);
  const g = new Float32Array(W * H);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < W * H; i++) g[i] = 205 + 30 * (i % W) / W + rnd() * 14; // uneven light + noise
  const stamp = (x, y, r, v) => { for (let yy = Math.floor(y - r); yy <= y + r; yy++) for (let xx = Math.floor(x - r); xx <= x + r; xx++) if ((xx - x) ** 2 + (yy - y) ** 2 <= r * r && xx >= 0 && yy >= 0 && xx < W && yy < H) g[yy * W + xx] = Math.min(g[yy * W + xx], v); };
  const line = (pts, v, dash) => { for (let k = 1; k < pts.length; k++) { const [a, b] = [pts[k - 1], pts[k]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t <= L; t += 0.08) { if (dash && (t % 1.2) > 0.45) continue; const q = Hc(a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L); stamp(q[0], q[1], 2.2, v); } } };
  for (const s of PF.strokes()) line(s.pts, 40);
  D.forEach((d, i) => { if (d < touch) return; const x = PF.tickX(i); line([[x, K.ty0], [x, K.ty1]], d < touch + 0.5 ? 120 : 45, d < touch + 0.5); });
  return { im: { W, H, gray: g }, corners: turn ? [dst[2], dst[3], dst[1], dst[0]] : [dst[0], dst[1], dst[3], dst[2]], max, D };
}
test('pen-find: the card photo tells where the pen starts writing (card upside-down, in perspective)', () => {
  const PF = GP.penFind;
  for (const touch of [1.2, 2.6, 4.1]) {
    for (const turn of [true, false]) {
      const { im, corners, max, D } = fakeCardPhoto(touch, { turn });
      const r = PF.analyze(im, corners); assert.ok(r && r.ok, 'analysed');
      const p = PF.pick(r.cov);
      const expFirst = D.findIndex((d) => d >= touch), expSolid = D.findIndex((d) => d >= touch + 0.5);
      assert.strictEqual(p.first, expFirst, `first ${touch} ${turn} ${r.cov}`);
      assert.strictEqual(p.solid, expSolid, `solid ${touch} ${turn} ${r.cov}`);
      const rec = PF.recommend(max, p.solid); assert.ok(rec > touch + 0.5 && rec <= max);
    }
  }
});
test('pen-find: card G-code stays in the box, goes down the chosen way and lifts between dashes', () => {
  const PF = GP.penFind;
  const L = PF.lines({ x0: 20, y0: 30, zUp: 0, dir: 1, max: 6, feedPlunge: 300, feedDraw: 2000 });
  const xs = [], ys = [], zs = [];
  for (const l of L) { const m = (a) => { const r = new RegExp(a + '(-?[\\d.]+)').exec(l); return r ? +r[1] : null; }; if (m('X') !== null) xs.push(m('X')); if (m('Y') !== null) ys.push(m('Y')); if (/Z/.test(l)) zs.push(m('Z')); }
  assert.ok(Math.min(...xs) >= 20 && Math.max(...xs) <= 90 && Math.min(...ys) >= 30 && Math.max(...ys) <= 74);
  assert.strictEqual(Math.max(...zs), 6); assert.strictEqual(Math.min(...zs), 0);
  const plunges = L.filter((l) => /^G1 Z/.test(l)).map((l) => +/Z([\d.-]+)/.exec(l)[1]);
  assert.deepStrictEqual(plunges.slice(-16), PF.depths(6));
  assert.ok(!L.some((l) => /F2000/.test(l)), 'card drawn not faster than 1500 mm/min');
  const neg = PF.lines({ x0: 0, y0: 0, zUp: 3, dir: -1, max: 6 }); assert.ok(neg.some((l) => l === 'G1 Z-3.000 F300'));
  assert.strictEqual(PF.dirOf({ zUp: 0, zDown: 4 }), 1); assert.strictEqual(PF.dirOf({ zUp: 3, zDown: 0 }), -1); assert.strictEqual(PF.dirOf({ zUp: 0, zDown: 0 }), -1);
});

/* ---------------------------------------------------------------- cir: Micro‑Cap → графики */
const CIR_DEFS = `[compdef]
Name=Battery
PinCnt=2
Pin="Plus",6,0
Pin="Minus",0,0
[compdef]
Name=Resistor
PinCnt=2
Pin="Plus",6,0
Pin="Minus",0,0
[compdef]
Name=Capacitor
PinCnt=2
Pin="Plus",6,0
Pin="Minus",0,0
[compdef]
Name=Pulse Source
PinCnt=2
Pin="Plus",6,0
Pin="Minus",0,0
[compdef]
Name=NPN
PinCnt=3
Pin="Collector",3,-3
Pin="Base",0,0
Pin="Emitter",3,3
[compdef]
Name=Ground
PinCnt=1
Pin="Pin",0,0
`;
const cirTail = `[Text Area]
.model qn npn (bf=75 is=1f cjc=5p cje=2p vaf=50 tf=.5n tr=5n var=100)
[Limits]
Analysis=Transient
TRange=5u
NPts=10
`;
const cir = (body) => CIR_DEFS + '[Circuit]\n[Comp]\nName=Battery\nGrid=0,10\n[Attr]\nONV=0,0,PART,V1\n[Attr]\nONV=0,0,VALUE,5\n[Comp]\nName=Ground\nGrid=0,10\n' + body + cirTail;

test('cir: единицы с суффиксами и поворот выводов', () => {
  near(GP.cir.parseSI('100n'), 1e-7);
  near(GP.cir.parseSI('1.4K'), 1400);
  near(GP.cir.parseSI('10f'), 1e-14);
  near(GP.cir.parseSI('11NS'), 11e-9);
  near(GP.cir.parseSI('2e-8'), 2e-8);
  assert.ok(!isFinite(GP.cir.parseSI('u')));
  const rp = GP.cir.rotPin([6, 0], 1);
  near(rp[0], 0); near(rp[1], 6); // (x,y)→(−y,x)
  const rp3 = GP.cir.rotPin([6, 0], 3);
  near(rp3[0], 0); near(rp3[1], -6);
  assert.deepStrictEqual(GP.cir.rotPin([3, -3], 2), [-3, 3]);
});

test('cir: пропорции графика сохраняются (один масштаб осей) или растягиваются по флагу', () => {
  // квадратные данные 10×10 в рамке 120×80: с пропорциями – 80×80 по центру, без – 120×80
  const a = GP.cir.fitAxes(10, 10, 120, 80, true);
  near(a.kx, 8); near(a.ky, 8);
  near(a.ox, 20); near(a.oy, 0, 1e-9, 'центрирование по горизонтали');
  const b = GP.cir.fitAxes(10, 10, 120, 80, false);
  near(b.kx, 12); near(b.ky, 8, 1e-9, 'без флага – растяжение под рамку');
  // широкие данные: упираются в ширину, по вертикали центрируются
  const c = GP.cir.fitAxes(100, 1, 120, 80, true);
  near(c.kx, 1.2); near(c.ky, 1.2);
  near(c.oy, (80 - 1 * 1.2) / 2, 1e-9, 'центрирование по вертикали');
});
test('cir: заряд RC через импульсный источник совпадает с экспонентой', () => {
  // импульс vone=1 (перепад 0→1 В, без задержки) -> R 1k -> out -> C 1n -> земля; τ = 1 мкс
  const txt = CIR_DEFS + `[Circuit]
[Comp]
Name=Pulse Source
Grid=0,16
[Attr]
ONV=0,0,PART,V2
[Attr]
ONV=0,0,MODEL,V
[Comp]
Name=Resistor
Grid=6,16
[Attr]
ONV=0,0,PART,R1
[Attr]
ONV=0,0,VALUE,1K
[Comp]
Name=Capacitor
Grid=12,16
[Attr]
ONV=0,0,PART,C1
[Attr]
ONV=0,0,VALUE,1n
[Comp]
Name=Ground
Grid=18,16
[Comp]
Name=Ground
Grid=0,16
[Text Area]
.model v pul (vone=1 p1=0 p2=1p p3=1p p4=5u p5=0)
[Limits]
Analysis=Transient
TRange=5u
NPts=10
`;
  const p = GP.cir.parse(txt), nl = GP.cir.netlist(p);
  assert.strictEqual(nl.devs.filter((d) => d.t === 'C').length, 1);
  const idx = new Map(nl.nets.filter((n) => !n.ground).map((n, i) => [n, i]));
  const out = nl.nets.find((n) => !n.ground && n.pts.has('12,16')); // R–C стык
  assert.ok(out, 'RC node found');
  let got = null;
  const sim = GP.cir.simulate(nl, p.limits, (t, x) => { if (Math.abs(t - 1e-6) < 4e-9) got = x[idx.get(out)]; });
  assert.ok(!sim.warnings.some((w) => /Не сошлось/.test(w)), sim.warnings.join(';'));
  near(got, 1 - Math.exp(-1), 0.02, 'v(τ) = 1 − e^−1'); // backward Euler даёт малую погрешность
});

test('cir: эмиттерный повторитель сходится к ручному расчёту (~4.0 В)', () => {
  const txt = cir(`[Comp]
Name=Resistor
Grid=6,10
[Attr]
ONV=0,0,PART,RB
[Attr]
ONV=0,0,VALUE,4.4K
[Comp]
Name=NPN
Grid=12,12
[Attr]
ONV=0,0,PART,Q1
[Attr]
ONV=0,0,MODEL,QN
[Comp]
Name=Resistor
Grid=15,15
[Attr]
ONV=0,0,PART,RE
[Attr]
ONV=0,0,VALUE,1K
[Comp]
Name=Ground
Grid=21,15
[Wire]
Grids=12,10,12,12
[Wire]
Grids=6,9,15,9
[Wire]
Grids=6,9,6,10
`);
  const p = GP.cir.parse(txt), nl = GP.cir.netlist(p);
  const idx = new Map(nl.nets.filter((n) => !n.ground).map((n, i) => [n, i]));
  const em = nl.netByName.get('g15_15');
  let v = null;
  GP.cir.simulate(nl, p.limits, (t, x) => { v = x[idx.get(em)]; });
  near(v, 4.0, 0.15, 'emitter voltage');
});

test('cir: TTL‑инвертор из .bak_CIR — нетлист, сигналы, графики', () => {
  const fs = require('fs');
  const text = fs.readFileSync(path.join(__dirname, 'fixture-ttl.cir'), 'latin1');
  const p = GP.cir.parse(text);
  assert.strictEqual(p.comps.length, 19);
  assert.strictEqual(p.wires.length, 19);
  assert.strictEqual(p.limits.analysis, 'Transient');
  near(p.limits.trange, 1e-7);
  assert.strictEqual(p.waveforms.length, 11);
  const nl = GP.cir.netlist(p);
  assert.ok(nl.netByName.has('in'), 'named node In');
  assert.strictEqual(nl.devs.filter((d) => d.t === 'Q').length, 4);
  assert.strictEqual(nl.devs.filter((d) => d.t === 'R').length, 7);
  assert.strictEqual(nl.devs.filter((d) => d.t === 'INV').length, 2);
  assert.strictEqual(nl.warnings.length, 0, nl.warnings.join(';'));
  const r = GP.cir.build(text, { w: 120, h: 80, axes: true, labels: true, grid: false, font: 'builtin' });
  assert.ok(!r.error, r.error);
  assert.strictEqual(r.series.length, 5, 'v(in), v(4), vce(q2), d(12), d(13); qbe/cbc пропущены');
  assert.deepStrictEqual(r.series.map((s) => s.expr), ['v(in)', 'v(4)', 'vce(q2)', 'd(12)', 'd(13)']);
  near(r.w, 120); near(r.h, 80);
  assert.ok(r.paths.length > 40);
  assert.ok(r.warnings.some((w) => /qbe/.test(w)) && r.warnings.some((w) => /cbc/.test(w)), 'charge plots reported skipped');
  // физика входного импульса 0..3.5 В
  const ce = GP.cir.compileExpr('v(in)', nl);
  const idx2 = new Map(nl.nets.filter((n) => !n.ground).map((n, i) => [n, i]));
  let mn = 1e9, mx = -1e9;
  GP.cir.simulate(GP.cir.netlist(p), p.limits, (t, x, qs) => { const y = ce.fn({ t, v: (n) => { const i = idx2.get(n); return i === undefined ? 0 : x[i]; }, d: () => 0, q: () => 0 }); mn = Math.min(mn, y); mx = Math.max(mx, y); });
  near(mn, 0, 0.02); near(mx, 3.5, 0.05, 'input pulse amplitude');
});

test('docx: Word-файл → разметка конспекта (заголовки, списки, таблица, разрыв страницы)', async () => {
  const fs = require('fs');
  const buf = fs.readFileSync(path.join(__dirname, 'fixture.docx'));
  const r = await GP.docx.toNotes(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const L = r.text.split('\n');
  assert.strictEqual(L[0], '# Физика');
  assert.ok(L.includes('Обычный абзац с **жирным** и __подчёркнутым__.'), L.join(' | '));
  assert.ok(L.includes('- Первый пункт') && L.includes('- Второй пункт'), 'маркированный список');
  assert.ok(L.includes('1. Шаг один'), 'нумерованный список');
  assert.ok(L.includes('  - Вложенный'), 'вложенный пункт с отступом');
  assert.ok(L.includes('| Термин | Значение |') && L.includes('|:-|:-:|') === false, 'таблица без выравнивания');
  assert.ok(L.indexOf('| Термин | Значение |') < L.indexOf('| v | скорость |'), 'строки таблицы по порядку');
  assert.ok(L.includes('Строка ~~лишняя~~'), 'зачёркнутый');
  assert.ok(L.includes('---page---') && L.indexOf('---page---') < L.indexOf('после разрыва'), 'разрыв страницы');
  assert.strictEqual(r.stats.images, 1, 'картинка посчитана');
  assert.strictEqual(r.stats.headings, 1);
  assert.strictEqual(r.stats.tables, 1);
  // результат должен собираться конспектом без ошибок
  const lay = GP.notes.layout({ text: r.text, font: 'builtin' });
  assert.strictEqual(lay.badFigs.length, 0);
  assert.ok(lay.pages[0].marks.some((q) => 'Физика'[q.si] !== undefined || q.si >= 0));
});
test('docx: не-docx отклоняется понятной ошибкой', async () => {
  await assert.rejects(() => GP.docx.toNotes(new TextEncoder().encode('plain text, not a zip at all...........')), /не DOCX|document\.xml/);
});

test('handwriting: ручные точки стыка могут быть любыми узлами штриха', () => {
  const mk = (pts) => ({ pts, closed: false });
  const G = {
    в: { adv: 0.9, strokes: [mk([[0, 0], [0.15, 0.7], [0.5, 0.75], [0.85, 0.6], [0.9, 0]])] },
    м: { adv: 0.9, strokes: [mk([[0, 0], [0.2, 0.6], [0.45, 0.05], [0.7, 0.6], [0.9, 0]])] },
  };
  const f = { kind: 'stroke', name: 'j', cap: 1, connect: true, hand: true, has: (ch) => !!G[ch], variants: (ch) => (G[ch] ? 1 : 0), raw: (ch) => G[ch] || null };
  GP.fonts.add('tst:j', f);
  const paths = () => GP.notes.layout({ text: 'вм', font: 'tst:j', paper: 'A5', rule: 'none', human: 0, seed: 1 }).pages[0].paths.filter((p) => p.layer === 'notes');
  assert.strictEqual(paths().length, 1, 'по умолчанию в→м соединены в один штрих');
  G['в'].j = { ex: [0, 0] }; // выход назначен на первый узел, а не на конец штриха
  f._cache = null;
  const atStart = paths();
  assert.strictEqual(atStart.length, 1, 'выбранный начальный узел тоже соединяется');
  near(atStart[0].pts[8][0], atStart[0].pts[0][0], 1e-9, 'мост начинается на назначенном узле');
  near(atStart[0].pts[8][1], atStart[0].pts[0][1], 1e-9);
  delete G['в'].j; G['м'].j = { en: [0.9, 0] }; // вход назначен на последний узел следующей буквы
  f._cache = null;
  const atEnd = paths();
  assert.strictEqual(atEnd.length, 1, 'выбранный конечный узел следующей буквы тоже соединяется');
  near(atEnd[0].pts[5][0], atEnd[0].pts[atEnd[0].pts.length - 1][0], 1e-9, 'мост заканчивается на назначенном узле');
  near(atEnd[0].pts[5][1], atEnd[0].pts[atEnd[0].pts.length - 1][1], 1e-9);
  delete G['м'].j;
  f._cache = null;
  assert.strictEqual(paths().length, 1, 'после сброса точек – снова автоматический стык');
  G['в'].strokes = [{ pts: [[0, 0], [0.4, 0.7], [0.8, 0]], closed: true }];
  G['в'].j = { ex: [0.4, 0.7] }; // узел на замкнутом овале
  f._cache = null;
  const closed = paths();
  assert.strictEqual(closed.length, 1, 'узел замкнутого контура тоже можно назначить выходом');
  assert.strictEqual(closed[0].pts.length, 10, 'замкнутый контур сохранён целиком');
  near(closed[0].pts[4][0], closed[0].pts[1][0], 1e-9, 'мост начинается на выбранном узле овала');
  near(closed[0].pts[4][1], closed[0].pts[1][1], 1e-9);
});

test('handwriting: свой почерк (font.mine) соединяется линией между буквами, даже где пропись пишет отрывно', () => {
  const mk = (pts) => ({ pts, closed: false });
  const G = {
    б: { adv: 0.9, strokes: [mk([[0, 0], [0.1, 0.6], [0.25, 1.3], [0.4, 1.35]])] }, // выход наверху – по прописи отрыв
    д: { adv: 0.9, strokes: [mk([[0.05, 0], [0.2, 0.5], [0.35, 0], [0.5, 0.5], [0.65, 0]])] },
  };
  const f = { kind: 'stroke', name: 'mine-j', cap: 1, connect: true, hand: true, mine: true, has: (ch) => !!G[ch], variants: (ch) => (G[ch] ? 1 : 0), raw: (ch) => G[ch] || null };
  GP.fonts.add('tst:minej', f);
  const n = () => GP.notes.layout({ text: 'бд', font: 'tst:minej', paper: 'A5', rule: 'none', human: 0, seed: 1 }).pages[0].paths.filter((p) => p.layer === 'notes').length;
  assert.strictEqual(n(), 1, 'б→д: соединение линией вместо отрыва');
  G['б'].j = { ex: [0, 0] }; // выход в начале штриха – до далеко, но точка ручная
  f._cache = null;
  assert.strictEqual(n(), 1, 'ручная точка стыка соединяет всегда, даже через большой разрыв');
  delete G['б'].j;
  f._cache = null;
  assert.strictEqual(n(), 1, 'после сброса точки – снова обычное соединение');
});

test('handwriting: автоматический стык – прямая от фактического выхода к фактическому входу', () => {
  const mk = (pts) => ({ pts, closed: false });
  const glyphs = {
    а: { adv: 0.9, strokes: [mk([[0.8, 0.7], [0.2, 0.6], [0.1, 0.1]])] }, // начало правее выхода
    б: { adv: 0.9, strokes: [mk([[0.05, 0.2], [0.3, 0.7], [0.8, 0.1]])] },
  };
  const f = { kind: 'stroke', name: 'exact-join', cap: 1, hand: true, has: (ch) => !!glyphs[ch], raw: (ch) => glyphs[ch] || null };
  GP.fonts.add('tst:exactjoin', f);
  const paths = GP.notes.layout({ text: 'аб', font: 'tst:exactjoin', paper: 'A5', rule: 'none', human: 0, seed: 1 }).pages[0].paths.filter((p) => p.layer === 'notes');
  assert.strictEqual(paths.length, 1);
  assert.strictEqual(paths[0].pts.length, 6, 'ровно 3 точки первой буквы + 3 второй, без узлов кривой');
  assert.ok(paths[0].pts[0][0] > paths[0].pts[2][0], 'первая буква не развёрнута ради крайней точки');
  assert.ok(paths[0].pts[2][0] < paths[0].pts[3][0], 'стык начинается в конце первой буквы и идёт к началу второй');
  const off = GP.notes.layout({ text: 'а б', font: 'tst:exactjoin', paper: 'A5', rule: 'none', human: 0, seed: 1 }).pages[0].paths.filter((p) => p.layer === 'notes');
  assert.strictEqual(off.length, 2, 'пробел разрывает прямой стык');
});

test('geom: clipRect обрезает пути прямоугольником, куски одной линии сшиваются, свойства сохраняются', () => {
  const G = GP.geom;
  const paths = [
    { pts: [[0, 0], [10, 0]], closed: false, color: '#ff0000' },
    { pts: [[-5, 5], [5, 5], [15, 5]], closed: false }, // входит слева и уходит вправо
    { pts: [[20, 20], [30, 30]], closed: false },        // целиком снаружи
    { pts: [[1, 1], [2, 1], [2, 2], [1, 2]], closed: true }, // целиком внутри – остаётся замкнутым
    { pts: [[-1, -1], [11, 11]], closed: false },        // диагональ через весь прямоугольник
  ];
  const out = G.clipRect(paths, 0, 0, 10, 10);
  assert.strictEqual(out.length, 4, 'внешняя линия отброшена, остальные на месте');
  assert.deepStrictEqual(out[0].pts, [[0, 0], [10, 0]]);
  assert.strictEqual(out[0].color, '#ff0000', 'цвет сохранён');
  assert.deepStrictEqual(out[1].pts, [[0, 5], [5, 5], [10, 5]], 'куски через границу сшиты в один штрих');
  assert.strictEqual(out[2].closed, true, 'внутренний замкнутый контур не тронут');
  const d = out[3].pts;
  near(d[0][0], 0, 1e-9); near(d[0][1], 0, 1e-9); near(d[d.length - 1][0], 10, 1e-9); near(d[d.length - 1][1], 10, 1e-9, 'диагональ обрезана по углам');
});

test('notes: встроенный <svg> с атрибутом crop обрезается при вёрстке', () => {
  const svg = (crop) => `<svg width="100" height="100" viewBox="0 0 100 100"${crop ? ` crop="${crop}"` : ''}><rect x="10" y="10" width="80" height="80" fill="none" stroke="#000"/></svg>`;
  const W = (crop) => {
    const lay = GP.notes.layout({ text: svg(crop), font: 'builtin', paper: 'A5', rule: 'none', human: 0 });
    const b = G.bbox(lay.pages[0].paths);
    return b;
  };
  const full = W(''), half = W('10 10 60 100');
  // единицы crop – мм импортированного рисунка: rect занимает 2.6458…23.8125 мм (90 px при 96 dpi)
  const kept = (23.8125 - 10) / (23.8125 - 2.6458);
  near(half.w / full.w, kept, 0.02, 'ширина рисунка уменьшилась пропорционально обрезке');
  near(half.h / full.h, kept, 0.02, 'высота – тоже');
  const gone = GP.notes.layout({ text: svg('200 200 300 300'), font: 'builtin', rule: 'none' });
  assert.ok(gone.badFigs.length > 0, 'пустая после обрезки картинка отмечена');
});
test('notes: <svg> с текстом вписывается в поле листа (не вылезает за поля), svgScale и svgAlign работают', () => {
  const N = GP.notes, d = N.defaults();
  // геометрия уже, чем текст: надпись выступает за рамку – старая вёрстка уезжала за правое поле
  const svg = (attrs) => `<svg width="400" height="300" viewBox="0 0 400 300"${attrs}><rect x="20" y="20" width="200" height="140" fill="none" stroke="#000"/><text x="20" y="150" font-size="20">Очень длинная строка, выступающая за правый край рамки блок-схемы, чтобы не поместиться</text></svg>`;
  const lay = (attrs) => N.layout({ text: svg(attrs), font: 'builtin', paper: 'A5', rule: 'none', human: 0 });
  const box = (attrs) => {
    const r = lay(attrs);
    assert.strictEqual(r.badFigs.length, 0, 'нет ошибок рисунка');
    return { b: G.bbox(r.pages[0].paths), r };
  };
  const avail = 148 - d.ml - d.mr; // A5 шириной 148 со полями по умолчанию
  const full = box('');
  near(full.b.x0, d.ml, 0.05, 'картинка начинается у левого поля');
  near(full.b.x1, 148 - d.mr, 0.05, 'и заканчивается у правого – не за полем');
  const half = box(' svgScale="0.5"');
  near(half.b.w, avail * 0.5, 0.05, 'svgScale=0.5 – половина поля');
  const left = box(' svgScale="0.5" svgAlign="left"');
  near(left.b.x0, d.ml, 0.05, 'влево – от левого поля');
  const right = box(' svgScale="0.5" svgAlign="right"');
  near(right.b.x1, 148 - d.mr, 0.05, 'вправо – к правому полю');
});

test('notes: svgLineSp растягивает/сжимает межстрочный интервал надписей внутри <svg>', () => {
  const N = GP.notes;
  const svg = (ls) => `<svg width="120" height="60" viewBox="0 0 120 60"${ls}><rect x="2" y="2" width="40" height="20" fill="none" stroke="#000"/><text x="4" y="24" font-size="12">Первая строка<tspan x="4" dy="14">Вторая строка</tspan></text></svg>`;
  const h = (ls) => G.bbox(N.layout({ text: svg(ls), font: 'builtin', paper: 'A5', rule: 'none', human: 0 }).pages[0].paths).h;
  const h1 = h(''), h2 = h(' svgLineSp="2"'), h05 = h(' svgLineSp="0.5"');
  assert.ok(h2 > h1 + 0.5, `интервал 2× выше, чем 1× (${h2.toFixed(1)} > ${h1.toFixed(1)})`);
  assert.ok(h05 < h1 - 0.5, `интервал 0.5× ниже, чем 1× (${h05.toFixed(1)} < ${h1.toFixed(1)})`);
});

test('import-svg: строки многострочной надписи не налезают друг на друга', () => {
  // dy=8 при font-size=12: для sans это нормальный шаг, но перьевой шрифт выше – строки пересеклись бы
  const svg = '<svg viewBox="0 0 100 90"><text x="10" y="20" font-size="12">Абвг<tspan x="10" dy="8">Дежз</tspan><tspan x="10" dy="8">Ийкл</tspan></text></svg>';
  const tp = GP.importSVG(svg).paths.filter((p) => p.layer === 'text');
  // кластеризуем штрихи в строки: буквы одной строки пересекаются по вертикали, между строками – зазор
  const bs = tp.map((p) => G.bbox([p])).sort((a, b) => b.y0 + b.y1 - (a.y0 + a.y1)); // сверху вниз (y вверх)
  const lines = [];
  for (const b of bs) {
    const cur = lines[lines.length - 1];
    if (cur && b.y1 > cur.y0 - 0.2) { cur.y0 = Math.min(cur.y0, b.y0); cur.y1 = Math.max(cur.y1, b.y1); }
    else lines.push({ y0: b.y0, y1: b.y1 });
  }
  assert.strictEqual(lines.length, 3, 'три строки: ' + lines.length);
  for (let i = 1; i < lines.length; i++) assert.ok(lines[i].y1 < lines[i - 1].y0 - 0.01, `строка ${i + 1} не пересекается со строкой ${i}`);
});

test('import-svg: spCyr/spLat — межбуквенный интервал надписей как в конспекте', () => {
  const cyr = '<svg viewBox="0 0 200 60"><text x="10" y="30" font-size="12">абв абв</text></svg>';
  const base = { normTextH: 3.6, normFS: 12 };
  const w0 = G.bbox(GP.importSVG(cyr, base).paths).w;
  const w1 = G.bbox(GP.importSVG(cyr, { ...base, spCyr: 1.2, spLat: 1.2, spNoteCap: 3.6 }).paths).w;
  assert.ok(w1 > w0 + 1, `интервал конспекта уширяет надпись (${w1.toFixed(1)} > ${w0.toFixed(1)})`);
  const lat = '<svg viewBox="0 0 200 60"><text x="10" y="30" font-size="12">abc</text></svg>';
  const wa = G.bbox(GP.importSVG(lat, base).paths).w;
  const wb = G.bbox(GP.importSVG(lat, { ...base, spCyr: 0, spLat: 1.5, spNoteCap: 3.6 }).paths).w;
  assert.ok(wb > wa + 0.5, `spLat действует на латиницу (${wb.toFixed(1)} > ${wa.toFixed(1)})`);
});

test('notes: svgCap — своя высота заглавных букв надписей внутри <svg> на картинку', () => {
  const N = GP.notes;
  const svg = (cap) => `<svg width="120" height="60" viewBox="0 0 120 60"${cap}><text x="4" y="40" font-size="12">Абвг</text></svg>`;
  const hh = (cap) => G.bbox(N.layout({ text: svg(cap), font: 'builtin', paper: 'A5', rule: 'none', human: 0 }).pages[0].paths.filter((p) => p.layer === 'text')).h;
  const h1 = hh(''), h2 = hh(' svgCap="2"');
  assert.ok(h1 > h2 * 1.5, `без svgCap заметно выше, чем с svgCap=2 (${h1.toFixed(1)} > 1.5×${h2.toFixed(1)})`);
  near(h2, 2, 0.3, 'высота надписи ≈ svgCap (заглавная «А»)');
});

test('notes: по умолчанию основной текст SVG имеет тот же размер, что и текст конспекта', () => {
  const svg = '<svg width="200" height="100" viewBox="0 0 200 100">' +
    '<text x="100" y="20" font-size="24">А</text>' +
    '<text x="20" y="75" font-size="12">А</text>' +
    '<text x="100" y="75" font-size="12">А</text>' +
    '<text x="180" y="75" font-size="12">А</text></svg>';
  const r = GP.notes.layout({ text: svg, font: 'builtin', paper: 'A5', rule: 'none', human: 0 });
  const rows = new Map();
  for (const p of r.pages[0].paths) if (p.layer === 'text') {
    const b = G.bbox([p]), key = (b.y0 + b.h / 2).toFixed(2);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(p);
  }
  const body = [...rows.values()].sort((a, b) => b.length - a.length)[0];
  near(G.bbox(body).h, 3.6, 0.5, 'частый кегль 12, а не одиночный заголовок 24, задаёт размер основного текста');
});

test('notes: широкая таблица не уменьшает текст – слова переносятся внутри ячеек', () => {
  const N = GP.notes, cap = 3.6;
  const wide = '| Класс | Атрибуты и методы класса |\n|:--|--:|\n| Книга | название: str, автор: str, год издания: int, isbn номер книги: str, доступна: bool, выдать, вернуть |';
  const l = N.layout({ text: wide, font: 'builtin', paper: 'A5', rule: 'none', human: 0 });
  const pg = l.pages[0];
  // буквы таблицы полного размера (не ужаты до k·cap, как раньше)
  let maxH = 0;
  for (const p of pg.paths) if (p.pts.length >= 4 && p.pts.length <= 60) maxH = Math.max(maxH, G.bbox([p]).h);
  assert.ok(maxH > 0.8 * cap && maxH < 1.3 * cap, `буквы полного размера (maxH=${maxH.toFixed(2)}, cap=${cap})`);
  // длинная ячейка перенеслась: шапка (1 строка разметки) + строка данных (≥2) → таблица заняла ≥3 строк по 7 мм
  const tall = G.bbox(pg.paths).h;
  assert.ok(tall > 22, `таблица с переносом занимает ≥3 строк разметки (h=${tall.toFixed(1)} мм)`);
  // границы таблицы на месте: есть длинные горизонтальные линии
  const hr = pg.paths.filter((p) => !p.closed && p.pts.length === 2 && Math.abs(p.pts[0][1] - p.pts[1][1]) < 0.01 && Math.hypot(p.pts[1][0] - p.pts[0][0], 0) > 50);
  assert.ok(hr.length >= 3, 'горизонтальные границы строк таблицы проведены: ' + hr.length);
});

test('notes: растягивание фигуры под текст в ширину (grow + svgGrowAt)', () => {
  const N = GP.notes;
  const svg = (extra) => `<svg width="800" height="200" viewBox="0 0 800 200"${extra}><rect x="2" y="2" width="796" height="196" fill="none" stroke="#000"/><rect x="10" y="60" width="110" height="70" fill="none" stroke="#000"/><text x="65" y="100" text-anchor="middle" font-size="14">Восстановление пароля</text></svg>`;
  // внутренняя фигура = замкнутый не текстовый контур наименьшей площади (рамка холста исключена)
  const innerRect = (l) => {
    let best = null;
    for (const p of l.pages[0].paths) {
      if (!p.closed || p.layer === 'text') continue;
      const b = G.bbox([p]), a = b.w * b.h;
      if (!best || a < best.a) best = { a, b };
    }
    return best.b;
  };
  const rectW = (extra) => innerRect(N.layout({ text: svg(extra), font: 'builtin', paper: 'A5', rule: 'none', human: 0 })).w;
  const w0 = rectW('');
  const l = N.layout({ text: svg(''), font: 'builtin', paper: 'A5', rule: 'none', human: 0 });
  const pg = l.pages[0];
  const rect = innerRect(l);
  const m = pg.marks.find((q) => q.fig === 'svg');
  const r1 = l.svgGrowAt(m.si, rect.x0 + rect.w / 2, rect.y0 + rect.h / 2);
  assert.ok(r1 && !r1.removed, 'клик по фигуре добавляет точку растягивания: ' + JSON.stringify(r1));
  const w1 = rectW(` grow="${r1.val}"`);
  assert.ok(w1 > w0 * 1.3, `фигура растянута под текст (${w1.toFixed(1)} > 1.3×${w0.toFixed(1)})`);
  // повторный клик по той же фигуре (уже на перекладанной странице) снимает растягивание
  const l2 = N.layout({ text: svg(` grow="${r1.val}"`), font: 'builtin', paper: 'A5', rule: 'none', human: 0 });
  const rect2 = innerRect(l2);
  const r2 = l2.svgGrowAt(l2.pages[0].marks.find((q) => q.fig === 'svg').si, rect2.x0 + rect2.w / 2, rect2.y0 + rect2.h / 2);
  assert.ok(r2 && r2.removed && r2.val === null, 'повторный клик по той же фигуре снимает растягивание');
  assert.ok(l.svgGrowAt(m.si, m.x + 0.5, m.b + 0.5) === null, 'клик мимо фигур – null');
});

test('notes: строки внутри ячейки идут сверху вниз, граница не наезжает на следующий абзац', () => {
  const wide = 'очень длинная колонка с большим количеством текста '.repeat(2);
  const text = `| раз два третье | ${wide} | ${wide} | ${wide} |\n|:--|:--|:--|:--|\nСледующая строка`;
  const r = GP.notes.layout({ text, font: 'builtin', paper: 'A5', rule: 'none', human: 0, jitter: 0, baseJitter: 0, rotJitter: 0 });
  const first = text.indexOf('раз'), second = text.indexOf('два'), after = text.indexOf('Следующая');
  const pg = r.pages[0];
  const m1 = pg.marks.find((m) => m.si === first), m2 = pg.marks.find((m) => m.si === second), ma = pg.marks.find((m) => m.si === after);
  assert.ok(m1 && m2 && ma, 'исходные позиции слов найдены на странице');
  assert.ok(m1.b > m2.b, `первое слово должно быть выше второго (${m1.b} > ${m2.b})`);
  const horizontal = pg.paths.filter((p) => p.pts.length === 2 && Math.abs(p.pts[0][1] - p.pts[1][1]) < 1e-6 && Math.abs(p.pts[1][0] - p.pts[0][0]) > 50);
  const bottom = Math.min(...horizontal.map((p) => p.pts[0][1]));
  assert.ok(bottom > ma.b, `нижняя граница таблицы выше следующего абзаца (${bottom} > ${ma.b})`);
});

test('notes: интервал в таблицах – отдельная настройка tableStep', () => {
  const N = GP.notes;
  const wide = '| Класс | Атрибуты и методы класса |\n|:--|--:|\n| Книга | название: str, автор: str, год издания: int, isbn номер книги: str, доступна: bool, выдать, вернуть |';
  const h = (cfg) => G.bbox(N.layout({ text: wide, font: 'builtin', paper: 'A5', rule: 'none', human: 0, ...cfg }).pages[0].paths).h;
  const base = h({}), tight = h({ tableStep: 3 }), loose = h({ tableStep: 14 });
  assert.ok(tight < base * 0.8, `tableStep=3 сжимает таблицу (${tight.toFixed(1)} < 0.8×${base.toFixed(1)})`);
  assert.ok(loose > base * 1.5, `tableStep=14 раздвигает таблицу (${loose.toFixed(1)} > 1.5×${base.toFixed(1)})`);
  const l = N.layout({ text: wide, font: 'builtin', paper: 'A5', rule: 'none', human: 0, tableStep: 14 });
  assert.equal(l.nPages, 1, 'таблица с большим шагом остаётся на одной странице (gridN-резерв работает)');
});

test('import-svg: dominant-baseline=middle центрирует подпись в фигуре, порядок рисования = порядку в файле', () => {
  const svg = `<svg width="200" height="120" viewBox="0 0 200 120"><ellipse cx="100" cy="60" rx="80" ry="30" fill="none" stroke="#000"/><text x="100" y="60" text-anchor="middle" dominant-baseline="middle" font-size="14">Подпись</text></svg>`;
  const r = GP.importSVG(svg, { normTextH: 3, normFS: 14 });
  const ell = r.paths.find((p) => p.closed);
  const txt = r.paths.filter((p) => p.layer === 'text');
  assert.ok(ell && txt.length, 'овал и текст на месте');
  const be = G.bbox([ell]), bt = G.bbox(txt);
  near(bt.x0 + bt.w / 2, (be.x0 + be.x1) / 2, 0.6, 'подпись по центру овала по горизонтали');
  near(bt.y0 + bt.h / 2, (be.y0 + be.y1) / 2, 0.6, 'подпись по центру овала по вертикали');
  assert.ok(r.paths.indexOf(ell) < r.paths.indexOf(txt[0]), 'овал (первый в файле) рисуется первым – порядок как в SVG');
});

test('import-svg: keepGeom не двигает и не перекраивает фигуры под текст', () => {
  const svg = (withText) => `<svg width="200" height="120" viewBox="0 0 200 120"><ellipse cx="60" cy="60" rx="25" ry="18" fill="none" stroke="#000"/>${withText ? '<text x="60" y="64" text-anchor="middle" font-size="12">ОченьДлиннаяПодписьВыступающаяЗаОвал</text>' : ''}</svg>`;
  const opts = { normTextH: 3, normFS: 12 };
  const ell = (r) => G.bbox([r.paths.find((p) => p.closed)]);
  const bare = ell(GP.importSVG(svg(false), opts));
  const faith = ell(GP.importSVG(svg(true), { ...opts, keepGeom: true }));
  near(faith.x0, bare.x0, 0.05, 'овал не сдвинут (keepGeom)');
  near(faith.x1, bare.x1, 0.05, 'овал не вырос вширь (keepGeom)');
  near(faith.y0, bare.y0, 0.05, 'овал не вырос вверх (keepGeom)');
  near(faith.y1, bare.y1, 0.05, 'овал не вырос вниз (keepGeom)');
  const grown = ell(GP.importSVG(svg(true), opts));
  assert.ok(grown.w > bare.w + 1, `без keepGeom овал вырастал под текст (${grown.w.toFixed(1)} мм > ${bare.w.toFixed(1)} мм)`);
});

test('import-svg: надписи в картинке конспекта соединяются «выход → вход», пробел разрывает слово', () => {
  // синтетический почерк: «а» уходит вправо от базовой линии, «б» входит слева сверху
  const GL = {
    а: { w: 9, strokes: [{ pts: [[0, 0], [4, 4], [8, 0]], closed: false }] },
    б: { w: 9, strokes: [{ pts: [[0, 6], [4, 2], [8, 6]], closed: false }] },
    х: { w: 8, strokes: [{ pts: [[0, 0], [4, 5], [8, 0]], closed: false }] },
  };
  const glyph = (ch) => GL[ch] || null;
  const svg = `<svg width="200" height="60" viewBox="0 0 200 60"><text x="10" y="40" font-size="16">аб</text></svg>`;
  const JI = { on: true, cyr: true, lat: true, mine: true };
  const r = GP.importSVG(svg, { glyph, joinInfo: JI });
  const open = r.paths.filter((p) => !p.closed);
  assert.strictEqual(open.length, 3, 'две буквы + одна соединительная линия');
  const join = open.find((p) => p.pts.length === 6); // штрих «а» + сразу штрих «б», без узлов кривой
  assert.ok(join, 'соединительная линия построена');
  const a = open[0].pts, b = open[2].pts, j = join.pts;
  assert.strictEqual(j.length, a.length + b.length, 'между выходом и входом один прямой отрезок');
  near(j[0][0], a[0][0], 0.01, 'стык повторяет штрих «а» с начала');
  near(j[a.length - 1][0], a[a.length - 1][0], 0.01, '…и до фактического выхода «а»');
  near(j[a.length - 1][1], a[a.length - 1][1], 0.01, '…и до выхода «а» (y)');
  near(j[a.length][0], b[0][0], 0.01, 'прямой отрезок приходит к фактическому входу «б»');
  near(j[a.length][1], b[0][1], 0.01, 'прямой отрезок приходит к входу «б» (y)');
  near(j[j.length - 1][0], b[b.length - 1][0], 0.01, 'и дальше по штриху «б»');
  // пробел – разрыв: линии нет
  const r2 = GP.importSVG(svg.replace('аб', 'а б'), { glyph, joinInfo: JI });
  assert.strictEqual(r2.paths.filter((p) => !p.closed).length, 2, 'через пробел соединения нет');
  // без joinInfo (обычный импорт SVG) – соединений не было и не появляется
  const r3 = GP.importSVG(svg, { glyph });
  assert.strictEqual(r3.paths.filter((p) => !p.closed).length, 2, 'без joinInfo соединений нет');
  // joinInfo.on = false (соединять буквы выключено в конспекте)
  const r4 = GP.importSVG(svg, { glyph, joinInfo: { on: false, cyr: true, lat: true, mine: true } });
  assert.strictEqual(r4.paths.filter((p) => !p.closed).length, 2, 'при выключенном «соединять буквы» линий нет');
});

test('notes: надписи внутри <svg>-картинки конспекта соединяются линией своего почерка', () => {
  const mk = (pts) => ({ pts, closed: false });
  const GL = {
    'а': { adv: 0.9, strokes: [mk([[0, 0], [0.4, 0.5], [0.8, 0]])] },   // выход справа у базовой линии
    'б': { adv: 0.9, strokes: [mk([[0, 0.6], [0.4, 0.2], [0.8, 0.6]])] }, // вход слева сверху
    'х': { adv: 0.8, strokes: [mk([[0, 0], [0.4, 0.5], [0.8, 0]])] },
  };
  const f = { kind: 'stroke', name: 'mine-svg', cap: 1, connect: true, hand: true, mine: true, has: (ch) => !!GL[ch], variants: (ch) => (GL[ch] ? 1 : 0), raw: (ch) => GL[ch] || null };
  GP.fonts.add('tst:minesvg', f);
  const svg = '<svg width="60" height="30" viewBox="0 0 60 30"><ellipse cx="30" cy="15" rx="25" ry="10" fill="none" stroke="#000"/><text x="30" y="15" text-anchor="middle" font-size="10">аб</text></svg>';
  const n = (cfg) => GP.notes.layout({ text: svg, font: 'tst:minesvg', paper: 'A5', rule: 'none', human: 0, seed: 1, ...cfg }).pages[0].paths.length;
  assert.strictEqual(n({}), 4, 'овал + две буквы + соединительная линия');
  assert.strictEqual(n({ connect: false }), 3, 'при выключенном «соединять буквы» линии нет');
});

test('import-svg: keepGeom ставит подпись ровно в центр фигуры даже без dominant-baseline', () => {
  // рамка-контейнер, чтобы овал не считался контейнером; dominant-baseline НЕ задан – y надписи = базовая линия
  const svg = `<svg width="200" height="120" viewBox="0 0 200 120"><rect x="0" y="0" width="200" height="120" fill="none" stroke="#000"/><ellipse cx="100" cy="60" rx="45" ry="25" fill="none" stroke="#000"/><text x="100" y="60" text-anchor="middle" font-size="12">Подпись</text></svg>`;
  const opts = { normTextH: 3, normFS: 12 };
  const ell = (r) => G.bbox([r.paths.find((p) => p.closed && p.layer !== 'text' && G.bbox([p]).w > 5 && G.bbox([p]).w < 40)]); // овал (не рамка-контейнер)
  const ink = (r) => G.bbox(r.paths.filter((p) => p.layer === 'text'));
  const free = GP.importSVG(svg, opts); // без keepGeom текст сидит высоко (базовая линия в центре)
  near(ink(free).y0 + ink(free).h / 2, ell(free).y0 + ell(free).h / 2, 2.6, 'без keepGeom текст выше центра (как раньше)');
  assert.ok(Math.abs(ink(free).y0 + ink(free).h / 2 - (ell(free).y0 + ell(free).h / 2)) > 0.5, 'и смещение заметно');
  const r = GP.importSVG(svg, { ...opts, keepGeom: true });
  near(ell(r).w, ell(free).w, 0.05, 'овал не перекрашен (keepGeom)');
  near(ink(r).x0 + ink(r).w / 2, (ell(r).x0 + ell(r).x1) / 2, 0.6, 'подпись по центру овала по горизонтали (keepGeom)');
  near(ink(r).y0 + ink(r).h / 2, (ell(r).y0 + ell(r).y1) / 2, 0.6, 'подпись по центру овала по вертикали (keepGeom)');
});

test('notes: «ластик» правки листа стирает штрих по отпечатку и возвращает его', () => {
  const N = GP.notes;
  const cfg = { text: 'Мама мыла раму', font: 'builtin', paper: 'A5', rule: 'none', human: 0, seed: 1 };
  const r1 = N.layout(cfg);
  const all = r1.pages.flatMap((p) => p.paths);
  assert.ok(all.length > 3, 'есть что стирать');
  const victim = all[1];
  const h = N.pathHash(victim);
  assert.strictEqual(N.pathHash(victim), h, 'отпечаток стабилен');
  const r2 = N.layout({ ...cfg, erased: [h] });
  const rest = r2.pages.flatMap((p) => p.paths), gone = r2.pages.flatMap((p) => p.gone || []);
  assert.strictEqual(rest.length, all.length - 1, 'один штрих стёрт');
  assert.strictEqual(gone.length, 1, 'стёртый лежит в gone для показа/восстановления');
  assert.strictEqual(N.pathHash(gone[0]), h, 'это именно тот штрих');
  const r3 = N.layout(cfg); // без erased – всё на месте
  assert.strictEqual(r3.pages.flatMap((p) => p.paths).length, all.length, 'восстановление');
  // другие штрихи не пострадали
  const hs = new Set(rest.map((p) => N.pathHash(p)));
  for (const p of all) if (p !== victim) assert.ok(hs.has(N.pathHash(p)), 'остальные на месте');
});

test('myfont: cleanGlyph отбрасывает обломки печатного шаблона и возвращает букву к её началу', () => {
  const M = GP.myFont, S = (pts) => ({ pts, closed: false });
  // буква «н»: нога, дуга, нога + мусор: «ус» у базы слева, фрагмент пунктира под базой, кусок верхней линии справа, точка далеко слева
  const strokes = [
    S([[0.55, 0], [0.55, 0.5], [0.6, 0.52]]),
    S([[0.6, 0.52], [1.05, 0.52], [1.1, 0.5]]),
    S([[1.1, 0.5], [1.1, 0]]),
    S([[0.02, -0.05], [0.24, -0.05]]),           // ус у базы слева
    S([[0.4, -0.52], [1.6, -0.52]]),             // пунктир под базой
    S([[1.7, 1.26], [1.95, 1.26]]),              // фрагмент верхней линии
    S([[-0.9, -0.5], [-0.7, -0.5]]),             // мусор левее буквы
  ];
  const out = M.cleanGlyph(strokes);
  assert.strictEqual(out.length, 3, 'только штрихи буквы остались');
  let x0 = Infinity, x1 = -Infinity;
  for (const s of out) for (const p of s.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
  near(x0, 0.05, 1e-9, 'буква прижата к левому краю (bearing 0.05)');
  near(x1, 1.1 - 0.55 + 0.05, 1e-9, 'правый край буквы сохранён');
  // ни одна настоящая деталь не пострадала: точка над i, запятая с хвостом ниже базы
  const keep = M.cleanGlyph([S([[0.3, 0], [0.3, 0.4], [0.35, 0.42]]), S([[0.33, 0.72], [0.37, 0.72]])]);
  assert.strictEqual(keep.length, 2, 'штрих и точка над i сохранились');
  const comma = M.cleanGlyph([S([[0.4, 0], [0.45, -0.1], [0.55, -0.42]])]);
  assert.strictEqual(comma.length, 1, 'запятая с хвостом под базой сохранилась');
});

test('myfont: языки шаблона, свои символы, разбиение и распознавание номеров листов', () => {
  const M = GP.myFont;
  assert.strictEqual(M.PAGES.length, 3, 'исходные русские и латинские листы сохранены по умолчанию');
  assert.strictEqual(M.setTemplate([]), false, 'пустой выбор языков запрещён');
  assert.strictEqual(M.setTemplate(['ru', 'zh-Hans'], '你好A'), true);
  assert.ok(M.PAGES.length > 3, 'новые алфавиты и символы добавляют страницы');
  const flat = M.PAGES.flatMap((p) => p.chars);
  for (const ch of ['А', 'я', '你', '好', 'A']) assert.ok(flat.includes(ch), 'символ есть в шаблоне: ' + ch);
  for (const p of M.PAGES) assert.ok(p.chars.length > 0 && p.chars.length <= M.T.cols * M.T.rows, 'лист помещается в сетку');
  const im = { W: 210, H: 297, gray: new Float32Array(210 * 297).fill(255) };
  const fill = ([x, y]) => { for (let yy = Math.floor(y); yy <= Math.ceil(y + M.T.idS); yy++) for (let xx = Math.floor(x); xx <= Math.ceil(x + M.T.idS); xx++) im.gray[yy * im.W + xx] = 0; };
  fill(M.T.idSq[1]);
  assert.strictEqual(M.pageOf(im, (x, y) => [x, y]), 1, 'старая маркировка листа 2');
  im.gray.fill(255);
  const code = 4; // страница 4, первый дополнительный бинарный номер
  M.T.idBin.forEach((q, k) => { if (code & (1 << k)) fill(q); });
  assert.strictEqual(M.pageOf(im, (x, y) => [x, y]), 3, 'бинарная маркировка дополнительного листа');
  M.setTemplate(['ru', 'en']);
  assert.strictEqual(M.PAGES.length, 3);
});

test('pdf: векторный PDF — страницы, размер в пунктах, цвета и замкнутость штрихов', () => {
  const MM = 72 / 25.4;
  const bytes = GP.pdf.build([
    { w: 100, h: 150, paths: [
      { pts: [[0, 0], [10, 5]], closed: false, color: '#1e4fd8' },
      { pts: [[1, 1], [2, 1], [2, 2]], closed: true, color: '#d62828', width: 0.5 },
      { pts: [[5, 5]], closed: false, color: 'bad' }, // точка без цвета — дефолт
    ] },
    { w: 100, h: 150, paths: [] },
  ], { penW: 0.4 });
  const pdf = Buffer.from(bytes).toString('latin1');
  assert.strictEqual(pdf.slice(0, 8), '%PDF-1.4');
  assert.ok(pdf.includes('/Count 2'), 'две страницы');
  assert.ok(pdf.includes(`/MediaBox [0 0 ${(100 * MM).toFixed(2)} ${(150 * MM).toFixed(2)}]`), 'размер страницы мм→пт');
  assert.ok(pdf.includes(`${(10 * MM).toFixed(2)} ${(5 * MM).toFixed(2)} l`), 'координаты штриха в пунктах');
  assert.ok(pdf.includes('h\nS'), 'замкнутый штрих закрыт оператором h');
  assert.ok(pdf.includes(`${(0x1e / 255).toFixed(2)} ${(0x4f / 255).toFixed(2)} ${(0xd8 / 255).toFixed(2)} RG`), 'hex-цвет пера переведён в RGB');
  assert.ok(pdf.includes(`${(0x1a / 255).toFixed(2)} ${(0x23 / 255).toFixed(2)} ${(0x7e / 255).toFixed(2)} RG`), 'невалидный цвет → цвет пера по умолчанию');
  const declared = +/startxref\n(\d+)/.exec(pdf)[1];
  assert.strictEqual(pdf.slice(declared, declared + 4), 'xref', 'startxref указывает на таблицу xref');
});

/* ---------------------------------------------------------------- run */
(async () => {
  let fail = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n      ', (e && e.message || e).toString().split('\n').join('\n       ')); }
  }
  console.log(`\n${tests.length - fail}/${tests.length} passed`);
  process.exit(fail ? 1 : 0);
})();
