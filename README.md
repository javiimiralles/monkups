<div align="center">

<img src="public/favicon.svg" alt="Monkups logo" width="96" height="96" />

# Monkups

**Turn a screenshot or screen recording into a finished mockup in seconds, right in your browser.**

Device frames, backgrounds, 3D rotation, overlays, annotations and animations — exported as PNG, JPEG, WebP, MP4, WebM, GIF or batch ZIP packs.
No backend, no accounts, no tracking: everything stays on your machine.

**[monkups.amplify.app](https://monkups.amplify.app/)** · **[Open editor](https://monkups.amplify.app/app)**

![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.187-000000?logo=threedotjs&logoColor=white)

</div>

---

<!-- Screenshot: main editor. Save it as docs/screenshots/editor.png -->
<p align="center">
  <img src="docs/screenshots/editor.png" alt="Monkups editor" width="900" />
</p>

## Table of contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Usage](#usage)
- [AI Assistant](#ai-assistant)
- [Unsplash backgrounds](#unsplash-backgrounds)
- [Designing from Claude Code (MCP)](#designing-from-claude-code-mcp)
- [Project structure](#project-structure)
- [Tech stack](#tech-stack)
- [License](#license)

## Features

| | |
| --- | --- |
| 📱 **Device frames** | Plain screenshot, Safari/Chrome browser windows (light & dark, editable URL and tab title), macOS/Windows desktop windows, iPhone, Android (Pixel & Galaxy), iPad and MacBook, with portrait/landscape orientation and media framing (`cover`/`contain`, focal point, zoom). |
| 🧊 **3D devices** | Realistic Three.js phone (portrait/landscape) and laptop with 5 angle presets, free camera orbit (azimuth/elevation), laptop lid angle, 5 metallic/clay/matte finishes and WebGL camera animations. |
| 🎥 **Video & screen recording** | Drop videos or record your screen directly into 2D and 3D devices, with start/end trim and frame-synced export. |
| 🖼️ **Backgrounds & textures** | Transparent, solid colours, linear & mesh gradients, Magic Background (auto-extracted from your screenshot or video), custom images with blur, Unsplash photos, geometric patterns, film grain and lighting scenes. |
| 📐 **Layouts & presets** | Up to 6 screens per canvas (Row, Cascade, Grid) with magnetic alignment guides, 9 standard aspect ratios and social/App Store destination presets (Open Graph, X, LinkedIn, Product Hunt, App Store iPhone & iPad). |
| ✍️ **Overlays & annotations** | Text (6 bundled fonts), CTA buttons, logos, redaction (blur, pixelate, solid), curved/straight arrows, callouts, auto-numbered step markers, translucent highlighters and watermarks. |
| 🎬 **Animations** | Zoom in, zoom out, pan down, tilt, pop, float and focus zoom toward a chosen point. |
| 📤 **Export** | PNG, JPEG and WebP at 1x, 2x or 3x (4K) to a file, the clipboard or batch ZIP packs; panoramic multi-panel and per-locale App Store sets; MP4, WebM and GIF for animations and screen videos. |
| 💾 **Library & history** | Built-in and custom templates, local brand kits, `.monkups.json` project import/export, automatic draft recovery and undo/redo history — stored locally in IndexedDB. |
| ✨ **AI Assistant** | Collapsible in-app chat sidebar (bring your own key for Anthropic, OpenAI, Gemini, OpenCode or OpenRouter) to edit the open design in natural language. |
| 🤖 **MCP server** | Dev-only MCP server letting Claude Code inspect, edit, preview, manage projects/templates and export images from the open tab. |

## Screenshots

| 3D devices | Animated export |
| :---: | :---: |
| <img src="docs/screenshots/3d.png" alt="3D device mockup" width="420" /> | <img src="docs/screenshots/animation.gif" alt="Animated mockup" width="420" /> |

## Getting started

### Prerequisites

- **Node.js 20.19+ or 22.12+**, which Vite 8 requires.
- **pnpm**. The exact version is pinned in `package.json` (`packageManager`), so the easiest way is Corepack:

  ```bash
  corepack enable
  ```

- A Chromium-based browser is recommended. Video export uses the **WebCodecs** API.

### Installation

```bash
git clone https://github.com/javiimiralles/monkups.git
cd monkups
pnpm install
```

### Run it

```bash
pnpm dev
```

Then open <http://localhost:5173>.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Starts the Vite dev server with hot reload and the MCP endpoint. |
| `pnpm build` | Type-checks with `tsc` and builds a static site into `dist/`. |
| `pnpm preview` | Serves the production build locally. |
| `pnpm test` | Runs the unit tests with Vitest. |
| `pnpm e2e` | Runs the end-to-end tests with Playwright. |

The production build is a plain static site. You can host `dist/` anywhere (the repository includes `amplify.jsonc` for AWS Amplify, and `dist/` works on GitHub Pages, Netlify or any static host).

## Usage

1. **Add a screenshot or video** with the file picker, by dragging it onto the stage, by pasting with <kbd>Ctrl</kbd> + <kbd>V</kbd>, or by recording your screen directly from the sidebar.
2. **Adjust it** from the sidebar: device, frame style, background, layout, 3D camera, overlays, annotations and animation.
3. **Export it** with the **Export** menu in the top bar (single image, clipboard, batch ZIP pack, panoramic App Store set, or video/GIF).

| Shortcut | Action |
| --- | --- |
| <kbd>Ctrl</kbd> / <kbd>Cmd</kbd> + <kbd>V</kbd> | Paste a screenshot or video |
| <kbd>Ctrl</kbd> / <kbd>Cmd</kbd> + <kbd>Z</kbd> | Undo |
| <kbd>Ctrl</kbd> / <kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Y</kbd> | Redo |
| <kbd>Arrow keys</kbd> (+ <kbd>Shift</kbd> for larger steps) | Nudge the selected screen or overlay |
| <kbd>Ctrl</kbd> / <kbd>Cmd</kbd> + <kbd>D</kbd> | Duplicate the selected overlay |
| <kbd>Enter</kbd> | Edit the selected text overlay |
| <kbd>Delete</kbd> / <kbd>Backspace</kbd> | Remove the selected screen or overlay |
| <kbd>Esc</kbd> | Stop editing, or close a dialog |

Use **Templates**, **Brand Kits** and **Projects** in the top bar to save and reuse your work locally in IndexedDB. Active drafts are autosaved automatically.

## AI Assistant

Monkups includes an optional collapsible **AI Assistant** sidebar to apply design changes in natural language using your own API key.

- **Supported providers**: Anthropic, OpenAI, Gemini, OpenCode and OpenRouter.
- **Local key storage**: Keys stay in your browser (`sessionStorage` for the current tab by default, or `localStorage` if you choose to remember them).
- **Strict CSP in production**: Builds inject a Content Security Policy that restricts outbound requests to the configured AI provider hosts and Unsplash only.

## Unsplash backgrounds

Unsplash search is optional and uses your own key. No environment variables are needed.

1. Create an app at [unsplash.com/developers](https://unsplash.com/developers) and copy its **Access Key**.
2. In Monkups, open the Unsplash background picker and paste the key.

The key is saved in your browser's `localStorage`. Searching Unsplash and using the optional AI Assistant are the only times Monkups talks to an outside service.

## Designing from Claude Code (MCP)

In development, the Vite dev server exposes an [MCP](https://modelcontextprotocol.io) server at `http://localhost:5173/mcp`. Claude Code (or any MCP client) can use it to work on the design open in your browser.

The repository already includes `.mcp.json`, so you only need to:

1. Run `pnpm dev`.
2. Open <http://localhost:5173> in a browser. The tools answer from that tab.
3. Start Claude Code in the project folder and approve the `monkups` server.

| Tool | Description |
| --- | --- |
| `get_design` | Returns the current design: screens, layout, ratio, frame, background, scene, watermark, animation and overlays. |
| `apply_design` | Changes the open design. Send only the keys you want to change. |
| `get_preview` | Returns a PNG render of the current design. |
| `list_templates` | Lists built-in and saved custom templates with their id, name, ratio, screen count and devices. |
| `apply_template` | Applies a built-in or custom template by id while keeping current screen media and undo history. |
| `list_projects` | Lists locally saved projects from browser storage, sorted newest-first. |
| `load_project` | Loads a saved project by id into the editor. |
| `save_project` | Saves the current design to browser storage (overwrites the open project or saves as new). |
| `export_image` | Renders and exports the stage as PNG, JPEG or WebP at 1x, 2x or 3x scale, with optional browser download or workspace `outputPath`. |

> [!NOTE]
> The MCP bridge only runs in development and is left out of production builds. It accepts requests from localhost only.

## Project structure

```text
monkups/
├── e2e/               Playwright end-to-end specs and fixtures
├── public/            Static assets (favicon / logo)
├── src/
│   ├── components/    React UI: Stage, Sidebar, ChatPanel, DeviceFrame, Device3D, Library, BatchExportModal
│   ├── domain/        Pure logic: devices, layouts, alignment, styles, animations, overlays, brand kits, history
│   ├── export/        Image, batch ZIP, App Store set and video/GIF export
│   ├── render3d/      Three.js phone and laptop models, camera presets and renderer
│   ├── services/      IndexedDB projects/library/autosave, screen recorder, AI chat providers and Unsplash client
│   ├── state/         Zustand editor store
│   ├── mcp/           Dev-only MCP server and browser bridge
│   ├── App.tsx
│   └── main.tsx
├── amplify.jsonc      AWS Amplify static deployment config
├── playwright.config.ts
├── render3d.html      Visual harness for the 3D devices (open at /render3d.html)
├── DESIGN.md          Design system tokens and rules
└── PRODUCT.md         Product scope and principles
```

## Tech stack

- **[React 19](https://react.dev)** and **[TypeScript](https://www.typescriptlang.org)**, built with **[Vite](https://vite.dev)**
- **[Zustand](https://zustand.docs.pmnd.rs)** for state and **[Zod](https://zod.dev)** for schemas
- **[Three.js](https://threejs.org)** for realistic 3D devices
- **[Hugeicons](https://hugeicons.com)** for UI icons
- **[modern-screenshot](https://github.com/qq15725/modern-screenshot)** for image export
- **[Mediabunny](https://mediabunny.dev)** and **[gifenc](https://github.com/mattdesl/gifenc)** for video and GIF export
- **[@anthropic-ai/sdk](https://github.com/anthropics/anthropic-sdk-typescript)** plus direct provider APIs for the AI Assistant
- **[Vitest](https://vitest.dev)** and **[Playwright](https://playwright.dev)** for unit and end-to-end tests

## License

Released under the [MIT License](LICENSE).

---

<div align="center">
<sub>Made with 🐒 and a lot of screenshots.</sub>
</div>
