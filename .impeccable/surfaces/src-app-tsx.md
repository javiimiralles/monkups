---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/components/Sidebar.tsx","src/styles.css"]
---

# Editor surface

Scope: the single-screen Monkups editor (top bar, stage, inspector, library and batch dialogs). Mode: Operate.
Job: paste or drop a screenshot, adjust frame and background, export. Constraint: editor chrome never enters the exported stage node.

## Direction contract

THESIS: The editor is a soft, airy workspace of floating white cards on a pastel haze; the mockup sits on its own card like a featured tile. Refuses the flat hairline-bordered gray editor.
OWN-WORLD: Diffuse pastel gradient ground (periwinkle, lilac, peach, mint blushes), white rounded cards (radius 24-28px) with soft long shadows, near-black ink #18181b pills marking active choices, light-weight large headings, pastel tinted chips (lilac, sky, mint, peach) for categories, round icon buttons in white circles, Hugeicons stroke icons throughout, brand icons for social export targets.
STORY: The user sees the mockup on its card first, reads what will export on the label under it, adjusts from the inspector card, and exports from one black pill.
FIRST VIEWPORT: Top bar floating on the haze: logo tile, pill nav (New, Templates, Brand Kits, Projects), round undo/redo, format and scale pill segments, Copy, Batch, black Export pill. Stage card centered. Inspector card at right with pill tabs Frame, Background, Extras. Light mode only.
FORM: seed: none (pinned) "quiero usar un estilo parecido al de la imagen. No quiero que copies componentes tal cual de la imagen, sino que quiero ese estilo" (pastel dashboard reference image). Layout: the confirmation question stated "La distribución actual se mantiene: barra superior, escenario e inspector a la derecha; cambia el estilo" and the user answered "Solo claro", so the existing layout and light-only mode are user-confirmed.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
