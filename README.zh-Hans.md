# GRBL‑Plotter Web

**[English](README.md) · [Русский](README.ru.md) · [繁體中文](README.zh-Hant.md) · 简体中文 · [हिन्दी](README.hi.md) · [Español](README.es.md) · [العربية](README.ar.md) · [Français](README.fr.md) · [বাংলা](README.bn.md) · [Português](README.pt.md) · [Bahasa Indonesia](README.id.md)**

[![下载 Windows 版](https://img.shields.io/badge/下载-Windows_EXE-2563EB)](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest)
[![捐赠](https://img.shields.io/badge/捐赠-YooMoney-8B5CF6)](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

GRBL‑Plotter Web 是 [GRBL‑Plotter](https://github.com/svenhb/GRBL-Plotter) 的网页替代方案。它可以导入矢量图和图像，生成 G‑代码，并通过 Web Serial 直接经 USB 发送到 GRBL 笔式绘图仪、激光机或拖刀。

网页版包含 `dist/grbl-plotter-web.html`，以及带有 Noto 字体和 HarfBuzz 的 `dist/assets/` 文件夹。无需安装或网络连接，但 HTML 文件和 `assets/` 文件夹必须放在一起。Windows 版已内置所有资源。

## 截图

| 主窗口 | 手写笔记编辑器 | 3D 绘图仪预览 |
|---|---|---|
| [![主窗口](assets/screenshots/main-window.png)](assets/screenshots/main-window.png) | [![手写笔记编辑器](assets/screenshots/note-editor.png)](assets/screenshots/note-editor.png) | [![3D 绘图仪预览](assets/screenshots/plotter-3d.png)](assets/screenshots/plotter-3d.png) |

## 下载与启动

### Windows

从[最新版本](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest)下载 **`GRBL-Plotter-0.1.0-portable.exe`** 并运行，无需安装。应用内置 COM 端口列表，并可通过二维码在同一 Wi‑Fi 网络中的手机上进行控制。当前 EXE 尚未签名；详见[代码签名政策](CODE_SIGNING.md)。

### 浏览器

1. 在 **Chrome 或 Edge** 中打开 `dist/grbl-plotter-web.html`，并将 `dist/assets/` 保留在 HTML 旁边，以使用离线多语言字体。
2. 没有机器时可启用 **模拟器**：虚拟 GRBL 1.1 支持缓冲区、运动规划、探测、倍率以及 `ok/error/ALARM` 响应。
3. 拖入 SVG、DXF、HPGL、Gerber、Excellon、CSV、PNG、JPG、PDF、DOCX 或现成的 G‑代码。

如果通过 `file://` 打开时 Web Serial 或本地字体不可用，请运行 `npm run dev`，然后访问 `http://localhost:7100`。

## 主要功能

| 类别 | 功能 |
|---|---|
| 导入与处理 | SVG 路径和形状、DXF 圆弧与样条、HPGL、Excellon、基础 Gerber、图像和矢量 PDF；缩放、旋转、镜像、偏移、填充、拼贴和路径优化 |
| 图像转笔迹 | 色调排线、波浪线、半色调、轮廓跟踪和激光栅格雕刻 |
| 生成器 | 单行文字、形状、QR、Code 128、Code 39、校准测试、彩色函数图以及从照片描摹的曲线 |
| 手写笔记 | 网格或横线笔记本、页边距、公式、表格、列表、图纸、多色笔、分页暂停和自定义纸张测量 |
| 自己的笔迹 | 打印模板、书写字母并拍照；程序会提取笔划并创建字体。每个字符最多保存八个样本，可指定入口和出口节点，字母之间按实际出口到入口连接 |
| 机器控制 | 带缓冲区计数的发送器、暂停/继续/停止、DRO、点动、键盘和手柄、倍率、宏、回零、探测和高度图补偿 |
| 预览 | 二维笔路径、抬起/落下标记、实际笔迹、三维绘图仪和可翻页的三维笔记本 |
| 界面 | 浅色和深色主题，支持英语、俄语、繁体中文、简体中文、印地语、西班牙语、阿拉伯语、法语、孟加拉语、葡萄牙语和印度尼西亚语。笔记内置 Noto 字体和 HarfBuzz 离线文本整形，阿拉伯语界面与文字支持从右到左排版 |

## 从源码构建

```sh
npm run build   # 构建 HTML 并复制离线语言资源
npm test        # 154 项自动测试
cd desktop
npm ci
npm run dist    # 在 desktop/release/ 中生成 portable EXE
```

开发时可运行 `desktop/start-windows.bat`：它会从当前源码重新构建并启动应用，因此所有修改都会包含在内。

## 自动发布

`.github/workflows/build-windows.yml` 会在推送 `v*` 标签时运行 154 项测试、构建 Windows EXE，并将其附加到对应的 GitHub Release。也可在 Actions 页面手动运行 **Build Windows EXE**；这种情况下 EXE 会保存为工作流构件。

## 安全与限制

- 首次连接真实机器前，请检查工作区域、GRBL `$20/$21` 限位和 `$130–$132` 行程。先使用模拟器，并在抬起笔且不放材料的情况下试运行。
- **停止**会发送进给保持和软复位；复位后机器位置可能丢失。
- 软件范围保护不覆盖在控制台中手动输入的命令和宏。
- 不支持第二控制器、切向轴、三轴以上和 Gerber 光圈宏；复杂 SVG 排版可能与浏览器不同。

## 支持项目

如果 GRBL‑Plotter Web 对您有帮助，可以通过 [YooMoney](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125) 支持开发。

许可证：GPL‑3.0‑or‑later。内置字体保留 SIL OFL 许可证，详见 `LICENSE-fonts.txt` 和 `assets/GolosText-OFL.txt`。
