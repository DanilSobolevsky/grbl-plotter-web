# GRBL‑Plotter Web

**[English](README.md) · [Русский](README.ru.md) · [繁體中文](README.zh-Hant.md) · [简体中文](README.zh-Hans.md) · [हिन्दी](README.hi.md) · [Español](README.es.md) · [العربية](README.ar.md) · Français · [বাংলা](README.bn.md) · [Português](README.pt.md) · [Bahasa Indonesia](README.id.md)**

[![Télécharger pour Windows](https://img.shields.io/badge/Télécharger-Windows_EXE-2563EB)](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest)
[![Faire un don](https://img.shields.io/badge/Don-YooMoney-8B5CF6)](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125)

GRBL‑Plotter Web est une alternative web à [GRBL‑Plotter](https://github.com/svenhb/GRBL-Plotter). Il importe des graphiques vectoriels et des images, génère du G‑code et l’envoie par USB à une table traçante, un laser ou une lame tangentielle GRBL grâce à Web Serial.

La version web comprend `dist/grbl-plotter-web.html` et le dossier `dist/assets/`, qui contient les polices Noto et HarfBuzz. Elle ne demande ni installation ni connexion internet, mais le fichier HTML et le dossier `assets/` doivent rester ensemble. L’application Windows intègre toutes les ressources.

## Captures d’écran

| Fenêtre principale | Éditeur de notes manuscrites | Aperçu 3D de la table traçante |
|---|---|---|
| [![Fenêtre principale](assets/screenshots/main-window.png)](assets/screenshots/main-window.png) | [![Éditeur de notes manuscrites](assets/screenshots/note-editor.png)](assets/screenshots/note-editor.png) | [![Aperçu 3D de la table traçante](assets/screenshots/plotter-3d.png)](assets/screenshots/plotter-3d.png) |

## Téléchargement et démarrage

### Windows

Téléchargez **`GRBL-Plotter-0.1.0-portable.exe`** depuis la [dernière version](https://github.com/DanilSobolevsky/grbl-plotter-web/releases/latest) et lancez-le sans installation. L’application propose la liste des ports COM et le contrôle depuis un téléphone par QR code sur le même réseau Wi‑Fi. L’EXE actuel n’est pas signé ; consultez la [politique de signature du code](CODE_SIGNING.md).

### Navigateur

1. Ouvrez `dist/grbl-plotter-web.html` dans **Chrome ou Edge** et conservez `dist/assets/` à côté du HTML pour les polices multilingues hors ligne.
2. Sans machine, activez le **simulateur** : GRBL 1.1 virtuel avec tampon, planificateur, palpage, overrides et réponses `ok/error/ALARM`.
3. Déposez des fichiers SVG, DXF, HPGL, Gerber, Excellon, CSV, PNG, JPG, PDF, DOCX ou du G‑code prêt à l’emploi.

Si Web Serial ou les polices locales ne sont pas disponibles depuis `file://`, lancez `npm run dev`, puis ouvrez `http://localhost:7100`.

## Fonctions principales

| Domaine | Fonctions |
|---|---|
| Importation et traitement | Chemins et formes SVG, arcs et splines DXF, HPGL, Excellon, Gerber de base, images et PDF vectoriels ; mise à l’échelle, rotation, miroir, offset, hachures, mosaïque et optimisation des trajets |
| Image vers traits de stylo | Hachures tonales, lignes ondulées, demi-teintes, suivi de contours et gravure raster au laser |
| Générateurs | Texte à ligne unique, formes, QR, Code 128, Code 39, tests de calibrage, graphiques colorés et courbes tracées depuis des photos |
| Notes manuscrites | Carnet quadrillé ou réglé, marges, formules, tableaux, listes, dessins, stylos de plusieurs couleurs, pauses entre pages et mesure des feuilles réelles |
| Votre propre écriture | Imprimez un modèle, écrivez les caractères et photographiez-le ; l’application extrait les traits et crée une police. Jusqu’à huit échantillons par caractère, nœuds d’entrée et de sortie personnalisables, liaisons entre la sortie réelle d’une lettre et l’entrée de la suivante |
| Contrôle machine | Streaming avec comptage du tampon, pause/reprise/arrêt, DRO, jog, clavier et manette, overrides, macros, homing, palpage et compensation par carte de hauteur |
| Aperçu | Trajectoires 2D, repères stylo levé/baissé, trace réelle, table traçante 3D et carnet 3D avec pages tournantes |
| Interface | Thème clair et sombre, disponible en 11 langues. Les notes intègrent les polices Noto et le façonnage de texte HarfBuzz hors ligne ; l’interface et le texte arabes prennent en charge la lecture de droite à gauche |

## Compiler depuis les sources

```sh
npm run build   # Compile le HTML et copie les ressources linguistiques hors ligne
npm test        # 154 tests automatisés
cd desktop
npm ci
npm run dist    # Crée l’EXE portable dans desktop/release/
```

Pendant le développement, lancez `desktop/start-windows.bat` : le script recompile les sources actuelles et ouvre l’application avec toutes les modifications.

## Publication automatique

Lors du push d’un tag `v*`, `.github/workflows/build-windows.yml` exécute les 154 tests, compile l’EXE Windows et l’ajoute à la GitHub Release correspondante. Vous pouvez aussi lancer **Build Windows EXE** manuellement dans Actions ; l’EXE est alors enregistré comme artefact du workflow.

## Sécurité et limites

- Avant de connecter une vraie machine, vérifiez la zone de travail, les limites GRBL `$20/$21` et les courses `$130–$132`. Essayez d’abord le simulateur, puis effectuez un essai stylo levé et sans matériau.
- **Stop** envoie un feed hold et un soft reset ; la position de la machine peut être perdue après la réinitialisation.
- La protection logicielle des limites ne couvre pas les commandes saisies dans la console ni les macros.
- Pas de second contrôleur, d’axe tangentiel, de plus de trois axes ni de macros d’ouverture Gerber ; la mise en page SVG complexe peut différer du navigateur.

## Soutenir le projet

Si GRBL‑Plotter Web vous est utile, vous pouvez soutenir son développement via [YooMoney](https://yoomoney.ru/fundraise/1LP3MBU75G7.261125).

Licence : GPL‑3.0‑or‑later. Les polices fournies conservent leurs licences SIL OFL ; voir `LICENSE-fonts.txt` et `assets/GolosText-OFL.txt`.
