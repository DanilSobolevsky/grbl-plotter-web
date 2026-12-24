# GRBL‑Plotter Web

**[English](README.md) · [Русский](README.ru.md) · [繁體中文](README.zh-Hant.md) · [简体中文](README.zh-Hans.md) · [हिन्दी](README.hi.md) · [Español](README.es.md) · [العربية](README.ar.md) · [Français](README.fr.md) · [বাংলা](README.bn.md) · Português · [Bahasa Indonesia](README.id.md)**

[![Baixar para Windows](https://img.shields.io/badge/Baixar-Windows_EXE-2563EB)](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest)
[![Doar](https://img.shields.io/badge/Doar-YooMoney-8B5CF6)](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

GRBL‑Plotter Web é uma alternativa web ao [GRBL‑Plotter](https://github.com/svenhb/GRBL-Plotter). Importa gráficos vetoriais e imagens, gera G‑code e o envia por USB diretamente a um plotter de caneta, laser ou drag knife GRBL usando Web Serial.

A versão web inclui `dist/grbl-plotter-web.html` e a pasta `dist/assets/`, com fontes Noto e HarfBuzz. Não exige instalação nem internet, mas o HTML e a pasta `assets/` devem permanecer juntos. O aplicativo Windows inclui todos os recursos.

## Capturas de tela

| Janela principal | Editor de notas manuscritas | Visualização 3D do plotter |
|---|---|---|
| [![Janela principal](assets/screenshots/main-window.png)](assets/screenshots/main-window.png) | [![Editor de notas manuscritas](assets/screenshots/note-editor.png)](assets/screenshots/note-editor.png) | [![Visualização 3D do plotter](assets/screenshots/plotter-3d.png)](assets/screenshots/plotter-3d.png) |

## Download e início

### Windows

Baixe **`GRBL-Plotter-0.1.0-portable.exe`** na [versão mais recente](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest) e execute sem instalar. O aplicativo inclui lista de portas COM e controle pelo telefone através de QR code na mesma rede Wi‑Fi. O EXE atual não é assinado; consulte a [política de assinatura de código](CODE_SIGNING.md).

### Navegador

1. Abra `dist/grbl-plotter-web.html` no **Chrome ou Edge** e mantenha `dist/assets/` ao lado do HTML para usar as fontes multilíngues offline.
2. Sem uma máquina, ative o **simulador**: GRBL 1.1 virtual com buffer, planejador, probing, overrides e respostas `ok/error/ALARM`.
3. Arraste arquivos SVG, DXF, HPGL, Gerber, Excellon, CSV, PNG, JPG, PDF, DOCX ou G‑code pronto.

Se Web Serial ou as fontes locais não estiverem disponíveis em `file://`, execute `npm run dev` e abra `http://localhost:7100`.

## Recursos principais

| Área | Recursos |
|---|---|
| Importação e processamento | Caminhos e formas SVG, arcos e splines DXF, HPGL, Excellon, Gerber básico, imagens e PDF vetorial; escala, rotação, espelhamento, offset, hachura, tiling e otimização de trajetos |
| Imagem em traços de caneta | Hachura tonal, linhas onduladas, meios-tons, rastreamento de contornos e gravação raster a laser |
| Geradores | Texto de linha única, formas, QR, Code 128, Code 39, testes de calibração, gráficos coloridos e curvas traçadas de fotos |
| Notas manuscritas | Caderno quadriculado ou pautado, margens, fórmulas, tabelas, listas, desenhos, canetas coloridas, pausas por página e medição de folhas reais |
| Sua própria caligrafia | Imprima o modelo, escreva os caracteres e fotografe; o aplicativo extrai os traços e cria uma fonte. Até oito amostras por caractere, nós de entrada e saída personalizáveis e ligação da saída real de uma letra à entrada da seguinte |
| Controle da máquina | Streaming com contagem do buffer, pausa/retomada/parada, DRO, jog, teclado e gamepad, overrides, macros, homing, probing e compensação por mapa de altura |
| Visualização | Trajetos 2D, marcas de caneta levantada/abaixada, traço real, plotter 3D e caderno 3D com páginas viráveis |
| Interface | Tema claro e escuro, disponível em 11 idiomas. As notas incluem fontes Noto e modelagem de texto HarfBuzz offline; a interface e o texto em árabe oferecem suporte à escrita da direita para a esquerda |

## Compilar a partir do código-fonte

```sh
npm run build   # Compila o HTML e copia os recursos de idiomas offline
npm test        # 154 testes automatizados
cd desktop
npm ci
npm run dist    # Cria o EXE portátil em desktop/release/
```

Durante o desenvolvimento, execute `desktop/start-windows.bat`: ele recompila o código atual e abre o aplicativo com todas as alterações.

## Publicação automática

Ao enviar uma tag `v*`, `.github/workflows/build-windows.yml` executa os 154 testes, compila o EXE do Windows e o anexa à GitHub Release correspondente. Também é possível executar **Build Windows EXE** manualmente em Actions; nesse caso, o EXE fica salvo como artefato do workflow.

## Segurança e limitações

- Antes de conectar uma máquina real, verifique a área de trabalho, os limites GRBL `$20/$21` e os cursos `$130–$132`. Teste primeiro no simulador e faça o primeiro ensaio com a caneta levantada e sem material.
- **Stop** envia feed hold e soft reset; a posição da máquina pode ser perdida após o reset.
- A proteção de limites por software não cobre comandos digitados manualmente no console nem macros.
- Não há suporte a segundo controlador, eixo tangencial, mais de três eixos ou macros de abertura Gerber; layouts SVG complexos podem diferir do navegador.

## Apoie o projeto

Se o GRBL‑Plotter Web for útil para você, apoie o desenvolvimento pelo [YooMoney](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125).

Licença: GPL‑3.0‑or‑later. As fontes incluídas mantêm suas licenças SIL OFL; consulte `LICENSE-fonts.txt` e `assets/GolosText-OFL.txt`.
