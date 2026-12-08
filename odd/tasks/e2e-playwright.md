# E2E tests with Playwright

Objective: cover the editor's critical flows with Playwright E2E tests and fix the bugs they surface.
Branch: `feat/e2e-playwright` · Delivery: ask-on-risk · Runners: `pnpm e2e` (Playwright, `e2e/*.e2e.ts`), `pnpm test` (Vitest).

## Specs

- S1: "vamos a generar tests e2e de la aplicación usando playwright e ir corrigiendo los errores que encontremos"
- S2: Setup: `@playwright/test` + Chromium, `playwright.config.ts` with the Vite dev server, `pnpm e2e`, specs kept out of Vitest.
- S3: Smoke: the app loads with no browser errors; adding a screenshot renders it; inspector tabs open.
- S4: Export: PNG export downloads a file; multi-panel/set export downloads a ZIP; Batch modal works.
- S5: State: draft autosave survives reload; undo/redo; projects and templates library.
- S6: Every app bug found gets a root-cause fix, pinned by a test (unit when possible, else the E2E spec).

## Tasks

- T1 (S2, S3) setup + smoke — inline — done
- T2 (S4, S6) export flows — delegated (parallel unit A, writer trigger: parallelism) — done
- T3 (S5, S6) state flows — delegated (parallel unit B, writer trigger: parallelism) — done

## Log

- L1 (2026-12-08): "vamos a generar tests e2e de la aplicación usando playwright e ir corrigiendo los errores que encontremos. Cómo lo hacemos?"
- L2 (2026-12-08): "me parece bien. Ve realizando todos los pasos, lanza subagentes si es necesario"
- L3: T1 green: 3 smoke specs pass; Vitest 423/423 still green. Only failure was a test selector ambiguity (thumbnail and selection box both named "Screen 1").
- L4: Bugs found and fixed: (1) autosave dropped the last change on reload/close within the 1 s debounce -> flush on `pagehide` (unit test RED->GREEN); (2) export popover stayed open because run() disabled the button mid-click and cancelled popoverTargetAction -> explicit hidePopover(); (3) sidebar sliders had no accessible name (wrapping label also held a labelable <output>) -> aria-label on the input.
- L5: Suite flaky with default workers (SwiftShader starves CPU) -> `workers: 2`; project-save thumbnail ~12 s headless -> longer waits. Full run: 19/19 e2e, 424/424 Vitest, tsc clean.
- L6: Open: `e2e/` is not type-checked (tsconfig includes only src; no @types/node).
