# GRBL‑Plotter Web

**[English](README.md) · [Русский](README.ru.md) · [繁體中文](README.zh-Hant.md) · [简体中文](README.zh-Hans.md) · हिन्दी · [Español](README.es.md) · [العربية](README.ar.md) · [Français](README.fr.md) · [বাংলা](README.bn.md) · [Português](README.pt.md) · [Bahasa Indonesia](README.id.md)**

[![Windows के लिए डाउनलोड](https://img.shields.io/badge/डाउनलोड-Windows_EXE-2563EB)](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest)
[![दान करें](https://img.shields.io/badge/दान-YooMoney-8B5CF6)](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

[GRBL‑Plotter](https://github.com/svenhb/GRBL-Plotter) का वेब-आधारित विकल्प: वेक्टर ग्राफिक्स और चित्र आयात करें, G‑code बनाएं और Web Serial के माध्यम से सीधे USB से GRBL पेन प्लॉटर, लेज़र या ड्रैग नाइफ को भेजें। वेब संस्करण बिना रनटाइम निर्भरता का एक HTML फ़ाइल है; Windows संस्करण बिना इंस्टॉल किए चलता है।

## स्क्रीनशॉट

| मुख्य विंडो | हस्तलिखित नोट संपादक | 3D प्लॉटर पूर्वावलोकन |
|---|---|---|
| [![मुख्य विंडो](assets/screenshots/main-window.png)](assets/screenshots/main-window.png) | [![हस्तलिखित नोट संपादक](assets/screenshots/note-editor.png)](assets/screenshots/note-editor.png) | [![3D प्लॉटर पूर्वावलोकन](assets/screenshots/plotter-3d.png)](assets/screenshots/plotter-3d.png) |

## डाउनलोड और शुरुआत

### Windows

[नवीनतम रिलीज़](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest) से **`GRBL-Plotter-0.1.0-portable.exe`** डाउनलोड करके चलाएँ। इंस्टॉलेशन आवश्यक नहीं है। ऐप में COM पोर्ट सूची है और उसी Wi‑Fi नेटवर्क पर QR कोड से फ़ोन नियंत्रण मिलता है।

### ब्राउज़र

1. **Chrome या Edge** में `dist/grbl-plotter-web.html` खोलें।
2. मशीन न होने पर **सिम्युलेटर** चालू करें: वर्चुअल GRBL 1.1 में बफ़र, प्लानर, प्रोबिंग, ओवरराइड और `ok/error/ALARM` प्रतिक्रियाएँ हैं।
3. SVG, DXF, HPGL, Gerber, Excellon, CSV, PNG, JPG, PDF, DOCX या तैयार G‑code खींचकर छोड़ें।

यदि `file://` से Web Serial उपलब्ध न हो, तो `npm run serve` चलाएँ और `http://localhost:8080` खोलें।

## मुख्य विशेषताएँ

- **आयात और प्रोसेसिंग:** SVG पथ और आकृतियाँ, DXF आर्क और स्प्लाइन, HPGL, Excellon, मूल Gerber, चित्र और वेक्टर PDF; स्केल, रोटेट, मिरर, ऑफ़सेट, हैचिंग, टाइलिंग और पथ अनुकूलन।
- **चित्र से पेन स्ट्रोक:** टोनल हैचिंग, तरंग रेखाएँ, हाफ़टोन, कंटूर ट्रेसिंग और लेज़र रास्टर उत्कीर्णन।
- **जनरेटर:** सिंगल-लाइन टेक्स्ट, आकृतियाँ, QR, Code 128, Code 39, कैलिब्रेशन परीक्षण, रंगीन ग्राफ़ और फ़ोटो से ट्रेस किए गए प्लॉट।
- **हस्तलिखित नोट:** ग्रिड या रूल्ड नोटबुक, मार्जिन, फ़ॉर्मूले, तालिकाएँ, सूचियाँ, चित्र, अलग रंग की पेन, पृष्ठ-दर-पृष्ठ विराम और वास्तविक पृष्ठ माप।
- **अपनी लिखावट:** टेम्पलेट छापें, अक्षर लिखें और फ़ोटो लें; ऐप स्ट्रोक निकालकर फ़ॉन्ट बनाता है। प्रति अक्षर आठ नमूने तक, प्रवेश/निकास नोड और अक्षरों के वास्तविक निकास से प्रवेश तक कनेक्शन।
- **मशीन नियंत्रण:** बफ़र-गिनती वाला स्ट्रीमर, पॉज़/रेज़्यूम/स्टॉप, DRO, जॉगिंग, कीबोर्ड और गेमपैड, ओवरराइड, मैक्रो, होमिंग, प्रोबिंग और हाइट-मैप कम्पेंसेशन।
- **पूर्वावलोकन:** 2D पेन पथ, पेन अप/डाउन संकेत, वास्तविक निशान, 3D प्लॉटर और पलटने योग्य 3D नोटबुक।
- **इंटरफ़ेस:** लाइट और डार्क थीम तथा 11 भाषाएँ।

## स्रोत से बिल्ड

```sh
npm run build   # एकल-फ़ाइल वेब संस्करण बनाएँ
npm test        # 153 स्वचालित परीक्षण
cd desktop
npm ci
npm run dist    # desktop/release/ में portable EXE बनाएँ
```

विकास के दौरान `desktop/start-windows.bat` चलाएँ: यह वर्तमान स्रोत से ऐप दोबारा बनाकर खोलता है, इसलिए सभी बदलाव शामिल रहते हैं।

## स्वचालित रिलीज़

`.github/workflows/build-windows.yml` `v*` टैग पुश होने पर 153 परीक्षण चलाता है, Windows EXE बनाता है और संबंधित GitHub Release में जोड़ता है। Actions पृष्ठ से **Build Windows EXE** को मैन्युअली भी चलाया जा सकता है; तब EXE workflow artifact के रूप में मिलता है।

## सुरक्षा और सीमाएँ

- वास्तविक मशीन से पहली बार जुड़ने पर कार्यक्षेत्र, GRBL `$20/$21` लिमिट और `$130–$132` ट्रैवल जाँचें। पहले सिम्युलेटर आज़माएँ और पेन उठाकर बिना सामग्री के परीक्षण करें।
- **Stop** फ़ीड होल्ड और सॉफ़्ट रीसेट भेजता है; रीसेट के बाद मशीन की स्थिति खो सकती है।
- सॉफ़्टवेयर सीमा सुरक्षा कंसोल में हाथ से लिखे कमांड और मैक्रो पर लागू नहीं होती।
- दूसरा कंट्रोलर, टेंजेंशियल अक्ष, तीन से अधिक अक्ष और Gerber aperture macros समर्थित नहीं हैं; जटिल SVG लेआउट ब्राउज़र से अलग हो सकता है।

## परियोजना को सहयोग दें

यदि GRBL‑Plotter Web आपका समय बचाता है, तो [YooMoney](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125) के माध्यम से विकास में सहयोग करें।

लाइसेंस: GPL‑3.0‑or‑later। bundled फ़ॉन्ट SIL OFL लाइसेंस रखते हैं; `LICENSE-fonts.txt` और `assets/GolosText-OFL.txt` देखें।
