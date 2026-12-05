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

const LONG_SIDE = 1920

export function frameSize(id: RatioId): { width: number; height: number } {
  const preset = RATIO_BY_ID.get(id)
  if (preset?.size) return { ...preset.size }
  const [w, h] = id.split(':').map(Number)
  return w >= h
    ? { width: LONG_SIDE, height: Math.round((LONG_SIDE * h) / w) }
    : { width: Math.round((LONG_SIDE * w) / h), height: LONG_SIDE }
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
  // JSON string escaping is also valid CSS string escaping.
  if (bg.kind === 'image') return `center / cover no-repeat url(${JSON.stringify(bg.url)})`
  return 'transparent'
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
