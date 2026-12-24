# GRBL‑Plotter Web

**[English](README.md) · [Русский](README.ru.md) · 繁體中文 · [简体中文](README.zh-Hans.md) · [हिन्दी](README.hi.md) · [Español](README.es.md) · [العربية](README.ar.md) · [Français](README.fr.md) · [বাংলা](README.bn.md) · [Português](README.pt.md) · [Bahasa Indonesia](README.id.md)**

[![下載 Windows 版](https://img.shields.io/badge/下載-Windows_EXE-2563EB)](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest)
[![捐款](https://img.shields.io/badge/捐款-YooMoney-8B5CF6)](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

GRBL‑Plotter Web 是 [GRBL‑Plotter](https://github.com/svenhb/GRBL-Plotter) 的網頁替代方案。它可以匯入向量圖與影像、產生 G‑code，並透過 Web Serial 直接經 USB 傳送至 GRBL 筆式繪圖機、雷射機或拖刀。

網頁版包含 `dist/grbl-plotter-web.html`，以及內含 Noto 字體與 HarfBuzz 的 `dist/assets/` 資料夾。無需安裝或網路連線，但 HTML 檔案與 `assets/` 資料夾必須放在一起。Windows 版已內建所有資源。

## 螢幕截圖

| 主視窗 | 手寫筆記編輯器 | 3D 繪圖機預覽 |
|---|---|---|
| [![主視窗](assets/screenshots/main-window.png)](assets/screenshots/main-window.png) | [![手寫筆記編輯器](assets/screenshots/note-editor.png)](assets/screenshots/note-editor.png) | [![3D 繪圖機預覽](assets/screenshots/plotter-3d.png)](assets/screenshots/plotter-3d.png) |

## 下載與啟動

### Windows

從[最新版本](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest)下載 **`GRBL-Plotter-0.1.0-portable.exe`** 並執行，無需安裝。應用程式內建 COM 連接埠清單，也可掃描 QR 碼，在同一 Wi‑Fi 網路中使用手機控制。目前的 EXE 尚未簽署；詳見[程式碼簽署政策](CODE_SIGNING.md)。

### 瀏覽器

1. 在 **Chrome 或 Edge** 中開啟 `dist/grbl-plotter-web.html`，並將 `dist/assets/` 保留在 HTML 旁邊，以供離線多語字體使用。
2. 沒有機器時可啟用 **模擬器**：虛擬 GRBL 1.1 支援緩衝區、運動規劃、探測、倍率與 `ok/error/ALARM` 回應。
3. 拖入 SVG、DXF、HPGL、Gerber、Excellon、CSV、PNG、JPG、PDF、DOCX 或現成的 G‑code。

如果從 `file://` 開啟時無法使用 Web Serial 或本機字體，請執行 `npm run dev`，再前往 `http://localhost:7100`。

## 主要功能

| 類別 | 功能 |
|---|---|
| 匯入與處理 | SVG 路徑與形狀、DXF 圓弧與樣條、HPGL、Excellon、基礎 Gerber、影像與向量 PDF；縮放、旋轉、鏡像、偏移、填充、拼貼與路徑最佳化 |
| 影像轉筆跡 | 色調排線、波浪線、半色調、輪廓追蹤與雷射柵格雕刻 |
| 產生器 | 單線文字、形狀、QR、Code 128、Code 39、校準測試、彩色函數圖，以及從照片描摹的曲線 |
| 手寫筆記 | 方格或橫線筆記本、頁邊距、公式、表格、清單、圖樣、多色筆、逐頁暫停與自訂紙張測量 |
| 自己的筆跡 | 列印範本、書寫字母並拍照；程式會提取筆劃並建立字體。每個字元最多保存八個樣本，可指定入口與出口節點，字母會從實際出口連到下一個入口 |
| 機器控制 | 具緩衝區計數的傳送器、暫停/繼續/停止、DRO、點動、鍵盤與遊戲手把、倍率、巨集、回原點、探測與高度圖補償 |
| 預覽 | 二維筆路徑、抬筆/落筆標記、實際筆跡、三維繪圖機與可翻頁的三維筆記本 |
| 介面 | 淺色與深色主題，支援英語、俄語、繁體中文、簡體中文、印地語、西班牙語、阿拉伯語、法語、孟加拉語、葡萄牙語與印尼語。筆記內建 Noto 字體與 HarfBuzz 離線文字整形，阿拉伯語介面與文字支援由右至左排版 |

## 從原始碼建置

```sh
npm run build   # 建置 HTML 並複製離線語言資源
npm test        # 154 項自動測試
cd desktop
npm ci
npm run dist    # 在 desktop/release/ 產生 portable EXE
```

開發時可執行 `desktop/start-windows.bat`：它會從目前原始碼重新建置並啟動應用程式，因此所有修改都會包含在內。

## 自動發佈

`.github/workflows/build-windows.yml` 會在推送 `v*` 標籤時執行 154 項測試、建置 Windows EXE，並將其附加到對應的 GitHub Release。也可在 Actions 頁面手動執行 **Build Windows EXE**；此時 EXE 會保存為工作流程構件。

## 安全與限制

- 首次連接真實機器前，請檢查工作區域、GRBL `$20/$21` 限位與 `$130–$132` 行程。先使用模擬器，並在抬筆且不放材料的情況下試運行。
- **停止**會傳送進給保持與軟復位；復位後機器位置可能遺失。
- 軟體範圍保護不涵蓋在主控台手動輸入的指令與巨集。
- 不支援第二控制器、切向軸、三軸以上與 Gerber 光圈巨集；複雜 SVG 排版可能與瀏覽器不同。

## 支援專案

如果 GRBL‑Plotter Web 對您有幫助，可透過 [YooMoney](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125) 支援開發。

授權：GPL‑3.0‑or‑later。內建字體保留 SIL OFL 授權，詳見 `LICENSE-fonts.txt` 與 `assets/GolosText-OFL.txt`。
