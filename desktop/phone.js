/* Связь с телефоном по Wi‑Fi: маленький HTTP‑сервер в локальной сети.
   Телефон открывает страницу (app/phone.html) по ссылке из QR‑кода; ссылка содержит случайный ключ – без него
   сервер отвечает 403. Запросы /api/* передаются в окно программы (там библиотека конспектов, шрифты и плоттер),
   ответ окна уходит телефону. */
const http = require('http'), os = require('os'), crypto = require('crypto'), fs = require('fs'), path = require('path');

const PORT = 8766, MAX_BODY = 25 * 1024 * 1024;

module.exports = function phoneServer({ getWin, ipcMain, pageFile }) {
  let srv = null, key = null, port = 0, seq = 0;
  const waiting = new Map(); // id → http response

  ipcMain.on('phone:res', (_e, { id, res }) => {
    const r = waiting.get(id); if (!r) return; waiting.delete(id);
    clearTimeout(r.timer);
    const body = typeof res.body === 'string' ? Buffer.from(res.body, 'utf8') : Buffer.from(res.body || []);
    r.res.writeHead(res.status || 200, { 'Content-Type': res.type || 'application/json', 'Cache-Control': 'no-store', 'Content-Length': body.length });
    r.res.end(body);
  });

  const addresses = () => {
    const out = [];
    for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || a.address.startsWith('169.254.')) continue;
      const pri = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address) ? 0 : 1; // home networks first
      const virt = /vmware|virtualbox|vbox|hyper-v|vethernet|docker|wsl/i.test(name) ? 1 : 0;
      out.push({ ip: a.address, rank: pri * 2 + virt });
    }
    return out.sort((a, b) => a.rank - b.rank).map((a) => a.ip);
  };
  const send = (res, status, type, body) => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };

  function handler(req, res) {
    const u = new URL(req.url, 'http://x');
    const k = u.searchParams.get('k') || req.headers['x-key'];
    if (!key || !k || k.length !== key.length || !crypto.timingSafeEqual(Buffer.from(k), Buffer.from(key))) return send(res, 403, 'text/plain; charset=utf-8', 'Нет доступа: откройте ссылку из QR‑кода в программе на компьютере.');
    if (u.pathname === '/' || u.pathname === '/index.html') {
      fs.readFile(pageFile, (err, data) => (err ? send(res, 500, 'text/plain', 'phone.html missing') : send(res, 200, 'text/html; charset=utf-8', data)));
      return;
    }
    if (!u.pathname.startsWith('/api/')) return send(res, 404, 'text/plain', 'not found');
    const win = getWin();
    if (!win || win.isDestroyed()) return send(res, 503, 'application/json', '{"error":"программа закрыта"}');
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { req.destroy(); return; } chunks.push(c); });
    req.on('end', () => {
      const id = ++seq, body = Buffer.concat(chunks);
      const timer = setTimeout(() => { if (waiting.delete(id)) send(res, 504, 'application/json', '{"error":"программа не ответила"}'); }, 30000);
      waiting.set(id, { res, timer });
      const query = Object.fromEntries([...u.searchParams].filter(([n]) => n !== 'k'));
      win.webContents.send('phone:req', { id, method: req.method, path: u.pathname, query, type: req.headers['content-type'] || '', body: new Uint8Array(body) });
    });
  }

  ipcMain.handle('phone:start', async () => {
    if (!srv) {
      key = crypto.randomBytes(9).toString('hex');
      srv = http.createServer(handler);
      await new Promise((ok, fail) => {
        srv.once('error', (e) => { if (e.code === 'EADDRINUSE') { srv.listen(0, '0.0.0.0'); } else fail(e); });
        srv.once('listening', ok);
        srv.listen(PORT, '0.0.0.0');
      });
      port = srv.address().port;
    }
    return { port, urls: addresses().map((ip) => `http://${ip}:${port}/?k=${key}`) };
  });
  ipcMain.handle('phone:stop', async () => {
    if (srv) { const s0 = srv; await new Promise((ok) => { s0.close(() => ok()); if (s0.closeAllConnections) s0.closeAllConnections(); }); srv = null; key = null; for (const [, r] of waiting) { clearTimeout(r.timer); try { r.res.end(); } catch (e) {} } waiting.clear(); }
    return true;
  });
  ipcMain.on('phone:show', () => { const w = getWin(); if (w && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.show(); } });
  return { stop: () => srv && srv.close() };
};
