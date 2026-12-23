// Собирает веб-версию (../build.js) и кладёт единый HTML в desktop/app/index.html
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..', '..');
execFileSync(process.execPath, [path.join(root, 'build.js')], { stdio: 'inherit', cwd: root });
const out = path.join(__dirname, '..', 'app');
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(root, 'dist', 'grbl-plotter-web.html'), path.join(out, 'index.html'));
fs.copyFileSync(path.join(root, 'src', 'phone-page.html'), path.join(out, 'phone.html')); // страница для телефона
fs.cpSync(path.join(root, 'dist', 'assets'), path.join(out, 'assets'), { recursive: true }); // офлайн-шрифты и HarfBuzz WASM
console.log('app/index.html и офлайн-ресурсы готовы');
