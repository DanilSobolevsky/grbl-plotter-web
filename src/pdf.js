/* Minimal dependency-free vector PDF writer (PDF 1.4, uncompressed ASCII streams).
   Used to export the laid-out note: one PDF page per note page, pen strokes as vector lines. */
(function () {
  const GP = globalThis.GP;
  const MM = 72 / 25.4; // мм → пункты
  const F = (v) => {
    const s = (Math.round(v * 100) / 100).toFixed(2);
    return s;
  };
  const RGB = (hex, dflt) => {
    const m = typeof hex === 'string' && /^#([0-9a-f]{6})$/i.exec(hex);
    const h = m ? m[1] : dflt;
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  };

  const GPdf = {
    /* pages: [{w, h (мм), paths: [{pts:[[x,y]..], closed, color, width (мм), layer}]}]
       opts: { penW (мм, толщина пера по умолчанию), inkColor }
       → Uint8Array готового PDF */
    build(pages, opts = {}) {
      const contents = pages.map((pg) => {
        const L = ['q', '1 J 1 j'];
        let curW = null, curC = '';
        for (const p of pg.paths || []) {
          const pts = p.pts || [];
          if (!pts.length) continue;
          const w = (+p.width > 0 ? Math.max(0.05, +p.width) : +opts.penW || 0.4) * MM;
          const c = RGB(p.color, '1a237e');
          const cs = `${F(c[0])} ${F(c[1])} ${F(c[2])} RG`;
          if (w !== curW || cs !== curC) { L.push(`${F(w)} w`, cs); curW = w; curC = cs; }
          if (pts.length < 2) { // точка — маленький кружок 8 сегментов
            const r = Math.max(0.02, w / 2);
            let d = '';
            for (let i = 0; i <= 8; i++) {
              const a = (i / 8) * Math.PI * 2, x = pts[0][0] * MM + r * Math.cos(a), y = pts[0][1] * MM + r * Math.sin(a);
              d += (i ? ' l ' : '') + `${F(x)} ${F(y)}`;
            }
            L.push(d, 'h', 'S');
            continue;
          }
          let d = `${F(pts[0][0] * MM)} ${F(pts[0][1] * MM)} m`;
          for (let i = 1; i < pts.length; i++) d += ` ${F(pts[i][0] * MM)} ${F(pts[i][1] * MM)} l`;
          if (p.closed) d += ' h';
          L.push(d, 'S');
        }
        L.push('Q');
        return L.join('\n');
      });

      const n = pages.length;
      const objs = new Array(2 + n * 2 + 1); // 1-каталог, 2-дерево, потом пары страница/поток
      const kids = [];
      for (let i = 0; i < n; i++) {
        const pageId = 3 + i * 2, contId = 4 + i * 2;
        kids.push(`${pageId} 0 R`);
        const W = F(pages[i].w * MM), H = F(pages[i].h * MM);
        objs[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << >> /Contents ${contId} 0 R >>`;
        const s = contents[i];
        objs[contId] = `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
      }
      objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
      objs[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${n} >>`;

      let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
      const off = new Array(objs.length);
      for (let i = 1; i < objs.length; i++) { off[i] = out.length; out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
      const x0 = out.length;
      out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
      for (let i = 1; i < objs.length; i++) out += `${String(off[i]).padStart(10, '0')} 00000 n \n`;
      out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${x0}\n%%EOF`;
      const bytes = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
      return bytes;
    },
  };
  GP.pdf = GPdf;
})();
