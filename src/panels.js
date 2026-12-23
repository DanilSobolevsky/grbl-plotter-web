/* Растягиваемые боковые панели: за полосу на кромке панели можно менять ширину,
   геометрия запоминается в localStorage. */
(function () {
  if (typeof document === 'undefined') return;
  const main = document.getElementById('main');
  const left = document.getElementById('left');
  const right = document.getElementById('right');
  if (!main || !left) return;
  const KEY = 'gpw-panels';
  let geo = {};
  try { geo = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  if (geo.l) main.style.setProperty('--pwL', geo.l + 'px');
  if (geo.r) main.style.setProperty('--pwR', geo.r + 'px');
  const css = document.createElement('style');
  css.textContent = `
#left,#right{position:relative}
.pz{position:absolute;top:0;bottom:0;width:8px;cursor:ew-resize;z-index:20;touch-action:none}
.pz.l{right:-4px}.pz.r{left:-4px}
.pz:hover,.pz.on{background:color-mix(in srgb,var(--acc) 30%,transparent)}`;
  document.head.appendChild(css);
  const add = (aside, cls, dir) => {
    const h = document.createElement('i');
    h.className = 'pz ' + cls;
    h.title = 'Тяните, чтобы изменить ширину панели';
    aside.appendChild(h);
    h.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      h.classList.add('on');
      const startX = e.clientX, startW = aside.offsetWidth;
      const mv = (ev) => {
        const w = startW + dir * (ev.clientX - startX);
        const cw = Math.max(240, Math.min(680, w));
        if (cls === 'l') { geo.l = cw; main.style.setProperty('--pwL', cw + 'px'); }
        else { geo.r = cw; main.style.setProperty('--pwR', cw + 'px'); }
      };
      const up = () => {
        h.classList.remove('on');
        removeEventListener('pointermove', mv); removeEventListener('pointerup', up);
        try { localStorage.setItem(KEY, JSON.stringify(geo)); } catch (err) {}
      };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
  };
  add(left, 'l', 1);
  if (right) add(right, 'r', -1);
})();
