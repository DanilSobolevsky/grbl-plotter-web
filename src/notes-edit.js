/* Edit the handwritten notes right on the sheet in the 2D preview: arrow handles on the writing frame (margins),
   on the second row (line spacing), "A" (letter height), ✥ (move a free sheet), plus a small arrow toolbar for
   fine nudges. Works on rotated sheets and on mirrored right pages. */
(function () {
  const GP = globalThis.GP, { $ } = GP.ui, A = GP.app, S = A.S, pv = GP.preview;
  const D2R = Math.PI / 180;
  const f1 = (v) => (+v).toFixed(1);
  let hidden = false;
  try { hidden = localStorage.getItem('grbl-plotter-notes-edit') === '0'; } catch (e) {}

  const bar = document.createElement('div');
  bar.id = 'nEditBar';
  bar.innerHTML = `<span class="ne-t">Текст на листе</span>
    <button data-e="left" data-i="prev" title="Сдвинуть текст влево (Shift – 5 мм)" aria-label="Влево"></button><button data-e="right" data-i="next" title="Вправо" aria-label="Вправо"></button><button data-e="up" data-i="up" title="Вверх" aria-label="Вверх"></button><button data-e="down" data-i="down" title="Вниз" aria-label="Вниз"></button>
    <span class="ne-sep"></span><button data-e="size-" title="Буквы меньше">A−</button><button data-e="size+" title="Буквы больше">A+</button>
    <span class="ne-sep"></span><select data-e="rows" title="Строки текста на линиях тетради"><option value="0">свой шаг</option><option value="1">на каждой линии</option><option value="2">через одну</option><option value="3">через две</option></select><button data-e="step-" title="Строки плотнее">Плотнее</button><button data-e="step+" title="Строки реже">Реже</button>
    <span class="ne-sep"></span><button data-e="hide" data-i="close" title="Спрятать стрелки" aria-label="Спрятать"></button>`;
  $('#stage').appendChild(bar);
  const show = document.createElement('button');
  show.id = 'hNotesEdit'; show.dataset.i = 'pen'; show.textContent = 'Править на листе'; show.title = 'Стрелки на листе: поля, строки, размер букв';
  show.onclick = () => setHidden(false);
  $('#hud').appendChild(show);
  const st = document.createElement('style');
  st.textContent = `#nEditBar{position:absolute;left:50%;transform:translateX(-50%);bottom:10px;display:none;align-items:center;gap:4px;z-index:2;background:var(--panel);border:1px solid var(--line2);border-radius:11px;padding:4px 6px;box-shadow:var(--shadow)}
    #nEditBar button{height:26px;min-width:30px;padding:0 6px;font-size:12px}#nEditBar select{height:26px;width:auto;font-size:12px;padding:0 4px}#nEditBar .ne-t{font-size:12px;color:var(--mut);margin:0 4px;white-space:nowrap}#nEditBar{white-space:nowrap}#nEditBar .ne-sep{width:1px;height:18px;background:var(--line);margin:0 2px}`;
  document.head.appendChild(st);
  function setHidden(h) { hidden = h; try { localStorage.setItem('grbl-plotter-notes-edit', h ? '0' : '1'); } catch (e) {} sync(); }

  /* ---------------------------------------------------------------- geometry of the shown writing frame */
  const frameOf = (l) => { const f = GP.sheetFrames ? GP.sheetFrames(l) : null; return f && f[0]; };
  const toLocal = (F, wx, wy) => { const a = -F.ang * D2R, dx = wx - F.o[0], dy = wy - F.o[1]; return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; };
  const toWorld = (F, x, y) => { const a = F.ang * D2R; return [F.o[0] + x * Math.cos(a) - y * Math.sin(a), F.o[1] + x * Math.sin(a) + y * Math.cos(a)]; };
  // margins as seen on the page: on a mirrored (right) page the visual left margin is notes.mr
  const visKey = (F, k) => (F.mir && (k === 'ml' || k === 'mr') ? (k === 'ml' ? 'mr' : 'ml') : k);

  let relayout = 0;
  function change(l, keys) {
    pv.setPaper(GP.sheetFrames(l)); // the frame follows the mouse at once, the text a moment later
    clearTimeout(relayout); relayout = setTimeout(() => GP.notesUI.changed('note:' + keys[0]), 140);
    sync();
  }
  function setVis(l, F, k, v) { const nt = l.notes; nt[visKey(F, k)] = +Math.max(0, v).toFixed(1); }

  function handles(l) {
    const F = frameOf(l); if (!F) return null;
    const nt = l.notes, W = F.w, H = F.h, midY = (F.mb + H - F.mt) / 2, midX = (F.ml + W - F.mr) / 2;
    const b0 = F.baselines && F.baselines.length ? F.baselines[0] + (F.dy || 0) : H - F.mt - nt.size;
    const at = (x, y) => toWorld(F, x, y), snap = (v, e, st) => (e && e.shiftKey ? v : Math.round(v / st) * st);
    const out = [];
    const H_ = (id, x, y, dir, extra) => { const p = at(x, y); out.push({ id, x: p[0], y: p[1], dir, ang: F.ang, cursor: dir === 'ew' ? 'ew-resize' : 'ns-resize', ...extra }); };
    H_('ml', F.ml, midY, 'ew', { label: () => `Поле слева ${f1(F2().ml)} мм`, drag: (wx, wy, e) => { const [x] = toLocal(F, wx, wy); setVis(l, F, 'ml', Math.min(snap(x, e, 0.5), W - F.mr - 20)); change(l, ['ml']); } });
    H_('mr', W - F.mr, midY, 'ew', { label: () => `Поле справа ${f1(F2().mr)} мм`, drag: (wx, wy, e) => { const [x] = toLocal(F, wx, wy); setVis(l, F, 'mr', Math.min(snap(W - x, e, 0.5), W - F.ml - 20)); change(l, ['mr']); } });
    H_('mt', midX, H - F.mt, 'ns', { label: () => `Поле сверху ${f1(F2().mt)} мм`, drag: (wx, wy, e) => { const [, y] = toLocal(F, wx, wy); setVis(l, F, 'mt', Math.min(snap(H - y, e, 0.5), H - F.mb - 15)); change(l, ['mt']); } });
    H_('mb', midX, F.mb, 'ns', { label: () => `Поле снизу ${f1(F2().mb)} мм`, drag: (wx, wy, e) => { const [, y] = toLocal(F, wx, wy); setVis(l, F, 'mb', Math.min(snap(y, e, 0.5), H - F.mt - 15)); change(l, ['mb']); } });
    // line spacing: on the second row, near the right edge of the text
    const base = GP.notesBase && GP.notesBase(l);
    H_('step', W - F.mr - 6, b0 - nt.lineStep, 'ns', { glyph: '⇕', label: () => (+nt.lineEvery && base ? `Строки: ${['', 'каждая линия', 'через одну', 'через две'][nt.lineEvery] || 'через ' + (nt.lineEvery - 1)} (${f1(nt.lineStep)} мм)` : `Шаг строк ${f1(nt.lineStep)} мм`),
      drag: (wx, wy, e) => {
        const [, y] = toLocal(F, wx, wy), d = b0 - y;
        if (base && !e.shiftKey && d >= base.step * 0.75) { nt.lineEvery = Math.max(1, Math.min(6, Math.round(d / base.step))); nt.lineStep = +(nt.lineEvery * base.step).toFixed(2); } // whole notebook lines
        else { nt.lineEvery = 0; nt.lineStep = +Math.max(0.5, Math.min(40, snap(d, e, 0.5))).toFixed(1); } // closer than one line, or Shift: any step down to 0.5 mm
        change(l, ['lineEvery']);
      } });
    // letter height: at the top of the first letters
    H_('size', F.ml + 3, b0 + nt.size, 'ns', { glyph: 'A', label: () => `Высота букв ${f1(nt.size)} мм`, drag: (wx, wy, e) => { const [, y] = toLocal(F, wx, wy); nt.size = +Math.max(1, Math.min(25, snap(y - b0, e, 0.1))).toFixed(1); change(l, ['size']); } });
    // a free sheet can be moved as a whole
    if (!F.onSheet) {
      const p = at(0, H); let start = null;
      out.push({ id: 'move', x: p[0], y: p[1], dir: 'move', ang: F.ang, label: () => `Лист: X ${f1(l.x)} Y ${f1(l.y)} мм`,
        drag: (wx, wy, e) => { if (!start) start = { wx, wy, x: l.x, y: l.y }; l.x = +(start.x + snap(wx - start.wx, e, 0.5)).toFixed(1); l.y = +(start.y + snap(wy - start.wy, e, 0.5)).toFixed(1); pv.setPaper(GP.sheetFrames(l)); clearTimeout(relayout); relayout = setTimeout(() => { A.renderLayers(); GP.regen(); }, 140); sync(); },
        end: () => { start = null; } });
    }
    return out;
    function F2() { const g = frameOf(l) || F; return g; }
  }

  function ok() {
    const l = GP.notesUI.selNotes();
    if (!l || !l.visible || !l.info || (GP.view3d && GP.view3d.on) || (GP.book3d && GP.book3d.on)) return null;
    return l;
  }
  function sync() {
    const l = ok();
    show.style.display = l && hidden ? '' : 'none';
    bar.style.display = l && !hidden ? 'flex' : 'none';
    pv.setHandles(l && !hidden ? handles(l) : null);
    if (l && document.activeElement !== rowsSel) rowsSel.value = String(+l.notes.lineEvery || 0);
  }

  const rowsSel = bar.querySelector('[data-e="rows"]');
  rowsSel.addEventListener('change', () => {
    const l = ok(); if (!l) return;
    const base = GP.notesBase && GP.notesBase(l), n = +rowsSel.value;
    if (n && !base) { A.toast('Нет линий для привязки: замерьте тетрадь (клетка/линейка) или включите разлиновку «Клетка»', true); rowsSel.value = '0'; return; }
    l.notes.lineEvery = n; change(l, ['lineEvery']);
  });
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-e]'); const l = ok(); if (!b || !l) return;
    const F = frameOf(l); if (!F) return;
    const nt = l.notes, s = e.shiftKey ? 5 : 1, k = b.dataset.e;
    if (k === 'hide') return setHidden(true);
    if (k === 'left' && F.ml >= s) { setVis(l, F, 'ml', F.ml - s); setVis(l, F, 'mr', F.mr + s); return change(l, ['ml']); }
    if (k === 'right' && F.mr >= s) { setVis(l, F, 'ml', F.ml + s); setVis(l, F, 'mr', F.mr - s); return change(l, ['ml']); }
    if (k === 'up' && F.mt >= s) { nt.mt = +(F.mt - s).toFixed(1); nt.mb = +(F.mb + s).toFixed(1); return change(l, ['mt']); }
    if (k === 'down' && F.mb >= s) { nt.mt = +(F.mt + s).toFixed(1); nt.mb = +(F.mb - s).toFixed(1); return change(l, ['mt']); }
    if (k === 'size-' || k === 'size+') { nt.size = +Math.max(1, nt.size + (k === 'size+' ? 0.2 : -0.2) * s).toFixed(1); return change(l, ['size']); }
    if (k === 'step-' || k === 'step+') {
      const base = GP.notesBase && GP.notesBase(l);
      if (base && +nt.lineEvery && !(k === 'step-' && +nt.lineEvery === 1)) { nt.lineEvery = Math.max(1, Math.min(6, +nt.lineEvery + (k === 'step+' ? 1 : -1))); nt.lineStep = +(nt.lineEvery * base.step).toFixed(2); return change(l, ['lineEvery']); }
      nt.lineEvery = 0; nt.lineStep = +Math.max(0.5, nt.lineStep + (k === 'step+' ? 0.5 : -0.5) * s).toFixed(1); return change(l, ['lineStep']); // below one line: own step, down to 0.5 mm
    }
  });

  const prev = GP.onProgramChanged;
  GP.onProgramChanged = () => { if (prev) prev(); sync(); };
  document.addEventListener('click', (e) => { if (e.target.closest('#h3d, #hBook, #bookBar, #h3dTop, #h3dFront, #h3dIso')) setTimeout(sync, 50); }, true);
  sync();
})();
