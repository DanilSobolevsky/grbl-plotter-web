# GRBL‑Plotter Web

**[English](README.md) · [Русский](README.ru.md) · [繁體中文](README.zh-Hant.md) · [简体中文](README.zh-Hans.md) · [हिन्दी](README.hi.md) · Español · [العربية](README.ar.md) · [Français](README.fr.md) · [বাংলা](README.bn.md) · [Português](README.pt.md) · [Bahasa Indonesia](README.id.md)**

[![Descargar para Windows](https://img.shields.io/badge/Descargar-Windows_EXE-2563EB)](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest)
[![Donar](https://img.shields.io/badge/Donar-YooMoney-8B5CF6)](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

GRBL‑Plotter Web es una alternativa web a [GRBL‑Plotter](https://github.com/svenhb/GRBL-Plotter). Importa gráficos vectoriales e imágenes, genera código G y lo envía por USB a un plotter de bolígrafo, láser o cuchilla de arrastre GRBL mediante Web Serial.

La versión web incluye `dist/grbl-plotter-web.html` y la carpeta `dist/assets/`, con fuentes Noto y HarfBuzz. No requiere instalación ni internet, pero el HTML y la carpeta `assets/` deben permanecer juntos. La aplicación Windows incluye todos los recursos.

## Capturas de pantalla

| Ventana principal | Editor de notas manuscritas | Vista 3D del plotter |
|---|---|---|
| [![Ventana principal](assets/screenshots/main-window.png)](assets/screenshots/main-window.png) | [![Editor de notas manuscritas](assets/screenshots/note-editor.png)](assets/screenshots/note-editor.png) | [![Vista 3D del plotter](assets/screenshots/plotter-3d.png)](assets/screenshots/plotter-3d.png) |

## Descarga e inicio

### Windows

Descarga **`GRBL-Plotter-0.1.0-portable.exe`** de la [última versión](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest) y ejecútalo sin instalación. Incluye una lista de puertos COM y control desde el teléfono mediante un código QR dentro de la misma red Wi‑Fi. El EXE actual no está firmado; consulta la [política de firma de código](CODE_SIGNING.md).

### Navegador

1. Abre `dist/grbl-plotter-web.html` en **Chrome o Edge** y mantén `dist/assets/` junto al HTML para usar las fuentes multilingües sin conexión.
2. Si no tienes una máquina, activa el **simulador**: GRBL 1.1 virtual con búfer, planificador, palpado, overrides y respuestas `ok/error/ALARM`.
3. Arrastra archivos SVG, DXF, HPGL, Gerber, Excellon, CSV, PNG, JPG, PDF, DOCX o código G ya preparado.

Si Web Serial o las fuentes locales no están disponibles desde `file://`, ejecuta `npm run dev` y abre `http://localhost:7100`.

## Funciones principales

| Área | Funciones |
|---|---|
| Importación y procesado | Rutas y formas SVG, arcos y splines DXF, HPGL, Excellon, Gerber básico, imágenes y PDF vectorial; escala, rotación, espejo, offset, achurado, mosaico y optimización de recorridos |
| Imagen a trazos | Achurado tonal, líneas onduladas, semitonos, seguimiento de contornos y grabado láser de trama |
| Generadores | Texto de una línea, formas, QR, Code 128, Code 39, pruebas de calibración, gráficas en color y curvas calcadas desde fotos |
| Notas manuscritas | Cuaderno cuadriculado o rayado, márgenes, fórmulas, tablas, listas, dibujos, bolígrafos de varios colores, pausas por página y medición de hojas reales |
| Tu propia letra | Imprime una plantilla, escribe los caracteres y haz una foto; la aplicación extrae los trazos y crea una fuente. Guarda hasta ocho muestras por carácter, permite elegir nodos de entrada y salida y une cada letra desde la salida real hasta la entrada siguiente |
| Control de la máquina | Transmisión con recuento del búfer, pausa/reanudación/parada, DRO, jog, teclado y mando, overrides, macros, homing, palpado y compensación mediante mapa de alturas |
| Vista previa | Trayectorias 2D, marcas de subida/bajada del bolígrafo, trazo real, plotter 3D y cuaderno 3D con páginas que se pueden pasar |
| Interfaz | Tema claro y oscuro, disponible en 11 idiomas. Las notas incluyen fuentes Noto y conformación de texto HarfBuzz sin conexión; la interfaz y el texto en árabe admiten escritura de derecha a izquierda |

## Compilar desde el código fuente

```sh
npm run build   # Compila el HTML y copia los recursos de idiomas sin conexión
npm test        # 154 pruebas automáticas
cd desktop
npm ci
npm run dist    # Crea el EXE portable en desktop/release/
```

Durante el desarrollo, ejecuta `desktop/start-windows.bat`: vuelve a compilar el código actual y abre la aplicación con todos los cambios.

## Publicación automática

`.github/workflows/build-windows.yml` ejecuta las 154 pruebas al enviar una etiqueta `v*`, compila el EXE de Windows y lo adjunta a la GitHub Release correspondiente. También puedes ejecutar **Build Windows EXE** manualmente desde Actions; en ese caso el EXE se guarda como artefacto del flujo de trabajo.

## Seguridad y limitaciones

- Antes de conectar una máquina real, comprueba el área de trabajo, los límites GRBL `$20/$21` y los recorridos `$130–$132`. Prueba primero el simulador y haz el primer ensayo con el bolígrafo levantado y sin material.
- **Stop** envía feed hold y soft reset; la posición de la máquina puede perderse tras el reinicio.
- La protección de límites por software no cubre comandos escritos manualmente en la consola ni macros.
- No admite un segundo controlador, eje tangencial, más de tres ejes ni macros de apertura Gerber; la composición SVG compleja puede diferir del navegador.

## Apoya el proyecto

Si GRBL‑Plotter Web te resulta útil, puedes apoyar su desarrollo mediante [YooMoney](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125).

Licencia: GPL‑3.0‑or‑later. Las fuentes incluidas conservan sus licencias SIL OFL; consulta `LICENSE-fonts.txt` y `assets/GolosText-OFL.txt`.
