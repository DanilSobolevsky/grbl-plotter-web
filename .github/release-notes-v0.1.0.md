# GRBL Plotter Web 0.1.0

## Screenshots / Скриншоты

| Main window / Главное окно | Note editor / Редактор конспекта | 3D plotter / 3D‑плоттер |
|---|---|---|
| ![Main window](https://raw.githubusercontent.com/DanilSobolevsky/grbl-plotter-web/main/assets/screenshots/main-window.png) | ![Note editor](https://raw.githubusercontent.com/DanilSobolevsky/grbl-plotter-web/main/assets/screenshots/note-editor.png) | ![3D plotter](https://raw.githubusercontent.com/DanilSobolevsky/grbl-plotter-web/main/assets/screenshots/plotter-3d.png) |

The current EXE is unsigned, and the SignPath Foundation application is pending. See the [code signing policy](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/CODE_SIGNING.md).

Browser package: keep `dist/assets/` beside `dist/grbl-plotter-web.html` for offline multilingual fonts and HarfBuzz. The Windows EXE includes all resources.

Веб‑версия: сохраняйте `dist/assets/` рядом с `dist/grbl-plotter-web.html`, чтобы многоязычные шрифты и HarfBuzz работали без интернета. Windows EXE уже содержит все ресурсы.

## English

GRBL Plotter Web runs in a browser and as a Windows app. It works with GRBL pen plotters, lasers, and drag knives. You can import vector graphics, images, PDF, and DOCX notes, generate G-code, preview the job in 2D or 3D, and control the machine over USB.

**[Download Windows EXE](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe)** · No installation required · **[Documentation](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.md)**

This release includes:

- Eleven interface languages and a language selector on first launch.
- Offline Noto fonts for Latin, Cyrillic, Chinese, Devanagari, Bengali, and Arabic. HarfBuzz shapes complex scripts and Arabic text runs right to left.
- Handwritten notebook pages and custom handwriting templates for all 11 interface languages. You can add characters and store up to eight samples per character.
- Selectable stroke nodes for entry and exit points, separate Cyrillic and Latin connection settings, and exit-to-entry connections between letters without spaces.
- SVG diagrams with plotter-drawn labels, arrows, tables, rotation, and lettering sized to match the note text.
- Page-by-page pauses, motor release for manual repositioning, phone control, pen-height calibration, pricing tools, and a GRBL simulator.

**SHA-256:** `161ac18ebd6d6a71f31156b7d8cb832f61273e0a1f2ffbda5cf15a1896022d33`

The EXE is unsigned, so Windows SmartScreen may show a warning. Download it only from this repository and verify the SHA-256 above.

[Support the project](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

## Русский

GRBL Plotter Web работает в браузере и как приложение для Windows. Программа предназначена для пен‑плоттеров, лазеров и ножей с контроллером GRBL. Она импортирует векторную графику, изображения, PDF и DOCX‑конспекты, создаёт G‑код, показывает задание в 2D или 3D и управляет станком по USB.

**[Скачать Windows EXE](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe)** · Установка не требуется · **[Документация](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.ru.md)**

В этом релизе:

- 11 языков интерфейса и выбор языка при первом запуске.
- Автономные шрифты Noto для латиницы, кириллицы, китайского, деванагари, бенгальского и арабского. HarfBuzz формирует сложные письменности, а арабский текст выводится справа налево.
- Рукописные страницы тетради и шаблоны собственного почерка для всех 11 языков интерфейса. Можно добавить свои символы и сохранить до восьми образцов каждого знака.
- Выбор узлов штриха как точек входа и выхода, отдельные настройки соединения кириллицы и латиницы, связки «выход → вход» между буквами без пробелов.
- SVG‑схемы с надписями для пера, стрелками, таблицами и поворотом. Размер букв по умолчанию совпадает с основным текстом.
- Паузы между страницами, отключение моторов для ручного позиционирования, управление с телефона, калибровка высоты пера, расчёт стоимости и симулятор GRBL.

**SHA-256:** `161ac18ebd6d6a71f31156b7d8cb832f61273e0a1f2ffbda5cf15a1896022d33`

Сейчас EXE не имеет цифровой подписи, поэтому Windows SmartScreen может показать предупреждение. Скачивайте файл только из этого репозитория и сверяйте SHA‑256. Заявка в SignPath Foundation находится на рассмотрении.

[Поддержать проект](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

<details>
<summary>繁體中文</summary>

GRBL Plotter Web 可在瀏覽器與 Windows 上執行，適用於 GRBL 繪圖機、雷射與拖刀。它可匯入向量圖、影像、PDF 和 DOCX 筆記，產生 G 碼、顯示 2D／3D 預覽，並透過 USB 控制機器。

此版本提供 11 種介面語言、離線多語系字型、阿拉伯文文字整形、手寫筆記、自製手寫字型、SVG 圖表、逐頁暫停、手機控制與 GRBL 模擬器。

[下載 Windows EXE](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [繁體中文說明](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.zh-Hant.md)

</details>

<details>
<summary>简体中文</summary>

GRBL Plotter Web 可在浏览器和 Windows 上运行，适用于 GRBL 绘图机、激光器和拖刀。它可以导入矢量图、图像、PDF 和 DOCX 笔记，生成 G 代码、显示 2D／3D 预览，并通过 USB 控制机器。

此版本提供 11 种界面语言、离线多语言字体、阿拉伯文文字整形、手写笔记、自定义手写字体、SVG 图表、逐页暂停、手机控制和 GRBL 模拟器。

[下载 Windows EXE](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [简体中文说明](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.zh-Hans.md)

</details>

<details>
<summary>हिन्दी</summary>

GRBL Plotter Web ब्राउज़र और Windows पर चलता है। यह GRBL पेन प्लॉटर, लेज़र और ड्रैग नाइफ के लिए वेक्टर ग्राफिक्स, चित्र, PDF और DOCX नोट्स आयात करता है, G-code बनाता है, 2D/3D पूर्वावलोकन दिखाता है और USB से मशीन चलाता है।

इस रिलीज़ में 11 इंटरफ़ेस भाषाएँ, ऑफ़लाइन बहुभाषी फ़ॉन्ट, अरबी टेक्स्ट शेपिंग, हस्तलिखित नोट्स, अपना हैंडराइटिंग फ़ॉन्ट, SVG आरेख, पेज विराम, फ़ोन नियंत्रण और GRBL सिम्युलेटर शामिल हैं।

[Windows EXE डाउनलोड करें](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [हिन्दी दस्तावेज़](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.hi.md)

</details>

<details>
<summary>Español</summary>

GRBL Plotter Web funciona en el navegador y como aplicación para Windows. Es compatible con plotters de bolígrafo, láseres y cuchillas GRBL. Importa gráficos vectoriales, imágenes, PDF y notas DOCX, genera G-code, muestra vistas 2D/3D y controla la máquina por USB.

Esta versión incluye 11 idiomas, fuentes multilingües sin conexión, conformación de texto árabe, notas manuscritas, caligrafía propia, diagramas SVG, pausas por página, control desde el teléfono y simulador GRBL.

[Descargar EXE para Windows](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [Documentación en español](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.es.md)

</details>

<details>
<summary>العربية</summary>
<div dir="rtl">

يعمل GRBL Plotter Web في المتصفح وكتطبيق لنظام Windows مع طابعات GRBL بالقلم وأجهزة الليزر والسكاكين الساحبة. يستورد الرسومات المتجهة والصور وملفات PDF وملاحظات DOCX، وينشئ G-code، ويعرض معاينة ثنائية وثلاثية الأبعاد، ويتحكم في الجهاز عبر USB.

يوفر هذا الإصدار 11 لغة للواجهة، وخطوطاً متعددة اللغات دون اتصال، وتشكيل النص العربي ودعم الاتجاه من اليمين إلى اليسار، وملاحظات مكتوبة بخط اليد، وخطاً شخصياً من صورة، ومخططات SVG، وإيقافاً بين الصفحات، وتحكماً من الهاتف، ومحاكي GRBL.

[تنزيل ملف Windows EXE](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [التوثيق بالعربية](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.ar.md)

</div>
</details>

<details>
<summary>Français</summary>

GRBL Plotter Web fonctionne dans un navigateur et comme application Windows pour les traceurs à stylo, lasers et lames GRBL. Il importe des vecteurs, images, PDF et notes DOCX, génère du G-code, affiche un aperçu 2D/3D et pilote la machine par USB.

Cette version comprend onze langues, des polices multilingues hors ligne, le façonnage du texte arabe, des pages manuscrites, une écriture personnalisée, des schémas SVG, des pauses par page, le contrôle par téléphone et un simulateur GRBL.

[Télécharger l’EXE Windows](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [Documentation en français](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.fr.md)

</details>

<details>
<summary>বাংলা</summary>

GRBL Plotter Web ব্রাউজার এবং Windows-এ চলে। এটি GRBL পেন প্লটার, লেজার ও ড্র্যাগ নাইফের জন্য ভেক্টর গ্রাফিক্স, ছবি, PDF ও DOCX নোট আমদানি করে, G-code তৈরি করে, 2D/3D প্রিভিউ দেখায় এবং USB দিয়ে মেশিন নিয়ন্ত্রণ করে।

এই রিলিজে 11টি ইন্টারফেস ভাষা, অফলাইন বহুভাষিক ফন্ট, আরবি টেক্সট শেপিং, হাতের লেখা নোট, নিজের হাতের লেখার ফন্ট, SVG চিত্র, পৃষ্ঠা অনুযায়ী বিরতি, ফোন নিয়ন্ত্রণ ও GRBL সিমুলেটর রয়েছে।

[Windows EXE ডাউনলোড](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [বাংলা নির্দেশিকা](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.bn.md)

</details>

<details>
<summary>Português</summary>

GRBL Plotter Web funciona no navegador e como aplicativo para Windows com plotters de caneta, lasers e lâminas GRBL. Importa vetores, imagens, PDF e notas DOCX, gera G-code, mostra visualizações 2D/3D e controla a máquina por USB.

Esta versão inclui 11 idiomas, fontes multilíngues offline, modelagem de texto em árabe, páginas manuscritas, caligrafia personalizada, diagramas SVG, pausas por página, controle pelo telefone e simulador GRBL.

[Baixar EXE para Windows](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [Documentação em português](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.pt.md)

</details>

<details>
<summary>Bahasa Indonesia</summary>

GRBL Plotter Web berjalan di browser dan sebagai aplikasi Windows untuk plotter pena, laser, dan drag knife GRBL. Aplikasi ini mengimpor grafis vektor, gambar, PDF, serta catatan DOCX, membuat G-code, menampilkan pratinjau 2D/3D, dan mengendalikan mesin melalui USB.

Versi ini menyediakan 11 bahasa antarmuka, font multibahasa offline, pembentukan teks Arab, catatan tulisan tangan, font tulisan sendiri, diagram SVG, jeda per halaman, kontrol ponsel, dan simulator GRBL.

[Unduh EXE Windows](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/download/v0.1.0/GRBL-Plotter-0.1.0-portable.exe) · [Dokumentasi Bahasa Indonesia](https://github.com/DanilSobolevsky/grbl-plotter-web/blob/main/README.id.md)

</details>
