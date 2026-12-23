/* Find the paper by itself: the plotter draws a small card – 16 dashes, each one with the pen a little lower – and a photo
   of the card tells from what depth the pen really writes. The card is drawn by the pen itself, so the four corner discs
   (drawn at the deepest setting) give the exact place of every dash in the photo.
   Pure parts (card, G-code, analysis) work without the page and are tested in test/run.js. */
(function () {
  const GP = globalThis.GP;
  const P = (GP.penFind = {});

  /* ------------------------------------------------------------------ the card (mm, y down, origin top-left) */
  const K = {
    W: 70, H: 44,
    discs: [[4.5, 4.5], [65.5, 4.5], [65.5, 39.5], [4.5, 39.5]], r: 2.5, // TL TR BR BL (going round)
    sq: [8.5, 2.5, 4], // orientation square next to the top-left disc
    N: 16, tx0: 8, dx: 3.6, ty0: 12, ty1: 26, labY: 31.5, labS: 2.6,
  };
  P.K = K;
  P.tickX = (i) => K.tx0 + i * K.dx;
  /** depths below "верх" for every dash, mm */
  P.depths = (max, n = K.N) => Array.from({ length: n }, (_, i) => +(((i + 1) * max) / n).toFixed(3));
  /** a sensible search range: a bit more than the current pen travel, or 6 mm when nothing is set yet */
  P.defaultMax = (g) => {
    const span = Math.abs(+g.zDown - +g.zUp);
    return span >= 0.3 ? Math.min(15, Math.max(2, Math.round(span * 1.6 * 2) / 2)) : 6;
  };
  /** which way is down: −1 when the pen goes down with smaller Z (usual GRBL), +1 when Z grows downwards */
  P.dirOf = (g) => (Math.abs(+g.zDown - +g.zUp) >= 0.05 ? (+g.zDown < +g.zUp ? -1 : 1) : -1);

  /** card drawing as pen strokes in card mm: [{pts, depth}] – depth null = deepest */
  P.strokes = () => {
    const out = [];
    for (const [cx, cy] of K.discs) { // filled disc as one spiral
      const pts = []; const turns = K.r / 0.4;
      for (let t = 0; t <= turns * 24; t++) { const a = (t / 24) * Math.PI * 2, r = K.r * (1 - t / (turns * 24)) + 0.15; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
      out.push({ pts, depth: null });
    }
    { const [x, y, s] = K.sq, pts = []; for (let k = 0, u = 0; u <= s + 1e-6; k++, u += 0.4) { pts.push([x + u, k % 2 ? y + s : y], [x + u, k % 2 ? y : y + s]); } out.push({ pts, depth: null }); }
    const FN = GP.fonts;
    for (let i = 0; i < K.N; i += 2) { // numbers under every other dash
      const s = String(i + 1); let w = 0; const gl = [...s].map((ch) => { const g = FN && FN.glyph(null, ch); w += g ? g.adv * K.labS : K.labS * 0.5; return g; });
      let x = P.tickX(i) - w / 2;
      gl.forEach((g) => { if (g) { for (const st of g.strokes) out.push({ pts: st.pts.map((q) => [x + q[0] * K.labS, K.labY - q[1] * K.labS]), depth: null }); x += g.adv * K.labS; } else x += K.labS * 0.5; });
    }
    return out;
  };

  /** G-code for the card. o: {x0, y0 (machine, lower-left corner), zUp, dir, max, feedPlunge, feedDraw} */
  P.lines = (o) => {
    const f = (n) => (+n).toFixed(3), X = (x) => f(o.x0 + x), Y = (y) => f(o.y0 + K.H - y);
    const z = (d) => f(o.zUp + o.dir * d), D = P.depths(o.max), fp = +o.feedPlunge || 300, fd = Math.min(+o.feedDraw || 1500, 1500);
    const L = ['G90', 'G21', `G0 Z${f(o.zUp)}`];
    const stroke = (pts, d) => {
      L.push(`G0 X${X(pts[0][0])} Y${Y(pts[0][1])}`, `G1 Z${z(d)} F${fp}`);
      pts.slice(1).forEach((q, k) => L.push(`G1 X${X(q[0])} Y${Y(q[1])}` + (k ? '' : ` F${fd}`)));
      L.push(`G0 Z${f(o.zUp)}`);
    };
    for (const s of P.strokes()) stroke(s.pts, o.max); // marks first: if they are missing, the range is too short
    D.forEach((d, i) => stroke([[P.tickX(i), K.ty0], [P.tickX(i), K.ty1]], d));
    L.push(`G0 X${X(0)} Y${Y(0)}`);
    return L;
  };

  /* ------------------------------------------------------------------ the photo */
  /** homography from 4 point pairs: src (mm) → dst (px) */
  P.homography = (src, dst) => {
    const Am = [], b = [];
    for (let i = 0; i < 4; i++) { const [x, y] = src[i], [u, v] = dst[i]; Am.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); Am.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(Am[r][c]) > Math.abs(Am[p][c])) p = r;
      [Am[c], Am[p]] = [Am[p], Am[c]]; [b[c], b[p]] = [b[p], b[c]];
      for (let r = 0; r < 8; r++) if (r !== c) { const f = Am[r][c] / Am[c][c]; for (let k = c; k < 8; k++) Am[r][k] -= f * Am[c][k]; b[r] -= f * b[c]; }
    }
    const h = b.map((v, i) => v / Am[i][i]);
    return (x, y) => { const w = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
  };
  const sampler = (im) => (x, y) => {
    if (!(x >= 0 && y >= 0 && x < im.W - 1 && y < im.H - 1)) return 255;
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * im.W + x0, g = im.gray;
    return g[i] * (1 - fx) * (1 - fy) + g[i + 1] * fx * (1 - fy) + g[i + im.W] * (1 - fx) * fy + g[i + im.W + 1] * fx * fy;
  };
  const median = (a) => { const b = a.slice().sort((p, q) => p - q); return b.length ? b[b.length >> 1] : 255; };
  /** card mm → photo px for the four discs (photo corners from GP.myFont.findMarks: TL, TR, BL, BR) and the card turned
      the right way (the orientation square decides) */
  P.fit = (im, corners) => {
    const s = sampler(im), cyc = [corners[0], corners[1], corners[3], corners[2]];
    let best = null;
    for (let r = 0; r < 4; r++) for (const flip of [false, true]) {
      const dst = [0, 1, 2, 3].map((i) => cyc[flip ? (4 - i + r) % 4 : (i + r) % 4]);
      const H = P.homography(K.discs, dst);
      const patch = (cx, cy, rr) => { let a = 0, n = 0; for (let u = -rr; u <= rr; u += rr / 3) for (let v = -rr; v <= rr; v += rr / 3) { const p = H(cx + u, cy + v); a += s(p[0], p[1]); n++; } return a / n; };
      const sq = patch(K.sq[0] + K.sq[2] / 2, K.sq[1] + K.sq[2] / 2, 1.2);
      const paper = median([[35, 8.5], [20, 8.5], [50, 8.5], [35, 37], [20, 37], [50, 37], [59, 4.5], [10.5, 39.5]].map(([x, y]) => patch(x, y, 1)));
      const score = paper - sq;
      if (!best || score > best.score) best = { H, score, paper, r, flip };
    }
    return best;
  };
  /** how much of every dash is inked (0…1), plus the contrast of the marks */
  P.analyze = (im, corners) => {
    const fit = P.fit(im, corners); if (!fit) return null;
    const s = sampler(im), H = fit.H, at = (x, y) => { const p = H(x, y); return s(p[0], p[1]); };
    let ink = 0, n = 0;
    for (const [cx, cy] of K.discs) for (let u = -1.2; u <= 1.2; u += 0.4) for (let v = -1.2; v <= 1.2; v += 0.4) { ink += at(cx + u, cy + v); n++; }
    ink /= n;
    const contrast = fit.paper - ink;
    const th = Math.max(10, contrast * 0.22);
    const cov = [];
    for (let i = 0; i < K.N; i++) {
      const x = P.tickX(i), bgs = [];
      for (let y = K.ty0; y <= K.ty1; y += 0.5) bgs.push(at(x - 1.8, y), at(x + 1.8, y));
      const bg = median(bgs);
      let hit = 0, tot = 0;
      for (let y = K.ty0 + 0.6; y <= K.ty1 - 0.6; y += 0.2) {
        let mn = 255; for (let dx = -0.9; dx <= 0.9; dx += 0.15) mn = Math.min(mn, at(x + dx, y));
        tot++; if (bg - mn > th) hit++;
      }
      cov.push(+(hit / tot).toFixed(3));
    }
    return { H, cov, contrast, ok: contrast > 30 && fit.score > contrast * 0.5 };
  };
  /** first dash with any ink and the first one from which every dash is a whole line */
  P.pick = (cov) => {
    const first = cov.findIndex((c) => c >= 0.12);
    let solid = -1;
    for (let i = 0; i < cov.length; i++) if (cov[i] >= 0.9 && cov.slice(i + 1).every((c) => c >= 0.75)) { solid = i; break; }
    return { first, solid };
  };
  /** the depth to use: one step under the first whole line – the spring then presses the pen evenly */
  P.recommend = (max, solid) => {
    const D = P.depths(max); if (solid < 0) return null;
    return +Math.min(max, D[solid] + max / K.N).toFixed(2);
  };

  if (typeof document === 'undefined') return;

  /* ================================================================== UI */
  const { $, esc } = GP.ui, A = GP.app, S = A.S, toast = A.toast;
  const fr = (n, d = 2) => String(+(+n).toFixed(d)).replace('.', ',');
  const st = { max: null, dir: null, im: null, res: null, pickK: -1, drawn: false, where: null };
  const css = document.createElement('style');
  css.textContent = `
.pf{display:grid;grid-template-columns:minmax(0,330px) minmax(0,1fr);gap:20px;align-items:start;max-width:960px}
.pf fieldset{margin:0 0 12px}
.pf .row{grid-template-columns:minmax(0,1fr) 150px}
.pf canvas{width:100%;display:block;border-radius:10px;border:1px solid var(--line);background:#fff;cursor:pointer}
.pf .drop{border:1.5px dashed var(--line);border-radius:10px;padding:12px;text-align:center;color:var(--mut);font-size:12.5px;margin-top:8px}
.pf .drop.on{border-color:var(--acc);color:var(--txt)}
.pf .res{margin-top:12px;padding:12px 14px;border-radius:10px;background:var(--panel2);font-size:13px;line-height:1.5}
.pf .res b.v{font-size:22px;font-weight:650;letter-spacing:-.3px;display:block;margin-bottom:2px;font-variant-numeric:tabular-nums}
.pf .res.bad{background:var(--warn-t)}
@media (max-width:760px){.pf{grid-template-columns:1fr}}`;
  document.head.appendChild(css);

  const g = () => S.cfg.gen;
  const ready = () => {
    if (g().mode !== 'z') { toast('Автопоиск работает, когда перо поднимает ось Z (вкладка «G‑код» → «Перо»)', true); return false; }
    return true;
  };

  P.open = () => {
    if (!ready()) return;
    if (st.max === null) st.max = P.defaultMax(g());
    if (st.dir === null) st.dir = P.dirOf(g());
    const d = GP.dialog(`<h3>Найти бумагу по фото</h3>
      <div class="pf">
        <div>
          <p class="hint" style="margin-top:0">Плоттер нарисует карточку 7 × 4,4 см: 16 черточек, и каждую следующую – с ручкой чуть ниже. По фото карточки программа сама увидит, с какой глубины ручка пишет ровно, и поставит «Низ».</p>
          <fieldset><legend>1. Карточка</legend>
            <div class="row"><label>Верх – ручка над бумагой</label><span><b id="pfTop"></b></span></div>
            <div class="row"><label>Вниз – это</label><span class="seg"><button data-pf="dir-1" title="Ручка опускается, когда Z уменьшается">Z −</button><button data-pf="dir1" title="Ручка опускается, когда Z растёт">Z +</button></span></div>
            <div class="btns" style="margin:2px 0 8px"><button class="sm" data-pf="test" data-i="pendown">Проверить: опустить на 1 мм</button></div>
            <div class="row"><label for="pfMax">Искать до, мм ниже верха</label><input type="number" id="pfMax" min="1" max="20" step="0.5"></div>
            <p class="hint" id="pfRange"></p>
            <p class="hint">Карточка встанет левым нижним углом туда, где сейчас ручка. Подложите лист бумаги.</p>
            <div class="btns"><button class="pri" data-pf="draw" data-i="ladder">Нарисовать карточку</button></div>
          </fieldset>
          <fieldset><legend>2. Фото карточки</legend>
            <p class="hint" style="margin-top:0">Сверху, при хорошем свете, чтобы все четыре кружка попали в кадр. С телефона: «Телефон» → вкладка «Плоттер» → «Фото карточки».</p>
            <div class="btns"><button data-pf="pick" data-i="camera">Выбрать фото</button></div>
            <div class="drop" id="pfDrop">или перетащите фото сюда</div>
          </fieldset>
        </div>
        <div>
          <canvas id="pfCv" width="700" height="440" title="Нажмите на первую черточку, которая получилась ровной линией"></canvas>
          <div id="pfRes"></div>
        </div>
      </div>`);
    d.onclick = onClick;
    const drop = d.querySelector('#pfDrop');
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('on'); };
    drop.ondragleave = () => drop.classList.remove('on');
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('on'); const f = e.dataTransfer.files[0]; if (f) P.openScan(f); };
    const mx = d.querySelector('#pfMax'); mx.value = st.max;
    mx.oninput = () => { const v = parseFloat(String(mx.value).replace(',', '.')); if (v >= 0.5 && v <= 20) { st.max = v; st.res = null; st.pickK = -1; render(); } };
    d.querySelector('#pfCv').onclick = (e) => {
      const r = e.target.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * K.W;
      const i = Math.round((x - K.tx0) / K.dx); if (i < 0 || i >= K.N) return;
      st.pickK = i; render();
    };
    render();
  };
  const isOpen = () => !!document.querySelector('#dlg[open] .pf');

  function render() {
    if (!isOpen()) return;
    const z = +g().zUp, D = P.depths(st.max);
    $('#pfTop').textContent = `Z ${fr(z)}`;
    document.querySelectorAll('[data-pf^=dir]').forEach((b) => b.classList.toggle('on', +b.dataset.pf.slice(3) === st.dir));
    $('#pfRange').textContent = `Черточки через ${fr(st.max / K.N)} мм: от Z ${fr(z + st.dir * D[0])} до Z ${fr(z + st.dir * st.max)}. Кружки и цифры – на самой глубокой.`;
    drawCard();
    const out = $('#pfRes'), k = st.pickK >= 0 ? st.pickK : st.res ? st.res.solid : -1;
    if (!st.res && st.pickK < 0) { out.innerHTML = `<p class="hint">${st.drawn ? 'Карточка нарисована. Сфотографируйте её – или нажмите на картинке на первую черточку, которая вышла ровной линией.' : 'Здесь появится фото карточки. Если фото нет под рукой, можно нажать на картинке на первую ровную черточку самому.'}</p>`; return; }
    if (st.res && !st.res.ok) { out.innerHTML = `<div class="res bad">${st.res.noMarks ? 'На фото не нашлись четыре кружка по углам. Если на карточке их нет совсем – ручка не достала до бумаги: увеличьте «Искать до» и нарисуйте снова. Если кружки есть – переснимите сверху, при свете, чтобы все четыре были в кадре.' : 'Не удалось уверенно разобрать фото: кружки слишком бледные. Переснимите при свете, сверху.'} Можно и самому нажать на картинке на первую ровную черточку.</div>`; return; }
    if (k < 0) {
      const any = st.res && st.res.first >= 0;
      out.innerHTML = `<div class="res bad">${any ? `Ручка начинает касаться на черточке ${st.res.first + 1}, но ровной линии нет ни на одной.` : 'Ни одна черточка не написалась.'} Увеличьте «Искать до» на 2–3 мм и нарисуйте карточку снова.</div>`;
      return;
    }
    const depth = P.recommend(st.max, k), zDn = +(z + st.dir * depth).toFixed(2);
    const first = st.res && st.pickK < 0 ? st.res.first : -1;
    let txt = `<b class="v">Низ: Z ${fr(zDn)}</b>${depth >= st.max - 1e-6 ? 'Это самая глубокая черточка – надёжнее нарисовать карточку ещё раз с «Искать до» побольше. ' : ''}`;
    txt += st.pickK >= 0 ? `Вы выбрали черточку ${k + 1} (${fr(D[k])} мм). ` : `Ровная линия – с черточки ${k + 1} (${fr(D[k])} мм ниже верха)${first >= 0 && first < k ? `, первое касание – на ${first + 1} (${fr(D[first])} мм)` : ''}. `;
    txt += `Ставлю на один шаг глубже, чтобы пружина прижимала ручку ровно.`;
    if (k === 0) txt += `<br><b>Внимание:</b> ручка пишет уже на первой черточке – «верх» почти касается бумаги, и ручка может чертить при переездах. Поднимите «верх» на 2–3 мм.`;
    out.innerHTML = `<div class="res">${txt}</div><div class="btns" style="margin-top:10px"><button class="pri" data-pf="apply" data-z="${zDn}">Поставить низ Z ${fr(zDn)}</button><button data-pf="wave" data-i="wave">Пробная волна</button></div>`;
  }

  function drawCard() {
    const cv = $('#pfCv'); if (!cv) return;
    const W = 700, Hh = 440, s = W / K.W, ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, Hh);
    if (st.im && st.res) { // the card from the photo, straightened
      const img = ctx.createImageData(W, Hh), sm = sampler(st.im);
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const p = st.res.H(x / s, y / s), v = sm(p[0], p[1]), i = 4 * (y * W + x); img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
      ctx.putImageData(img, 0, 0);
    } else { // a picture of the card
      ctx.strokeStyle = '#d8dbe2'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, W - 1, Hh - 1);
      ctx.fillStyle = '#1d2330';
      for (const [x, y] of K.discs) { ctx.beginPath(); ctx.arc(x * s, y * s, K.r * s, 0, 7); ctx.fill(); }
      ctx.fillRect(K.sq[0] * s, K.sq[1] * s, K.sq[2] * s, K.sq[2] * s);
      ctx.lineCap = 'round';
      for (let i = 0; i < K.N; i++) { const t = i / (K.N - 1); ctx.strokeStyle = `rgba(29,35,48,${0.12 + 0.88 * Math.min(1, t * 1.6)})`; ctx.lineWidth = 3; ctx.setLineDash(t < 0.3 ? [4, 9] : []); ctx.beginPath(); ctx.moveTo(P.tickX(i) * s, K.ty0 * s); ctx.lineTo(P.tickX(i) * s, K.ty1 * s); ctx.stroke(); }
      ctx.setLineDash([]); ctx.font = `${K.labS * s}px Golos, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      for (let i = 0; i < K.N; i += 2) ctx.fillText(String(i + 1), P.tickX(i) * s, K.labY * s);
    }
    // coverage bars and the chosen dash
    const k = st.pickK >= 0 ? st.pickK : st.res ? st.res.solid : -1;
    if (st.res && st.res.ok) for (let i = 0; i < K.N; i++) {
      const c = st.res.cov[i], x = P.tickX(i) * s, y = 35.5 * s, h = 4.5 * s;
      ctx.fillStyle = 'rgba(120,130,150,.18)'; ctx.fillRect(x - 6, y, 12, h);
      ctx.fillStyle = c >= 0.9 ? '#2f9e6b' : c >= 0.12 ? '#e5a13a' : 'rgba(120,130,150,.35)'; ctx.fillRect(x - 6, y + h * (1 - c), 12, h * c);
    }
    if (k >= 0) { const x = P.tickX(k) * s; ctx.strokeStyle = '#2d6be0'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(x - K.dx * s * 0.45, (K.ty0 - 1.6) * s, K.dx * s * 0.9, (K.ty1 - K.ty0 + 3.2) * s, 8); ctx.stroke(); }
  }

  /** a photo of the card (from a file or from the phone) → result */
  P.openScan = async (blob) => {
    if (!isOpen()) P.open();
    if (!isOpen()) return { ok: false };
    try { st.im = await GP.myFont.loadImage(blob); } catch (e) { toast('Не удалось открыть фото: ' + e.message, true); return { ok: false }; }
    const c = GP.myFont.findMarks(st.im);
    st.pickK = -1;
    if (!c) { st.res = { ok: false, noMarks: true }; render(); return { ok: false }; }
    const r = P.analyze(st.im, c);
    st.res = r ? { ...r, ...P.pick(r.cov) } : { ok: false };
    render();
    if (!st.res.ok || st.res.solid < 0) return { ok: !!st.res.ok, solid: -1, first: st.res.first };
    const depth = P.recommend(st.max, st.res.solid);
    return { ok: true, solid: st.res.solid, first: st.res.first, z: +(+g().zUp + st.dir * depth).toFixed(2), depth };
  };

  async function onClick(e) {
    const b = e.target.closest('[data-pf]'); if (!b) return;
    const a = b.dataset.pf, ctl = GP.ctl;
    if (a.startsWith('dir')) { st.dir = +a.slice(3); st.res = null; st.pickK = -1; return render(); }
    if (a === 'pick') { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => i.files[0] && P.openScan(i.files[0]); return i.click(); }
    if (a === 'apply') {
      g().zDown = +b.dataset.z; A.saveCfg(); A.syncInputs(document.getElementById('paneGcode')); A.regen();
      GP.onProgramChanged && GP.onProgramChanged();
      return toast(`Низ: Z ${fr(g().zDown)}. Нажмите «Пробная волна», чтобы проверить.`);
    }
    if (!ctl || !ctl.connected) return toast('Подключите плоттер (или «Симулятор»)', true);
    if (ctl.running) return toast('Идёт задание', true);
    const run = (l) => GP.mach.run(l), zUp = +g().zUp, fz = (n) => (+n).toFixed(3);
    if (a === 'test') {
      await run(['G90', `G1 Z${fz(zUp + st.dir)} F${+g().feedPlunge || 300}`, 'G4 P1', `G0 Z${fz(zUp)}`]);
      return toast('Ручка опустилась на 1 мм и вернулась? Если она пошла вверх – выберите другое направление.');
    }
    if (a === 'wave') { const hb = document.querySelector('.hcard [data-hact=wave]'); if (hb) { document.getElementById('dlg').close(); hb.click(); } return; }
    if (a === 'draw') {
      const p = GP.penPos(), F = GP.fieldArea();
      let x0 = p.x, y0 = p.y;
      if (F.x1 - F.x0 < K.W || F.y1 - F.y0 < K.H) return toast('Поле меньше карточки 70 × 44 мм', true);
      x0 = Math.min(Math.max(x0, F.x0), F.x1 - K.W); y0 = Math.min(Math.max(y0, F.y0), F.y1 - K.H);
      const lines = P.lines({ x0, y0, zUp, dir: st.dir, max: st.max, feedPlunge: g().feedPlunge, feedDraw: g().feedDraw });
      toast('Рисую карточку: кружки, затем 16 черточек…');
      b.disabled = true;
      try { await ctl.cmds(lines); st.drawn = true; st.res = null; st.im = null; st.pickK = -1; toast('Карточка готова. Сфотографируйте её сверху.'); }
      catch (err) { toast('Не нарисовалось: ' + err.message, true); }
      finally { b.disabled = false; render(); }
    }
  }
})();
