/* Word (.docx) → текст конспекта.
 * Без внешних зависимостей: zip читается по центральному каталогу, сжатые
 * записи разжимаются встроенным DecompressionStream('deflate-raw') (браузер и Node 18+),
 * XML разбирает тот же минимальный парсер, что и для SVG (GP.xml).
 * Переносится: заголовки, абзацы, жирный/подчёркнутый/зачёркнутый, маркированные
 * и нумерованные списки, таблицы, разрывы страниц. Картинки пропускаются.
 */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const D = (GP.docx = {});

  /* ---------------- zip ---------------- */
  const u16 = (u, i) => u[i] | (u[i + 1] << 8);
  const u32 = (u, i) => (u[i] | (u[i + 1] << 8) | (u[i + 2] << 16) | (u[i + 3] << 24)) >>> 0;

  const inflateRaw = async (u8) => {
    if (typeof DecompressionStream !== 'function') throw new Error('Этот браузер не умеет разжимать deflate (нужен DecompressionStream)');
    const ds = new DecompressionStream('deflate-raw');
    const ab = await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer();
    return new Uint8Array(ab);
  };

  async function unzip(buf) {
    const u = new Uint8Array(buf);
    // End Of Central Directory: ищем сигнатуру с конца
    let eocd = -1;
    for (let i = u.length - 22; i >= Math.max(0, u.length - 65558); i--)
      if (u[i] === 0x50 && u[i + 1] === 0x4b && u[i + 2] === 0x05 && u[i + 3] === 0x06) { eocd = i; break; }
    if (eocd < 0) throw new Error('Это не DOCX-файл (не найден каталог zip)');
    const n = u16(u, eocd + 10);
    let p = u32(u, eocd + 16);
    const files = new Map();
    const dec = new TextDecoder();
    for (let k = 0; k < n; k++) {
      if (u32(u, p) !== 0x02014b50) break;
      const method = u16(u, p + 10), csize = u32(u, p + 20), nlen = u16(u, p + 28), elen = u16(u, p + 30), clen = u16(u, p + 32), lho = u32(u, p + 42);
      const name = dec.decode(u.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + elen + clen;
      if (u32(u, lho) !== 0x04034b50) continue;
      const ln = u16(u, lho + 26), le = u16(u, lho + 28);
      const data = u.subarray(lho + 30 + ln + le, lho + 30 + ln + le + csize);
      if (method === 0) files.set(name, data.slice());
      else if (method === 8) files.set(name, await inflateRaw(data));
      else files.set(name, null); // неизвестный метод — пропускаем
    }
    return files;
  }

  /* ---------------- xml helpers ---------------- */
  // w:p → p, w:val="…" → val="…" (парсер снимает префикс только с имён элементов)
  const stripNS = (s) => s.replace(/<(\/?)[A-Za-z_][\w.-]*:/g, '<$1');
  const A = (node, name, dflt) => {
    if (!node) return dflt;
    let v = node.attrs[name];
    if (v === undefined) for (const k of Object.keys(node.attrs)) if (k.split(':').pop() === name) { v = node.attrs[k]; break; }
    return v === undefined ? dflt : v;
  };
  const kids = (node, name) => node.children.filter((c) => c.name === name);
  const kid = (node, name) => node.children.find((c) => c.name === name);
  const on = (node, name) => { const v = A(node, 'val'); return v !== '0' && v !== 'false' && v !== 'off' && v !== 'none'; };
  const runsDeep = (n, acc = []) => { for (const q of n.children) { if (q.name === 'r') acc.push(q); runsDeep(q, acc); } return acc; };
  const PGBRK = '\u0001PGBRK\u0001';

  /* ---------------- styles → уровни заголовков / цитат ---------------- */
  const headingLevels = (stylesXml) => {
    const map = new Map();
    if (!stylesXml) return map;
    const root = GP.xml.parse(stripNS(new TextDecoder().decode(stylesXml)));
    for (const st of kids(kid(root, 'styles') || root, 'style')) {
      if (A(st, 'type') !== 'paragraph') continue;
      const sid = A(st, 'styleId', ''), nm = (A(kid(st, 'name'), 'val', '') || '').toLowerCase();
      let lvl = null;
      let m = /^heading\s*(\d)/i.exec(nm) || /^заголовок\s*(\d)/i.exec(nm);
      if (m) lvl = +m[1];
      else if (/^heading\s*(\d)/i.test(sid)) lvl = +/^heading\s*(\d)/i.exec(sid)[1];
      else if (/^[1-9]$/.test(sid) && /заголовок|heading/.test(nm)) lvl = +sid;
      if (lvl) map.set(sid.toLowerCase(), { h: Math.min(3, lvl) });
      else if (/quote|цитат|block text/.test(nm) && !/caption|подпись/.test(nm)) map.set(sid.toLowerCase(), { q: true });
    }
    return map;
  };

  /* ---------------- numbering: numId → маркер/нумерация ---------------- */
  const numbering = (xml) => {
    const fmt = new Map(); // numId -> {ilvl -> 'bullet'|'decimal'}
    if (!xml) return fmt;
    const root = GP.xml.parse(stripNS(new TextDecoder().decode(xml)));
    const ns = kid(root, 'numbering') || root;
    const abs = new Map();
    for (const an of kids(ns, 'abstractNum')) {
      const lv = new Map();
      for (const l of kids(an, 'lvl')) lv.set(+A(l, 'ilvl', 0), A(kid(l, 'numFmt'), 'val', 'bullet'));
      abs.set(A(an, 'abstractNumId'), lv);
    }
    for (const num of kids(ns, 'num')) {
      const a = abs.get(A(kid(num, 'abstractNumId'), 'val'));
      if (a) fmt.set(A(num, 'numId'), a);
    }
    return fmt;
  };

  /* ---------------- преобразование ---------------- */
  D.toNotes = async (buf) => {
    const files = await unzip(buf);
    const docXml = files.get('word/document.xml');
    if (!docXml) throw new Error('В файле нет word/document.xml — это точно DOCX?');
    const root = GP.xml.parse(stripNS(new TextDecoder().decode(docXml)));
    const body = kid(root, 'body');
    if (!body) throw new Error('Структура документа не распознана');
    const heads = headingLevels(files.get('word/styles.xml'));
    const nums = numbering(files.get('word/numbering.xml'));
    const counters = new Map(); // "numId:ilvl" -> n
    const stats = { paragraphs: 0, headings: 0, tables: 0, lists: 0, images: 0, pageBreaks: 0 };
    const out = [];

    const runText = (r) => {
      let s = '';
      for (const c of r.children) {
        if (c.name === 't' || c.name === 'delText') s += c.text;
        else if (c.name === 'tab') s += ' ';
        else if (c.name === 'br' || c.name === 'cr') { if (A(c, 'type') === 'page') { stats.pageBreaks++; s += PGBRK; } else s += '\n'; }
        else if (c.name === 'noBreakHyphen') s += '-';
        else if (c.name === 'drawing' || c.name === 'pict') stats.images++;
      }
      return s;
    };
    const fmtRun = (r, s) => {
      if (!s) return s;
      const rp = kid(r, 'rPr');
      if (!rp) return s;
      const strike = kid(rp, 'strike') && on(kid(rp, 'strike')) || kid(rp, 'dstrike') && on(kid(rp, 'dstrike'));
      if (strike) s = '~~' + s + '~~';
      const u = kid(rp, 'u');
      if (u && A(u, 'val', 'single') !== 'none') s = '__' + s + '__';
      const b = kid(rp, 'b');
      if (b && on(b)) s = '**' + s + '**';
      return s;
    };
    const para = (p) => {
      const ppr = kid(p, 'pPr');
      const style = ppr ? (A(kid(ppr, 'pStyle'), 'val', '') || '').toLowerCase() : '';
      const st = heads.get(style);
      let lvl = st && st.h || null;
      if (!lvl) {
        const m = /^heading\s*(\d)/i.exec(style) || /^заголовок\s*(\d)/i.exec(style);
        if (m) lvl = Math.min(3, +m[1]);
      }
      let text = '';
      for (const c of p.children) {
        if (c.name === 'r') text += fmtRun(c, runText(c));
        else if (c.name === 'oMath' || c.name === 'oMathPara') {   // формула Word → $…$ (грубая распечатка)
          const mt = runsDeep(c).map((r) => kids(r, 't').map((t) => t.text).join('')).join(' ');
          if (mt.trim()) text += '$' + mt.trim() + '$';
        } else if (c.name === 'hyperlink' || c.name === 'fldSimple' || c.name === 'sdt') for (const r of runsDeep(c)) text += fmtRun(r, runText(r));
      }
      text = text.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').trim();
      const numpr = ppr && kid(ppr, 'numPr');
      if (numpr) {
        const nid = A(kid(numpr, 'numId'), 'val'), il = +A(kid(numpr, 'ilvl'), 'val', 0) || 0;
        const fm = (nums.get(nid) || new Map()).get(il) || 'bullet';
        const key = nid + ':' + il;
        const n = (counters.get(key) || 0) + 1;
        counters.set(key, n);
        for (const k of [...counters.keys()]) if (k.startsWith(nid + ':') && +k.split(':')[1] > il) counters.delete(k);
        stats.lists++;
        return { indent: fm === 'bullet' ? '  '.repeat(il) + '- ' : '  '.repeat(il) + n + '. ', text };
      }
      if (lvl) { stats.headings++; return { h: '#'.repeat(lvl) + ' ', text }; }
      if (st && st.q) return { text: text ? '> ' + text.replace(/\n/g, '\n> ') : '' };
      if (text) stats.paragraphs++;
      return { text };
    };
    const emitPara = (p) => {
      const r = para(p);
      if (!r.text && !r.h && !r.indent) return;
      out.push((r.h || '') + (r.indent || '') + r.text);
    };
    for (const node of body.children) {
      if (node.name === 'p') {
        const raw = (() => { const ppr = kid(node, 'pPr'); return ppr && kid(ppr, 'rPr') && kid(kid(ppr, 'rPr'), 'pageBreakBefore'); })();
        if (raw) { out.push('---page---'); stats.pageBreaks++; }
        emitPara(node);
      } else if (node.name === 'tbl') {
        stats.tables++;
        const rows = kids(node, 'tr').map((tr) => kids(tr, 'tc').map((tc) => {
          const cell = [];
          for (const c of tc.children) if (c.name === 'p') { const r = para(c); cell.push(r.text); }
          return cell.join(' ').replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
        })).filter((r) => r.length);
        if (rows.length) {
          const nc = Math.max(...rows.map((r) => r.length));
          const norm = rows.map((r) => r.concat(Array.from({ length: nc - r.length }, () => '')));
          out.push('| ' + norm[0].join(' | ') + ' |');
          out.push('|' + ':-|'.repeat(nc));
          for (const r of norm.slice(1)) out.push('| ' + r.join(' | ') + ' |');
        }
      }
    }
    let text = out.join('\n').split(PGBRK).join('\n---page---\n');
    text = text.replace(/\n{3,}/g, '\n\n').trim();
    return { text, stats };
  };
  D.quickInfo = (stats) => {
    const p = [];
    if (stats.headings) p.push('заголовков: ' + stats.headings);
    if (stats.paragraphs) p.push('абзацев: ' + stats.paragraphs);
    if (stats.lists) p.push('пунктов списков: ' + stats.lists);
    if (stats.tables) p.push('таблиц: ' + stats.tables);
    if (stats.pageBreaks) p.push('разрывов страниц: ' + stats.pageBreaks);
    if (stats.images) p.push('картинок пропущено: ' + stats.images);
    return p.join(', ');
  };
})();
