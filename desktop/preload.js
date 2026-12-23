// Мост между окном и главным процессом: выбор COM-порта для Web Serial.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  version: process.versions.electron,
  onPortList: (cb) => ipcRenderer.on('serial:list', (_e, ports) => cb(ports)),
  choosePort: (id) => ipcRenderer.send('serial:choose', id || ''),
  // Electron на Windows после confirm()/alert() оставляет поля ввода «глухими» – вернуть окну фокус
  refocus: () => ipcRenderer.send('win:refocus'),
  // связь с телефоном: сервер в главном процессе, запросы телефона приходят сюда, ответ – обратно
  phone: {
    start: () => ipcRenderer.invoke('phone:start'),
    stop: () => ipcRenderer.invoke('phone:stop'),
    show: () => ipcRenderer.send('phone:show'),
    onRequest: (cb) => ipcRenderer.on('phone:req', (_e, req) => cb(req)),
    respond: (id, res) => ipcRenderer.send('phone:res', { id, res }),
  },
});
