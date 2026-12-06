export type StandardRatioId = '4:3' | '1:1' | '4:5' | '3:4' | '2:3' | '9:16' | '16:9' | '3:2' | '5:4'
export type DestinationRatioId =
  | 'og'
  | 'x-post'
  | 'linkedin'
  | 'product-hunt'
  | 'app-store-iphone'
  | 'app-store-ipad'
export type RatioId = StandardRatioId | DestinationRatioId
export type RatioGroup = 'standard' | 'social' | 'store'

export type RatioPreset = {
  id: RatioId
  label: string
  group: RatioGroup
  usage?: string
  /** Fixed pixel dimensions for destination presets; standard w:h ratios derive from LONG_SIDE. */
  size?: { width: number; height: number }
}

export type ShadowMode = 'none' | 'spread' | 'hug'
export type Background =
  | { kind: 'transparent' }
  | { kind: 'solid'; color: string }
  | { kind: 'gradient'; from: string; to: string; angle: number }
  | { kind: 'mesh'; base: string; colors: [string, string, string, string]; angle?: number }
  | { kind: 'image'; url: string; blur: number; credit?: { name: string; link: string } }

export const RATIO_GROUPS: { id: RatioGroup; label: string }[] = [
  { id: 'standard', label: 'Standard' },
  { id: 'social', label: 'Social' },
  { id: 'store', label: 'App Store' },
]

export const RATIOS: RatioPreset[] = [
  { id: '4:3', label: 'Default 4:3', group: 'standard' },
  { id: '1:1', label: 'Square 1:1', group: 'standard', usage: 'Instagram / Square' },
  { id: '4:5', label: 'Portrait 4:5', group: 'standard', usage: 'Instagram Feed' },
  { id: '3:4', label: 'Portrait 3:4', group: 'standard' },
  { id: '2:3', label: 'Portrait 2:3', group: 'standard', usage: 'Pinterest' },
  { id: '9:16', label: 'Story 9:16', group: 'standard', usage: 'Story / Reels' },
  { id: '16:9', label: 'Wide 16:9', group: 'standard', usage: 'YouTube / Deck' },
  { id: '3:2', label: 'Landscape 3:2', group: 'standard' },
  { id: '5:4', label: 'Landscape 5:4', group: 'standard' },
  { id: 'og', label: 'Open Graph', group: 'social', usage: 'Meta / Blog / Share', size: { width: 1200, height: 630 } },
  { id: 'x-post', label: 'X / Twitter', group: 'social', usage: 'X timeline card', size: { width: 1600, height: 900 } },
  { id: 'linkedin', label: 'LinkedIn', group: 'social', usage: 'LinkedIn share', size: { width: 1200, height: 627 } },
  { id: 'product-hunt', label: 'Product Hunt', group: 'social', usage: 'Gallery slide', size: { width: 1270, height: 760 } },
  { id: 'app-store-iphone', label: 'App Store iPhone', group: 'store', usage: '6.7" display', size: { width: 1290, height: 2796 } },
  { id: 'app-store-ipad', label: 'App Store iPad', group: 'store', usage: '12.9" display', size: { width: 2048, height: 2732 } },
]

export type BatchPackId = 'launch-pack' | 'social-pack' | 'app-store-pack'

export type BatchPack = {
  id: BatchPackId
  label: string
  description: string
  ratios: readonly RatioId[]
}

export const BATCH_PACKS: readonly BatchPack[] = [
  {
    id: 'launch-pack',
    label: 'Launch Pack',
    description: 'Open Graph, X, LinkedIn & Product Hunt',
    ratios: ['og', 'x-post', 'linkedin', 'product-hunt'],
  },
  {
    id: 'social-pack',
    label: 'Social Pack',
    description: 'Square, Portrait, Story & Wide',
    ratios: ['1:1', '4:5', '9:16', '16:9'],
  },
  {
    id: 'app-store-pack',
    label: 'App Store Pack',
    description: 'iPhone 6.7" & iPad 12.9" screenshots',
    ratios: ['app-store-iphone', 'app-store-ipad'],
  },
]

const RATIO_BY_ID = new Map<RatioId, RatioPreset>(RATIOS.map((r) => [r.id, r]))

export function getRatio(id: RatioId): RatioPreset {
  return RATIO_BY_ID.get(id) ?? RATIOS[0]
}

export function ratioDisplayLabel(id: RatioId): string {
  const preset = getRatio(id)
  return preset.group === 'standard' ? preset.id : preset.label
}

export const RADIUS_PRESETS = { Sharp: 0, Curved: 20, Round: 48 } as const

export const GRADIENT_PRESETS: [string, string][] = [
  ['#ff6a3d', '#7b2ff7'],
  ['#00c6ff', '#0072ff'],
  ['#f7971e', '#ffd200'],
  ['#11998e', '#38ef7d'],
  ['#fc466b', '#3f5efb'],
  ['#232526', '#414345'],
]

export type MeshPreset = {
  name: string
  base: string
  colors: [string, string, string, string]
}

export const MESH_PRESETS: MeshPreset[] = [
  { name: 'Aurora', base: '#0f172a', colors: ['#22d3ee', '#818cf8', '#c084fc', '#34d399'] },
  { name: 'Sunset', base: '#1f1135', colors: ['#fb7185', '#f97316', '#facc15', '#a855f7'] },
  { name: 'Ocean', base: '#071a33', colors: ['#38bdf8', '#2563eb', '#14b8a6', '#6366f1'] },
  { name: 'Velvet', base: '#1b0c24', colors: ['#f43f5e', '#9333ea', '#ec4899', '#4f46e5'] },
  { name: 'Citrus', base: '#fff7ed', colors: ['#fde047', '#fb923c', '#84cc16', '#f472b6'] },
  { name: 'Obsidian', base: '#0b0c10', colors: ['#334155', '#475569', '#312e81', '#27272a'] },
]

// Focal offsets (dx, dy) around canvas center (50%, 50%) plus radial falloff percent.
const MESH_ANCHORS: readonly [dx: number, dy: number, spread: number][] = [
  [-34, -30, 60],
  [34, -26, 58],
  [30, 32, 62],
  [-32, 28, 60],
]

const round1 = (n: number) => {
  const v = Math.round(n * 10) / 10
  return Object.is(v, -0) ? 0 : v
}

const LONG_SIDE = 1920

export function frameSize(id: RatioId): { width: number; height: number } {
  const preset = RATIO_BY_ID.get(id)
  if (preset?.size) return { ...preset.size }
  const [w, h] = id.split(':').map(Number)
  return w >= h
    ? { width: LONG_SIDE, height: Math.round((LONG_SIDE * h) / w) }
    : { width: Math.round((LONG_SIDE * w) / h), height: LONG_SIDE }
}

export const MAX_PANELS = 10

/** Whole panel count in 1..MAX_PANELS; anything else (old projects, bad input) is a single panel. */
export function clampPanels(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(MAX_PANELS, Math.max(1, Math.round(n))) : 1
}

/** The whole canvas: `panels` frames of the ratio side by side, so one design spans all of them continuously. */
export function canvasSize(id: RatioId, panels: number): { width: number; height: number } {
  const frame = frameSize(id)
  return { width: frame.width * clampPanels(panels), height: frame.height }
}

/** Pixel rect of each panel inside a render of the whole canvas at `scale`. */
export function panelSlices(id: RatioId, panels: number, scale: number) {
  const frame = frameSize(id)
  const width = Math.round(frame.width * scale)
  const height = Math.round(frame.height * scale)
  return Array.from({ length: clampPanels(panels) }, (_, i) => ({ x: i * width, y: 0, width, height }))
}

export function shadowCss(mode: ShadowMode, opacityPercent: number): string {
  const color = `rgba(0, 0, 0, ${opacityPercent / 100})`
  if (mode === 'spread') return `0 40px 120px ${color}`
  if (mode === 'hug') return `0 6px 18px ${color}`
  return 'none'
}

export function backgroundCss(bg: Background): string {
  if (bg.kind === 'solid') return bg.color
  if (bg.kind === 'gradient') return `linear-gradient(${bg.angle}deg, ${bg.from}, ${bg.to})`
  if (bg.kind === 'mesh') {
    const rad = ((bg.angle ?? 0) * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    const gradients = MESH_ANCHORS.map(([dx, dy, spread], i) => {
      const x = round1(50 + dx * cos - dy * sin)
      const y = round1(50 + dx * sin + dy * cos)
      return `radial-gradient(at ${x}% ${y}%, ${bg.colors[i]} 0%, transparent ${spread}%)`
    })
    return `${gradients.join(', ')} ${bg.base}`
  }
  // JSON string escaping is also valid CSS string escaping.
  if (bg.kind === 'image') return `center / cover no-repeat url(${JSON.stringify(bg.url)})`
  return 'transparent'
}

export type PatternKind = 'none' | 'dots' | 'grid' | 'diagonal' | 'cross'
export type Pattern = { kind: PatternKind; opacity: number; scale: number; color: string }

export const PATTERNS: { id: PatternKind; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'dots', label: 'Dots' },
  { id: 'grid', label: 'Grid' },
  { id: 'diagonal', label: 'Diagonal' },
  { id: 'cross', label: 'Cross' },
]

/** Crisp pure-CSS geometric pattern layer rendered above the background fill. */
export function patternLayer(
  pattern: Pattern,
): { backgroundImage: string; backgroundSize: string; opacity: number } | null {
  if (pattern.kind === 'none' || !Number.isFinite(pattern.opacity) || pattern.opacity <= 0) return null
  const opacity = Math.min(100, Math.max(0, pattern.opacity)) / 100
  const size = Math.max(8, Math.round(Number.isFinite(pattern.scale) ? pattern.scale : 32))
  const color = pattern.color

  switch (pattern.kind) {
    case 'dots': {
      const dot = Math.max(1.5, Math.round(size * 0.08 * 10) / 10)
      const feather = Math.round((dot + 0.5) * 10) / 10
      return {
        backgroundImage: `radial-gradient(circle, ${color} ${dot}px, transparent ${feather}px)`,
        backgroundSize: `${size}px ${size}px`,
        opacity,
      }
    }
    case 'grid': {
      const line = Math.max(1.5, Math.round(size * 0.05 * 10) / 10)
      return {
        backgroundImage: [
          `linear-gradient(to right, ${color} ${line}px, transparent ${line}px)`,
          `linear-gradient(to bottom, ${color} ${line}px, transparent ${line}px)`,
        ].join(', '),
        backgroundSize: `${size}px ${size}px`,
        opacity,
      }
    }
    case 'diagonal': {
      const line = Math.max(1.5, Math.round(size * 0.06 * 10) / 10)
      return {
        backgroundImage: `repeating-linear-gradient(-45deg, ${color} 0 ${line}px, transparent ${line}px ${size}px)`,
        backgroundSize: '100% 100%',
        opacity,
      }
    }
    case 'cross': {
      const half = Math.max(0.75, Math.round(size * 0.03 * 100) / 100)
      const stops = `${color} 0 ${half}px, transparent ${half}px calc(50% - ${half}px), ${color} calc(50% - ${half}px) calc(50% + ${half}px), transparent calc(50% + ${half}px) calc(100% - ${half}px), ${color} calc(100% - ${half}px) 100%`
      return {
        backgroundImage: [`linear-gradient(45deg, ${stops})`, `linear-gradient(-45deg, ${stops})`].join(', '),
        backgroundSize: `${size}px ${size}px`,
        opacity,
      }
    }
  }
}

const GRAIN_TILE_SIZE = 128

function buildGrainTileUrl(): string {
  // Deterministic Mulberry32 PRNG ensures identical grain across renders, 2x exports, and video frames.
  let seed = 0x5f3759df
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  const buckets: { fill: string; opacity: number; cmds: string[] }[] = [
    { fill: '#fff', opacity: 0.14, cmds: [] },
    { fill: '#fff', opacity: 0.26, cmds: [] },
    { fill: '#fff', opacity: 0.4, cmds: [] },
    { fill: '#000', opacity: 0.14, cmds: [] },
    { fill: '#000', opacity: 0.26, cmds: [] },
    { fill: '#000', opacity: 0.4, cmds: [] },
  ]

  const step = 4
  const cells = GRAIN_TILE_SIZE / step
  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      if (next() < 0.28) continue
      const x = gx * step + Math.floor(next() * (step - 1))
      const y = gy * step + Math.floor(next() * (step - 1))
      const w = next() < 0.72 ? 2 : 1
      const h = next() < 0.72 ? 2 : 1
      const bucketIndex = Math.floor(next() * buckets.length)
      buckets[bucketIndex].cmds.push(`M${x} ${y}h${w}v${h}h-${w}z`)
    }
  }

  const paths = buckets
    .filter((b) => b.cmds.length > 0)
    .map((b) => `<path fill="${b.fill}" fill-opacity="${b.opacity}" d="${b.cmds.join('')}"/>`)
    .join('')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${GRAIN_TILE_SIZE}" height="${GRAIN_TILE_SIZE}" viewBox="0 0 ${GRAIN_TILE_SIZE} ${GRAIN_TILE_SIZE}">${paths}</svg>`
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`
}

const GRAIN_TILE_URL = buildGrainTileUrl()

/** Deterministic monochrome photographic film grain tile safe for offline rendering and SVG foreignObject exports. */
export function grainCss(
  opacityPercent: number,
): { backgroundImage: string; backgroundSize: string; opacity: number } | null {
  if (!Number.isFinite(opacityPercent) || opacityPercent <= 0) return null
  const opacity = Math.min(100, Math.max(0, opacityPercent)) / 100
  return {
    backgroundImage: GRAIN_TILE_URL,
    backgroundSize: `${GRAIN_TILE_SIZE}px ${GRAIN_TILE_SIZE}px`,
    opacity,
  }
}

export type SceneKind = 'none' | 'blinds' | 'window' | 'vignette' | 'shapes'

export const SCENES: { id: SceneKind; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'blinds', label: 'Blinds' },
  { id: 'window', label: 'Window' },
  { id: 'vignette', label: 'Vignette' },
  { id: 'shapes', label: 'Shapes' },
]

const SHADE = 'rgba(0, 0, 0, 0.6)'

/** Procedural overlay for a scene: shadows fall in front of the device, shapes sit behind it. */
export function sceneLayer(kind: SceneKind): { background: string; blur: number; front: boolean } | null {
  switch (kind) {
    case 'blinds':
      return {
        background: `repeating-linear-gradient(115deg, transparent 0 70px, ${SHADE} 70px 140px)`,
        blur: 16,
        front: true,
      }
    case 'window':
      return {
        background: [
          `linear-gradient(90deg, transparent 46%, ${SHADE} 46% 54%, transparent 54%)`,
          `linear-gradient(0deg, transparent 46%, ${SHADE} 46% 54%, transparent 54%)`,
          `linear-gradient(110deg, ${SHADE} 0 18%, transparent 18% 78%, ${SHADE} 78%)`,
        ].join(', '),
        blur: 28,
        front: true,
      }
    case 'vignette':
      return { background: `radial-gradient(ellipse at center, transparent 45%, ${SHADE} 100%)`, blur: 0, front: true }
    case 'shapes':
      return {
        background: [
          'radial-gradient(circle at 18% 24%, rgba(255, 255, 255, 0.5) 0 11%, transparent 11.3%)',
          'radial-gradient(circle at 84% 80%, rgba(255, 255, 255, 0.3) 0 15%, transparent 15.3%)',
          'radial-gradient(circle at 86% 16%, rgba(0, 0, 0, 0.2) 0 6%, transparent 6.3%)',
        ].join(', '),
        blur: 2,
        front: false,
      }
    default:
      return null
  }
}

export type WatermarkPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'
