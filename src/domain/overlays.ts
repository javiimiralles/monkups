import type { MediaSize } from './project'

export const FONT_CATEGORIES = [
  { id: 'sans', label: 'Sans-serif' },
  { id: 'serif', label: 'Serif' },
  { id: 'display', label: 'Display' },
  { id: 'mono', label: 'Monospace' },
  { id: 'handwriting', label: 'Handwriting' },
] as const

export type FontCategory = (typeof FONT_CATEGORIES)[number]['id']

/** Curated, locally bundled fonts; `family` is the CSS family name each package registers. */
export const FONTS = [
  // Sans-serif
  { id: 'hanken-grotesk', label: 'Hanken Grotesk', family: "'Hanken Grotesk Variable', sans-serif", category: 'sans' },
  { id: 'inter', label: 'Inter', family: "'Inter Variable', sans-serif", category: 'sans' },
  { id: 'dm-sans', label: 'DM Sans', family: "'DM Sans Variable', sans-serif", category: 'sans' },
  { id: 'space-grotesk', label: 'Space Grotesk', family: "'Space Grotesk Variable', sans-serif", category: 'sans' },
  { id: 'plus-jakarta-sans', label: 'Plus Jakarta Sans', family: "'Plus Jakarta Sans Variable', sans-serif", category: 'sans' },
  { id: 'outfit', label: 'Outfit', family: "'Outfit Variable', sans-serif", category: 'sans' },
  { id: 'manrope', label: 'Manrope', family: "'Manrope Variable', sans-serif", category: 'sans' },
  { id: 'bricolage-grotesque', label: 'Bricolage Grotesque', family: "'Bricolage Grotesque Variable', sans-serif", category: 'sans' },
  { id: 'sora', label: 'Sora', family: "'Sora Variable', sans-serif", category: 'sans' },
  { id: 'montserrat', label: 'Montserrat', family: "'Montserrat Variable', sans-serif", category: 'sans' },
  { id: 'poppins', label: 'Poppins', family: "'Poppins', sans-serif", category: 'sans' },
  { id: 'figtree', label: 'Figtree', family: "'Figtree Variable', sans-serif", category: 'sans' },
  { id: 'geist', label: 'Geist', family: "'Geist Variable', sans-serif", category: 'sans' },
  { id: 'urbanist', label: 'Urbanist', family: "'Urbanist Variable', sans-serif", category: 'sans' },
  { id: 'work-sans', label: 'Work Sans', family: "'Work Sans Variable', sans-serif", category: 'sans' },
  { id: 'rubik', label: 'Rubik', family: "'Rubik Variable', sans-serif", category: 'sans' },

  // Serif
  { id: 'fraunces', label: 'Fraunces', family: "'Fraunces Variable', serif", category: 'serif' },
  { id: 'instrument-serif', label: 'Instrument Serif', family: "'Instrument Serif', serif", category: 'serif' },
  { id: 'playfair-display', label: 'Playfair Display', family: "'Playfair Display Variable', serif", category: 'serif' },
  { id: 'lora', label: 'Lora', family: "'Lora Variable', serif", category: 'serif' },
  { id: 'newsreader', label: 'Newsreader', family: "'Newsreader Variable', serif", category: 'serif' },
  { id: 'cormorant-garamond', label: 'Cormorant Garamond', family: "'Cormorant Garamond Variable', serif", category: 'serif' },
  { id: 'merriweather', label: 'Merriweather', family: "'Merriweather Variable', serif", category: 'serif' },
  { id: 'dm-serif-display', label: 'DM Serif Display', family: "'DM Serif Display', serif", category: 'serif' },

  // Display
  { id: 'syne', label: 'Syne', family: "'Syne Variable', sans-serif", category: 'display' },
  { id: 'bebas-neue', label: 'Bebas Neue', family: "'Bebas Neue', sans-serif", category: 'display' },
  { id: 'oswald', label: 'Oswald', family: "'Oswald Variable', sans-serif", category: 'display' },
  { id: 'anton', label: 'Anton', family: "'Anton', sans-serif", category: 'display' },
  { id: 'archivo-black', label: 'Archivo Black', family: "'Archivo Black', sans-serif", category: 'display' },
  { id: 'unbounded', label: 'Unbounded', family: "'Unbounded Variable', sans-serif", category: 'display' },
  { id: 'righteous', label: 'Righteous', family: "'Righteous', sans-serif", category: 'display' },
  { id: 'silkscreen', label: 'Silkscreen', family: "'Silkscreen', monospace", category: 'display' },

  // Monospace
  { id: 'jetbrains-mono', label: 'JetBrains Mono', family: "'JetBrains Mono Variable', monospace", category: 'mono' },
  { id: 'fira-code', label: 'Fira Code', family: "'Fira Code Variable', monospace", category: 'mono' },
  { id: 'geist-mono', label: 'Geist Mono', family: "'Geist Mono Variable', monospace", category: 'mono' },
  { id: 'space-mono', label: 'Space Mono', family: "'Space Mono', monospace", category: 'mono' },
  { id: 'ibm-plex-mono', label: 'IBM Plex Mono', family: "'IBM Plex Mono', monospace", category: 'mono' },

  // Handwriting
  { id: 'caveat', label: 'Caveat', family: "'Caveat Variable', cursive", category: 'handwriting' },
  { id: 'dancing-script', label: 'Dancing Script', family: "'Dancing Script Variable', cursive", category: 'handwriting' },
  { id: 'pacifico', label: 'Pacifico', family: "'Pacifico', cursive", category: 'handwriting' },
  { id: 'permanent-marker', label: 'Permanent Marker', family: "'Permanent Marker', cursive", category: 'handwriting' },
  { id: 'shantell-sans', label: 'Shantell Sans', family: "'Shantell Sans Variable', cursive", category: 'handwriting' },
] as const

export type FontMeta = (typeof FONTS)[number]
export type FontId = FontMeta['id']
export const fontMeta = (id: FontId): FontMeta => FONTS.find((f) => f.id === id) ?? FONTS[0]
export const fontFamily = (id: FontId) => fontMeta(id).family

/** Position and width are in percent of the stage (x and width of its width, y of its height). */
type Placed = { id: string; x: number; y: number; width: number; rotation: number; opacity: number }

export type TextStyle = {
  text: string
  font: FontId
  /** Font size in percent of the stage width, so text scales with the export like the watermark. */
  size: number
  weight: number
  italic: boolean
  color: string
  align: 'left' | 'center' | 'right'
  lineHeight: number
  /** In em. */
  letterSpacing: number
  uppercase: boolean
  /** Text per locale code; the base `text` is the default language and the fallback for missing ones. */
  translations?: Record<string, string>
}

export type TextOverlay = Placed & TextStyle & { kind: 'text' }
/** A pill: text on a fill. Radius, padding and border are in em, so they follow the text size. */
export type ButtonOverlay = Placed &
  TextStyle & { kind: 'button'; fill: string; radius: number; padX: number; padY: number; border: number }
/** `src` is a blob URL while editing; saved projects keep the image as a blob next to the settings. */
export type LogoOverlay = Placed & { kind: 'logo'; src: string; size: MediaSize }

export type RedactMode = 'blur' | 'pixelate' | 'solid'
/** Redacts sensitive areas over screenshots using blur, mosaic pixelation, or a solid block. */
export type RedactOverlay = Placed & {
  kind: 'redact'
  /** Height in percent of the stage height. */
  height: number
  mode: RedactMode
  /** Blur or mosaic strength (1..30). */
  intensity: number
  /** Solid fill color or subtle tint (#rrggbb). */
  color: string
  /** Corner radius in stage pixels. */
  radius: number
}

export type ArrowHead = 'end' | 'both' | 'none'
/** A straight or curved vector arrow annotation. */
export type ArrowOverlay = Placed & {
  kind: 'arrow'
  /** Height in percent of the stage height. */
  height: number
  color: string
  /** Stroke thickness (1..12, scaled to stage width). */
  strokeWidth: number
  /** Quadratic curve bend (-50..50). */
  curve: number
  head: ArrowHead
}

export type CalloutShape = 'rect' | 'ellipse'
/** A highlight rectangle or ellipse callout box. */
export type CalloutOverlay = Placed & {
  kind: 'callout'
  /** Height in percent of the stage height. */
  height: number
  shape: CalloutShape
  /** Stroke color (#rrggbb). */
  color: string
  /** Stroke thickness (1..12, scaled to stage width). */
  strokeWidth: number
  /** Optional fill color (#rrggbb). */
  fill: string
  /** Fill opacity (0..100). */
  fillOpacity: number
  /** Corner radius in stage pixels for rectangle callouts. */
  radius: number
}

/** A numbered circular step badge (1, 2, 3...) for tutorials and changelogs. */
export type StepOverlay = Placed & {
  kind: 'step'
  /** Positive integer step number (1..99). */
  step: number
  /** Badge fill color (#rrggbb). */
  fill: string
  /** Number text color (#rrggbb). */
  color: string
}

/** A translucent highlighter marker rectangle for emphasizing UI regions or text. */
export type HighlightOverlay = Placed & {
  kind: 'highlight'
  /** Height in percent of the stage height. */
  height: number
  /** Highlighter color (#rrggbb). */
  color: string
  /** Corner radius in stage pixels. */
  radius: number
}

export type TextLikeOverlay = TextOverlay | ButtonOverlay
export type AnnotationOverlay = RedactOverlay | ArrowOverlay | CalloutOverlay | HighlightOverlay
export type Overlay =
  | TextOverlay
  | ButtonOverlay
  | LogoOverlay
  | RedactOverlay
  | ArrowOverlay
  | CalloutOverlay
  | StepOverlay
  | HighlightOverlay
export type OverlayKind = Overlay['kind']
export type CreatableOverlayKind = Exclude<OverlayKind, 'logo'>

export const isTextOverlay = (o: Overlay): o is TextLikeOverlay => o.kind === 'text' || o.kind === 'button'
export const isAnnotationOverlay = (o: Overlay): o is AnnotationOverlay =>
  o.kind === 'redact' || o.kind === 'arrow' || o.kind === 'callout' || o.kind === 'highlight'

/** The text shown for `locale` (null = base language), falling back to the base text when missing or empty. */
export const overlayText = (o: TextLikeOverlay, locale: string | null): string =>
  (locale && o.translations?.[locale]) || o.text

/** The overlay with `text` written to `locale`, or to the base text without one. */
export const withOverlayText = <T extends TextLikeOverlay>(o: T, locale: string | null, text: string): T =>
  locale ? { ...o, translations: { ...o.translations, [locale]: text } } : { ...o, text }

/** Overlays as shown in `locale`: text and buttons carry the resolved text; the list is unchanged without one. */
export const localizeOverlays = (overlays: Overlay[], locale: string | null): Overlay[] =>
  locale ? overlays.map((o) => (isTextOverlay(o) ? { ...o, text: overlayText(o, locale) } : o)) : overlays

/** A locale code safe as a folder name in export archives (letters, digits, `-` and `_`). */
export const normalizeLocale = (raw: string): string => raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16)

/** Computes the next sequential step number (1..99) based on existing step markers on the canvas. */
export function nextStepNumber(overlays: readonly Overlay[]): number {
  let max = 0
  for (const o of overlays) {
    if (o.kind === 'step' && Number.isFinite(o.step) && o.step > max) max = Math.floor(o.step)
  }
  return Math.min(99, max + 1)
}

const placed = (x: number, y: number, width: number): Placed => ({
  id: crypto.randomUUID(),
  x,
  y,
  width,
  rotation: 0,
  opacity: 100,
})

const textStyle: TextStyle = {
  text: 'Your headline',
  font: 'hanken-grotesk',
  size: 6,
  weight: 800,
  italic: false,
  color: '#ffffff',
  align: 'left',
  lineHeight: 1.1,
  letterSpacing: 0,
  uppercase: false,
}

export function newOverlay(kind: 'text'): TextOverlay
export function newOverlay(kind: 'button'): ButtonOverlay
export function newOverlay(kind: 'redact'): RedactOverlay
export function newOverlay(kind: 'arrow'): ArrowOverlay
export function newOverlay(kind: 'callout'): CalloutOverlay
export function newOverlay(kind: 'step'): StepOverlay
export function newOverlay(kind: 'highlight'): HighlightOverlay
export function newOverlay(kind: CreatableOverlayKind): Exclude<Overlay, LogoOverlay>
export function newOverlay(kind: 'logo', image: { src: string; size: MediaSize }): LogoOverlay
export function newOverlay(kind: OverlayKind, image?: { src: string; size: MediaSize }): Overlay {
  if (kind === 'logo') return { ...placed(6, 6, 14), kind, src: image!.src, size: image!.size }
  if (kind === 'redact')
    return {
      ...placed(36, 44, 28),
      kind,
      height: 12,
      mode: 'blur',
      intensity: 14,
      color: '#1b1d1f',
      radius: 10,
    }
  if (kind === 'arrow')
    return {
      ...placed(38, 41, 24),
      kind,
      height: 18,
      color: '#ef4444',
      strokeWidth: 4,
      curve: -20,
      head: 'end',
    }
  if (kind === 'callout')
    return {
      ...placed(35, 39, 30),
      kind,
      height: 22,
      shape: 'rect',
      color: '#ef4444',
      strokeWidth: 4,
      fill: '#ef4444',
      fillOpacity: 12,
      radius: 14,
    }
  if (kind === 'step')
    return {
      ...placed(47, 46, 5.5),
      kind,
      step: 1,
      fill: '#ef4444',
      color: '#ffffff',
    }
  if (kind === 'highlight')
    return {
      ...placed(33, 46, 34),
      kind,
      height: 8,
      color: '#facc15',
      radius: 8,
      opacity: 45,
    }
  if (kind === 'button')
    return {
      ...placed(8, 62, 40),
      ...textStyle,
      kind,
      text: 'Download app',
      size: 2.2,
      weight: 700,
      color: '#111111',
      align: 'center',
      letterSpacing: 0.06,
      uppercase: true,
      fill: '#ffffff',
      radius: 2,
      padX: 1.6,
      padY: 0.8,
      border: 0,
    }
  return { ...placed(8, 24, 50), ...textStyle, kind }
}

/** Stage pixels of an overlay. Text and buttons take height from content; logos from aspect; steps are circular; annotations from percent height. */
export function overlayPx(o: Overlay, stage: { width: number; height: number }) {
  const width = (o.width / 100) * stage.width
  const height =
    o.kind === 'logo'
      ? (width * o.size.height) / o.size.width
      : o.kind === 'step'
        ? width
        : isAnnotationOverlay(o)
          ? (o.height / 100) * stage.height
          : undefined
  return {
    left: (o.x / 100) * stage.width,
    top: (o.y / 100) * stage.height,
    width,
    height,
    fontSize: isTextOverlay(o)
      ? (o.size / 100) * stage.width
      : o.kind === 'step'
        ? Math.round(width * 0.52)
        : undefined,
  }
}

const parseHex = (hex: string): [number, number, number] => {
  const clean = hex.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)]
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ]
  }
  return [27, 29, 31]
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex)
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 1000) / 1000
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const t = Math.max(0, Math.min(1, weightB))
  const [r1, g1, b1] = parseHex(hexA)
  const [r2, g2, b2] = parseHex(hexB)
  const r = Math.round(r1 + (r2 - r1) * t)
  const g = Math.round(g1 + (g2 - g1) * t)
  const b = Math.round(b1 + (b2 - b1) * t)
  return `rgb(${r}, ${g}, ${b})`
}

/** Scales logical stroke width (1..12) against stage width so annotations look consistent across export scales. */
export function strokeWidthPx(strokeWidth: number, stageWidth: number): number {
  return Math.max(1, Math.round(strokeWidth * (stageWidth / 600) * 10) / 10)
}

/** Scales redaction blur intensity (1..30) against stage width. */
export function redactBlurPx(intensity: number, stageWidth: number): number {
  return Math.max(2, Math.round(intensity * (stageWidth / 800) * 10) / 10)
}

/** Scales redaction mosaic cell size against stage width from intensity (1..30). */
export function redactPixelCellPx(intensity: number, stageWidth: number): number {
  return Math.max(6, Math.round((4 + intensity * 0.9) * (stageWidth / 800)))
}

const round2 = (n: number) => Math.round(n * 100) / 100

function chevronPath(tipX: number, tipY: number, fromX: number, fromY: number, len: number): string {
  const angle = Math.atan2(tipY - fromY, tipX - fromX)
  const spread = (32 * Math.PI) / 180
  const lx = round2(tipX - len * Math.cos(angle - spread))
  const ly = round2(tipY - len * Math.sin(angle - spread))
  const rx = round2(tipX - len * Math.cos(angle + spread))
  const ry = round2(tipY - len * Math.sin(angle + spread))
  return `M ${lx} ${ly} L ${round2(tipX)} ${round2(tipY)} L ${rx} ${ry}`
}

/** Computes responsive SVG shaft and arrowhead paths guaranteed to stay inside (0, 0, width, height). */
export function arrowGeometry(
  width: number,
  height: number,
  strokePx: number,
  curve: number,
  head: ArrowHead,
): { shaft: string; endHead: string | null; startHead: string | null } {
  const w = Math.max(4, width)
  const h = Math.max(4, height)
  const headLen = Math.min(Math.max(strokePx * 2.8, 12), Math.min(w, h) * 0.38)
  const padX = Math.min(w * 0.2, Math.max(strokePx * 1.1, 8))
  const padY = Math.min(h * 0.25, Math.max(strokePx * 1.1, headLen * 0.55))

  const x1 = padX
  const y1 = h / 2
  const x2 = w - padX
  const y2 = h / 2
  const cx = w / 2
  const clampedCurve = Math.max(-50, Math.min(50, curve))
  const cy = h / 2 + (clampedCurve / 50) * (h - 2 * padY)

  return {
    shaft: `M ${round2(x1)} ${round2(y1)} Q ${round2(cx)} ${round2(cy)} ${round2(x2)} ${round2(y2)}`,
    endHead: head === 'end' || head === 'both' ? chevronPath(x2, y2, cx, cy, headLen) : null,
    startHead: head === 'both' ? chevronPath(x1, y1, cx, cy, headLen) : null,
  }
}
