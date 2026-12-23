/* Registers the built-in handwriting fonts (src/hand-data.js) as stroke fonts in GP.fonts. */
(function () {
  const GP = globalThis.GP, D = GP.handData;
  if (!D || !GP.fonts) return;
  const Q = D.Q;
  const decode = (s) => {
    const closed = s[0] === 'c', a = (closed ? s.slice(1) : s).split(',').map(Number), pts = [];
    let x = 0, y = 0;
    for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; y += a[i + 1]; pts.push([x / Q, y / Q]); }
    return { pts, closed };
  };
  GP.hand = [];
  for (const [key, f] of Object.entries(D.fonts)) {
    const cache = new Map();
    const font = {
      kind: 'stroke', name: f.name, upem: 1, cap: 1, builtin: true, connect: f.connect, credit: f.credit,
      format: 'встроенный рукописный', numGlyphs: Object.keys(f.glyphs).length,
      has: (ch) => ch === ' ' || !!f.glyphs[ch],
      raw(ch) {
        if (ch === ' ') return { adv: 0.32, strokes: [] };
        if (cache.has(ch)) return cache.get(ch);
        const g = f.glyphs[ch];
        const r = g ? { adv: g[0], strokes: g.slice(1).map(decode) } : null;
        cache.set(ch, r); return r;
      },
    };
    GP.fonts.add('hand:' + key, font);
    GP.hand.push('hand:' + key);
  }
})();
