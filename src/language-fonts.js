/* Built-in language fonts. Font binaries and HarfBuzz stay as separate offline assets and load on demand.
 * Noto fonts: SIL OFL 1.1 (assets/fonts/OFL-*.txt). HarfBuzz.js 0.4.15: MIT (assets/harfbuzz/LICENSE). */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const FN = GP.fonts;
  if (!FN) return;

  const defs = [
    { code: 'en', name: 'English — Noto Sans', file: 'NotoSans.ttf', sample: 'The quick brown fox jumps over the lazy dog. 123' },
    { code: 'ru', name: 'Русский — Noto Sans', file: 'NotoSans.ttf', sample: 'Съешь ещё этих мягких французских булок. 123' },
    { code: 'zh', name: '中文（繁體）— Noto Sans TC', file: 'NotoSansTC.ttf', sample: '繁體中文：繪圖機正在紙上書寫。123' },
    { code: 'zh-Hans', name: '中文（简体）— Noto Sans SC', file: 'NotoSansSC.ttf', sample: '简体中文：绘图仪正在纸上书写。123' },
    { code: 'hi', name: 'हिन्दी — Noto Sans Devanagari', file: 'NotoSansDevanagari.ttf', sample: 'हिन्दी: प्लॉटर कागज़ पर लिख रहा है। 123' },
    { code: 'es', name: 'Español — Noto Sans', file: 'NotoSans.ttf', sample: 'El veloz murciélago hindú comía cardillo y kiwi. 123' },
    { code: 'ar', name: 'العربية — Noto Sans Arabic', file: 'NotoSansArabic.ttf', sample: 'العربية: الراسمة تكتب على الورق. 123', rtl: true },
    { code: 'fr', name: 'Français — Noto Sans', file: 'NotoSans.ttf', sample: 'Portez ce vieux whisky au juge blond qui fume. 123' },
    { code: 'bn', name: 'বাংলা — Noto Sans Bengali', file: 'NotoSansBengali.ttf', sample: 'বাংলা: প্লটার কাগজে লিখছে। 123' },
    { code: 'pt', name: 'Português — Noto Sans', file: 'NotoSans.ttf', sample: 'Luís argüia à Júlia que ações, órgãos e línguas. 123' },
    { code: 'id', name: 'Bahasa Indonesia — Noto Sans', file: 'NotoSans.ttf', sample: 'Saya suka membaca dan menulis dengan plotter. 123' },
  ];
  const byId = new Map(defs.map((d) => ['lang:' + d.code, d]));
  const loading = new Map(), families = new Map();
  let hbPromise = null;

  // Empty registry entries make every language visible before its comparatively large font is downloaded from disk.
  for (const d of defs) if (!FN.get('lang:' + d.code)) FN.add('lang:' + d.code, {
    kind: 'outline', name: d.name, cap: 1, upem: 1000, numGlyphs: 0, builtin: true, unloaded: true,
    format: 'встроенный многоязычный', has: () => false, raw: () => null, rawGid: () => null,
  });

  function initHb(wasmBinary) {
    if (hbPromise) return hbPromise;
    const node = typeof process !== 'undefined' && process.versions && process.versions.node && typeof require === 'function';
    if (node && wasmBinary === undefined) hbPromise = Promise.resolve(require('../assets/harfbuzz'));
    else {
      const create = globalThis.createHarfBuzz || (node ? require('../assets/harfbuzz/hb.js') : null);
      const wrap = globalThis.hbjs || (node ? require('../assets/harfbuzz/hbjs.js') : null);
      if (!create || !wrap) return Promise.reject(new Error('HarfBuzz не найден'));
      const options = wasmBinary !== undefined ? { wasmBinary } : { locateFile: () => 'assets/harfbuzz/hb.wasm' };
      hbPromise = Promise.resolve(create(options)).then(wrap);
    }
    return hbPromise;
  }

  function attachShape(font, hb, buffer) {
    const blob = hb.createBlob(new Uint8Array(buffer));
    const face = hb.createFace(blob, 0);
    const hbFont = hb.createFont(face);
    hbFont.setScale(font.upem, font.upem);
    font._shape = (text) => {
      const b = hb.createBuffer();
      try {
        b.addText(text);
        b.guessSegmentProperties();
        hb.shape(hbFont, b);
        return b.json();
      } finally { b.destroy(); }
    };
    font._shapeResources = { blob, face, font: hbFont };
    return font;
  }

  async function loadFamily(file, wasmBinary) {
    if (families.has(file)) return families.get(file);
    const promise = (async () => {
      let buffer;
      if (wasmBinary && wasmBinary.fontBuffer) buffer = wasmBinary.fontBuffer;
      else if (typeof location !== 'undefined' && location.protocol === 'file:') {
        // Electron's file:// pages cannot use fetch() for local binary files; XHR supports them offline.
        buffer = await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('GET', 'assets/fonts/' + file);
          xhr.responseType = 'arraybuffer';
          xhr.onload = () => ((xhr.status === 200 || xhr.status === 0) && xhr.response ? resolve(xhr.response) : reject(new Error('HTTP ' + xhr.status + ': ' + file)));
          xhr.onerror = () => reject(new Error('Не удалось прочитать ' + file));
          xhr.send(null);
        });
      } else {
        const response = await fetch('assets/fonts/' + file);
        if (!response.ok) throw new Error('HTTP ' + response.status + ': ' + file);
        buffer = await response.arrayBuffer();
      }
      const hb = await initHb(wasmBinary && wasmBinary.wasmBinary);
      const font = await FN.parse(buffer.slice(0), file);
      font.format = 'встроенный многоязычный';
      attachShape(font, hb, buffer);
      return font;
    })().catch((error) => { families.delete(file); throw error; });
    families.set(file, promise);
    return promise;
  }

  async function load(id, options) {
    const d = byId.get(id);
    if (!d) throw new Error('Неизвестный языковой шрифт: ' + id);
    const current = FN.get(id);
    if (current && !current.unloaded) return current;
    if (loading.has(id)) return loading.get(id);
    const promise = (async () => {
      const base = await loadFamily(d.file, options);
      for (const item of defs.filter((x) => x.file === d.file)) {
        const font = Object.assign({}, base, {
          name: item.name, builtin: true, unloaded: false, language: item.code, direction: item.rtl ? 'rtl' : 'ltr',
          _cache: new Map(),
        });
        FN.add('lang:' + item.code, font);
      }
      return FN.get(id);
    })().catch((error) => { loading.delete(id); throw error; });
    loading.set(id, promise);
    return promise;
  }

  GP.languageFonts = {
    list: () => defs.map((d) => ({ ...d, id: 'lang:' + d.code })),
    is: (id) => byId.has(id),
    sample: (id) => (byId.get(id) || defs[1]).sample,
    load,
    // Test / embedding hook: { fontBuffer, wasmBinary }. Normal application calls load(id) without arguments.
    loadBuffer: (id, fontBuffer, wasmBinary) => load(id, { fontBuffer, wasmBinary }),
  };
})();
