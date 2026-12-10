# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A single user: the developer who built it. They use it to turn screenshots and screen recordings of their own projects into presentable mockup images and short videos, quickly, between other work.

## Product Purpose

Monkups turns screenshots or screen recordings into finished mockups: 2D and 3D device frames, backgrounds, frame styles, 3D rotation, scene overlays, annotations, watermark and optional animation, then exports PNG/JPEG/WebP (1x/2x/3x, download, clipboard, batch ZIP packs or multi-panel/localized App Store sets) or MP4/WebM/GIF. Success is going from a pasted screenshot to an exported asset in seconds, without hunting for controls.

## Positioning

A private, browser-only alternative to hosted mockup tools: no backend, no accounts, no payments, no analytics. Everything runs and stays on the user's machine.

## Operating Context

Desktop browser. Input arrives by file picker, drag and drop, Ctrl+V paste, or built-in screen recording. Templates, brand kits, projects and active draft autosaves are stored locally (IndexedDB). Optional Unsplash backgrounds and the collapsible AI Assistant use the user's own API keys directly from the browser.

## Capabilities and Constraints

- Frames: screenshot, Safari/Chrome browser windows (light/dark, editable URL and tab title), macOS/Windows desktop windows (light/dark), iPhone, Android (Pixel/Galaxy), iPad, MacBook (drawn in SVG/CSS), plus realistic Three.js 3D phone and laptop; third-party frame assets must not be copied.
- Aspect ratios & presets: 4:3 default (1920×1440), 1:1, 4:5, 3:4, 2:3, 9:16, 16:9, 3:2, 5:4, plus fixed-size social and App Store presets (Open Graph, X, LinkedIn, Product Hunt, App Store iPhone & iPad) and panoramic multi-panel sets.
- Export renders the stage DOM, so editor chrome must never leak into the exported image.
- Video export uses WebCodecs and is offered when an animation preset or a screen video is active.

## Product Principles

1. The canvas is the product; the interface stays out of its way.
2. The shortest path is paste → adjust → export.
3. Local and private by default; nothing leaves the machine unless the user asks (Unsplash or the optional BYOK AI Assistant).
