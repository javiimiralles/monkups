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
  accent: "#6e56d6"
  accent-strong: "#5e46c9"
  accent-soft: "#eeedfd"
  primary-from: "#4f63d6"
  primary-mid: "#6e56d6"
  primary-to: "#9d5093"
  primary-hover-from: "#4355c9"
  primary-hover-mid: "#5e46c9"
  primary-hover-to: "#8c4084"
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
    backgroundColor: "{colors.accent}"
    gradient: "linear-gradient(135deg in oklab, {colors.primary-from}, {colors.primary-mid} 52%, {colors.primary-to})"
    textColor: "{colors.panel}"
    rounded: "{rounded.pill}"
    padding: "7px 20px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.accent-strong}"
    gradient: "linear-gradient(135deg in oklab, {colors.primary-hover-from}, {colors.primary-hover-mid} 52%, {colors.primary-hover-to})"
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
    backgroundColor: "{colors.accent}"
    gradient: "linear-gradient(135deg in oklab, {colors.primary-from}, {colors.primary-mid} 52%, {colors.primary-to})"
    textColor: "{colors.panel}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
    height: "30px"
  tab-active:
    backgroundColor: "{colors.accent}"
    gradient: "linear-gradient(135deg in oklab, {colors.primary-from}, {colors.primary-mid} 52%, {colors.primary-to})"
    textColor: "{colors.panel}"
    rounded: "{rounded.inset}"
    height: "50px"
  choice-active:
    backgroundColor: "{colors.accent}"
    gradient: "linear-gradient(135deg in oklab, {colors.primary-from}, {colors.primary-mid} 52%, {colors.primary-to})"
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

<!-- impeccable:design-map -->
Name: Monkups
Colors: primary: accent #6e56d6 (gradient #4f63d6 -> #6e56d6 -> #9d5093); secondary: focus #7a72ee; tertiary: lilac #dedafd; neutral: haze #e9ebfa, ink #18181b; secondary: accent-soft #eeedfd; tertiary: sky #d5eafb (+24 more in the sidecar)
Fonts: Hanken Grotesk Variable (headline, title, brand, body, label, label-strong, micro)
Spacing: xs 6px, sm 10px, md 14px, lg 18px, xl 24px
Radius: pill 999px, card 28px, tray 26px, toolbar 24px, inset 22px, tile 18px, row 16px, field 14px, thumb 13px, swatch 12px, mark 10px
North Star: "The Pastel Haze"
Rules:
- The Violet-Indigo Means Chosen Rule. Primary actions and active options in selectors, tabs and toggles use the Pastel Haze violet-indigo accent gradient (#4f63d6 -> #6e56d6 -> #9d5093) with white text and weight 550.
- The Violet Is Focus Rule. #7a72ee appears for keyboard focus rings and stage selection.
- The Haze Holds The Color Rule. Saturated color lives in the background blushes and the four pastels.
- The Light Heading Rule. Section headings are bigger and lighter than body text (17px/400, 26px/300), never bold, never uppercase.
- The Shadow Not Line Rule. A surface is separated by shadow and tone.
Elevation:
- Card: 0 1px 2px rgba(40,40,90,0.04), 0 18px 40px -24px rgba(60,56,140,0.28)
- Mockup lift: 0 0 0 10px rgba(255,255,255,0.95), 0 0 0 11px rgba(120,116,200,0.14), 0 40px 70px -30px rgba(60,56,140,0.45)
- Dialog: 0 40px 90px -30px rgba(40,36,110,0.5)
- Accent lift: 0 4px 12px -4px rgba(84,72,198,0.52)
- Preview hover: 0 0 0 2px #18181b, 0 16px 30px -18px rgba(60,56,140,0.5)
Don't:
- Don't separate surfaces with hairline borders; use shadow and tone.
- Don't use bold or uppercase headings.
- Don't introduce a second icon set, emoji or text glyphs as icons.
- Don't add a dark theme; the editor is light mode only.
- Don't use square corners or small radii on controls; controls are pills.
- Don't use Guide Pink (#e53874) outside editor-only stage overlays.
Do:
- Do set primary actions and active choices in the violet-indigo accent gradient (#4f63d6 -> #6e56d6 -> #9d5093) with white weight-550 text, or as a white tile with an accent ring when it carries a thumbnail.
- Do float chrome as white or Wash cards with the Card shadow on the pastel haze; never on a flat gray.
- Do use Focus Violet (#7a72ee) for focus and stage selection only.
- Do fill any amount or progress with the mint-to-sky gradient (#a7e4c4 to #8cc3f5) on the #ececf3 track.
- (+4 more)
Full: .impeccable/design-full.md (read a section when you need its detail)
