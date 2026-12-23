/* Code 128 (set B) and Code 39 barcodes → rectangles. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const G = GP.geom;
  const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
  const C39 = { 0: 'nnnwwnwnn', 1: 'wnnwnnnnw', 2: 'nnwwnnnnw', 3: 'wnwwnnnnn', 4: 'nnnwwnnnw', 5: 'wnnwwnnnn', 6: 'nnwwwnnnn', 7: 'nnnwnnwnw', 8: 'wnnwnnwnn', 9: 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn', $: 'nwnwnwnnn', '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn' };

  /** returns array of bar widths in modules: [bar, space, bar, ...] */
  GP.code128Widths = (text) => {
    const codes = [104];
    let sum = 104;
    [...text].forEach((ch, i) => {
      const v = ch.charCodeAt(0) - 32;
      if (v < 0 || v > 95) throw new Error('Code128: unsupported character "' + ch + '"');
      codes.push(v); sum += v * (i + 1);
    });
    codes.push(sum % 103, 106);
    return codes.flatMap((c) => [...C128[c]].map(Number));
  };
  GP.code39Widths = (text, ratio = 3) => {
    const t = '*' + text.toUpperCase() + '*', w = [];
    [...t].forEach((ch, i) => {
      const p = C39[ch];
      if (!p) throw new Error('Code39: unsupported character "' + ch + '"');
      [...p].forEach((c) => w.push(c === 'w' ? ratio : 1));
      if (i < t.length - 1) w.push(1);
    });
    return w;
  };
  GP.barcodePaths = (text, o = {}) => {
    const { type = 'code128', module = 0.4, height = 12, color = '#000000' } = o;
    const widths = type === 'code39' ? GP.code39Widths(text) : GP.code128Widths(text);
    const out = [];
    let x = 0;
    widths.forEach((w, i) => {
      if (i % 2 === 0) out.push(G.path([[x * module, 0], [(x + w) * module, 0], [(x + w) * module, height], [x * module, height]], { closed: true, color, layer: 'barcode' }));
      x += w;
    });
    return { paths: out, width: x * module };
  };
})();
