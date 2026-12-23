/* Interface languages. Russian source strings stay in the UI modules; this runtime
   translates static and dynamically added controls without touching notes or G-code. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const languages = [
    ['en', 'English'], ['ru', 'Русский'], ['zh', '中文'], ['zh-Hans', '中文（简体）'],
    ['hi', 'हिन्दी'], ['es', 'Español'], ['ar', 'العربية'], ['fr', 'Français'],
    ['bn', 'বাংলা'], ['pt', 'Português'], ['id', 'Bahasa Indonesia'],
  ];
  // Value order: English, 中文, 中文（简体）, हिन्दी, Español, العربية, Français, বাংলা, Português, Bahasa Indonesia.
  const rows = {
    'Язык интерфейса': ['Interface language', '介面語言', '界面语言', 'इंटरफ़ेस भाषा', 'Idioma de la interfaz', 'لغة الواجهة', 'Langue de l’interface', 'ইন্টারফেসের ভাষা', 'Idioma da interface', 'Bahasa antarmuka'],
    'Открыть': ['Open', '開啟', '打开', 'खोलें', 'Abrir', 'فتح', 'Ouvrir', 'খুলুন', 'Abrir', 'Buka'],
    'Открыть…': ['Open…', '開啟…', '打开…', 'खोलें…', 'Abrir…', 'فتح…', 'Ouvrir…', 'খুলুন…', 'Abrir…', 'Buka…'],
    'Сохранить G‑код': ['Save G-code', '儲存 G 碼', '保存 G 代码', 'G-कोड सहेजें', 'Guardar código G', 'حفظ G-code', 'Enregistrer le G-code', 'G-কোড সংরক্ষণ', 'Salvar código G', 'Simpan G-code'],
    'Сохранить': ['Save', '儲存', '保存', 'सहेजें', 'Guardar', 'حفظ', 'Enregistrer', 'সংরক্ষণ', 'Salvar', 'Simpan'],
    'Сохранить PDF': ['Save PDF', '儲存 PDF', '保存 PDF', 'PDF सहेजें', 'Guardar PDF', 'حفظ PDF', 'Enregistrer le PDF', 'PDF সংরক্ষণ', 'Salvar PDF', 'Simpan PDF'],
    'Копировать': ['Copy', '複製', '复制', 'कॉपी करें', 'Copiar', 'نسخ', 'Copier', 'কপি', 'Copiar', 'Salin'],
    'Проект': ['Project', '專案', '项目', 'प्रोजेक्ट', 'Proyecto', 'المشروع', 'Projet', 'প্রজেক্ট', 'Projeto', 'Proyek'],
    'Отключено': ['Disconnected', '已中斷連線', '已断开连接', 'डिस्कनेक्टेड', 'Desconectado', 'غير متصل', 'Déconnecté', 'সংযোগ বিচ্ছিন্ন', 'Desconectado', 'Terputus'],
    'Подключено': ['Connected', '已連線', '已连接', 'कनेक्टेड', 'Conectado', 'متصل', 'Connecté', 'সংযুক্ত', 'Conectado', 'Terhubung'],
    'Подключить USB': ['Connect USB', '連接 USB', '连接 USB', 'USB कनेक्ट करें', 'Conectar USB', 'توصيل USB', 'Connecter USB', 'USB সংযোগ', 'Conectar USB', 'Hubungkan USB'],
    'Отключить': ['Disconnect', '中斷連線', '断开连接', 'डिस्कनेक्ट करें', 'Desconectar', 'قطع الاتصال', 'Déconnecter', 'সংযোগ বিচ্ছিন্ন করুন', 'Desconectar', 'Putuskan'],
    'Симулятор': ['Simulator', '模擬器', '模拟器', 'सिम्युलेटर', 'Simulador', 'المحاكي', 'Simulateur', 'সিমুলেটর', 'Simulador', 'Simulator'],
    'Тёмная тема': ['Dark theme', '深色主題', '深色主题', 'गहरी थीम', 'Tema oscuro', 'السمة الداكنة', 'Thème sombre', 'গাঢ় থিম', 'Tema escuro', 'Tema gelap'],
    'Справка': ['Help', '說明', '帮助', 'सहायता', 'Ayuda', 'مساعدة', 'Aide', 'সহায়তা', 'Ajuda', 'Bantuan'],
    'Закрыть': ['Close', '關閉', '关闭', 'बंद करें', 'Cerrar', 'إغلاق', 'Fermer', 'বন্ধ করুন', 'Fechar', 'Tutup'],
    'Слои': ['Layers', '圖層', '图层', 'परतें', 'Capas', 'الطبقات', 'Calques', 'স্তর', 'Camadas', 'Lapisan'],
    'Конспект': ['Notes', '筆記', '笔记', 'नोट्स', 'Apuntes', 'الملاحظات', 'Notes', 'নোট', 'Anotações', 'Catatan'],
    'Генераторы': ['Generators', '產生器', '生成器', 'जनरेटर', 'Generadores', 'المولدات', 'Générateurs', 'জেনারেটর', 'Geradores', 'Generator'],
    'Управление': ['Control', '控制', '控制', 'नियंत्रण', 'Control', 'التحكم', 'Contrôle', 'নিয়ন্ত্রণ', 'Controle', 'Kontrol'],
    'Консоль': ['Console', '主控台', '控制台', 'कंसोल', 'Consola', 'وحدة التحكم', 'Console', 'কনসোল', 'Console', 'Konsol'],
    'Настройки': ['Settings', '設定', '设置', 'सेटिंग्स', 'Ajustes', 'الإعدادات', 'Paramètres', 'সেটিংস', 'Configurações', 'Pengaturan'],
    'Рельеф': ['Height map', '高度圖', '高度图', 'ऊँचाई मानचित्र', 'Relieve', 'خريطة الارتفاع', 'Relief', 'উচ্চতার মানচিত্র', 'Relevo', 'Peta ketinggian'],
    'Камера': ['Camera', '相機', '相机', 'कैमरा', 'Cámara', 'الكاميرا', 'Caméra', 'ক্যামেরা', 'Câmera', 'Kamera'],
    'Позиция': ['Position', '位置', '位置', 'स्थिति', 'Posición', 'الموضع', 'Position', 'অবস্থান', 'Posição', 'Posisi'],
    'Задание': ['Job', '工作', '任务', 'कार्य', 'Trabajo', 'المهمة', 'Travail', 'কাজ', 'Trabalho', 'Tugas'],
    'Станок': ['Machine', '機器', '机床', 'मशीन', 'Máquina', 'الآلة', 'Machine', 'মেশিন', 'Máquina', 'Mesin'],
    'Ручное перемещение': ['Manual movement', '手動移動', '手动移动', 'मैनुअल मूवमेंट', 'Movimiento manual', 'الحركة اليدوية', 'Déplacement manuel', 'ম্যানুয়াল সরানো', 'Movimento manual', 'Gerakan manual'],
    'Коррекции': ['Overrides', '校正', '校正', 'समायोजन', 'Correcciones', 'التجاوزات', 'Corrections', 'সংশোধন', 'Correções', 'Koreksi'],
    'Подача': ['Feed', '進給', '进给', 'फीड', 'Avance', 'التغذية', 'Avance', 'ফিড', 'Avanço', 'Feed'],
    'Холост.': ['Rapid', '快速', '快速', 'रैपिड', 'Rápido', 'سريع', 'Rapide', 'দ্রুত', 'Rápido', 'Cepat'],
    'Шпиндель': ['Spindle', '主軸', '主轴', 'स्पिंडल', 'Husillo', 'المغزل', 'Broche', 'স্পিন্ডল', 'Fuso', 'Spindel'],
    'Макросы': ['Macros', '巨集', '宏', 'मैक्रो', 'Macros', 'وحدات ماكرو', 'Macros', 'ম্যাক্রো', 'Macros', 'Makro'],
    'Прочее': ['Other', '其他', '其他', 'अन्य', 'Otros', 'أخرى', 'Autres', 'অন্যান্য', 'Outros', 'Lainnya'],
    'Отправить': ['Send', '傳送', '发送', 'भेजें', 'Enviar', 'إرسال', 'Envoyer', 'পাঠান', 'Enviar', 'Kirim'],
    'Пауза': ['Pause', '暫停', '暂停', 'विराम', 'Pausa', 'إيقاف مؤقت', 'Pause', 'বিরতি', 'Pausa', 'Jeda'],
    'Продолжить': ['Resume', '繼續', '继续', 'जारी रखें', 'Continuar', 'متابعة', 'Reprendre', 'চালিয়ে যান', 'Continuar', 'Lanjutkan'],
    'Стоп': ['Stop', '停止', '停止', 'रोकें', 'Detener', 'إيقاف', 'Arrêter', 'থামুন', 'Parar', 'Berhenti'],
    'Рамка': ['Frame', '外框', '边框', 'फ्रेम', 'Marco', 'الإطار', 'Cadre', 'ফ্রেম', 'Moldura', 'Bingkai'],
    'Поднять': ['Raise', '抬起', '抬起', 'ऊपर उठाएँ', 'Subir', 'رفع', 'Relever', 'তুলুন', 'Levantar', 'Angkat'],
    'Опустить': ['Lower', '放下', '放下', 'नीचे करें', 'Bajar', 'خفض', 'Abaisser', 'নামান', 'Abaixar', 'Turunkan'],
    'Домой $H': ['Home $H', '回原點 $H', '回原点 $H', 'होम $H', 'Inicio $H', 'الصفحة الرئيسية $H', 'Origine $H', 'হোম $H', 'Início $H', 'Beranda $H'],
    'Ноль XY': ['Zero XY', 'XY 歸零', 'XY 清零', 'XY शून्य', 'Cero XY', 'تصفير XY', 'Zéro XY', 'XY শূন্য', 'Zerar XY', 'Nol XY'],
    'Ноль Z': ['Zero Z', 'Z 歸零', 'Z 清零', 'Z शून्य', 'Cero Z', 'تصفير Z', 'Zéro Z', 'Z শূন্য', 'Zerar Z', 'Nol Z'],
    'Ноль всё': ['Zero all', '全部歸零', '全部清零', 'सभी शून्य', 'Poner todo a cero', 'تصفير الكل', 'Tout mettre à zéro', 'সব শূন্য', 'Zerar tudo', 'Nol semua'],
    'К 0,0': ['To 0,0', '到 0,0', '到 0,0', '0,0 पर', 'A 0,0', 'إلى 0,0', 'Vers 0,0', '0,0-এ', 'Para 0,0', 'Ke 0,0'],
    'Шаг': ['Step', '步距', '步距', 'चरण', 'Paso', 'الخطوة', 'Pas', 'ধাপ', 'Passo', 'Langkah'],
    'Свой шаг, мм': ['Custom step, mm', '自訂步距，毫米', '自定义步距，毫米', 'कस्टम चरण, मिमी', 'Paso personalizado, mm', 'خطوة مخصصة، مم', 'Pas personnalisé, mm', 'কাস্টম ধাপ, মিমি', 'Passo personalizado, mm', 'Langkah kustom, mm'],
    'Подача джоггинга, мм/мин': ['Jog feed, mm/min', '微調進給，毫米/分', '点动进给，毫米/分', 'जॉग फीड, मिमी/मिनट', 'Avance manual, mm/min', 'تغذية الحركة اليدوية، مم/دقيقة', 'Avance manuelle, mm/min', 'জগ ফিড, মিমি/মিনিট', 'Avanço manual, mm/min', 'Feed jog, mm/menit'],
    'Скорость порта': ['Port speed', '連接埠速度', '端口速度', 'पोर्ट स्पीड', 'Velocidad del puerto', 'سرعة المنفذ', 'Vitesse du port', 'পোর্টের গতি', 'Velocidade da porta', 'Kecepatan port'],
    'Рабочие': ['Work', '工作', '工作', 'कार्य', 'Trabajo', 'العمل', 'Travail', 'কার্য', 'Trabalho', 'Kerja'],
    'Станка': ['Machine', '機器', '机床', 'मशीन', 'Máquina', 'الآلة', 'Machine', 'মেশিন', 'Máquina', 'Mesin'],
    'Нет задания': ['No job', '沒有工作', '没有任务', 'कोई कार्य नहीं', 'No hay trabajo', 'لا توجد مهمة', 'Aucun travail', 'কোনো কাজ নেই', 'Sem trabalho', 'Tidak ada tugas'],
    'Выключить моторы': ['Disable motors', '關閉馬達', '关闭电机', 'मोटर बंद करें', 'Desactivar motores', 'إيقاف المحركات', 'Désactiver les moteurs', 'মোটর বন্ধ করুন', 'Desligar motores', 'Matikan motor'],
    'Включить моторы': ['Enable motors', '開啟馬達', '开启电机', 'मोटर चालू करें', 'Activar motores', 'تشغيل المحركات', 'Activer les moteurs', 'মোটর চালু করুন', 'Ligar motores', 'Nyalakan motor'],
    'Перетащите файл сюда': ['Drop a file here', '將檔案拖曳到這裡', '将文件拖到这里', 'फ़ाइल यहाँ खींचें', 'Arrastre un archivo aquí', 'اسحب ملفًا إلى هنا', 'Déposez un fichier ici', 'এখানে একটি ফাইল টানুন', 'Arraste um arquivo para cá', 'Letakkan file di sini'],
    'Параметры слоя': ['Layer properties', '圖層參數', '图层参数', 'परत गुण', 'Propiedades de capa', 'خصائص الطبقة', 'Propriétés du calque', 'স্তরের বৈশিষ্ট্য', 'Propriedades da camada', 'Properti lapisan'],
    'Имя': ['Name', '名稱', '名称', 'नाम', 'Nombre', 'الاسم', 'Nom', 'নাম', 'Nome', 'Nama'],
    'Масштаб, %': ['Scale, %', '比例，%', '缩放，%', 'स्केल, %', 'Escala, %', 'المقياس، ٪', 'Échelle, %', 'স্কেল, %', 'Escala, %', 'Skala, %'],
    'Поворот, °': ['Rotation, °', '旋轉，°', '旋转，°', 'घूर्णन, °', 'Rotación, °', 'الدوران، °', 'Rotation, °', 'ঘূর্ণন, °', 'Rotação, °', 'Rotasi, °'],
    'Зеркало X': ['Mirror X', '鏡像 X', '镜像 X', 'मिरर X', 'Espejo X', 'عكس X', 'Miroir X', 'মিরর X', 'Espelhar X', 'Cermin X'],
    'Зеркало Y': ['Mirror Y', '鏡像 Y', '镜像 Y', 'मिरर Y', 'Espejo Y', 'عكس Y', 'Miroir Y', 'মিরর Y', 'Espelhar Y', 'Cermin Y'],
    'В начало (0,0)': ['To origin (0,0)', '到原點 (0,0)', '到原点 (0,0)', 'मूल बिंदु (0,0)', 'Al origen (0,0)', 'إلى الأصل (0,0)', 'À l’origine (0,0)', 'মূলবিন্দুতে (0,0)', 'Para origem (0,0)', 'Ke asal (0,0)'],
    'По центру': ['Center', '置中', '居中', 'केंद्र में', 'Centrar', 'توسيط', 'Centrer', 'কেন্দ্রে', 'Centralizar', 'Tengahkan'],
    'Вписать в лист': ['Fit to sheet', '符合紙張', '适合纸张', 'पेज में फिट करें', 'Ajustar a la hoja', 'ملاءمة للورقة', 'Ajuster à la feuille', 'পৃষ্ঠায় মানানসই', 'Ajustar à folha', 'Sesuaikan ke halaman'],
    'Заливка и обработка': ['Fill and processing', '填充與處理', '填充和处理', 'फिल और प्रोसेसिंग', 'Relleno y procesamiento', 'التعبئة والمعالجة', 'Remplissage et traitement', 'ফিল ও প্রসেসিং', 'Preenchimento e processamento', 'Isi dan pemrosesan'],
    'Упрощение, мм': ['Simplification, mm', '簡化，毫米', '简化，毫米', 'सरलीकरण, मिमी', 'Simplificación, mm', 'التبسيط، مم', 'Simplification, mm', 'সরলীকরণ, মিমি', 'Simplificação, mm', 'Penyederhanaan, mm'],
    'Цвет линий': ['Line colour', '線條顏色', '线条颜色', 'रेखा का रंग', 'Color de líneas', 'لون الخطوط', 'Couleur des lignes', 'রেখার রং', 'Cor das linhas', 'Warna garis'],
    'Удалить': ['Delete', '刪除', '删除', 'हटाएँ', 'Eliminar', 'حذف', 'Supprimer', 'মুছুন', 'Excluir', 'Hapus'],
    'Дублировать': ['Duplicate', '複製', '复制', 'डुप्लिकेट करें', 'Duplicar', 'تكرار', 'Dupliquer', 'ডুপ্লিকেট', 'Duplicar', 'Duplikat'],
    'Выше': ['Higher', '上移', '上移', 'ऊपर', 'Subir', 'أعلى', 'Monter', 'উপরে', 'Acima', 'Naik'],
    'Ниже': ['Lower', '下移', '下移', 'नीचे', 'Bajar', 'أسفل', 'Descendre', 'নিচে', 'Abaixo', 'Turun'],
    'Список': ['List', '清單', '列表', 'सूची', 'Lista', 'قائمة', 'Liste', 'তালিকা', 'Lista', 'Daftar'],
    'Нумерация': ['Numbering', '編號', '编号', 'क्रमांकन', 'Numeración', 'ترقيم', 'Numérotation', 'সংখ্যায়ন', 'Numeração', 'Penomoran'],
    'Цитата': ['Quote', '引文', '引用', 'उद्धरण', 'Cita', 'اقتباس', 'Citation', 'উদ্ধৃতি', 'Citação', 'Kutipan'],
    'Таблица': ['Table', '表格', '表格', 'तालिका', 'Tabla', 'جدول', 'Tableau', 'টেবিল', 'Tabela', 'Tabel'],
    'Линия': ['Line', '線條', '线条', 'रेखा', 'Línea', 'خط', 'Ligne', 'রেখা', 'Linha', 'Garis'],
    'Страница': ['Page', '頁面', '页面', 'पृष्ठ', 'Página', 'صفحة', 'Page', 'পৃষ্ঠা', 'Página', 'Halaman'],
    'Все': ['All', '全部', '全部', 'सभी', 'Todo', 'الكل', 'Tout', 'সব', 'Tudo', 'Semua'],
    'Проверить': ['Check', '檢查', '检查', 'जाँचें', 'Comprobar', 'تحقق', 'Vérifier', 'পরীক্ষা করুন', 'Verificar', 'Periksa'],
    'Предыдущая страница': ['Previous page', '上一頁', '上一页', 'पिछला पृष्ठ', 'Página anterior', 'الصفحة السابقة', 'Page précédente', 'আগের পৃষ্ঠা', 'Página anterior', 'Halaman sebelumnya'],
    'Следующая страница': ['Next page', '下一頁', '下一页', 'अगला पृष्ठ', 'Página siguiente', 'الصفحة التالية', 'Page suivante', 'পরের পৃষ্ঠা', 'Próxima página', 'Halaman berikutnya'],
    'Убрать пустые строки': ['Remove empty lines', '移除空白行', '删除空行', 'खाली पंक्तियाँ हटाएँ', 'Eliminar líneas vacías', 'إزالة الأسطر الفارغة', 'Supprimer les lignes vides', 'খালি লাইন সরান', 'Remover linhas vazias', 'Hapus baris kosong'],
    'Фото → текст…': ['Photo → text…', '照片 → 文字…', '照片 → 文本…', 'फ़ोटो → टेक्स्ट…', 'Foto → texto…', 'صورة ← نص…', 'Photo → texte…', 'ছবি → টেক্সট…', 'Foto → texto…', 'Foto → teks…'],
    'Как размечать': ['Formatting help', '格式說明', '格式帮助', 'फ़ॉर्मैटिंग सहायता', 'Cómo dar formato', 'تعليمات التنسيق', 'Aide au formatage', 'ফরম্যাটিং সহায়তা', 'Ajuda de formatação', 'Bantuan format'],
    'Шрифт': ['Font', '字型', '字体', 'फ़ॉन्ट', 'Fuente', 'الخط', 'Police', 'ফন্ট', 'Fonte', 'Font'],
    'Соединять буквы в слове (без отрыва пера)': ['Join letters in words (without lifting the pen)', '連接字詞中的字母（不抬筆）', '连接单词中的字母（不抬笔）', 'शब्दों में अक्षर जोड़ें (पेन उठाए बिना)', 'Unir letras en palabras (sin levantar el bolígrafo)', 'ربط الحروف في الكلمات (دون رفع القلم)', 'Relier les lettres des mots (sans lever le stylo)', 'শব্দের অক্ষর যুক্ত করুন (কলম না তুলে)', 'Unir letras nas palavras (sem levantar a caneta)', 'Hubungkan huruf dalam kata (tanpa mengangkat pena)'],
    'Кириллица': ['Cyrillic', '西里爾字母', '西里尔字母', 'सिरिलिक', 'Cirílico', 'السيريلية', 'Cyrillique', 'সিরিলিক', 'Cirílico', 'Sirilik'],
    'Латиница': ['Latin', '拉丁字母', '拉丁字母', 'लैटिन', 'Latín', 'اللاتينية', 'Latin', 'ল্যাটিন', 'Latim', 'Latin'],
    'Бумага и поля': ['Paper and margins', '紙張與邊界', '纸张和页边距', 'कागज़ और मार्जिन', 'Papel y márgenes', 'الورق والهوامش', 'Papier et marges', 'কাগজ ও মার্জিন', 'Papel e margens', 'Kertas dan margin'],
    'Формат': ['Format', '格式', '格式', 'प्रारूप', 'Formato', 'التنسيق', 'Format', 'ফরম্যাট', 'Formato', 'Format'],
    'Ширина, мм': ['Width, mm', '寬度，毫米', '宽度，毫米', 'चौड़ाई, मिमी', 'Ancho, mm', 'العرض، مم', 'Largeur, mm', 'প্রস্থ, মিমি', 'Largura, mm', 'Lebar, mm'],
    'Высота, мм': ['Height, mm', '高度，毫米', '高度，毫米', 'ऊँचाई, मिमी', 'Alto, mm', 'الارتفاع، مم', 'Hauteur, mm', 'উচ্চতা, মিমি', 'Altura, mm', 'Tinggi, mm'],
    'Ориентация': ['Orientation', '方向', '方向', 'अभिविन्यास', 'Orientación', 'الاتجاه', 'Orientation', 'ওরিয়েন্টেশন', 'Orientação', 'Orientasi'],
    'Книжная': ['Portrait', '直向', '纵向', 'पोर्ट्रेट', 'Vertical', 'عمودي', 'Portrait', 'পোর্ট্রেট', 'Retrato', 'Potret'],
    'Альбомная': ['Landscape', '橫向', '横向', 'लैंडस्केप', 'Horizontal', 'أفقي', 'Paysage', 'ল্যান্ডস্কেপ', 'Paisagem', 'Lanskap'],
    'Поле слева, мм': ['Left margin, mm', '左邊界，毫米', '左边距，毫米', 'बायाँ मार्जिन, मिमी', 'Margen izquierdo, mm', 'الهامش الأيسر، مم', 'Marge gauche, mm', 'বাম মার্জিন, মিমি', 'Margem esquerda, mm', 'Margin kiri, mm'],
    'Поле справа, мм': ['Right margin, mm', '右邊界，毫米', '右边距，毫米', 'दायाँ मार्जिन, मिमी', 'Margen derecho, mm', 'الهامش الأيمن، مم', 'Marge droite, mm', 'ডান মার্জিন, মিমি', 'Margem direita, mm', 'Margin kanan, mm'],
    'Поле сверху, мм': ['Top margin, mm', '上邊界，毫米', '上边距，毫米', 'ऊपरी मार्जिन, मिमी', 'Margen superior, mm', 'الهامش العلوي، مم', 'Marge supérieure, mm', 'উপরের মার্জিন, মিমি', 'Margem superior, mm', 'Margin atas, mm'],
    'Поле снизу, мм': ['Bottom margin, mm', '下邊界，毫米', '下边距，毫米', 'निचला मार्जिन, मिमी', 'Margen inferior, mm', 'الهامش السفلي، مم', 'Marge inférieure, mm', 'নিচের মার্জিন, মিমি', 'Margem inferior, mm', 'Margin bawah, mm'],
    'Строки и абзацы': ['Lines and paragraphs', '行與段落', '行和段落', 'पंक्तियाँ और अनुच्छेद', 'Líneas y párrafos', 'الأسطر والفقرات', 'Lignes et paragraphes', 'লাইন ও অনুচ্ছেদ', 'Linhas e parágrafos', 'Baris dan paragraf'],
    'Выравнивание': ['Alignment', '對齊', '对齐', 'संरेखण', 'Alineación', 'المحاذاة', 'Alignement', 'সংযোজন', 'Alinhamento', 'Perataan'],
    'По левому краю': ['Left', '靠左', '靠左', 'बाएँ', 'A la izquierda', 'إلى اليسار', 'À gauche', 'বামে', 'À esquerda', 'Rata kiri'],
    'По правому': ['Right', '靠右', '靠右', 'दाएँ', 'A la derecha', 'إلى اليمين', 'À droite', 'ডানে', 'À direita', 'Rata kanan'],
    'По ширине': ['Justify', '左右對齊', '两端对齐', 'समान चौड़ाई', 'Justificar', 'ضبط', 'Justifier', 'জাস্টিফাই', 'Justificar', 'Rata penuh'],
    'Рукописность': ['Handwriting', '手寫風格', '手写风格', 'हस्तलेखन', 'Escritura a mano', 'الكتابة اليدوية', 'Écriture manuscrite', 'হস্তলিখন', 'Escrita à mão', 'Tulisan tangan'],
    'Разлиновка и страницы': ['Ruling and pages', '格線與頁面', '格线和页面', 'रूलिंग और पृष्ठ', 'Pautado y páginas', 'التسطير والصفحات', 'Réglure et pages', 'রুলিং ও পৃষ্ঠা', 'Pautas e páginas', 'Garis dan halaman'],
    'Нет': ['None', '無', '无', 'कोई नहीं', 'Ninguno', 'لا شيء', 'Aucun', 'কোনোটি নয়', 'Nenhum', 'Tidak ada'],
    'Линейка': ['Lines', '橫線', '横线', 'रेखाएँ', 'Líneas', 'أسطر', 'Lignes', 'রেখা', 'Linhas', 'Garis'],
    'Клетка': ['Grid', '方格', '方格', 'ग्रिड', 'Cuadrícula', 'شبكة', 'Quadrillage', 'গ্রিড', 'Grade', 'Kotak'],
    'Номер страницы': ['Page number', '頁碼', '页码', 'पृष्ठ संख्या', 'Número de página', 'رقم الصفحة', 'Numéro de page', 'পৃষ্ঠা নম্বর', 'Número da página', 'Nomor halaman'],
    'Первый номер': ['First number', '起始號碼', '起始号码', 'पहली संख्या', 'Primer número', 'الرقم الأول', 'Premier numéro', 'প্রথম নম্বর', 'Primeiro número', 'Nomor pertama'],
    'Печать по частям': ['Print in parts', '分段列印', '分段打印', 'भागों में प्रिंट करें', 'Imprimir por partes', 'الطباعة على أجزاء', 'Impression par parties', 'অংশে অংশে প্রিন্ট', 'Imprimir em partes', 'Cetak bertahap'],
    'Страница (0 = все)': ['Page (0 = all)', '頁面（0 = 全部）', '页面（0 = 全部）', 'पृष्ठ (0 = सभी)', 'Página (0 = todas)', 'الصفحة (0 = الكل)', 'Page (0 = toutes)', 'পৃষ্ঠা (0 = সব)', 'Página (0 = todas)', 'Halaman (0 = semua)'],
    'Пауза M0 между страницами (смена листа)': ['M0 pause between pages (sheet change)', '頁面之間暫停 M0（換紙）', '页面之间 M0 暂停（换纸）', 'पृष्ठों के बीच M0 विराम (पेज बदलें)', 'Pausa M0 entre páginas (cambio de hoja)', 'إيقاف M0 بين الصفحات (تغيير الورقة)', 'Pause M0 entre les pages (changement de feuille)', 'পৃষ্ঠার মধ্যে M0 বিরতি (পাতা পরিবর্তন)', 'Pausa M0 entre páginas (trocar folha)', 'Jeda M0 antarhalaman (ganti kertas)'],
    'На паузе смены листа отключать моторы': ['Disable motors at sheet-change pause', '換紙暫停時關閉馬達', '换纸暂停时关闭电机', 'पेज बदलने के विराम में मोटर बंद करें', 'Desactivar motores al cambiar de hoja', 'إيقاف المحركات عند تغيير الورقة', 'Désactiver les moteurs au changement de feuille', 'পাতা বদলের বিরতিতে মোটর বন্ধ করুন', 'Desligar motores na troca de folha', 'Matikan motor saat jeda ganti kertas'],
    'Начать со строки (продолжить после сбоя)': ['Start at line (resume after a failure)', '從行開始（故障後繼續）', '从行开始（故障后继续）', 'पंक्ति से शुरू करें (विफलता के बाद जारी रखें)', 'Empezar en la línea (continuar tras un fallo)', 'البدء من السطر (المتابعة بعد عطل)', 'Commencer à la ligne (reprendre après une panne)', 'লাইন থেকে শুরু (ব্যর্থতার পর চালিয়ে যান)', 'Começar na linha (continuar após falha)', 'Mulai dari baris (lanjutkan setelah gangguan)'],
    'Лист / рабочее поле': ['Sheet / work area', '紙張／工作區', '纸张／工作区', 'पेज / कार्य क्षेत्र', 'Hoja / área de trabajo', 'الورقة / منطقة العمل', 'Feuille / zone de travail', 'পাতা / কাজের এলাকা', 'Folha / área de trabalho', 'Kertas / area kerja'],
    'Ширина поля, мм': ['Area width, mm', '工作區寬度，毫米', '工作区宽度，毫米', 'क्षेत्र की चौड़ाई, मिमी', 'Ancho del área, mm', 'عرض المنطقة، مم', 'Largeur de la zone, mm', 'এলাকার প্রস্থ, মিমি', 'Largura da área, mm', 'Lebar area, mm'],
    'Высота поля, мм': ['Area height, mm', '工作區高度，毫米', '工作区高度，毫米', 'क्षेत्र की ऊँचाई, मिमी', 'Alto del área, mm', 'ارتفاع المنطقة، مم', 'Hauteur de la zone, mm', 'এলাকার উচ্চতা, মিমি', 'Altura da área, mm', 'Tinggi area, mm'],
    'Инструмент (перо)': ['Tool (pen)', '工具（筆）', '工具（笔）', 'उपकरण (पेन)', 'Herramienta (bolígrafo)', 'الأداة (القلم)', 'Outil (stylo)', 'টুল (কলম)', 'Ferramenta (caneta)', 'Alat (pena)'],
    'Подъём/опускание': ['Raise / lower', '抬起／放下', '抬起／放下', 'ऊपर / नीचे', 'Subir / bajar', 'رفع / خفض', 'Relever / abaisser', 'তোলা / নামানো', 'Levantar / abaixar', 'Angkat / turunkan'],
    'Ось Z': ['Z axis', 'Z 軸', 'Z 轴', 'Z अक्ष', 'Eje Z', 'محور Z', 'Axe Z', 'Z অক্ষ', 'Eixo Z', 'Sumbu Z'],
    'Свои команды': ['Custom commands', '自訂命令', '自定义命令', 'कस्टम कमांड', 'Comandos personalizados', 'أوامر مخصصة', 'Commandes personnalisées', 'কাস্টম কমান্ড', 'Comandos personalizados', 'Perintah kustom'],
    'Z вверху, мм': ['Z up, mm', 'Z 向上，毫米', 'Z 向上，毫米', 'Z ऊपर, मिमी', 'Z arriba, mm', 'Z لأعلى، مم', 'Z haut, mm', 'Z উপরে, মিমি', 'Z acima, mm', 'Z atas, mm'],
    'Z рисования, мм': ['Drawing Z, mm', '繪圖 Z，毫米', '绘图 Z，毫米', 'ड्रॉइंग Z, मिमी', 'Z de dibujo, mm', 'Z للرسم، مم', 'Z de dessin, mm', 'অঙ্কন Z, মিমি', 'Z de desenho, mm', 'Z menggambar, mm'],
    'Подача опускания': ['Plunge feed', '下降進給', '下降进给', 'प्लंज फीड', 'Avance de descenso', 'تغذية النزول', 'Avance de plongée', 'প্লাঞ্জ ফিড', 'Avanço de mergulho', 'Feed turun'],
    'Подачи': ['Feeds', '進給', '进给', 'फीड', 'Avances', 'التغذيات', 'Avances', 'ফিড', 'Avanços', 'Feed'],
    'Подача рисования, мм/мин': ['Drawing feed, mm/min', '繪圖進給，毫米/分', '绘图进给，毫米/分', 'ड्रॉइंग फीड, मिमी/मिनट', 'Avance de dibujo, mm/min', 'تغذية الرسم، مم/دقيقة', 'Avance de dessin, mm/min', 'অঙ্কন ফিড, মিমি/মিনিট', 'Avanço de desenho, mm/min', 'Feed menggambar, mm/menit'],
    'Холостой ход (для оценки времени)': ['Rapid feed (for time estimate)', '快速移動（用於時間估算）', '快速移动（用于时间估算）', 'रैपिड फीड (समय अनुमान के लिए)', 'Avance rápido (para estimar tiempo)', 'الحركة السريعة (لتقدير الوقت)', 'Avance rapide (estimation du temps)', 'দ্রুত ফিড (সময় অনুমানের জন্য)', 'Avanço rápido (para estimar tempo)', 'Feed cepat (untuk perkiraan waktu)'],
    'Проходов': ['Passes', '次數', '次数', 'पास', 'Pasadas', 'التمريرات', 'Passes', 'পাস', 'Passadas', 'Lintasan'],
    'Оптимизация и цвета': ['Optimisation and colours', '最佳化與顏色', '优化和颜色', 'अनुकूलन और रंग', 'Optimización y colores', 'التحسين والألوان', 'Optimisation et couleurs', 'অপ্টিমাইজেশন ও রং', 'Otimização e cores', 'Optimasi dan warna'],
    'Склеивать и сортировать контуры': ['Join and sort paths', '合併並排序路徑', '合并并排序路径', 'पाथ जोड़ें और क्रमबद्ध करें', 'Unir y ordenar contornos', 'دمج المسارات وفرزها', 'Joindre et trier les contours', 'পাথ যুক্ত ও সাজান', 'Unir e ordenar contornos', 'Gabungkan dan urutkan jalur'],
    'Смена цвета': ['Colour change', '換色', '换色', 'रंग बदलें', 'Cambio de color', 'تغيير اللون', 'Changement de couleur', 'রং পরিবর্তন', 'Troca de cor', 'Ganti warna'],
    'Не останавливаться': ['Do not stop', '不停止', '不停止', 'न रोकें', 'No detenerse', 'عدم التوقف', 'Ne pas arrêter', 'থামবেন না', 'Não parar', 'Jangan berhenti'],
    'Пауза M0 (сменить перо)': ['M0 pause (change pen)', '暫停 M0（換筆）', 'M0 暂停（换笔）', 'M0 विराम (पेन बदलें)', 'Pausa M0 (cambiar bolígrafo)', 'إيقاف M0 (تغيير القلم)', 'Pause M0 (changer de stylo)', 'M0 বিরতি (কলম বদলান)', 'Pausa M0 (trocar caneta)', 'Jeda M0 (ganti pena)'],
    'Своя команда': ['Custom command', '自訂命令', '自定义命令', 'कस्टम कमांड', 'Comando personalizado', 'أمر مخصص', 'Commande personnalisée', 'কাস্টম কমান্ড', 'Comando personalizado', 'Perintah kustom'],
    'Сбросить все настройки': ['Reset all settings', '重設所有設定', '重置所有设置', 'सभी सेटिंग्स रीसेट करें', 'Restablecer todos los ajustes', 'إعادة ضبط جميع الإعدادات', 'Réinitialiser tous les paramètres', 'সব সেটিংস রিসেট', 'Redefinir todas as configurações', 'Atur ulang semua pengaturan'],
    'Применить правки': ['Apply edits', '套用編輯', '应用编辑', 'संपादन लागू करें', 'Aplicar cambios', 'تطبيق التعديلات', 'Appliquer les modifications', 'সম্পাদনা প্রয়োগ', 'Aplicar edições', 'Terapkan edit'],
    'холостые ходы': ['rapid moves', '快速移動', '空驶移动', 'रैपिड मूव', 'movimientos rápidos', 'الحركات السريعة', 'déplacements rapides', 'দ্রুত মুভ', 'movimentos rápidos', 'gerakan cepat'],
    'Открыть редактор конспекта': ['Open notes editor', '開啟筆記編輯器', '打开笔记编辑器', 'नोट्स संपादक खोलें', 'Abrir editor de apuntes', 'فتح محرر الملاحظات', 'Ouvrir l’éditeur de notes', 'নোট এডিটর খুলুন', 'Abrir editor de anotações', 'Buka editor catatan'],
    'Где писать': ['Where to write', '書寫位置', '书写位置', 'कहाँ लिखें', 'Dónde escribir', 'مكان الكتابة', 'Où écrire', 'কোথায় লিখবেন', 'Onde escrever', 'Tempat menulis'],
    'Свой лист': ['Custom sheet', '自訂紙張', '自定义纸张', 'कस्टम शीट', 'Hoja personalizada', 'ورقة مخصصة', 'Feuille personnalisée', 'কাস্টম শীট', 'Folha personalizada', 'Lembar kustom'],
    'Левая': ['Left', '左側', '左侧', 'बाईं', 'Izquierda', 'اليسرى', 'Gauche', 'বাম', 'Esquerda', 'Kiri'],
    'Правая': ['Right', '右側', '右侧', 'दाईं', 'Derecha', 'اليمنى', 'Droite', 'ডান', 'Direita', 'Kanan'],
    'Разворот': ['Spread', '跨頁', '跨页', 'दो पृष्ठ', 'Doble página', 'صفحة مزدوجة', 'Double page', 'দ্বৈত পৃষ্ঠা', 'Página dupla', 'Halaman ganda'],
    'Замерено': ['Measured', '已測量', '已测量', 'मापा गया', 'Medido', 'تم القياس', 'Mesuré', 'পরিমাপ করা', 'Medido', 'Terukur'],
    'левая': ['left', '左側', '左侧', 'बाईं ओर', 'izquierda', 'اليسرى', 'gauche', 'বাম', 'esquerda', 'kiri'],
    'правая': ['right', '右側', '右侧', 'दाईं ओर', 'derecha', 'اليمنى', 'droite', 'ডান', 'direita', 'kanan'],
    'Замерить…': ['Measure…', '測量…', '测量…', 'मापें…', 'Medir…', 'قياس…', 'Mesurer…', 'পরিমাপ…', 'Medir…', 'Ukur…'],
    'дата': ['Date', '日期', '日期', 'दिनांक', 'Fecha', 'التاريخ', 'Date', 'তারিখ', 'Data', 'Tanggal'],
    'Не замерена': ['Not measured', '未測量', '未测量', 'नहीं मापा गया', 'No medido', 'لم يتم القياس', 'Non mesurée', 'পরিমাপ করা হয়নি', 'Não medido', 'Belum diukur'],
    'Левая страница': ['Left page', '左頁', '左页', 'बायाँ पृष्ठ', 'Página izquierda', 'الصفحة اليسرى', 'Page de gauche', 'বাম পৃষ্ঠা', 'Página esquerda', 'Halaman kiri'],
    'Правая страница': ['Right page', '右頁', '右页', 'दायाँ पृष्ठ', 'Página derecha', 'الصفحة اليمنى', 'Page de droite', 'ডান পৃষ্ঠা', 'Página direita', 'Halaman kanan'],
    'и': ['and', '和', '和', 'और', 'y', 'و', 'et', 'এবং', 'e', 'dan'],
    'Сначала замерьте': ['Measure first', '請先測量', '请先测量', 'पहले मापें', 'Mida primero', 'قم بالقياس أولاً', 'Mesurez d’abord', 'আগে পরিমাপ করুন', 'Meça primeiro', 'Ukur terlebih dahulu'],
    'Свой размер и место листа': ['Custom sheet size and position', '自訂紙張尺寸與位置', '自定义纸张尺寸和位置', 'कस्टम शीट का आकार और स्थान', 'Tamaño y posición personalizados de la hoja', 'حجم الورقة وموضعها مخصصان', 'Taille et position personnalisées de la feuille', 'কাস্টম শীটের আকার ও অবস্থান', 'Tamanho e posição personalizados da folha', 'Ukuran dan posisi kertas kustom'],
    'Нечётные страницы – слева, чётные – справа': ['Odd pages on the left, even pages on the right', '奇數頁在左，偶數頁在右', '奇数页在左，偶数页在右', 'विषम पृष्ठ बाईं ओर, सम पृष्ठ दाईं ओर', 'Páginas impares a la izquierda, pares a la derecha', 'الصفحات الفردية على اليسار والزوجية على اليمين', 'Pages impaires à gauche, paires à droite', 'বিজোড় পৃষ্ঠা বামে, জোড় পৃষ্ঠা ডানে', 'Páginas ímpares à esquerda, pares à direita', 'Halaman ganjil di kiri, genap di kanan'],
    'Размер и место листа берутся из замера; на правой странице поля отражаются (широкое поле – с внешней стороны).': ['Sheet size and position come from the measurement; on the right page the margins are mirrored (wide margin on the outer side).', '紙張尺寸與位置取自測量；右頁邊界會鏡像（寬邊界在外側）。', '纸张尺寸和位置取自测量；右页边距会镜像（宽边距在外侧）。', 'शीट का आकार और स्थान माप से लिए जाते हैं; दाएँ पृष्ठ पर मार्जिन उलटे होते हैं (चौड़ा मार्जिन बाहरी ओर)।', 'El tamaño y la posición de la hoja proceden de la medición; en la página derecha los márgenes se reflejan (el margen ancho queda en el lado exterior).', 'يؤخذ حجم الورقة وموضعها من القياس؛ وتنعكس الهوامش في الصفحة اليمنى (الهامش العريض من الجهة الخارجية).', 'La taille et la position de la feuille proviennent de la mesure ; sur la page de droite, les marges sont inversées (marge large côté extérieur).', 'শীটের আকার ও অবস্থান পরিমাপ থেকে নেওয়া হয়; ডান পৃষ্ঠায় মার্জিন বিপরীত হয় (প্রশস্ত মার্জিন বাইরের দিকে)।', 'O tamanho e a posição da folha vêm da medição; na página direita, as margens são espelhadas (margem larga no lado externo).', 'Ukuran dan posisi kertas diambil dari pengukuran; pada halaman kanan, margin dicerminkan (margin lebar di sisi luar).'],
    'Маркированный список': ['Bulleted list', '項目符號清單', '项目符号列表', 'बुलेट सूची', 'Lista con viñetas', 'قائمة نقطية', 'Liste à puces', 'বুলেট তালিকা', 'Lista com marcadores', 'Daftar berpoin'],
    'Нумерованный список': ['Numbered list', '編號清單', '编号列表', 'क्रमांकित सूची', 'Lista numerada', 'قائمة مرقمة', 'Liste numérotée', 'সংখ্যায়িত তালিকা', 'Lista numerada', 'Daftar bernomor'],
    'Принудительная новая страница': ['Force new page', '強制新頁面', '强制新页面', 'नया पृष्ठ लागू करें', 'Forzar nueva página', 'فرض صفحة جديدة', 'Forcer une nouvelle page', 'নতুন পৃষ্ঠা বাধ্য করুন', 'Forçar nova página', 'Paksa halaman baru'],
    'Жирный': ['Bold', '粗體', '粗体', 'बोल्ड', 'Negrita', 'عريض', 'Gras', 'বোল্ড', 'Negrito', 'Tebal'],
    'Подчёркнутый': ['Underline', '底線', '下划线', 'रेखांकित', 'Subrayado', 'تسطير', 'Souligné', 'আন্ডারলাইন', 'Sublinhado', 'Garis bawah'],
    'Зачёркнутый': ['Strikethrough', '刪除線', '删除线', 'स्ट्राइकथ्रू', 'Tachado', 'يتوسطه خط', 'Barré', 'স্ট্রাইকথ্রু', 'Tachado', 'Coret'],
    'Рамка вокруг текста': ['Box around text', '文字外框', '文本边框', 'टेक्स्ट के चारों ओर बॉक्स', 'Cuadro alrededor del texto', 'إطار حول النص', 'Encadrer le texte', 'টেক্সটের চারপাশে বক্স', 'Caixa ao redor do texto', 'Bingkai di sekitar teks'],
    'Верхний индекс: x^2 или x^{10}': ['Superscript: x^2 or x^{10}', '上標：x^2 或 x^{10}', '上标：x^2 或 x^{10}', 'सुपरस्क्रिप्ट: x^2 या x^{10}', 'Superíndice: x^2 o x^{10}', 'مرتفع: x^2 أو x^{10}', 'Exposant : x^2 ou x^{10}', 'সুপারস্ক্রিপ্ট: x^2 বা x^{10}', 'Sobrescrito: x^2 ou x^{10}', 'Superskrip: x^2 atau x^{10}'],
    'Нижний индекс: H_2O или H_{12}': ['Subscript: H_2O or H_{12}', '下標：H_2O 或 H_{12}', '下标：H_2O 或 H_{12}', 'सबस्क्रिप्ट: H_2O या H_{12}', 'Subíndice: H_2O o H_{12}', 'منخفض: H_2O أو H_{12}', 'Indice : H_2O ou H_{12}', 'সাবস্ক্রিপ্ট: H_2O বা H_{12}', 'Subscrito: H_2O ou H_{12}', 'Subskrip: H_2O atau H_{12}'],
    'Большой редактор: текст и живой лист рядом, формулы, рисунки, список конспектов': ['Full editor: text and live page side by side, formulas, drawings, notes list', '完整編輯器：文字與即時頁面並排、公式、圖形、筆記清單', '完整编辑器：文本和实时页面并排、公式、图形、笔记列表', 'पूर्ण संपादक: टेक्स्ट और लाइव पेज साथ-साथ, सूत्र, चित्र, नोट्स सूची', 'Editor completo: texto y página en vivo, fórmulas, dibujos y lista de apuntes', 'محرر كامل: النص والصفحة المباشرة جنبًا إلى جنب والصيغ والرسومات وقائمة الملاحظات', 'Éditeur complet : texte et page en direct, formules, dessins et liste de notes', 'সম্পূর্ণ এডিটর: পাশাপাশি টেক্সট ও লাইভ পৃষ্ঠা, সূত্র, ছবি, নোট তালিকা', 'Editor completo: texto e página ao vivo lado a lado, fórmulas, desenhos e lista de anotações', 'Editor lengkap: teks dan halaman langsung berdampingan, rumus, gambar, daftar catatan'],
    'Страница готова, моторы отключены. Переверните тетрадь, передвиньте перо рукой, нажмите «Ноль XY», затем «Продолжить».': ['Page finished, motors disabled. Turn the notebook over, move the pen by hand, press “Zero XY”, then “Resume”.', '頁面完成，馬達已關閉。翻轉筆記本，手動移動筆，按「XY 歸零」，然後按「繼續」。', '页面完成，电机已关闭。翻转笔记本，手动移动笔，按“XY 清零”，然后按“继续”。', 'पृष्ठ पूरा, मोटर बंद हैं। कॉपी पलटें, पेन को हाथ से ले जाएँ, “XY शून्य” दबाएँ, फिर “जारी रखें”。', 'Página terminada, motores desactivados. Dé la vuelta al cuaderno, mueva el bolígrafo a mano, pulse «Cero XY» y después «Continuar».', 'اكتملت الصفحة وتم إيقاف المحركات. اقلب الدفتر وحرك القلم يدويًا ثم اضغط «تصفير XY» وبعدها «متابعة».', 'Page terminée, moteurs désactivés. Retournez le cahier, déplacez le stylo à la main, appuyez sur « Zéro XY », puis sur « Reprendre ».', 'পৃষ্ঠা সম্পূর্ণ, মোটর বন্ধ। খাতা উল্টান, কলম হাতে সরান, “XY শূন্য” চাপুন, তারপর “চালিয়ে যান”।', 'Página concluída, motores desligados. Vire o caderno, mova a caneta manualmente, pressione «Zerar XY» e depois «Continuar».', 'Halaman selesai, motor dimatikan. Balik buku, gerakkan pena dengan tangan, tekan “Nol XY”, lalu “Lanjutkan”.'],
  };
  for (const [source, values] of Object.entries(rows)) {
    if (values.length !== 10) throw new Error('Incomplete translation row: ' + source);
  }
  const maps = {};
  const translationCodes = ['en', 'zh', 'zh-Hans', 'hi', 'es', 'ar', 'fr', 'bn', 'pt', 'id'];
  for (const code of translationCodes) {
    const i = translationCodes.indexOf(code);
    maps[code] = new Map(Object.entries(rows).map(([source, values]) => [source, values[i]]));
  }
  const clean = (s) => String(s).replace(/\s+/g, ' ').trim();
  const I = {
    languages,
    translate(text, lang = I.language || 'ru') {
      const source = String(text);
      if (lang === 'ru' || !maps[lang]) return source;
      const exact = maps[lang].get(source);
      if (exact !== undefined) return exact;
      const out = maps[lang].get(clean(source));
      if (out === undefined) return source;
      return source.replace(/^(\s*)[\s\S]*?(\s*)$/, (m, a, b) => a + out + b);
    },
    format(text, values = {}, lang = I.language || 'ru') {
      return I.translate(text, lang).replace(/\{([^{}]+)\}/g, (match, key) =>
        Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match);
    },
    direction: (lang) => lang === 'ar' ? 'rtl' : 'ltr',
    dict(lang) {
      return Object.fromEntries((maps[lang] || new Map()).entries());
    },
    language: 'ru',
    set: null,
    add(extra) {
      for (const [source, values] of Object.entries(extra)) {
        if (values.length !== translationCodes.length) throw new Error('Incomplete extra translation row: ' + source);
        translationCodes.forEach((code, i) => maps[code].set(source, values[i]));
      }
    },
  };
  GP.i18n = I;
  if (typeof document === 'undefined') return;

  const textOriginals = new WeakMap(), attrOriginals = new WeakMap();
  const skip = (el) => el && el.closest && el.closest('script,style,textarea,code,pre,svg,[contenteditable="true"],#console,#langSelect option,#languageFirstRun');
  function textNode(node) {
    const el = node.parentElement;
    if (!el || skip(el) || !node.nodeValue.trim()) return;
    let rec = textOriginals.get(node);
    if (!rec || node.nodeValue !== rec.last) {
      rec = { source: node.nodeValue, last: node.nodeValue };
      textOriginals.set(node, rec);
    }
    const out = I.translate(rec.source);
    if (out !== node.nodeValue) { node.nodeValue = out; rec.last = out; }
  }
  function attribute(el, name) {
    if (!el.hasAttribute(name)) return;
    const value = el.getAttribute(name);
    if (!value || !/[А-Яа-яЁё]/.test(value) && !attrOriginals.get(el)?.[name]) return;
    let all = attrOriginals.get(el);
    if (!all) { all = {}; attrOriginals.set(el, all); }
    let rec = all[name];
    if (!rec || value !== rec.last) { rec = { source: value, last: value }; all[name] = rec; }
    const out = I.translate(rec.source);
    if (out !== value) { el.setAttribute(name, out); rec.last = out; }
  }
  function visit(node) {
    if (node.nodeType === 3) return textNode(node);
    if (node.nodeType !== 1 || skip(node)) return;
    attribute(node, 'title'); attribute(node, 'placeholder'); attribute(node, 'aria-label');
    for (const child of node.childNodes) visit(child);
  }
  let observer = null;
  function setLanguage(lang, save = true) {
    if (!languages.some((x) => x[0] === lang)) lang = 'ru';
    I.language = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = I.direction(lang);
    if (save) try { localStorage.setItem('gpw-language', lang); } catch (e) {}
    const select = document.getElementById('langSelect');
    if (select && select.value !== lang) select.value = lang;
    if (observer) observer.disconnect();
    visit(document.body);
    if (observer) observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] });
    document.dispatchEvent(new CustomEvent('gp:language', { detail: { lang } }));
  }
  I.set = setLanguage;
  const select = document.getElementById('langSelect');
  if (select) {
    select.innerHTML = languages.map(([code, name]) => `<option value="${code}">${name}</option>`).join('');
    select.addEventListener('change', () => setLanguage(select.value));
  }
  const css = document.createElement('style');
  css.textContent = '#langSelect{width:150px;flex:none}#languageFirstRun .langs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px}#languageFirstRun .langs button{height:40px}[dir=rtl] #gcodeText,[dir=rtl] #console,[dir=rtl] .dro,[dir=rtl] #status{direction:ltr}[dir=rtl] #gcodeText{text-align:left}';
  document.head.appendChild(css);
  let initial = 'ru', firstRun = true;
  try {
    const saved = localStorage.getItem('gpw-language');
    firstRun = !languages.some(([code]) => code === saved);
    if (!firstRun) initial = saved;
  } catch (e) {}
  observer = new MutationObserver((records) => {
    observer.disconnect();
    for (const r of records) {
      if (r.type === 'characterData') textNode(r.target);
      else if (r.type === 'attributes') attribute(r.target, r.attributeName);
      else for (const node of r.addedNodes) visit(node);
    }
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] });
  });
  setLanguage(initial, false);
  if (firstRun) {
    const welcome = document.createElement('dialog');
    welcome.id = 'languageFirstRun';
    welcome.setAttribute('aria-label', 'Выберите язык / Choose language');
    welcome.innerHTML = '<h3>Выберите язык / Choose language</h3><div class="langs">' + languages.map(([code, name]) => `<button type="button" data-lang="${code}">${name}</button>`).join('') + '</div>';
    welcome.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-lang]');
      if (!button) return;
      setLanguage(button.dataset.lang);
      welcome.close();
    });
    welcome.addEventListener('cancel', (event) => event.preventDefault());
    document.body.appendChild(welcome);
    welcome.showModal();
  }
})();
