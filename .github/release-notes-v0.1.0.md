# GRBL Plotter Web 0.1.0

## Screenshots / Скриншоты

| Main window / Главное окно | Note editor / Редактор конспекта | 3D plotter / 3D‑плоттер |
|---|---|---|
| ![Main window](https://raw.githubusercontent.com/DanilSobolevsky/grbl-plotter-web/main/assets/screenshots/main-window.png) | ![Note editor](https://raw.githubusercontent.com/DanilSobolevsky/grbl-plotter-web/main/assets/screenshots/note-editor.png) | ![3D plotter](https://raw.githubusercontent.com/DanilSobolevsky/grbl-plotter-web/main/assets/screenshots/plotter-3d.png) |

**[Code signing policy](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/CODE_SIGNING.md):** SignPath Foundation application pending; the current EXE is unsigned.

**Browser package:** keep `dist/assets/` beside `dist/grbl-plotter-web.html` for offline multilingual fonts and HarfBuzz. The Windows EXE includes all resources.

**Состав веб‑версии:** для автономных многоязычных шрифтов и HarfBuzz сохраняйте `dist/assets/` рядом с `dist/grbl-plotter-web.html`. Windows EXE уже содержит все ресурсы.

## English

A browser and Windows application for GRBL pen plotters, lasers, and drag knives. Import vector graphics, images, PDF and DOCX notes, generate G-code, preview the job in 2D or 3D, and control the machine over USB.

**[Download Windows EXE](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe)** · No installation required · **[Documentation](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.md)**

Highlights:

- Eleven interface languages with a first-launch language selector.
- Offline Noto fonts for Latin, Cyrillic, Chinese, Devanagari, Bengali, and Arabic; HarfBuzz shaping and right-to-left Arabic text.
- Handwritten notebook pages and custom handwriting templates for all 11 interface languages, additional characters, and up to eight samples per character.
- Selectable stroke nodes as entry and exit points, independent Cyrillic and Latin connection settings, and exit-to-entry connections between letters without spaces.
- SVG diagrams with plotter-drawn labels, arrows, tables, rotation, and text-sized lettering.
- Page-by-page pauses, motor release for manual repositioning, phone control, pen-height calibration, pricing tools, and a GRBL simulator.

**SHA-256:** `161ac18ebd6d6a71f31156b7d8cb832f61273e0a1f2ffbda5cf15a1896022d33`

The EXE is currently unsigned. Windows SmartScreen may show a warning; verify the SHA-256 above and download only from this repository. The SignPath Foundation application is pending.

[Support the project](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

## Русский

Браузерное и Windows‑приложение для пен‑плоттеров, лазеров и ножей с контроллером GRBL. Импорт векторной графики, изображений, PDF и DOCX‑конспектов, генерация G‑кода, 2D/3D‑предпросмотр и управление станком по USB.

**[Скачать Windows EXE](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe)** · Установка не требуется · **[Документация](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.ru.md)**

Основное:

- 11 языков интерфейса и выбор языка при первом запуске.
- Автономные шрифты Noto для латиницы, кириллицы, китайского, деванагари, бенгальского и арабского; HarfBuzz shaping и арабский текст справа налево.
- Рукописные страницы тетради и шаблоны собственного почерка для всех 11 языков интерфейса, дополнительные символы и до восьми образцов каждого знака.
- Выбор узлов штриха как точек входа и выхода, независимые настройки соединения кириллицы и латиницы, связки «выход → вход» между буквами без пробелов.
- SVG‑схемы с надписями для пера, стрелками, таблицами, поворотом и размером букв как у основного текста.
- Паузы между страницами, отключение моторов для ручного позиционирования, управление с телефона, калибровка высоты пера, расчёт стоимости и симулятор GRBL.

**SHA-256:** `161ac18ebd6d6a71f31156b7d8cb832f61273e0a1f2ffbda5cf15a1896022d33`

Сейчас EXE не имеет цифровой подписи, поэтому Windows SmartScreen может показать предупреждение. Скачивайте файл только из этого репозитория и сверяйте SHA‑256. Заявка в SignPath Foundation находится на рассмотрении.

[Поддержать проект](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

<details>
<summary>繁體中文</summary>

適用於 GRBL 繪圖機、雷射與拖刀的瀏覽器及 Windows 應用程式。支援向量圖、影像、PDF、DOCX 筆記、G 碼產生、2D／3D 預覽及 USB 控制。提供 11 種介面語言、離線多語系字型、阿拉伯文 shaping、手寫筆記、自製手寫字型、SVG 圖表、逐頁暫停、手機控制與 GRBL 模擬器。

[下載 Windows EXE](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [繁體中文說明](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.zh-Hant.md)

</details>

<details>
<summary>简体中文</summary>

适用于 GRBL 绘图机、激光器和拖刀的浏览器及 Windows 应用。支持矢量图、图像、PDF、DOCX 笔记、G 代码生成、2D／3D 预览和 USB 控制。提供 11 种界面语言、离线多语言字体、阿拉伯文 shaping、手写笔记、自定义手写字体、SVG 图表、逐页暂停、手机控制和 GRBL 模拟器。

[下载 Windows EXE](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [简体中文说明](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.zh-Hans.md)

</details>

<details>
<summary>हिन्दी</summary>

GRBL पेन प्लॉटर, लेज़र और ड्रैग नाइफ के लिए ब्राउज़र तथा Windows ऐप। वेक्टर ग्राफिक्स, चित्र, PDF और DOCX नोट्स आयात करें, G-code बनाएं, 2D/3D पूर्वावलोकन देखें और USB से मशीन चलाएँ। 11 इंटरफ़ेस भाषाएँ, ऑफ़लाइन बहुभाषी फ़ॉन्ट, अरबी shaping, हस्तलिखित नोट्स, अपना handwriting फ़ॉन्ट, SVG आरेख, पेज विराम, फ़ोन नियंत्रण और GRBL सिम्युलेटर शामिल हैं।

[Windows EXE डाउनलोड करें](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [हिन्दी दस्तावेज़](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.hi.md)

</details>

<details>
<summary>Español</summary>

Aplicación web y para Windows para plotters de bolígrafo, láseres y cuchillas GRBL. Importa gráficos vectoriales, imágenes, PDF y notas DOCX, genera G-code, muestra vistas 2D/3D y controla la máquina por USB. Incluye 11 idiomas, fuentes multilingües sin conexión, shaping árabe, notas manuscritas, caligrafía propia, diagramas SVG, pausas por página, control desde el teléfono y simulador GRBL.

[Descargar EXE para Windows](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [Documentación en español](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.es.md)

</details>

<details>
<summary>العربية</summary>
<div dir="rtl">

تطبيق للمتصفح ونظام Windows لطابعات GRBL بالقلم وأجهزة الليزر والسكاكين الساحبة. يستورد الرسومات المتجهة والصور وملفات PDF وملاحظات DOCX، وينشئ G-code، ويعرض معاينة ثنائية وثلاثية الأبعاد، ويتحكم في الجهاز عبر USB. يوفر 11 لغة للواجهة، وخطوطاً متعددة اللغات دون اتصال، وتشكيل النص العربي ودعم الاتجاه من اليمين إلى اليسار، وملاحظات مكتوبة بخط اليد، وخطاً شخصياً من صورة، ومخططات SVG، وإيقافاً بين الصفحات، وتحكماً من الهاتف، ومحاكي GRBL.

[تنزيل ملف Windows EXE](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [التوثيق بالعربية](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.ar.md)

</div>
</details>

<details>
<summary>Français</summary>

Application web et Windows pour traceurs à stylo, lasers et lames GRBL. Importez des vecteurs, images, PDF et notes DOCX, générez du G-code, visualisez en 2D/3D et pilotez la machine par USB. Onze langues, polices multilingues hors ligne, shaping arabe, pages manuscrites, écriture personnalisée, schémas SVG, pauses par page, contrôle par téléphone et simulateur GRBL sont inclus.

[Télécharger l’EXE Windows](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [Documentation en français](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.fr.md)

</details>

<details>
<summary>বাংলা</summary>

GRBL পেন প্লটার, লেজার ও ড্র্যাগ নাইফের জন্য ব্রাউজার এবং Windows অ্যাপ। ভেক্টর গ্রাফিক্স, ছবি, PDF ও DOCX নোট আমদানি, G-code তৈরি, 2D/3D প্রিভিউ এবং USB দিয়ে মেশিন নিয়ন্ত্রণ করা যায়। রয়েছে 11টি ইন্টারফেস ভাষা, অফলাইন বহুভাষিক ফন্ট, আরবি shaping, হাতের লেখা নোট, নিজের handwriting ফন্ট, SVG চিত্র, পৃষ্ঠা অনুযায়ী বিরতি, ফোন নিয়ন্ত্রণ ও GRBL সিমুলেটর।

[Windows EXE ডাউনলোড](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [বাংলা নির্দেশিকা](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.bn.md)

</details>

<details>
<summary>Português</summary>

Aplicativo web e para Windows para plotters de caneta, lasers e lâminas GRBL. Importe vetores, imagens, PDF e notas DOCX, gere G-code, visualize em 2D/3D e controle a máquina por USB. Inclui 11 idiomas, fontes multilíngues offline, shaping em árabe, páginas manuscritas, caligrafia personalizada, diagramas SVG, pausas por página, controle pelo telefone e simulador GRBL.

[Baixar EXE para Windows](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [Documentação em português](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.pt.md)

</details>

<details>
<summary>Bahasa Indonesia</summary>

Aplikasi browser dan Windows untuk plotter pena, laser, dan drag knife GRBL. Impor grafis vektor, gambar, PDF, serta catatan DOCX, buat G-code, lihat pratinjau 2D/3D, dan kendalikan mesin melalui USB. Tersedia 11 bahasa antarmuka, font multibahasa offline, shaping Arab, catatan tulisan tangan, font tulisan sendiri, diagram SVG, jeda per halaman, kontrol ponsel, dan simulator GRBL.

[Unduh EXE Windows](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [Dokumentasi Bahasa Indonesia](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.id.md)

</details>
