/* Translations for dynamically generated notes, font and page-status messages. */
(function () {
  GP.i18n.add({
    'Страниц: {pages} · строк: {lines} · слов: {words} · строк на странице: {rows} · лист {width}×{height} мм': [
      'Pages: {pages} · lines: {lines} · words: {words} · lines per page: {rows} · sheet {width}×{height} mm',
      '頁數：{pages} · 行數：{lines} · 字數：{words} · 每頁行數：{rows} · 紙張 {width}×{height} mm',
      '页数：{pages} · 行数：{lines} · 词数：{words} · 每页行数：{rows} · 纸张 {width}×{height} mm',
      'पृष्ठ: {pages} · पंक्तियाँ: {lines} · शब्द: {words} · प्रति पृष्ठ पंक्तियाँ: {rows} · शीट {width}×{height} मिमी',
      'Páginas: {pages} · líneas: {lines} · palabras: {words} · líneas por página: {rows} · hoja {width}×{height} mm',
      'الصفحات: {pages} · الأسطر: {lines} · الكلمات: {words} · الأسطر في الصفحة: {rows} · الورقة {width}×{height} مم',
      'Pages : {pages} · lignes : {lines} · mots : {words} · lignes par page : {rows} · feuille {width}×{height} mm',
      'পৃষ্ঠা: {pages} · লাইন: {lines} · শব্দ: {words} · প্রতি পৃষ্ঠায় লাইন: {rows} · শিট {width}×{height} মিমি',
      'Páginas: {pages} · linhas: {lines} · palavras: {words} · linhas por página: {rows} · folha {width}×{height} mm',
      'Halaman: {pages} · baris: {lines} · kata: {words} · baris per halaman: {rows} · kertas {width}×{height} mm',
    ],
    'Нет в шрифте (пропущены): {chars}': [
      'Not in the font (skipped): {chars}', '字型缺少（已略過）：{chars}', '字体缺少（已跳过）：{chars}', 'फ़ॉन्ट में नहीं हैं (छोड़े गए): {chars}', 'No están en la fuente (omitidos): {chars}', 'غير موجودة في الخط (تم تجاوزها): {chars}', 'Absents de la police (ignorés) : {chars}', 'ফন্টে নেই (বাদ দেওয়া হয়েছে): {chars}', 'Não estão na fonte (ignorados): {chars}', 'Tidak ada dalam font (dilewati): {chars}',
    ],
    'Нет в выбранном шрифте, взяты из встроенного: {chars}': [
      'Not in the selected font; taken from the built-in font: {chars}', '選定字型缺少，改用內建字型：{chars}', '所选字体缺少，改用内置字体：{chars}', 'चुने गए फ़ॉन्ट में नहीं हैं; बिल्ट-इन फ़ॉन्ट से लिए गए: {chars}', 'No están en la fuente seleccionada; se usan de la fuente integrada: {chars}', 'غير موجودة في الخط المحدد؛ استُخدم الخط المدمج: {chars}', 'Absents de la police sélectionnée ; police intégrée utilisée : {chars}', 'নির্বাচিত ফন্টে নেই; বিল্ট-ইন ফন্ট থেকে নেওয়া হয়েছে: {chars}', 'Não estão na fonte selecionada; foram usados da fonte integrada: {chars}', 'Tidak ada dalam font yang dipilih; diambil dari font bawaan: {chars}',
    ],
    'Шрифт «{name}» не загружен – временно используется встроенный. Загрузите его снова.': [
      'Font “{name}” is not loaded; the built-in font is used temporarily. Load it again.', '字型「{name}」未載入，暫時使用內建字型。請重新載入。', '字体“{name}”未加载，暂时使用内置字体。请重新加载。', 'फ़ॉन्ट “{name}” लोड नहीं है; अस्थायी रूप से बिल्ट-इन फ़ॉन्ट उपयोग हो रहा है। इसे फिर से लोड करें।', 'La fuente «{name}» no está cargada; se usa temporalmente la integrada. Vuelva a cargarla.', 'الخط «{name}» غير محمّل؛ يُستخدم الخط المدمج مؤقتًا. حمّله مجددًا.', 'La police « {name} » n’est pas chargée ; la police intégrée est utilisée temporairement. Rechargez-la.', 'ফন্ট “{name}” লোড হয়নি; সাময়িকভাবে বিল্ট-ইন ফন্ট ব্যবহৃত হচ্ছে। আবার লোড করুন।', 'A fonte “{name}” não está carregada; a fonte integrada está sendo usada temporariamente. Carregue-a novamente.', 'Font “{name}” tidak dimuat; font bawaan digunakan sementara. Muat kembali font tersebut.',
    ],
    'Шрифт «{name}» не загружен – пока пишется встроенным. Загрузите его во вкладке «Конспект».': [
      'Font “{name}” is not loaded; the built-in font is used for now. Load it on the “Notes” tab.', '字型「{name}」未載入，目前使用內建字型書寫。請在「筆記」分頁載入。', '字体“{name}”未加载，目前使用内置字体书写。请在“笔记”选项卡中加载。', 'फ़ॉन्ट “{name}” लोड नहीं है; फिलहाल बिल्ट-इन फ़ॉन्ट से लिखा जा रहा है। इसे “नोट्स” टैब में लोड करें।', 'La fuente «{name}» no está cargada; por ahora se escribe con la integrada. Cárguela en la pestaña «Apuntes».', 'الخط «{name}» غير محمّل؛ تتم الكتابة بالخط المدمج حاليًا. حمّله في علامة تبويب «الملاحظات».', 'La police « {name} » n’est pas chargée ; la police intégrée est utilisée pour le moment. Chargez-la dans l’onglet « Notes ».', 'ফন্ট “{name}” লোড হয়নি; আপাতত বিল্ট-ইন ফন্ট দিয়ে লেখা হচ্ছে। “নোট” ট্যাবে এটি লোড করুন।', 'A fonte “{name}” não está carregada; a integrada está sendo usada por enquanto. Carregue-a na guia “Anotações”.', 'Font “{name}” tidak dimuat; sementara tulisan memakai font bawaan. Muat di tab “Catatan”.',
    ],
    'Не замерена {side} тетради – текст на свободном листе. Замерьте лист (вкладка «Конспект» → «Где писать»).': [
      'The {side} of the notebook is not measured; text is on a blank sheet. Measure the sheet (Notes → Where to write).', '筆記本{side}尚未測量，文字位於空白頁。請測量紙張（「筆記」→「書寫位置」）。', '笔记本{side}尚未测量，文本位于空白页。请测量纸张（“笔记”→“书写位置”）。', 'नोटबुक का {side} नहीं मापा गया है — टेक्स्ट खाली शीट पर है। शीट मापें (नोट्स → कहाँ लिखें)।', 'El lado {side} del cuaderno no está medido; el texto está en una hoja libre. Mida la hoja (Apuntes → Dónde escribir).', 'الجهة {side} من الدفتر غير مقاسة؛ النص على ورقة حرة. قس الورقة (الملاحظات ← مكان الكتابة).', 'Le côté {side} du cahier n’est pas mesuré ; le texte est sur une feuille libre. Mesurez la feuille (Notes → Où écrire).', 'নোটবুকের {side} পরিমাপ করা হয়নি — লেখা মুক্ত শিটে রয়েছে। শিট পরিমাপ করুন (নোট → কোথায় লিখবেন)।', 'O lado {side} do caderno não foi medido; o texto está numa folha livre. Meça a folha (Anotações → Onde escrever).', 'Sisi {side} buku belum diukur — teks berada di kertas kosong. Ukur kertas (Catatan → Tempat menulis).',
    ],
    'Нет в шрифте символа «{char}»{times} – он не будет написан. Выберите другой шрифт или замените символ.': [
      'Character “{char}” is not in the font{times} and will not be written. Choose another font or replace the character.', '字型中沒有字元「{char}」{times}，將不會書寫。請選擇其他字型或取代此字元。', '字体中没有字符“{char}”{times}，将不会书写。请选择其他字体或替换该字符。', 'फ़ॉन्ट में “{char}” वर्ण नहीं है{times} — इसे नहीं लिखा जाएगा। दूसरा फ़ॉन्ट चुनें या वर्ण बदलें।', 'El carácter «{char}» no está en la fuente{times} y no se escribirá. Elija otra fuente o sustituya el carácter.', 'الحرف «{char}» غير موجود في الخط{times} ولن تتم كتابته. اختر خطًا آخر أو استبدل الحرف.', 'Le caractère « {char} » est absent de la police{times} et ne sera pas écrit. Choisissez une autre police ou remplacez-le.', 'ফন্টে “{char}” অক্ষরটি নেই{times} — এটি লেখা হবে না। অন্য ফন্ট বেছে নিন বা অক্ষরটি বদলান।', 'O caractere “{char}” não está na fonte{times} e não será escrito. Escolha outra fonte ou substitua o caractere.', 'Karakter “{char}” tidak ada dalam font{times} dan tidak akan ditulis. Pilih font lain atau ganti karakter tersebut.',
    ],
    ' ({count} раз)': [
      ' ({count} times)', '（{count} 次）', '（{count} 次）', ' ({count} बार)', ' ({count} veces)', ' ({count} مرات)', ' ({count} fois)', ' ({count} বার)', ' ({count} vezes)', ' ({count} kali)',
    ],
    'В выбранном почерке нет: {chars} – взяты из встроенного шрифта.': [
      'Missing from the selected handwriting: {chars} — taken from the built-in font.', '選定手寫字型缺少：{chars} — 改用內建字型。', '所选手写字体缺少：{chars} — 已使用内置字体。', 'चुनी गई हैंडराइटिंग में नहीं हैं: {chars} — बिल्ट-इन फ़ॉन्ट से लिए गए।', 'Faltan en la escritura seleccionada: {chars}; se toman de la fuente integrada.', 'غير موجودة في الخط اليدوي المحدد: {chars} — استُخدم الخط المدمج.', 'Absents de l’écriture sélectionnée : {chars} — police intégrée utilisée.', 'নির্বাচিত হাতের লেখায় নেই: {chars} — বিল্ট-ইন ফন্ট থেকে নেওয়া হয়েছে।', 'Ausentes na caligrafia selecionada: {chars} — retirados da fonte integrada.', 'Tidak ada dalam tulisan tangan yang dipilih: {chars} — diambil dari font bawaan.',
    ],
    'Лист {width}×{height} больше рабочего поля {workWidth}×{workHeight} мм – часть будет обрезана. Нажмите «Лист = рабочее поле».': [
      'Sheet {width}×{height} is larger than the work area {workWidth}×{workHeight} mm; part will be clipped. Click “Sheet = work area”.', '紙張 {width}×{height} 大於工作區 {workWidth}×{workHeight} mm，部分內容會被裁切。請按「紙張＝工作區」。', '纸张 {width}×{height} 大于工作区 {workWidth}×{workHeight} mm，部分内容将被裁切。请点击“纸张＝工作区”。', 'शीट {width}×{height}, कार्य क्षेत्र {workWidth}×{workHeight} मिमी से बड़ी है — कुछ भाग कट जाएगा। “शीट = कार्य क्षेत्र” दबाएँ।', 'La hoja {width}×{height} supera el área de trabajo {workWidth}×{workHeight} mm; una parte se recortará. Pulse «Hoja = área de trabajo».', 'الورقة {width}×{height} أكبر من منطقة العمل {workWidth}×{workHeight} مم؛ سيُقتطع جزء منها. اضغط «الورقة = منطقة العمل».', 'La feuille {width}×{height} dépasse la zone de travail {workWidth}×{workHeight} mm ; une partie sera rognée. Cliquez sur « Feuille = zone de travail ».', 'শিট {width}×{height}, কাজের এলাকা {workWidth}×{workHeight} মিমির চেয়ে বড় — কিছু অংশ কেটে যাবে। “শিট = কাজের এলাকা” চাপুন।', 'A folha {width}×{height} é maior que a área de trabalho {workWidth}×{workHeight} mm; uma parte será cortada. Clique em “Folha = área de trabalho”.', 'Kertas {width}×{height} lebih besar dari area kerja {workWidth}×{workHeight} mm; sebagian akan terpotong. Klik “Kertas = area kerja”.',
    ],
    'стр. {page} из {pages}': [
      'page {page} of {pages}', '第 {page} 頁，共 {pages} 頁', '第 {page} 页，共 {pages} 页', 'पृष्ठ {page} / {pages}', 'página {page} de {pages}', 'صفحة {page} من {pages}', 'page {page} sur {pages}', 'পৃষ্ঠা {page} / {pages}', 'página {page} de {pages}', 'halaman {page} dari {pages}',
    ],
    'все ({pages})': [
      'all ({pages})', '全部（{pages}）', '全部（{pages}）', 'सभी ({pages})', 'todas ({pages})', 'الكل ({pages})', 'toutes ({pages})', 'সব ({pages})', 'todas ({pages})', 'semua ({pages})',
    ],
    'Страниц: <b>{pages}</b>': [
      'Pages: <b>{pages}</b>', '頁數：<b>{pages}</b>', '页数：<b>{pages}</b>', 'पृष्ठ: <b>{pages}</b>', 'Páginas: <b>{pages}</b>', 'الصفحات: <b>{pages}</b>', 'Pages : <b>{pages}</b>', 'পৃষ্ঠা: <b>{pages}</b>', 'Páginas: <b>{pages}</b>', 'Halaman: <b>{pages}</b>',
    ],
    ' (разворотов: {pages})': [
      ' (spreads: {pages})', '（跨頁：{pages}）', '（跨页：{pages}）', ' (दो पृष्ठ: {pages})', ' (dobles páginas: {pages})', ' (صفحات مزدوجة: {pages})', ' (doubles pages : {pages})', ' (দ্বৈত পৃষ্ঠা: {pages})', ' (páginas duplas: {pages})', ' (halaman ganda: {pages})',
    ],
    'Слов: <b>{words}</b>': [
      'Words: <b>{words}</b>', '字數：<b>{words}</b>', '词数：<b>{words}</b>', 'शब्द: <b>{words}</b>', 'Palabras: <b>{words}</b>', 'الكلمات: <b>{words}</b>', 'Mots : <b>{words}</b>', 'শব্দ: <b>{words}</b>', 'Palavras: <b>{words}</b>', 'Kata: <b>{words}</b>',
    ],
    'Строк на странице: <b>{rows}</b>': [
      'Lines per page: <b>{rows}</b>', '每頁行數：<b>{rows}</b>', '每页行数：<b>{rows}</b>', 'प्रति पृष्ठ पंक्तियाँ: <b>{rows}</b>', 'Líneas por página: <b>{rows}</b>', 'الأسطر في الصفحة: <b>{rows}</b>', 'Lignes par page : <b>{rows}</b>', 'প্রতি পৃষ্ঠায় লাইন: <b>{rows}</b>', 'Linhas por página: <b>{rows}</b>', 'Baris per halaman: <b>{rows}</b>',
    ],
    '{book} л.': [
      '{book} sheets', '{book} 張', '{book} 张', '{book} शीट', '{book} hojas', '{book} أوراق', '{book} feuilles', '{book} শিট', '{book} folhas', '{book} lembar',
    ],
    '– займёт {percent}%': [
      '— will use {percent}%', '— 將佔用 {percent}%', '— 将占用 {percent}%', '— {percent}% लेगी', '— ocupará el {percent} %', '— ستشغل {percent}٪', '— occupera {percent} %', '— {percent}% নেবে', '— ocupará {percent}%', '— akan memakai {percent}%',
    ],
    '– не поместится: нужно {pages} стр., в тетради {capacity}': [
      '— does not fit: {pages} pages needed, notebook has {capacity}', '— 無法容納：需要 {pages} 頁，筆記本有 {capacity} 頁', '— 无法容纳：需要 {pages} 页，笔记本有 {capacity} 页', '— समाहित नहीं होगा: {pages} पृष्ठ चाहिए, नोटबुक में {capacity} हैं', '— no cabe: se necesitan {pages} páginas y el cuaderno tiene {capacity}', '— لا يتسع: يلزم {pages} صفحات، والدفتر يتسع لـ {capacity}', '— ne tient pas : {pages} pages nécessaires, le cahier en contient {capacity}', '— ফিট হবে না: {pages} পৃষ্ঠা লাগবে, নোটবুকে {capacity} পৃষ্ঠা আছে', '— não cabe: são necessárias {pages} páginas, o caderno tem {capacity}', '— tidak muat: perlu {pages} halaman, buku berisi {capacity}',
    ],
    'строка {line}': [
      'line {line}', '第 {line} 行', '第 {line} 行', 'पंक्ति {line}', 'línea {line}', 'السطر {line}', 'ligne {line}', 'লাইন {line}', 'linha {line}', 'baris {line}',
    ],
    'Заглавные': [
      'Uppercase', '大寫', '大写', 'बड़े अक्षर', 'Mayúsculas', 'الأحرف الكبيرة', 'Majuscules', 'বড় হাতের অক্ষর', 'Maiúsculas', 'Huruf besar',
    ],
    'Строчные': [
      'Lowercase', '小寫', '小写', 'छोटे अक्षर', 'Minúsculas', 'الأحرف الصغيرة', 'Minuscules', 'ছোট হাতের অক্ষর', 'Minúsculas', 'Huruf kecil',
    ],
    'Цифры и знаки': [
      'Digits and signs', '數字與符號', '数字和符号', 'अंक और चिह्न', 'Números y signos', 'الأرقام والعلامات', 'Chiffres et signes', 'সংখ্যা ও চিহ্ন', 'Números e sinais', 'Angka dan tanda',
    ],
    'Не удалось загрузить шрифт «{name}»: {error}': [
      'Could not load font “{name}”: {error}', '無法載入字型「{name}」：{error}', '无法加载字体“{name}”：{error}', 'फ़ॉन्ट “{name}” लोड नहीं हो सका: {error}', 'No se pudo cargar la fuente «{name}»: {error}', 'تعذّر تحميل الخط «{name}»: {error}', 'Impossible de charger la police « {name} » : {error}', 'ফন্ট “{name}” লোড করা যায়নি: {error}', 'Não foi possível carregar a fonte “{name}”: {error}', 'Font “{name}” tidak dapat dimuat: {error}',
    ],
    '{lines} строк · рисование {draw} м · холостой {travel} м · ~{time}{size}': [
      '{lines} lines · drawing {draw} m · travel {travel} m · ~{time}{size}', '{lines} 行 · 繪圖 {draw} m · 空移 {travel} m · 約 {time}{size}', '{lines} 行 · 绘图 {draw} m · 空移 {travel} m · 约 {time}{size}', '{lines} पंक्तियाँ · ड्रॉइंग {draw} मी · खाली यात्रा {travel} मी · ~{time}{size}', '{lines} líneas · dibujo {draw} m · desplazamiento {travel} m · ~{time}{size}', '{lines} سطرًا · الرسم {draw} م · الانتقال {travel} م · ~{time}{size}', '{lines} lignes · dessin {draw} m · déplacement {travel} m · ~{time}{size}', '{lines} লাইন · অঙ্কন {draw} মি · অলস চলা {travel} মি · ~{time}{size}', '{lines} linhas · desenho {draw} m · deslocamento {travel} m · ~{time}{size}', '{lines} baris · menggambar {draw} m · perpindahan {travel} m · ~{time}{size}',
    ],
    '{lines} строк G‑кода': [
      '{lines} lines of G-code', '{lines} 行 G 碼', '{lines} 行 G 代码', 'G-कोड की {lines} पंक्तियाँ', '{lines} líneas de código G', '{lines} سطرًا من G-code', '{lines} lignes de G-code', 'G-কোডের {lines} লাইন', '{lines} linhas de código G', '{lines} baris G-code',
    ],
    '{m} мин {s} с': [
      '{m} min {s} s', '{m} 分 {s} 秒', '{m} 分 {s} 秒', '{m} मिनट {s} सेकंड', '{m} min {s} s', '{m} د {s} ث', '{m} min {s} s', '{m} মিনিট {s} সেকেন্ড', '{m} min {s} s', '{m} mnt {s} dtk',
    ],
    '{h} ч {m} мин {s} с': [
      '{h} h {m} min {s} s', '{h} 小時 {m} 分 {s} 秒', '{h} 小时 {m} 分 {s} 秒', '{h} घंटे {m} मिनट {s} सेकंड', '{h} h {m} min {s} s', '{h} س {m} د {s} ث', '{h} h {m} min {s} s', '{h} ঘন্টা {m} মিনিট {s} সেকেন্ড', '{h} h {m} min {s} s', '{h} jam {m} mnt {s} dtk',
    ],
    ' · {width}×{height} мм': [
      ' · {width}×{height} mm', ' · {width}×{height} mm', ' · {width}×{height} mm', ' · {width}×{height} मिमी', ' · {width}×{height} mm', ' · {width}×{height} مم', ' · {width}×{height} mm', ' · {width}×{height} মিমি', ' · {width}×{height} mm', ' · {width}×{height} mm',
    ],
  });
})();
