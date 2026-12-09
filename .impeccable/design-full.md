---
name: Monkups
description: A private, browser-only editor that sets a screenshot on a soft card and exports it.
colors:
  haze: "#e9ebfa"
  haze-periwinkle: "#c9cdf7"
  haze-sky: "#d7e9fb"
  haze-peach: "#fbe0dc"
  haze-lilac: "#dcd4fb"
  panel: "#ffffff"
  panel-soft: "#f4f4f8"
  wash: "rgba(255, 255, 255, 0.62)"
  ink: "#18181b"
  ink-deep: "#000000"
  muted: "#61616c"
  faint: "#a1a1ab"
  line: "#e7e7ee"
  hover: "#f0f0f5"
  disabled-fill: "#c9c9d2"
  track: "#ececf3"
  placeholder: "#eceef4"
  focus: "#7a72ee"
  accent-soft: "#eeedfd"
  lilac: "#dedafd"
  sky: "#d5eafb"
  mint: "#ddf3d9"
  peach: "#fbe2db"
  well-frame: "#efedfe"
  well-background: "#fdf0ec"
  well-text: "#eaf4fd"
  well-extras: "#edf8eb"
  fill-from: "#a7e4c4"
  fill-to: "#8cc3f5"
  guide: "#e53874"
  danger: "#c2412f"
typography:
  headline:
    fontFamily: "Hanken Grotesk Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "26px"
    fontWeight: 300
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Hanken Grotesk Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    letterSpacing: "-0.01em"
  brand:
    fontFamily: "Hanken Grotesk Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Hanken Grotesk Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Hanken Grotesk Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.25
  label-strong:
    fontFamily: "Hanken Grotesk Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 550
  micro:
    fontFamily: "Hanken Grotesk Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 400
rounded:
  pill: "999px"
  card: "28px"
  tray: "26px"
  toolbar: "24px"
  inset: "22px"
  tile: "18px"
  row: "16px"
  field: "14px"
  thumb: "13px"
  swatch: "12px"
  mark: "10px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "18px"
  xl: "24px"
components:
  button-default:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "7px 14px"
    height: "36px"
  button-default-hover:
    backgroundColor: "{colors.hover}"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
    rounded: "{rounded.pill}"
    padding: "7px 20px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.ink-deep}"
  button-primary-disabled:
    backgroundColor: "{colors.disabled-fill}"
    textColor: "{colors.panel}"
  button-icon:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.pill}"
    width: "36px"
    height: "36px"
  segment-tray:
    backgroundColor: "{colors.panel-soft}"
    rounded: "{rounded.pill}"
    padding: "3px"
  segment-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
    height: "30px"
  tab-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
    rounded: "{rounded.inset}"
    height: "50px"
  choice-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
    rounded: "{rounded.pill}"
  input-field:
    backgroundColor: "{colors.panel-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "7px 14px"
    height: "36px"
  input-field-focus:
    backgroundColor: "{colors.panel}"
  card-panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.card}"
  card-wash:
    backgroundColor: "{colors.wash}"
    rounded: "{rounded.card}"
  platform-tile-social:
    backgroundColor: "{colors.lilac}"
    textColor: "{colors.ink}"
    rounded: "{rounded.mark}"
    size: "30px"
  platform-tile-store:
    backgroundColor: "{colors.sky}"
    textColor: "{colors.ink}"
    rounded: "{rounded.mark}"
    size: "30px"
  platform-tile-standard:
    backgroundColor: "{colors.mint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.mark}"
    size: "30px"
  chip-status:
    backgroundColor: "{colors.mint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "5px 12px"
  chip-notice:
    backgroundColor: "{colors.peach}"
    textColor: "{colors.danger}"
    rounded: "{rounded.pill}"
    padding: "5px 12px"
  chat-bubble-user:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
    padding: "9px 14px"
  chat-composer:
    backgroundColor: "{colors.panel-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.inset}"
    padding: "10px 10px 8px 14px"
---

# Design System: Monkups

## Overview

**Creative North Star: "The Pastel Haze"**

The editor is a soft, airy workspace: white rounded cards float on a diffuse pastel haze, and the mockup sits on its own translucent card like a featured tile. Everything is a pill or a generously rounded card; nothing is boxed by hairlines. The haze carries the color so the chrome can stay white, and a single near-black ink marks whatever is currently chosen.

Density is moderate and calm: 13px body text, 36px controls, large light headings that read as labels for a section rather than shouting. Depth comes from long, low-opacity, blue-violet shadows, never from borders. The editor is light mode only.

The system ends at the exported stage. Device frames, frame styles, the Focus Zoom camera, the watermark and the stage's system font render into exported images and are not editor chrome; none of the rules below apply to them, and no editor chrome may enter the stage node.

**Key Characteristics:**
- Pastel haze ground: four radial blushes (periwinkle, sky, peach, lilac) over a pale periwinkle base, fixed to the viewport.
- White cards at 28px radius with a soft long shadow; the stage card is a translucent white wash.
- Near-black ink fills the active option in every selector: segments, tabs, choice grids, packs, and the Export pill.
- Purple focus ring and selection outlines; a pink guide color for editor-only snap and focus overlays.
- Pastel tints (lilac, sky, mint, peach) for platform tiles, status chips and per-tab tile wells.
- Mint-to-sky gradient for every fill that shows progress or amount.
- Hanken Grotesk Variable throughout; Hugeicons as the only icon system.

## Colors

A pale periwinkle haze with four pastel blushes, white surfaces, one near-black ink for state, and a purple reserved for focus.

### Primary
- **Ink** (#18181b): text, and the solid fill of every active choice and the primary Export button. White text on it. Hover deepens to **Pure Black** (#000000).

### Secondary
- **Focus Violet** (#7a72ee): keyboard focus ring (2px outline, 2px offset), focused input borders, stage selection outlines, resize handles, dashed drop-target hovers. Never a fill for a resting control.
- **Lilac Mist** (#eeedfd, accent-soft): the soft fill behind a selected overlay row, a hovered add-screen tile, user chat bubbles, chat avatar marks, and hovered chat suggestion pills.

### Tertiary
- **Lilac** (#dedafd), **Sky** (#d5eafb), **Mint** (#ddf3d9), **Peach** (#fbe2db): category tints. Lilac backs social platform tiles, text selection and brand-kit badges; sky backs store platform tiles and media badges; mint backs standard-size platform tiles and the status chip; peach backs the notice chip.
- **Tab wells** (#efedfe Frame, #fdf0ec Background, #eaf4fd Text, #edf8eb Extras): each inspector tab tints the background of its thumbnail tiles with one pastel, so the tab you are in has a faint hue of its own.
- **Mint-to-Sky Fill** (#a7e4c4 to #8cc3f5): the 90deg gradient for slider fills and the batch progress bar, over the **Track** (#ececf3).
- **Guide Pink** (#e53874): snap guides and the Focus Zoom crosshair on the stage. Editor-only overlays; never in chrome.

### Neutral
- **Haze** (#e9ebfa): the base of the body background, under blushes #c9cdf7 (top left), #d7e9fb (top right), #fbe0dc (bottom left), #dcd4fb (bottom right).
- **Panel** (#ffffff): inspector card, dialogs, default buttons.
- **Panel Soft** (#f4f4f8): segment trays, tab tray, inputs, selects, choice buttons, list rows.
- **Wash** (rgba(255,255,255,0.62)): the stage card and the floating top-bar pills, letting the haze glow through.
- **Hover** (#f0f0f5), **Line** (#e7e7ee): hover fill; the only hairline, used for group dividers, dialog footers and input hover borders.
- **Muted** (#61616c), **Faint** (#a1a1ab): secondary text and placeholders; disabled text.
- **Placeholder** (#eceef4): empty thumbnails and previews. **Disabled Fill** (#c9c9d2): a disabled primary button.
- **Danger** (#c2412f): destructive button text, errors, notice-chip text.

### Named Rules
**The Ink Means Chosen Rule.** The active option in any selector is a solid ink fill with white text and weight 550. Thumbnail-bearing choices (tiles, screens, ratio presets, batch items) instead turn white with a 1px ink border plus a 1px inset ink ring. Nothing else is ever filled with ink except the primary Export action.

**The Violet Is Focus Rule.** #7a72ee appears only for focus and stage selection. A resting control is never violet.

**The Haze Holds The Color Rule.** Saturated color lives in the background blushes and the four pastels. Surfaces stay white or near-white.

## Typography

**UI Font:** Hanken Grotesk Variable (with system-ui, -apple-system, Segoe UI, sans-serif)

**Character:** One humanist grotesk at light-to-regular weights. Headings are large and light; emphasis comes from weight 550 on small labels, not from size or case.

### Hierarchy
- **Headline** (300, 26px, 1.2, -0.02em): dialog titles (Batch export).
- **Title** (400, 17px, -0.01em): inspector group headings and library or batch section titles. The empty-state prompt uses 400 at 20px.
- **Brand** (600, 16px, -0.01em): the wordmark in the top bar.
- **Body** (400, 13px, 1.45): controls and running text.
- **Label** (400, 12px): captions, hints, field labels, chips, tab labels, muted heading suffixes.
- **Label Strong** (550, 12px): preset and batch item names, active selector text.
- **Micro** (400, 11px): usage and size lines, badges, counts.

Numbers in outputs, sizes and counts use tabular figures.

### Named Rules
**The Light Heading Rule.** Section headings are bigger and lighter than body text (17px/400, 26px/300), never bold, never uppercase.

## Layout

A single-screen grid: top bar across, an optional collapsible left Design Chat card (`clamp(296px, 24vw, 344px)` when expanded), the stage card filling the center, and a 340px inspector card on the right, with a 14px gutter and 14px page padding, full viewport height. The top bar has no card of its own: the brand, a wash-pill nav (New, Templates, Brand Kits, Projects, Chat toggle, then undo/redo after a 1px separator) and a wash-pill export cluster (Copy, Batch, Export popover trigger) float directly on the haze, the export cluster pushed right. Format and scale controls live inside the Export popover menu anchored under the Export pill.

The stage area pads 72px top, 64px sides, 36px bottom and centers the mockup; the label pills sit under it. Inspector groups pad 18px, separated by a Line divider inset 18px from the card edge. Gaps run 6px between sibling controls, 10px inside a group, 14px between major blocks.

Below 1120px with the chat open, the side columns tighten to 280px (chat) and 300px (inspector) to preserve stage width. Below 860px the layout stacks: top bar wraps, the chat panel (when open) sits above the stage (up to 48vh), the stage takes up to 55vh (min 340px), and the inspector flows under it; page padding and gutter drop to 10px and the export cluster's radius drops to 24px.

## Elevation & Depth

Lifted, with ambient shadows only. Surfaces separate from the haze by long, soft, blue-violet shadows; borders are not used for separation. Ink elements cast a short dark shadow of their own.

### Shadow Vocabulary
- **Card** (`box-shadow: 0 1px 2px rgba(40,40,90,0.04), 0 18px 40px -24px rgba(60,56,140,0.28)`): inspector card, stage card, top-bar pills, replace button.
- **Mockup lift** (`box-shadow: 0 0 0 10px rgba(255,255,255,0.95), 0 0 0 11px rgba(120,116,200,0.14), 0 40px 70px -30px rgba(60,56,140,0.45)`): the white ring and drop under the mockup on the stage. While dragging a file, the ring turns lilac and its edge violet.
- **Dialog** (`box-shadow: 0 40px 90px -30px rgba(40,36,110,0.5)`): modals, over a `rgba(60,56,120,0.22)` backdrop with a 6px blur.
- **Ink lift** (`box-shadow: 0 4px 10px -4px rgba(24,24,27,0.5)` on active segments; `0 6px 14px -6px` on the active tab; `0 10px 20px -10px rgba(24,24,27,0.55)` on primary hover).
- **Preview hover** (`box-shadow: 0 0 0 2px #18181b, 0 16px 30px -18px rgba(60,56,140,0.5)`, with a 2px rise): library cards.

### Named Rules
**The Shadow Not Line Rule.** A surface is separated by shadow and tone. A 1px Line appears only as an internal divider or an input's hover border.

## Shapes

Everything is round. Buttons, inputs, segments, chips and badges are full pills (999px). Containers step down by size: cards 28px, the tab tray 26px (tabs 22px inside it), toolbars 24px, inset forms 22px, tiles 18px, rows 16px, selects and textareas 14px, thumbnails 13px, swatches 12px, platform tiles and color inputs 10px. Inner radii are smaller than outer radii by roughly the inset. Dashed 1.5px borders (#c9c6ee, #c3bff5) mark drop and add targets only.

## Components

### Buttons
Pills that feel soft until chosen.
- **Shape:** full pill (999px), 36px tall, 7px 14px padding, icon and text with a 7px gap.
- **Default:** white with a Line border; hover fills Hover; press scales to 0.97; 140ms ease-out transitions.
- **Primary (Export):** ink fill, white 600 text, 7px 20px padding; hover goes pure black with an ink lift shadow; disabled is Disabled Fill.
- **Ghost:** transparent; used in the top-bar nav with Muted text that turns Ink on a white hover.
- **Icon:** 36px white circle with a 16px Hugeicon.
- **Link:** Muted underlined text with no fill.
- **Magic:** full-width pill with a lilac-sky-mint 100deg gradient, weight 550; the one gradient button.

### Segments and Tabs
- **Segment:** a Panel Soft pill tray with 3px padding; options are transparent 30px pills, Muted text; the active option is ink with white text and an ink lift shadow.
- **Inspector tabs:** a Panel Soft tray (26px) holding four stacked icon-over-label tabs (50px tall, 22px radius, 12px text); the active tab is ink. Panel content fades in under the tray with a 14px mask.

### Choice grids and tiles
- **Choice:** equal-width Panel Soft pills; active is ink.
- **Tiles:** an 18px rounded button holding a 48px live thumbnail (13px radius) and a 12px caption, on the current tab's pastel well; active turns white with an ink ring. Disabled thumbnails go grayscale at 45%.

### Platform marks and destination rows
- **Platform tile:** a 30px square, 10px radius, holding a 16px Hugeicons brand mark in ink; lilac for social, sky for stores, mint for standard sizes.
- **Ratio preset / batch item:** a 16-18px rounded Panel Soft row of platform tile (or ratio outline), name in Label Strong and usage or size in Micro Muted; selected turns white with an ink ring. Batch items lead with an ink-accented checkbox.

### Cards / Containers
- **Corner Style:** 28px.
- **Background:** Panel for the inspector and dialogs; Wash for the stage card (with a 1px inset white edge).
- **Shadow Strategy:** Card shadow; dialogs use Dialog.
- **Internal Padding:** 18px groups; dialogs 20px 24px 24px.

### Inputs / Fields
- **Style:** Panel Soft fill, transparent border, pill radius (selects and textareas 14px); selects carry a muted chevron.
- **Hover / Focus:** hover shows a Line border; focus turns the fill white with a Focus Violet border.
- **Sliders:** a 6px Track that fills mint-to-sky up to an 18px white thumb ringed 1.5px in ink; the thumb grows 12% on hover; focus adds a violet ring with a 6px lilac halo.

### Chips and badges
- **Stage label:** a centered row of 12px pills under the stage: the first is ink with white 600 text, the rest white; status is mint, notice is peach with Danger text.
- **Badges:** 11px pills (media badge sky, kit badge lilac, pack count Hover with white-on-ink when active).

### Progress
- **Batch progress:** an 8px Track pill with a mint-to-sky fill animating width over 140ms.

### Design Chat Panel
A collapsible left-hand AI assistant card that matches the inspector's floating surface.
- **Container:** white 28px card with Card shadow; collapses cleanly via the top-bar Chat pill (inked when open) or the header's sidebar-collapse icon button.
- **Header:** 28px Lilac Mist sparkles mark, light 17px heading, and ghost icon buttons for new conversation, API keys/model settings, and collapse.
- **Provider & key settings:** wrapped Panel Soft provider pills (Anthropic, OpenAI, Gemini, OpenCode, OpenRouter) that ink when active and carry a 6px Fill Mint dot when a key is saved, paired with password and model fields.
- **Conversation thread:** centered empty state with clickable Panel Soft suggestion pills; user messages sit right in Lilac Mist bubbles (18px radius, 10px bottom-right corner); assistant replies render as clean, borderless editorial text beside a 24px Lilac Mist sparkles avatar; thinking uses three pulsing dots (stopped under reduced motion).
- **Composer:** docked 22px Panel Soft container that turns white with a 2px Focus Violet ring on focus, holding an auto-growing textarea (`field-sizing: content`), an active provider/model chip on the left, and a 32px round Ink send button on the right.

### Iconography
Hugeicons is the only icon system: 1.5px stroke, 16px in controls, 18px in tabs and larger actions. Export destinations use its brand marks (Instagram, Pinterest, YouTube, X, LinkedIn, App Store); a mark missing from the free set is drawn in the same 24px grid and 1.5px stroke (Product Hunt).

## Do's and Don'ts

### Do:
- **Do** set every active choice in solid Ink (#18181b) with white weight-550 text, or as a white tile with a 1px ink border plus inset ink ring when it carries a thumbnail.
- **Do** float chrome as white or Wash cards with the Card shadow on the pastel haze; never on a flat gray.
- **Do** use Focus Violet (#7a72ee) for focus and stage selection only.
- **Do** fill any amount or progress with the mint-to-sky gradient (#a7e4c4 to #8cc3f5) on the #ececf3 track.
- **Do** tint category marks with lilac (social), sky (store), mint (standard sizes) and give each inspector tab its own pastel well.
- **Do** keep headings light and large (17px/400 sections, 26px/300 dialog titles).
- **Do** draw every icon with Hugeicons at 1.5px stroke, including platform brand marks.
- **Do** keep editor rules out of the export stage; the stage keeps its system font and its own styles.

### Don't:
- **Don't** separate surfaces with hairline borders; use shadow and tone.
- **Don't** use bold or uppercase headings.
- **Don't** introduce a second icon set, emoji or text glyphs as icons.
- **Don't** add a dark theme; the editor is light mode only.
- **Don't** use square corners or small radii on controls; controls are pills.
- **Don't** use Guide Pink (#e53874) outside editor-only stage overlays.
