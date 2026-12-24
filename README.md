# GRBL‑Plotter Web

**English · [Русский](README.ru.md) · [繁體中文](README.zh-Hant.md) · [简体中文](README.zh-Hans.md) · [हिन्दी](README.hi.md) · [Español](README.es.md) · [العربية](README.ar.md) · [Français](README.fr.md) · [বাংলা](README.bn.md) · [Português](README.pt.md) · [Bahasa Indonesia](README.id.md)**

[![Download for Windows](https://img.shields.io/badge/Download-Windows_EXE-2563EB)](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest)
[![Donate](https://img.shields.io/badge/Donate-YooMoney-8B5CF6)](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

GRBL‑Plotter Web is a browser-based alternative to [GRBL‑Plotter](https://github.com/svenhb/GRBL-Plotter). It imports vector graphics and images, generates G-code, and sends it over USB to a GRBL pen plotter, laser, or drag knife through Web Serial.

The web build consists of `dist/grbl-plotter-web.html` and a local `dist/assets/` folder containing Noto language fonts and HarfBuzz. It needs neither installation nor an internet connection, but the HTML file and `assets/` folder must stay together. The Windows app includes all resources.

## Screenshots

| Main window | Handwritten note editor | 3D plotter preview |
|---|---|---|
| [![Main GRBL Plotter Web window](assets/screenshots/main-window.png)](assets/screenshots/main-window.png) | [![Handwritten note editor](assets/screenshots/note-editor.png)](assets/screenshots/note-editor.png) | [![3D plotter preview](assets/screenshots/plotter-3d.png)](assets/screenshots/plotter-3d.png) |

## Your own handwriting

You can fill notebook pages in your own handwriting. Open **Notes → My handwriting from a sheet**, or click **My handwriting** in the note editor.

1. Print the template. By default, three A4 sheets cover Russian and English letters, digits, and punctuation. You can select any of the 11 interface languages and add custom characters. If the selected characters do not fit, the app adds more pages. Each character has its own cell, with black registration circles at the corners. If you do not have a printer, choose **Draw with plotter** to add the template to the job. You can start with one sheet; missing characters use an available fallback font.
2. Fill in the cells. Write each character as you normally would, using the dotted baseline.
3. Photograph or scan the whole sheet from above, then drag the image into the window. On a phone, use the mobile page to send the photo to the computer. The app finds the four circles, straightens the sheet, and extracts the cells. If it misses a circle, drag its orange marker into place. Black square markers at the top encode the sheet number, including binary numbering on additional pages.
4. Check the recognized characters. Each cell shows its character and a green entry point over the photo. Click a cell to open the handwriting editor, where you can move strokes, remove template fragments, and choose any stroke node as the entry or exit point. The live preview shows the letter between its neighbours. Save the font, then select it from **My fonts**. When there is no space between letters, the app connects the actual exit point of one letter to the actual entry point of the next.

Click **Edit** next to a saved font to adjust any of its characters. To add more samples, photograph the same template again and choose **Add to “My handwriting”**. The app stores up to eight samples per character and alternates them while writing. Fonts stay on the device; export and import let you move them to another computer.

To build pen paths, the app separates ink from the background, corrects uneven illumination, thins the ink to a centre line with Zhang–Suen, and splits the result into strokes. This is the same algorithm used by the built-in handwriting fonts (`src/strokes.js`).

## Phone control

In the Windows app, click **Phone** to show a QR code. Scan it with a phone on the same Wi-Fi network. The page opens in the phone browser, so there is no app to install. Windows may ask for permission to use private networks.

- **Notes:** browse subjects, search, create notes, and edit rich text. Changes synchronize with the computer automatically. Drop a `.docx` file into the desktop app to import headings, lists, tables, bold, underline, strikethrough, formulas, and page breaks. Legacy `.doc` files are not supported.
- **Handwriting:** photograph a template and send it directly to **My handwriting**.
- **Plotter:** check status, progress, elapsed time, and remaining time; use **Pause**, **Resume**, or **Stop**. Pen-change prompts also appear on the phone. A new job can only be started from the computer.

The URL contains a random access key. The local server runs only while phone access is enabled and is available only on the local network.

## Pen height from a photo

Most plotters have no contact sensor. GRBL‑Plotter Web can instead estimate paper height from a calibration card.

Open **G-code → Pen height → From photo → Draw card**. The 70 × 44 mm card contains registration circles and 16 test dashes drawn at progressively lower pen heights. Photograph the card, send the photo from a phone, or drop the image into the app. The app straightens the image, finds the first continuous dash, and suggests lowering the pen one more step for consistent spring pressure. You can also click the first good dash manually.

Before drawing the card, raise the pen and click **This is up**. Test the Z direction with **Lower by 1 mm**. On the 金干 Neo‑2.0, the pen normally lowers as Z increases, so select **Z+**. If the card has no visible circles, the pen did not reach the paper; increase **Search up to**.

## Pricing and CRM

**CRM** opens a movable, resizable calculator and order manager. It covers ink, pens, labour, coefficients, and notebook delivery. It can also calculate prices from page counts, show totals, export CSV, and manage custom text, number, date, list, and checkbox fields. Data is stored locally in the browser.

**Cost** estimates the price of a notebook sheet from the actual geometry: pen-path metres, travel moves, pen lifts, and writing time. Enter notebook, refill, plotter, electricity, and labour costs to calculate paper, ink, electricity, machine wear, time, revenue, and profit per sheet or for the whole note. The app remembers these settings.

## Appearance and languages

The default theme uses light paper-and-ink colours; a dark theme is also available. The interface uses the bundled SIL OFL Golos Text font and works offline.

For plotted notes, the built-in Noto fonts cover all 11 interface languages. HarfBuzz handles complex-script shaping and Arabic right-to-left text. These local resources are loaded on demand from `dist/assets/`. Icons are single-line vector drawings. The phone page follows the phone's light or dark theme.

Change the interface language next to Help and Theme. Available languages are English, Russian, Traditional Chinese, Simplified Chinese, Hindi, Spanish, Arabic, French, Bengali, Portuguese, and Indonesian. Arabic also switches the interface to a right-to-left layout. The app remembers the selected language and asks for it on first launch.

## Download and quick start

### Windows

Download **`GRBL-Plotter-0.1.0-portable.exe`** from the [latest release](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest). It runs without installation. The current EXE is unsigned; the [code signing policy](CODE_SIGNING.md) describes the SignPath Foundation application status and privacy commitments.

### Browser

1. Open `dist/grbl-plotter-web.html` in **Chrome or Edge**, keeping `dist/assets/` beside it for offline multilingual fonts. Web Serial requires a Chromium-based browser.
2. If no machine is connected, enable **Simulator**. It provides a virtual GRBL 1.1 controller with a 128-byte buffer, planner, `ok/error/ALARM` responses, probing, and overrides.
3. Drag in SVG, DXF, HPGL, Gerber, Excellon, CSV, PNG, JPG, or ready-made G-code.

If Web Serial or local font loading is unavailable from `file://`, run `npm run dev` and open `http://localhost:7100`. This command rebuilds the app and starts the local server.

## Features

| Area | Capabilities |
|---|---|
| Import | SVG paths, shapes, transforms, `use`, CSS, units and viewBox; DXF LINE, LWPOLYLINE/POLYLINE with arcs, CIRCLE, ARC, ELLIPSE, SPLINE, INSERT, colours and layers; HPGL, Excellon, basic Gerber, CSV, G-code, images, vector PDF, and DOCX notes |
| Images | Tonal hatching, wavy lines, halftones, contour tracing with marching squares, and laser raster engraving with tone-dependent power |
| Generators | Single-line handwriting with Cyrillic and Latin support, Noto outline fonts for all 11 interface languages, shapes, QR v1–10 L/M/Q/H, Code 128, Code 39, calibration tests, coloured plots, and plots traced from photos |
| Micro-Cap | Reads `.cir` and `.bak_CIR` schematics and analysis jobs; simulates transient circuits with resistors, capacitors, batteries, pulse sources, diodes, NPN transistors, and delayed TTL inverters; draws coloured `[WaveForm]` plots |
| Processing | Scale, rotate, mirror, offset, simplify, even-odd and cross hatching, tiling, polar transforms, path joining, and travel optimization |
| G-code | Z-axis, servo, laser or custom pen commands; passes and depth, line-width-to-depth mapping, colour-change pauses, drag-knife loops, circles to drill points, M98/M99 subroutines, headers and footers |
| Motion | Nearest-neighbour path ordering with closed-path reversal and open-path endpoint selection; short travels use a low, fast lift while longer travels gradually use the full pen-up height |
| Controller | Character-counted streaming using 120 bytes of the 127-byte RX buffer, pause/resume/stop, DRO, jogging, keyboard and gamepad input, feed/rapid/spindle overrides, `$$` settings, macros, console, zeroing, homing, unlock, and framing |
| Height map | G38.2 probing grid, bilinear Z compensation, save and load |
| Camera | Webcam overlay on the preview |
| Notebook | Measured left and right pages, grid or ruled lines, margins, page turns, multi-page G-code, page-by-page pauses, and motor release for manual repositioning |

## Development

```sh
npm run build   # Build the HTML and copy offline language assets into dist/
npm run dev     # Build and serve at http://localhost:7100
npm test        # 154 tests: geometry, import, G-code, notes, fonts, streamer and simulator
```

Source map: `geom.js` geometry · `gcode.js` generation/parsing/subroutines · `import-svg.js`, `import-cad.js`, `image.js` import · `font.js`, `qr.js`, `barcode.js`, `gen.js` generators · `grbl.js` transport/streaming · `sim.js` virtual GRBL · `heightmap.js` · `preview.js` canvas · `app.js`, `machine-ui.js` interface.

## Limitations

- The app has been tested with the simulator. Web Serial and streaming still need careful testing on real hardware. Make the first run without stock and with the pen raised.
- There is no support for a second controller, a tangential axis, more than three axes, or Gerber aperture macros.
- SVG fills are converted to even-odd hatching. `clipPath` and `mask` clipping is not implemented. SVG text is converted to single-line strokes, but complex font layout may differ from a browser.
- Micro-Cap charges and capacitances such as `qbe` and `cbc` are not plotted. Numeric node labels use heuristics; named nodes are more reliable.

## Safety

Before sending a job, check the drawing bounds, GRBL `$20/$21` limits, and `$130–$132` travel settings. The app warns when geometry exceeds the selected field. **Stop** sends feed hold and soft reset; the machine position may be lost after a reset.

## Work area and limits

Open **G-code → Sheet / Work area** to set the field size, lower-left origin, and edge margin.

- Geometry outside the field minus the margin is clipped to the red dashed boundary.
- Sending is blocked when loaded or manually entered G-code contains a move outside the physical field.
- Jogging, preview clicks, and framing are constrained to the field. Continuous jogging stops at the edge.
- Dimensions can be read from GRBL `$130/$131`. Limits use work coordinates, where X0 Y0 is the zero you set.
- Console commands and macros are not covered by this software guard. Use GRBL hard and soft limits as the physical protection.

## Pen position and rulers

The default field is 210 × 300 mm: X is the short axis and Y is the long axis. Centimetre rulers run along both edges. The preview shows the pen as an orange crosshair with ruler markers, X/Y coordinates in millimetres, and a pen-up/pen-down indicator. If the controller does not report status, the estimated position is marked with `≈`.

### Hatching previews

The hatching settings include a live sample of the selected layer and illustrated examples of spacing, angle, cross-hatching, and outlines. Image-to-stroke methods also have visual previews.

### Pen height

The pen settings show the paper, lift height, pressure, and pen path: lower, draw, lift, and travel. Three steps are available: **This is up**, **This is down**, and **Draw test wave**, followed by **Stronger / Weaker** adjustments.

Short-move options reduce the lift between nearby strokes or join them without lifting. A fill can also be drawn as a continuous zigzag. If a spring raises the pen when the motors are switched off, enable **Keep motors enabled** to write `$1=255`.

### Matching the screen position to the real pen

The app detects a controller reboot after a USB connection and asks **Where is the pen now?** You can restore the last position, place the pen at corner (0,0), click its real position on the preview, drag the crosshair without moving the machine, enter coordinates using the physical rulers, or home the controller with `$H`.

Fine positioning steps are 0.5 mm, 5 mm with Shift, and 0.1 mm with Alt. If the controller did not reboot, the position is restored automatically.

### Releasing the motors

**Disable motors** raises the pen and sends `$SLP`, allowing you to move the carriage by hand. **Enable motors** performs a soft reset and sends `$X` if needed. If `$SLP` is unsupported, the app uses `$1=0` and restores `$1` before the next movement.

Page-change pauses can release the motors so you can turn the notebook page, reposition the pen manually, and then resume the same job.

### End of the drawing

By default, the pen rises and remains where the drawing ended. Returning to the origin is optional. **Pen wizard** helps test Z-axis, servo, or custom commands and save the working configuration.

### Axis direction

Use **Control → Axis directions** to change GRBL `$3`, or enable per-axis software inversion. Software inversion changes outgoing motion, arc direction, and reported positions. Use either `$3` or software inversion, not both. After changing direction, move to the lower-left corner and set XY zero.

### Field selection

Draw the field on the preview, define its lower-left and upper-right corners with the real pen, use the whole 210 × 300 mm table, or take the current note page. **Trace bounds** moves the raised pen around the field; **Draw bounds** adds a frame layer.

A field selected this way provides the same job and jogging limits. If the origin is outside the field, the optional return move ends at the nearest point inside it.

### 3D plotter

The 3D view includes the base, paper, centimetre ruler, rails, gantry, carriage, and pen. It shows the planned path, completed portion, and actual blue pen trace. Drag to rotate, right-drag or Shift-drag to pan, scroll to zoom, and double-click to reset.

The model uses 20 × 20 aluminium profiles, end plates, rollers, NEMA17 motors, belts, an acrylic carriage, and a pen holder. Compact feet are attached to the body, and polygon materials are visible from both sides. Mechanical proportions are illustrative; the pen position follows the job.

## Notes and custom fonts

The **Notes** tab turns text into plotter-ready notebook pages.

### Note editor

The full-screen editor shows source text on the left and a live handwritten page on the right.

- Click a letter on the page to move the source caret to that character. The caret and selection are visible on the page, which follows the caret. Use Ctrl+wheel or −/+ to zoom.
- Headings, lists, formulas, drawings, and subscripts are highlighted. Unclosed `**`, `$`, and missing drawings are underlined in red.
- The toolbar provides H1–H3, bold, underline, strikethrough, framed text, lists, quotes, indices, tables, rules, page breaks, undo/redo, and find/replace.
- Choose grid, ruled, or blank paper and the line spacing. Measured pages use their real line spacing; free pages display the selected guide lines.
- Formulas support `$1/2$`, `$(a+b)/(c-d)$`, `$\frac{a}{b}$`, roots, powers, indices, systems, sums, integrals, limits, vectors, Greek letters, and common mathematical symbols. Tall formulas occupy the required number of notebook rows.
- The drawing editor includes pencil, line, arrow, rectangle, ellipse, polyline, coordinate axes, handwritten labels, move, erase, grid snapping, and undo/redo. SVG and PNG/JPG files can be imported. Double-click a drawing on the page to edit it.
- Each drawing stroke can have its own pen colour. Multi-colour pages are grouped by colour, with a pause and a pen-change prompt between colours.
- Notes are stored locally, grouped by subject, searchable, copyable, exportable, and importable. Saving is automatic; Ctrl+S saves immediately.
- Validation reports missing glyphs, formula errors, missing drawings, unclosed markup, long words, page counts, and whether the note fits 12/18/24/48/96-sheet notebooks. Browser spellcheck supports Russian and English.

### Handwriting

**Naturalness** varies letter size, rotation, position, and line baseline using a repeatable seed. Built-in single-line fonts include school cursive, fast handwriting, slanted handwriting, calligraphy, and hand-printed letters with Cyrillic and Latin coverage.

Connected fonts join letters within a word from the actual exit point to the next actual entry point. A space breaks the connection. Cyrillic and Latin connections can be enabled independently, and custom entry and exit nodes are supported. Calligraphy lowercase letters use one continuous stroke; uppercase letters and digits use Great Vibes. The fonts are derived from SIL OFL fonts including Marck Script, Caveat, Bad Script, Great Vibes, and Neucha. See `LICENSE-fonts.txt`.

Load TTF, OTF (including CFF and variable fonts), WOFF, SVG fonts, or Hershey `.jhf` fonts with **Load font** or drag-and-drop. Fonts are persisted in IndexedDB. WOFF2 is not supported; convert it to TTF first. Outline fonts can be rendered as a centre line, an outline, or an outline with hatching.

### Markup

Use `$formula$`, `![caption](drawing)`, `# H1`, `## H2`, `- item`, `1. item`, `> quote`, Markdown-style tables, `---` rules, `---page---`, `**bold**`, `__underline__`, `~~strikethrough~~`, `==framed==`, `x^2`, `H_2O`, and `{{date}}`.

An inline `<svg>…</svg>` block becomes a pen drawing. Labels use the selected handwriting font and default to the same height as the note text. Marker arrows are drawn, and `<svg rotate="90">`, `180`, or `270` rotates the image around its centre. Labelled shapes grow to fit their text, table cells remain aligned, lines are clipped around labelled shapes, and undersized arrows are extended to their target outlines.

### Notebook pages and printing

**Measure page** records the lower-left, lower-right, and upper-left corners of the real page, plus optional grid intersections and the red margin line. Left and right pages are stored separately in machine coordinates.

**Pages – 3D notebook** shows all note pages in an open notebook. PageUp/PageDown or the arrow controls turn pages with animation. **Write** animates the real pen order and automatically turns the page at the end. Speed ranges from ×1 to ×100.

Flat and 3D previews show one page or spread at a time, while G-code contains all pages. Pen-up travel can be hidden. The pen-up/down overlay distinguishes writing, full-height travel, low hops, pen-down points, and pen-up points; 3D travel arcs show their actual height.

Optional syllable hyphenation splits words instead of moving the whole word to the next line. Line spacing can be reduced to 0.5 mm or aligned to every one, two, or more measured notebook lines. Text on a measured page starts outside the red margin.

New notes inherit the previous page, font, size, margins, and ruling settings. Text can also be adjusted directly on the preview by dragging margin, size, line-spacing, and page-position handles.

Choose a custom sheet, left page, right page, or spread. Right-page outer margins are mirrored. If both sides use the same machine position, G-code pauses for shifting or turning the notebook. After reconnection, restore the previous pen position before continuing.

Notes are written top to bottom in serpentine order to avoid unnecessary travel. Jobs can contain one page or all pages, with `M0` between pages, optional pauses every N lines, and a selectable starting line after an interruption. Source text can be opened and saved as `.txt` or `.md`.

## Windows desktop app

The `desktop/` folder contains the same application in an Electron window with an integrated COM-port list. `desktop/start-windows.bat` rebuilds the current sources and launches the app, so source changes are included automatically. `desktop/build-windows.bat` creates a portable `.exe`; an NSIS installer can be built with `npm run dist-installer` from `desktop/`.

## Automatic Windows builds

The **Build Windows EXE** workflow in `.github/workflows/build-windows.yml` runs the test suite, builds the portable application, and attaches the EXE to the matching GitHub Release when a `v*` tag is pushed. You can also run it manually from the **Actions** tab. Manual runs provide the EXE as a workflow artifact without modifying any release.

## Support the project

If GRBL‑Plotter Web is useful to you, you can support development through [YooMoney](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125).

License: GPL‑3.0‑or‑later. Bundled handwriting and interface fonts retain their SIL OFL licenses; see `LICENSE-fonts.txt` and `assets/GolosText-OFL.txt`.
