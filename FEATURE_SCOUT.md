# Feature Scout Report

<!-- To dismiss a proposal, change its status to `dismissed` and add a **Reason** line. Feature Scout keeps dismissed entries and never proposes them again. -->

_Last run: 2026-12-06 · Mode: update · Research: code-only (comparables añadidos de conocimiento previo, sin búsqueda web en vivo)_

## Context

- **Purpose**: Editor web privado y 100 % local para convertir capturas de pantalla en mockups terminados (marcos de dispositivo 2D/3D, fondos, escenas, overlays y animaciones) y exportarlos como imagen o vídeo en segundos.
- **Audience**: Un único usuario (el desarrollador autor del proyecto) que genera imágenes y vídeos breves de sus propios proyectos desde el navegador de escritorio, con apoyo opcional de Claude Code vía MCP en desarrollo.
- **Stage**: active
- **Assumptions**: El producto mantiene su principio estricto de cero backend, sin cuentas, sin pagos y sin analítica (`PRODUCT.md`), por lo que cualquier funcionalidad propuesta debe ejecutarse íntegramente en el navegador o sobre el servidor local de desarrollo (confidence: high).
- **Out of scope**: technical debt, refactors, security, performance, testing.

## Current Features

| Feature | Where |
|---------|-------|
| Carga de hasta 6 capturas o vídeos (`image/*`, `video/*`) por lienzo (selector, arrastrar y soltar, `Ctrl+V`) con reproducción en vivo y sincronización fotograma a fotograma en exportación | `src/App.tsx`, `src/components/Stage.tsx`, `src/components/ScreenVideo.tsx`, `src/export/videoFrame.ts`, `src/state/editorStore.ts` |
| Marcos de dispositivo 2D en CSS/SVG (Screenshot, Safari/Chrome claro/oscuro con URL y título de pestaña editables, ventanas de escritorio macOS/Windows claro/oscuro, iPhone, Android Pixel/Galaxy, iPad, MacBook) con conmutador de orientación vertical/horizontal y control de encuadre (`cover`/`contain`, posición X/Y y zoom) | `src/domain/devices.ts`, `src/components/DeviceFrame.tsx`, `src/components/Stage.tsx`, `src/components/Sidebar.tsx` |
| Dispositivos 3D realistas con Three.js (Phone 3D con orientación vertical/horizontal y Laptop 3D, 5 presets + cámara libre azimut/elevación, ángulo de tapa del portátil, 5 acabados metálicos/clay/mate, encuadre 3D, vídeo en pantalla y animaciones reales de cámara WebGL) | `src/render3d/renderer.ts`, `src/render3d/angles.ts`, `src/render3d/fit.ts`, `src/render3d/laptop.ts`, `src/render3d/phone.ts`, `src/components/Device3D.tsx` |
| Composiciones multipantalla (Row, Cascade, Grid, separación, reordenado, escala, arrastre en vivo con guías magnéticas de alineación, botones de alineación rápida y atajos de teclado) | `src/domain/layout.ts`, `src/domain/alignment.ts`, `src/components/Sidebar.tsx`, `src/components/Stage.tsx`, `src/App.tsx` |
| Estilos de marco, radio de esquinas, sombras (Spread/Hug) y rotación 3D CSS (X/Y/Z) | `src/domain/styles.ts`, `src/domain/scene.ts`, `src/components/Sidebar.tsx` |
| Fondos (transparente, sólido, gradiente lineal, gradiente mesh multicolor, Magic Background extraído de capturas o vídeos, imagen propia con blur, Unsplash con clave local, orientación automática según el ratio del lienzo y botón explícito de búsqueda), patrones geométricos (puntos, rejilla, diagonales, cruces), grano fotográfico y escenas (Blinds, Window, Vignette, Shapes) | `src/domain/scene.ts`, `src/domain/magicBackground.ts`, `src/services/unsplash.ts`, `src/components/UnsplashPicker.tsx`, `src/components/Sidebar.tsx`, `src/components/Stage.tsx` |
| Overlays de texto, botones CTA, logos y anotaciones (ocultación blur/pixelado/sólido, flechas rectas/curvas, callouts rectángulo/elipse, marcadores de pasos autonumerados y resaltador translúcido) con edición inline, redimensionado 2D, 6 fuentes locales y marca de agua | `src/domain/overlays.ts`, `src/domain/designPatch.ts`, `src/components/Stage.tsx`, `src/components/Sidebar.tsx` |
| Historial de deshacer y rehacer (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`) con coalescing y retención segura de blobs | `src/domain/history.ts`, `src/state/editorStore.ts`, `src/App.tsx` |
| Animaciones (Zoom In/Out, Pan Down, Tilt, Pop, Float), presets de destino (Open Graph, X, LinkedIn, Product Hunt, App Store iPhone/iPad), previsualización, exportación de diseños con o sin capturas en PNG/JPEG/WebP (1x/2x/3x, descarga, portapapeles o lote ZIP) y MP4/WebM/GIF | `src/domain/animation.ts`, `src/domain/scene.ts`, `src/export/zip.ts`, `src/export/exportFilename.ts`, `src/export/exportImage.ts`, `src/export/exportVideo.ts`, `src/components/BatchExportModal.tsx` |
| Biblioteca con 14 plantillas integradas, plantillas personalizadas, kits de marca locales, autoguardado de borrador y CRUD completo de proyectos con importar/exportar `.monkups.json` | `src/domain/project.ts`, `src/domain/brandKit.ts`, `src/domain/projectArchive.ts`, `src/services/projectDb.ts`, `src/services/libraryDb.ts`, `src/services/autosave.ts`, `src/components/Library.tsx` |
| Puente MCP en desarrollo (`get_design`, `apply_design`, `get_preview`, `list_templates`, `apply_template`, `list_projects`, `load_project`, `save_project`, `export_image`) para automatizar mockups desde Claude Code | `src/mcp/vitePlugin.ts`, `src/mcp/bridge.ts`, `src/mcp/schemas.ts`, `src/mcp/nodePaths.ts`, `src/domain/designPatch.ts` |

**Half-built**

_Ningún flujo a medio construir detectado en esta revisión._

## Comparable Projects

| Project | Notable features this project lacks |
|---------|-------------------------------------|
| [Shots.so](https://shots.so) | Anotaciones (flechas, formas e iconos), control de encuadre de captura y texturas de grano |
| [BrandBird](https://www.brandbird.app) | Anotaciones y difuminado de zonas sensibles, presets por red social (X, LinkedIn, Product Hunt, Open Graph) y exportación por lotes |
| [Xnapper](https://xnapper.com) | Ocultación/pixelado rápido de información sensible (correos, claves API), anotaciones ligeras con atajos y fondos mesh |
| [Pika.style](https://pika.style) | Exportación 4K y plantillas orientadas a tarjetas Open Graph y snippets |
| [Rotato](https://rotato.app) | Control libre de cámara 3D y ángulo de tapa, animaciones reales de cámara 3D, vídeos como entrada en pantalla y acabados tipo clay/mate |
| [CleanShot X](https://cleanshot.com) | Contador de pasos numerados y resaltador en anotaciones |
| [Screen Studio](https://screen.studio) | Grabación de pantalla integrada, recorte de clips y zoom automático a zonas de interés |
| [AppScreens](https://appscreens.com) | Sets de capturas App Store con fondo panorámico continuo y textos localizados por idioma |
| [ray.so](https://ray.so) | Imágenes de snippets de código con resaltado sintáctico y temas |

## Proposals

### Quick Wins

_Todos los quick wins actuales (FS-015..FS-018) han sido implementados._

### Big Bets

_Todos los big bets actuales (FS-019..FS-022) han sido implementados._

### Nice to Have

#### FS-023 · Tarjetas de snippet de código con resaltado sintáctico

- **Status**: proposed
- **Impact**: Medium · **Effort**: Medium
- **Why**: Pegar código y obtenerlo dentro de un marco de editor con tema y fondo reutiliza todo el pipeline de fondos y exportación para posts técnicos.
- **Evidence**: `src/domain/devices.ts`, [ray.so](https://ray.so), [Pika.style](https://pika.style)

#### FS-024 · Fuentes propias subidas por el usuario

- **Status**: proposed
- **Impact**: Medium · **Effort**: Medium
- **Why**: Solo hay 6 fuentes locales fijas; cargar un `.woff2`/`.ttf` y guardarlo en el kit de marca permite respetar la tipografía real del producto.
- **Evidence**: `src/domain/overlays.ts` (`FONTS`), `src/domain/brandKit.ts:54`

#### FS-025 · Panel de capas para overlays (orden, ocultar, bloquear)

- **Status**: proposed
- **Impact**: Medium · **Effort**: Medium
- **Why**: Con texto, logos, flechas, callouts y redacciones superpuestos, reordenar o bloquear una capa evita clics accidentales sobre el lienzo; los overlays no tienen hoy campos de visibilidad ni bloqueo.
- **Evidence**: `src/domain/overlays.ts:34-92`, `src/components/Stage.tsx`

## Implemented

#### FS-001 · Historial de deshacer y rehacer (`Ctrl+Z` / `Ctrl+Shift+Z`)

- **Status**: implemented
- **Evidence**: `src/domain/history.ts`, `src/state/editorStore.ts`, `src/mcp/bridge.ts`, `src/App.tsx`
- **Detected**: 2026-12-05

#### FS-002 · Plantillas personalizadas y kits de marca locales

- **Status**: implemented
- **Evidence**: `src/domain/brandKit.ts`, `src/services/libraryDb.ts`, `src/components/TemplatesTab.tsx`, `src/components/BrandKitsTab.tsx`, `src/components/Library.tsx`
- **Detected**: 2026-12-05

#### FS-003 · Fondo automático («Magic Background») extraído de la captura

- **Status**: implemented
- **Evidence**: `src/domain/magicBackground.ts`, `src/components/Sidebar.tsx`
- **Detected**: 2026-12-05

#### FS-004 · URL y título de pestaña editables en marcos de navegador

- **Status**: implemented
- **Evidence**: `src/domain/project.ts`, `src/domain/designPatch.ts`, `src/components/DeviceFrame.tsx`, `src/components/Stage.tsx`, `src/components/Sidebar.tsx`
- **Detected**: 2026-12-05

#### FS-005 · Importar, exportar, renombrar y duplicar proyectos locales

- **Status**: implemented
- **Evidence**: `src/domain/projectArchive.ts`, `src/services/projectDb.ts`, `src/components/Library.tsx`
- **Detected**: 2026-12-05

#### FS-006 · Autoguardado del borrador activo y exportación WebP con nombre del proyecto

- **Status**: implemented
- **Evidence**: `src/export/exportFilename.ts`, `src/export/exportImage.ts`, `src/export/exportVideo.ts`, `src/services/draftDb.ts`, `src/services/autosave.ts`, `src/state/editorStore.ts`, `src/App.tsx`
- **Detected**: 2026-12-05

#### FS-007 · Anotaciones y ocultación de datos sensibles (redactar/desenfocar)

- **Status**: implemented
- **Evidence**: `src/domain/overlays.ts`, `src/components/Stage.tsx`, `src/components/Sidebar.tsx`, `src/state/editorStore.ts`, `src/domain/designPatch.ts`
- **Detected**: 2026-12-05

#### FS-008 · Cámara 3D libre y animaciones reales de cámara en dispositivos 3D

- **Status**: implemented
- **Evidence**: `src/render3d/angles.ts`, `src/render3d/fit.ts`, `src/render3d/laptop.ts`, `src/render3d/renderer.ts`, `src/domain/animation.ts`, `src/components/Device3D.tsx`, `src/components/Stage.tsx`, `src/components/Sidebar.tsx`, `src/export/exportVideo.ts`
- **Detected**: 2026-12-05

#### FS-009 · Guías magnéticas de alineación y control de encuadre de capturas

- **Status**: implemented
- **Evidence**: `src/domain/alignment.ts`, `src/domain/project.ts`, `src/render3d/angles.ts`, `src/render3d/shapes.ts`, `src/components/DeviceFrame.tsx`, `src/components/Device3D.tsx`, `src/components/Stage.tsx`, `src/components/Sidebar.tsx`, `src/App.tsx`
- **Detected**: 2026-12-05

#### FS-010 · Vídeos y grabaciones de pantalla como contenido dentro de dispositivos

- **Status**: implemented
- **Evidence**: `src/components/ScreenVideo.tsx`, `src/export/videoFrame.ts`, `src/export/captureHooks.ts`, `src/export/exportImage.ts`, `src/export/exportVideo.ts`, `src/components/Device3D.tsx`, `src/render3d/renderer.ts`, `src/domain/magicBackground.ts`, `src/domain/projectArchive.ts`, `src/state/editorStore.ts`, `src/App.tsx`
- **Detected**: 2026-12-05

#### FS-011 · Más dispositivos, orientación horizontal/vertical y acabados adicionales

- **Status**: implemented
- **Evidence**: `src/domain/devices.ts`, `src/components/DeviceFrame.tsx`, `src/components/Previews.tsx`, `src/render3d/angles.ts`, `src/render3d/phone.ts`, `src/render3d/laptop.ts`, `src/render3d/fit.ts`, `src/render3d/renderer.ts`, `src/components/Device3D.tsx`, `src/components/Sidebar.tsx`, `src/domain/designPatch.ts`
- **Detected**: 2026-12-05

#### FS-012 · Fondos mesh, patrones geométricos y textura de grano

- **Status**: implemented
- **Evidence**: `src/domain/scene.ts`, `src/domain/project.ts`, `src/domain/designPatch.ts`, `src/state/editorStore.ts`, `src/components/Stage.tsx`, `src/components/Sidebar.tsx`, `src/components/Previews.tsx`
- **Detected**: 2026-12-05

#### FS-013 · Presets de destino (redes sociales / App Store) y exportación por lotes

- **Status**: implemented
- **Evidence**: `src/domain/scene.ts`, `src/export/zip.ts`, `src/export/exportFilename.ts`, `src/export/exportImage.ts`, `src/components/BatchExportModal.tsx`, `src/components/Sidebar.tsx`, `src/components/Previews.tsx`, `src/App.tsx`
- **Detected**: 2026-12-05

#### FS-014 · Herramientas MCP para plantillas, proyectos y exportación

- **Status**: implemented
- **Evidence**: `src/mcp/vitePlugin.ts`, `src/mcp/bridge.ts`, `src/mcp/schemas.ts`, `src/mcp/nodePaths.ts`, `src/export/exportImage.ts`
- **Detected**: 2026-12-05

#### FS-015 · Exportar diseños sin capturas (tarjetas solo texto y fondo)

- **Status**: implemented
- **Evidence**: `src/state/editorStore.ts`, `src/App.tsx`, `src/components/Library.tsx`, `src/components/Stage.tsx`
- **Detected**: 2026-12-06

#### FS-016 · Unsplash con orientación según el ratio del lienzo y botón de búsqueda

- **Status**: implemented
- **Evidence**: `src/services/unsplash.ts`, `src/components/UnsplashPicker.tsx`, `src/components/Sidebar.tsx`, `src/styles.css`
- **Detected**: 2026-12-06

#### FS-017 · Exportación 3x / 4K

- **Status**: implemented
- **Evidence**: `src/export/exportImage.ts`, `src/state/editorStore.ts`, `src/App.tsx`, `src/components/BatchExportModal.tsx`, `src/mcp/schemas.ts`
- **Detected**: 2026-12-06

#### FS-018 · Marcadores de pasos numerados y resaltador

- **Status**: implemented
- **Evidence**: `src/domain/overlays.ts`, `src/domain/designPatch.ts`, `src/state/editorStore.ts`, `src/components/Stage.tsx`, `src/components/Sidebar.tsx`
- **Detected**: 2026-12-06

#### FS-019 · Grabación de pantalla integrada directa al dispositivo

- **Status**: implemented
- **Evidence**: `src/services/screenRecorder.ts`, `src/components/Sidebar.tsx`
- **Detected**: 2026-12-06

#### FS-020 · Recorte de inicio/fin de los vídeos en pantalla

- **Status**: implemented
- **Evidence**: `src/domain/animation.ts`, `src/export/videoFrame.ts`, `src/components/ScreenVideo.tsx`, `src/components/Device3D.tsx`, `src/components/Sidebar.tsx`, `src/state/editorStore.ts`, `src/domain/project.ts`, `src/domain/designPatch.ts`, `src/App.tsx`
- **Detected**: 2026-12-06

#### FS-021 · Animación de zoom a una zona elegida (focus zoom)

- **Status**: implemented
- **Evidence**: `src/domain/animation.ts`, `src/components/Stage.tsx`, `src/components/Sidebar.tsx`, `src/state/editorStore.ts`, `src/domain/designPatch.ts`, `src/styles.css`
- **Detected**: 2026-12-06

#### FS-022 · Sets App Store con fondo panorámico continuo y textos por idioma

- **Status**: implemented
- **Evidence**: `src/domain/scene.ts`, `src/domain/overlays.ts`, `src/domain/project.ts`, `src/export/exportImage.ts`, `src/export/exportFilename.ts`, `src/components/Stage.tsx`, `src/components/Sidebar.tsx`, `src/state/editorStore.ts`, `src/App.tsx`
- **Detected**: 2026-12-06

## Dismissed

_Ninguna propuesta descartada todavía._
