# Big Bets FS-019..FS-022 from FEATURE_SCOUT.md
Branch: one per feature (`feat/fs-0XX-*`) from master, merged back with `--no-ff` · Delivery: per-feature merge into master · Runner: Vitest (`pnpm test`), build `pnpm build` · Package manager: pnpm only

## Specs

- S1 FS-020 "Recorte de inicio/fin de los vídeos en pantalla": "Los vídeos se reproducen completos en bucle; poder recortar el tramo útil evita reeditar fuera y ajusta la duración del MP4/GIF exportado al momento relevante."
- S2 FS-019 "Grabación de pantalla integrada directa al dispositivo": "Grabar una pestaña o ventana desde el propio editor (`getDisplayMedia` + `MediaRecorder`, 100 % local) y soltar el clip en la pantalla del mockup elimina el paso de grabar con otra herramienta e importar."
- S3 FS-021 "Animación de zoom a una zona elegida (focus zoom)": "Los presets actuales animan el lienzo entero; acercar la cámara a un punto marcado por el usuario (un botón, un dato) cuenta una historia en vídeos de producto sin edición externa."
- S4 FS-022 "Sets App Store con fondo panorámico continuo y textos por idioma": "Ya existen presets App Store y exportación ZIP; generar N capturas que comparten un fondo panorámico y exportar variantes de los textos por idioma cubre el flujo completo de publicación en tiendas."
- S5 "Al terminar edita el documento de scout": move FS-019..FS-022 to `## Implemented` in FEATURE_SCOUT.md.

## Tasks

- [x] T1 S1 FS-020 video trim — route: delegated (context backstop: four sequential features) — commit: 442f3b3, merge d4d0947
- [x] T2 S2 FS-019 screen recording — route: delegated (context backstop) — commit: 0d165ea, merge 838c57e
- [x] T3 S3 FS-021 focus zoom — route: delegated (context backstop) — commit: e7fde88, merge 8df3240
- [x] T4 S4 FS-022 App Store panoramic sets + locales — route: delegated (context backstop) — commits: 9159001, 51711f2, merge 9566264
- [x] T5 S5 scout doc update — route: inline — FEATURE_SCOUT.md is untracked; edited in place

## Log

- L1 (2026-12-06) "fijate en las features big bets de FEATURE_SCOUT.md y empieza a hacerlas. Cada una en una rama independiente y mezclala luego en esta. Al terminar edita el documento e scout"
- L2 Order chosen: FS-020 → FS-019 → FS-021 → FS-022 (sequential: they share editorStore/Sidebar/export files).
- L3 Another session merged quick wins FS-015..FS-018 into master concurrently; FS-019/021/022 were built in isolated worktrees (../monkups-wt-fs0XX) to avoid collisions.
- L4 FS-021 Risk item 6 (stage `.camera` wrapper untested): parent spot-checked — identity transform is `none`, nothing depends on `.stage` direct children.
- L5 FS-022 Risk items 1/3: independent verifier found 1 blocker (base locale equal to an added locale → duplicate ZIP paths); fixed in 51711f2 with a regression test. Final master: 423 tests pass, build OK. No browser check done.
