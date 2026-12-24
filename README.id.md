# GRBL‑Plotter Web

**[English](README.md) · [Русский](README.ru.md) · [繁體中文](README.zh-Hant.md) · [简体中文](README.zh-Hans.md) · [हिन्दी](README.hi.md) · [Español](README.es.md) · [العربية](README.ar.md) · [Français](README.fr.md) · [বাংলা](README.bn.md) · [Português](README.pt.md) · Bahasa Indonesia**

[![Unduh untuk Windows](https://img.shields.io/badge/Unduh-Windows_EXE-2563EB)](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest)
[![Donasi](https://img.shields.io/badge/Donasi-YooMoney-8B5CF6)](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

GRBL‑Plotter Web adalah alternatif berbasis web untuk [GRBL‑Plotter](https://github.com/svenhb/GRBL-Plotter). Aplikasi ini mengimpor grafik vektor dan gambar, membuat G‑code, lalu mengirimkannya langsung melalui USB ke plotter pena, laser, atau drag knife GRBL menggunakan Web Serial.

Versi web mencakup `dist/grbl-plotter-web.html` dan folder `dist/assets/` yang berisi font Noto serta HarfBuzz. Tidak diperlukan instalasi atau internet, tetapi file HTML dan folder `assets/` harus disimpan bersama. Aplikasi Windows sudah mencakup semua sumber daya.

## Tangkapan layar

| Jendela utama | Editor catatan tulisan tangan | Pratinjau plotter 3D |
|---|---|---|
| [![Jendela utama](assets/screenshots/main-window.png)](assets/screenshots/main-window.png) | [![Editor catatan tulisan tangan](assets/screenshots/note-editor.png)](assets/screenshots/note-editor.png) | [![Pratinjau plotter 3D](assets/screenshots/plotter-3d.png)](assets/screenshots/plotter-3d.png) |

## Unduh dan mulai

### Windows

Unduh **`GRBL-Plotter-0.1.0-portable.exe`** dari [rilis terbaru](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest) dan jalankan tanpa instalasi. Aplikasi menyediakan daftar port COM serta kontrol melalui ponsel dengan kode QR dalam jaringan Wi‑Fi yang sama. EXE saat ini tidak ditandatangani; lihat [kebijakan penandatanganan kode](CODE_SIGNING.md).

### Browser

1. Buka `dist/grbl-plotter-web.html` di **Chrome atau Edge** dan simpan `dist/assets/` di samping HTML untuk font multibahasa offline.
2. Jika tidak ada mesin, aktifkan **simulator**: GRBL 1.1 virtual dengan buffer, planner, probing, override, dan respons `ok/error/ALARM`.
3. Seret file SVG, DXF, HPGL, Gerber, Excellon, CSV, PNG, JPG, PDF, DOCX, atau G‑code siap pakai.

Jika Web Serial atau font lokal tidak tersedia melalui `file://`, jalankan `npm run dev`, lalu buka `http://localhost:7100`.

## Fitur utama

| Area | Fitur |
|---|---|
| Impor dan pemrosesan | Path dan bentuk SVG, arc dan spline DXF, HPGL, Excellon, Gerber dasar, gambar, dan PDF vektor; skala, rotasi, cermin, offset, hatching, tiling, dan optimasi jalur |
| Gambar menjadi goresan pena | Hatching tonal, garis bergelombang, halftone, penelusuran kontur, dan ukiran raster laser |
| Generator | Teks satu garis, bentuk, QR, Code 128, Code 39, pengujian kalibrasi, grafik berwarna, dan kurva yang ditelusuri dari foto |
| Catatan tulisan tangan | Buku berpetak atau bergaris, margin, rumus, tabel, daftar, gambar, pena aneka warna, jeda per halaman, dan pengukuran kertas asli |
| Tulisan tangan sendiri | Cetak templat, tulis karakter, lalu foto; aplikasi mengekstrak goresan dan membuat font. Hingga delapan sampel per karakter, node masuk dan keluar yang dapat dipilih, serta sambungan dari titik keluar aktual ke titik masuk huruf berikutnya |
| Kontrol mesin | Streaming dengan penghitungan buffer, jeda/lanjut/berhenti, DRO, jog, keyboard dan gamepad, override, makro, homing, probing, dan kompensasi peta ketinggian |
| Pratinjau | Jalur pena 2D, tanda pena naik/turun, jejak aktual, plotter 3D, dan buku 3D dengan halaman yang dapat dibalik |
| Antarmuka | Tema terang dan gelap, tersedia dalam 11 bahasa. Catatan menyediakan font Noto dan pembentukan teks HarfBuzz offline; antarmuka serta teks Arab mendukung arah kanan-ke-kiri |

## Build dari kode sumber

```sh
npm run build   # Build HTML dan salin sumber daya bahasa offline
npm test        # 154 pengujian otomatis
cd desktop
npm ci
npm run dist    # Membuat EXE portabel di desktop/release/
```

Saat pengembangan, jalankan `desktop/start-windows.bat`: skrip membangun ulang kode saat ini dan membuka aplikasi dengan semua perubahan.

## Rilis otomatis

Saat tag `v*` dikirim, `.github/workflows/build-windows.yml` menjalankan 154 pengujian, membangun EXE Windows, dan melampirkannya ke GitHub Release terkait. **Build Windows EXE** juga dapat dijalankan manual dari halaman Actions; dalam hal ini EXE disimpan sebagai artefak workflow.

## Keamanan dan batasan

- Sebelum menghubungkan mesin nyata, periksa area kerja, batas GRBL `$20/$21`, dan jarak sumbu `$130–$132`. Coba simulator dahulu, lalu uji dengan pena terangkat dan tanpa bahan.
- **Stop** mengirim feed hold dan soft reset; posisi mesin dapat hilang setelah reset.
- Perlindungan batas perangkat lunak tidak mencakup perintah yang diketik manual di konsol maupun makro.
- Pengontrol kedua, sumbu tangensial, lebih dari tiga sumbu, dan Gerber aperture macros tidak didukung; tata letak SVG kompleks dapat berbeda dari browser.

## Dukung proyek

Jika GRBL‑Plotter Web berguna bagi Anda, dukung pengembangannya melalui [YooMoney](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125).

Lisensi: GPL‑3.0‑or‑later. Font yang disertakan tetap memakai lisensi SIL OFL; lihat `LICENSE-fonts.txt` dan `assets/GolosText-OFL.txt`.
