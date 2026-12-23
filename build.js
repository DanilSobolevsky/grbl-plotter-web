#!/usr/bin/env node
/* Inline all sources into one self-contained HTML file: dist/grbl-plotter-web.html */
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, 'src');
const order = ['icons', 'i18n', 'i18n-extra', 'i18n-dynamic', 'i18n-notes', 'i18n-wizard', 'i18n-phone', 'geom', 'strokes', 'gcode', 'import-svg', 'import-cad', 'image', 'font', 'fonts', 'language-fonts', 'hand-data', 'hand', 'qr', 'barcode', 'math', 'notes', 'gen', 'plot', 'photoplot', 'cir', 'docx', 'ocr', 'photos', 'pdf', 'limits', 'sim', 'heightmap', 'grbl', 'preview', 'app', 'view3d', 'machine-ui', 'notes-ui', 'field-ui', 'pen-ui', 'hatch-ui', 'height-ui', 'power-ui', 'ref-ui', 'sheet-ui', 'measure-ui', 'book3d', 'notes-edit', 'notes-editor', 'myfont', 'pen-find', 'phone', 'cost', 'crm', 'panels'];
let html = fs.readFileSync(path.join(src, 'app.html'), 'utf8');
const vendor = ['hb.js', 'hbjs.js'].map((file) => {
  const code = fs.readFileSync(path.join(__dirname, 'assets', 'harfbuzz', file), 'utf8');
  if (/<\/script/i.test(code)) throw new Error(file + ' contains </script');
  return `<script>\n/* ---- HarfBuzz: ${file} ---- */\n${code}\n</script>`;
}).join('\n');
const js = order.map((f) => {
  const code = fs.readFileSync(path.join(src, f + '.js'), 'utf8');
  if (/<\/script/i.test(code)) throw new Error(f + ' contains </script');
  return `<script>\n/* ---- ${f}.js ---- */\n${code}\n</script>`;
}).join('\n');
html = html.replace('<!--SCRIPTS-->', () => vendor + '\n' + js);
// the interface font (Golos Text, SIL OFL – assets/GolosText-OFL.txt), embedded so the desktop app works offline
const golos = fs.readFileSync(path.join(__dirname, 'assets', 'GolosText.woff')).toString('base64');
html = html.replace('/*FONTS*/', () => `@font-face{font-family:"Golos Text";src:url(data:font/woff;base64,${golos}) format("woff");font-weight:400 900;font-display:block}`);
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
const out = path.join(__dirname, 'dist', 'grbl-plotter-web.html');
fs.writeFileSync(out, html);
// Language fonts and HarfBuzz WASM remain external so the main HTML stays fast to open; all paths work offline.
fs.cpSync(path.join(__dirname, 'assets', 'fonts'), path.join(__dirname, 'dist', 'assets', 'fonts'), { recursive: true });
fs.mkdirSync(path.join(__dirname, 'dist', 'assets', 'harfbuzz'), { recursive: true });
for (const file of ['hb.wasm', 'LICENSE']) fs.copyFileSync(path.join(__dirname, 'assets', 'harfbuzz', file), path.join(__dirname, 'dist', 'assets', 'harfbuzz', file));
console.log('built', out, (html.length / 1024).toFixed(0) + ' KB + offline language assets');
