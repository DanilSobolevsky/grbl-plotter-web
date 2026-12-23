/* GRBL Plotter (desktop): Electron-оболочка вокруг веб-версии. Весь код программы – в app/index.html.
   Здесь только окно, права на Web Serial и выбор COM-порта. */
const { app, BrowserWindow, ipcMain, Menu, session, shell } = require('electron');
const path = require('path');
const phoneServer = require('./phone.js');

let win = null;
let pending = null;            // { callback, ports } – открытый запрос на выбор порта
const known = new Map();       // portId -> порт (для обновления списка при подключении/отключении USB)

const label = (p) => [p.displayName || p.portName, p.portName && p.displayName && p.displayName !== p.portName ? `(${p.portName})` : '',
  p.vendorId ? `VID:${(+p.vendorId).toString(16).padStart(4, '0')}` : '', p.productId ? `PID:${(+p.productId).toString(16).padStart(4, '0')}` : ''].filter(Boolean).join('  ');
const toList = () => [...known.values()].map((p) => ({ portId: p.portId, label: label(p) }));
const pushList = () => { if (pending && win && !win.isDestroyed()) win.webContents.send('serial:list', toList()); };

function createWindow() {
  win = new BrowserWindow({
    width: 1500, height: 920, minWidth: 1000, minHeight: 640,
    backgroundColor: '#15171c', title: 'GRBL Plotter', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true },
  });
  const ses = win.webContents.session;

  // OCR рукописи: Yandex Vision API и MWS GPT не отдают CORS-заголовки – добавляем их самим, чтобы
  // запросы к распознавателю шли напрямую из окна программы
  ses.webRequest.onHeadersReceived({ urls: ['https://*.api.cloud.yandex.net/*', 'https://api.gpt.mws.ru/*'] }, (d, cb) => {
    const h = Object.assign({}, d.responseHeaders);
    h['Access-Control-Allow-Origin'] = ['*'];
    h['Access-Control-Allow-Headers'] = ['Content-Type', 'Authorization', 'x-folder-id', 'x-data-logging-enabled'];
    cb({ responseHeaders: h });
  });

  // Web Serial: разрешить, список портов спрашиваем у пользователя в самом окне
  ses.setPermissionCheckHandler((_wc, permission) => ['serial', 'media', 'clipboard-sanitized-write'].includes(permission));
  ses.setDevicePermissionHandler((d) => d.deviceType === 'serial');
  ses.setPermissionRequestHandler((_wc, permission, cb) => cb(['media', 'clipboard-sanitized-write', 'clipboard-read'].includes(permission)));
  ses.on('select-serial-port', (event, portList, _wc, callback) => {
    event.preventDefault();
    if (pending) pending.callback('');             // предыдущий запрос отменён
    known.clear(); for (const p of portList) known.set(p.portId, p);
    pending = { callback };
    pushList();
  });
  ses.on('serial-port-added', (_e, p) => { known.set(p.portId, p); pushList(); });
  ses.on('serial-port-removed', (_e, p) => { known.delete(p.portId); pushList(); });

  // проверка орфографии (русский + английский) и меню правой кнопки с вариантами исправления
  try { ses.setSpellCheckerLanguages(['ru', 'en-US']); } catch (e) { /* словари недоступны – без проверки */ }
  win.webContents.on('context-menu', (_e, p) => {
    const items = [];
    for (const w of (p.dictionarySuggestions || []).slice(0, 6)) items.push({ label: w, click: () => win.webContents.replaceMisspelling(w) });
    if (p.misspelledWord) {
      if (!items.length) items.push({ label: 'Нет вариантов', enabled: false });
      items.push({ label: `Добавить «${p.misspelledWord}» в словарь`, click: () => ses.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: 'separator' });
    }
    if (p.isEditable) items.push({ role: 'undo', label: 'Отменить' }, { role: 'redo', label: 'Повторить' }, { type: 'separator' }, { role: 'cut', label: 'Вырезать' }, { role: 'copy', label: 'Копировать' }, { role: 'paste', label: 'Вставить' }, { role: 'selectAll', label: 'Выделить всё' });
    else if (p.selectionText) items.push({ role: 'copy', label: 'Копировать' });
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });

  // внешние ссылки – в браузер, навигацию в окне запрещаем
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });

  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.on('closed', () => { win = null; if (pending) { pending.callback(''); pending = null; } });
}

ipcMain.on('win:refocus', () => {
  if (!win || win.isDestroyed()) return;
  win.blur();
  setTimeout(() => { if (win && !win.isDestroyed()) { win.focus(); win.webContents.focus(); } }, 30);
});
ipcMain.on('serial:choose', (_e, id) => {
  if (!pending) return;
  const cb = pending.callback; pending = null;
  cb(id && known.has(id) ? id : '');               // '' = отмена
});

// связь с телефоном по Wi‑Fi (кнопка «📱 Телефон» в программе)
phoneServer({ getWin: () => win, ipcMain, pageFile: path.join(__dirname, 'app', 'phone.html') });

Menu.setApplicationMenu(Menu.buildFromTemplate([
  { label: 'Вид', submenu: [{ role: 'reload', label: 'Перезагрузить' }, { role: 'togglefullscreen', label: 'Во весь экран' }, { role: 'toggleDevTools', label: 'Инструменты разработчика (F12)' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }] },
]));

if (!app.requestSingleInstanceLock()) app.quit();      // два окна не дадут открыть один и тот же COM-порт
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}
