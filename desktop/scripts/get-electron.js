/* Скачивает бинарник Electron без @electron/get: пробует несколько адресов, показывает понятные ошибки,
   понимает вручную скачанный zip (положите его рядом с package.json). Запуск: node scripts/get-electron.js */
const fs = require('fs'), path = require('path'), https = require('https'), os = require('os'), { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const elDir = path.join(root, 'node_modules', 'electron');
const dist = path.join(elDir, 'dist');
const exeName = process.platform === 'win32' ? 'electron.exe' : process.platform === 'darwin' ? 'Electron.app/Contents/MacOS/Electron' : 'electron';
const plat = process.platform === 'win32' ? 'win32' : process.platform;
const arch = process.env.npm_config_arch || process.arch;

if (!fs.existsSync(path.join(elDir, 'package.json'))) { console.error('Нет node_modules/electron – сначала выполните: npm install'); process.exit(2); }
const V = require(path.join(elDir, 'package.json')).version;
const FILE = `electron-v${V}-${plat}-${arch}.zip`;
const installed = () => fs.existsSync(path.join(dist, exeName)) && fs.existsSync(path.join(elDir, 'path.txt'));
if (installed()) { console.log('Electron уже установлен.'); process.exit(0); }

const urls = [
  process.env.ELECTRON_MIRROR ? `${process.env.ELECTRON_MIRROR.replace(/\/?$/, '/')}v${V}/${FILE}` : null,
  `https://github.com/electron/electron/releases/download/v${V}/${FILE}`,
  `https://npmmirror.com/mirrors/electron/v${V}/${FILE}`,
  `https://cdn.npmmirror.com/binaries/electron/v${V}/${FILE}`,
  `https://registry.npmmirror.com/-/binary/electron/v${V}/${FILE}`,
].filter(Boolean);

function get(url, dest, hops = 0) {
  return new Promise((resolve, reject) => {
    if (hops > 8) return reject(new Error('слишком много перенаправлений'));
    const req = https.get(url, { headers: { 'User-Agent': 'grbl-plotter-desktop' }, timeout: 25000 }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) { res.resume(); return resolve(get(new URL(res.headers.location, url).href, dest, hops + 1)); }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      const total = +res.headers['content-length'] || 0; let got = 0, last = 0;
      const out = fs.createWriteStream(dest);
      let stall = setTimeout(() => req.destroy(new Error('нет данных 30 с')), 30000);
      res.on('data', (c) => {
        got += c.length; clearTimeout(stall); stall = setTimeout(() => req.destroy(new Error('нет данных 30 с')), 30000);
        if (Date.now() - last > 700) { last = Date.now(); process.stdout.write(`\r  ${(got / 1048576).toFixed(1)}${total ? ' / ' + (total / 1048576).toFixed(1) : ''} МБ   `); }
      });
      res.pipe(out);
      out.on('finish', () => { clearTimeout(stall); process.stdout.write('\n'); resolve(got); });
      res.on('error', reject); out.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('таймаут соединения')));
    req.on('error', reject);
  });
}

function extract(zip) {
  fs.rmSync(dist, { recursive: true, force: true }); fs.mkdirSync(dist, { recursive: true });
  const tries = process.platform === 'win32'
    ? [['tar', ['-xf', zip, '-C', dist]], ['powershell', ['-NoProfile', '-Command', `Expand-Archive -Force -LiteralPath '${zip}' -DestinationPath '${dist}'`]]]
    : [['unzip', ['-q', '-o', zip, '-d', dist]], ['tar', ['-xf', zip, '-C', dist]]];
  for (const [cmd, args] of tries) {
    const r = spawnSync(cmd, args, { stdio: 'inherit' });
    if (r.status === 0 && fs.existsSync(path.join(dist, exeName))) return true;
  }
  return false;
}

(async () => {
  let zip = [path.join(root, FILE), path.join(process.cwd(), FILE)].find((p) => fs.existsSync(p));
  let tmp = false;
  if (zip) console.log('Нашёл вручную скачанный файл: ' + zip);
  else {
    zip = path.join(os.tmpdir(), FILE + '.part'); tmp = true;
    for (const u of urls) {
      console.log('Скачиваю ' + u);
      try {
        const n = await get(u, zip);
        const head = Buffer.alloc(2); const fd = fs.openSync(zip, 'r'); fs.readSync(fd, head, 0, 2, 0); fs.closeSync(fd);
        if (n < 40e6 || head.toString() !== 'PK') throw new Error('получен не zip или файл неполный (' + n + ' байт)');
        break;
      } catch (e) { console.log('  не удалось: ' + e.message); try { fs.unlinkSync(zip); } catch (_) {} zip = null; }
    }
  }
  if (!zip) {
    console.error(`\nНе получилось скачать Electron ни с одного адреса.\nСкачайте файл вручную (браузером, можно через VPN) по любому из адресов:\n  ${urls.join('\n  ')}\nи положите его БЕЗ переименования в папку:\n  ${root}\nзатем запустите start-windows.bat снова.`);
    process.exit(1);
  }
  console.log('Распаковываю…');
  if (!extract(zip)) { console.error('Не удалось распаковать ' + zip + ' (файл повреждён?). Удалите его и повторите.'); process.exit(1); }
  fs.writeFileSync(path.join(elDir, 'path.txt'), exeName);
  if (tmp) try { fs.unlinkSync(zip); } catch (_) {}
  console.log('Electron ' + V + ' установлен.');
})();
