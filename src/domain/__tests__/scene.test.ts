import { describe, expect, it } from 'vitest'
import {
  MAX_PANELS,
  canvasSize,
  clampPanels,
  panelSlices,
  BATCH_PACKS,
  MESH_PRESETS,
  PATTERNS,
  RATIOS,
  RATIO_GROUPS,
  SCENES,
  backgroundCss,
  frameSize,
  getRatio,
  grainCss,
  patternLayer,
  ratioDisplayLabel,
  sceneLayer,
  shadowCss,
} from '../scene'

describe('frameSize', () => {
  it('keeps the Shots default of 1920×1440 for 4:3', () => {
    expect(frameSize('4:3')).toEqual({ width: 1920, height: 1440 })
  })

  it('uses a 1920px long side for portrait and square ratios', () => {
    expect(frameSize('9:16')).toEqual({ width: 1080, height: 1920 })
    expect(frameSize('1:1')).toEqual({ width: 1920, height: 1920 })
    expect(frameSize('4:5')).toEqual({ width: 1536, height: 1920 })
    expect(frameSize('3:4')).toEqual({ width: 1440, height: 1920 })
    expect(frameSize('2:3')).toEqual({ width: 1280, height: 1920 })
    expect(frameSize('16:9')).toEqual({ width: 1920, height: 1080 })
    expect(frameSize('3:2')).toEqual({ width: 1920, height: 1280 })
    expect(frameSize('5:4')).toEqual({ width: 1920, height: 1536 })
  })

  it('returns exact target dimensions for Social and App Store destination presets', () => {
    expect(frameSize('og')).toEqual({ width: 1200, height: 630 })
    expect(frameSize('x-post')).toEqual({ width: 1600, height: 900 })
    expect(frameSize('linkedin')).toEqual({ width: 1200, height: 627 })
    expect(frameSize('product-hunt')).toEqual({ width: 1270, height: 760 })
    expect(frameSize('app-store-iphone')).toEqual({ width: 1290, height: 2796 })
    expect(frameSize('app-store-ipad')).toEqual({ width: 2048, height: 2732 })
  })

  it('returns fresh dimension objects for presets so callers cannot mutate definitions', () => {
    const first = frameSize('og')
    first.width = 999
    expect(frameSize('og')).toEqual({ width: 1200, height: 630 })
  })

  it('keeps all 9 standard ratios in order with 4:3 first, followed by destination presets', () => {
    const standard = RATIOS.filter((r) => r.group === 'standard').map((r) => r.id)
    const social = RATIOS.filter((r) => r.group === 'social').map((r) => r.id)
    const store = RATIOS.filter((r) => r.group === 'store').map((r) => r.id)

    expect(standard).toEqual(['4:3', '1:1', '4:5', '3:4', '2:3', '9:16', '16:9', '3:2', '5:4'])
    expect(social).toEqual(['og', 'x-post', 'linkedin', 'product-hunt'])
    expect(store).toEqual(['app-store-iphone', 'app-store-ipad'])
    expect(RATIOS[0].id).toBe('4:3')
    expect(RATIO_GROUPS.map((g) => g.id)).toEqual(['standard', 'social', 'store'])
  })

  it('includes usage labels on key standard and destination presets', () => {
    expect(getRatio('1:1').usage).toBe('Instagram / Square')
    expect(getRatio('9:16').usage).toBe('Story / Reels')
    expect(getRatio('16:9').usage).toBe('YouTube / Deck')
    expect(getRatio('og').usage).toBe('Meta / Blog / Share')
    expect(getRatio('app-store-iphone').usage).toBe('6.7" display')
    expect(getRatio('app-store-ipad').usage).toBe('12.9" display')
  })

  it('formats display labels cleanly for standard ratios and named destination presets', () => {
    expect(ratioDisplayLabel('4:3')).toBe('4:3')
    expect(ratioDisplayLabel('16:9')).toBe('16:9')
    expect(ratioDisplayLabel('og')).toBe('Open Graph')
    expect(ratioDisplayLabel('x-post')).toBe('X / Twitter')
    expect(ratioDisplayLabel('app-store-iphone')).toBe('App Store iPhone')
  })
})

describe('BATCH_PACKS', () => {
  it('defines Launch, Social, and App Store packs referencing valid ratio ids', () => {
    const validIds = new Set(RATIOS.map((r) => r.id))
    expect(BATCH_PACKS.map((p) => p.id)).toEqual(['launch-pack', 'social-pack', 'app-store-pack'])
    for (const pack of BATCH_PACKS) {
      expect(pack.ratios.length).toBeGreaterThan(0)
      for (const ratioId of pack.ratios) {
        expect(validIds.has(ratioId)).toBe(true)
      }
    }
    expect(BATCH_PACKS.find((p) => p.id === 'launch-pack')?.ratios).toEqual(['og', 'x-post', 'linkedin', 'product-hunt'])
    expect(BATCH_PACKS.find((p) => p.id === 'social-pack')?.ratios).toEqual(['1:1', '4:5', '9:16', '16:9'])
    expect(BATCH_PACKS.find((p) => p.id === 'app-store-pack')?.ratios).toEqual(['app-store-iphone', 'app-store-ipad'])
  })
})

describe('shadowCss', () => {
  it('returns none for the None mode', () => {
    expect(shadowCss('none', 40)).toBe('none')
  })

  it('maps opacity percent into the shadow color', () => {
    expect(shadowCss('spread', 40)).toBe('0 40px 120px rgba(0, 0, 0, 0.4)')
    expect(shadowCss('hug', 100)).toBe('0 6px 18px rgba(0, 0, 0, 1)')
  })
})

describe('backgroundCss', () => {
  it('renders each background kind', () => {
    expect(backgroundCss({ kind: 'transparent' })).toBe('transparent')
    expect(backgroundCss({ kind: 'solid', color: '#ff0000' })).toBe('#ff0000')
    expect(backgroundCss({ kind: 'gradient', from: '#000000', to: '#ffffff', angle: 135 })).toBe(
      'linear-gradient(135deg, #000000, #ffffff)',
    )
  })
})

describe('image backgrounds', () => {
  it('covers the stage with the image, quoting the url safely', () => {
    expect(backgroundCss({ kind: 'image', url: 'blob:http://x/1', blur: 0 })).toBe(
      'center / cover no-repeat url("blob:http://x/1")',
    )
    expect(backgroundCss({ kind: 'image', url: 'a"b', blur: 0 })).toBe('center / cover no-repeat url("a\\"b")')
  })
})

describe('mesh backgrounds', () => {
  it('provides 6 curated presets with unique names and 4-color palettes', () => {
    expect(MESH_PRESETS).toHaveLength(6)
    expect(new Set(MESH_PRESETS.map((p) => p.name)).size).toBe(6)
    for (const preset of MESH_PRESETS) {
      expect(preset.base).toMatch(/^#[0-9a-fA-F]{6}$/)
      expect(preset.colors).toHaveLength(4)
      for (const c of preset.colors) expect(c).toMatch(/^#[0-9a-fA-F]{6}$/)
    }
  })

  it('layers 4 radial gradients over the base color and rotates focal points by angle', () => {
    const base = { kind: 'mesh' as const, base: '#0f172a', colors: ['#22d3ee', '#818cf8', '#c084fc', '#34d399'] as [string, string, string, string] }
    const cssDefault = backgroundCss(base)
    const cssZero = backgroundCss({ ...base, angle: 0 })
    const cssNinety = backgroundCss({ ...base, angle: 90 })
    const cssFull = backgroundCss({ ...base, angle: 360 })

    expect(cssDefault).toBe(cssZero)
    expect(cssFull).toBe(cssZero)
    expect(cssZero.match(/radial-gradient\(/g)).toHaveLength(4)
    expect(cssZero.endsWith(' #0f172a')).toBe(true)
    for (const c of base.colors) expect(cssZero).toContain(c)
    expect(cssNinety).not.toBe(cssZero)
    expect(cssNinety.match(/radial-gradient\(/g)).toHaveLength(4)
  })
})

describe('patternLayer', () => {
  it('lists every pattern with None first', () => {
    expect(PATTERNS.map((p) => p.id)).toEqual(['none', 'dots', 'grid', 'diagonal', 'cross'])
  })

  it('returns null for None or zero/negative opacity', () => {
    expect(patternLayer({ kind: 'none', opacity: 25, scale: 32, color: '#ffffff' })).toBeNull()
    expect(patternLayer({ kind: 'dots', opacity: 0, scale: 32, color: '#ffffff' })).toBeNull()
    expect(patternLayer({ kind: 'grid', opacity: -10, scale: 32, color: '#ffffff' })).toBeNull()
  })

  it('generates pure-CSS pattern layers using color, scale, and opacity', () => {
    const dots = patternLayer({ kind: 'dots', opacity: 40, scale: 24, color: '#ff00ff' })
    expect(dots).toMatchObject({ backgroundSize: '24px 24px', opacity: 0.4 })
    expect(dots?.backgroundImage).toContain('radial-gradient(')
    expect(dots?.backgroundImage).toContain('#ff00ff')

    const grid = patternLayer({ kind: 'grid', opacity: 50, scale: 40, color: '#112233' })
    expect(grid).toMatchObject({ backgroundSize: '40px 40px', opacity: 0.5 })
    expect(grid?.backgroundImage).toContain('linear-gradient(to right,')
    expect(grid?.backgroundImage).toContain('linear-gradient(to bottom,')

    const diagonal = patternLayer({ kind: 'diagonal', opacity: 120, scale: 48, color: '#abcdef' })
    expect(diagonal).toMatchObject({ backgroundSize: '100% 100%', opacity: 1 })
    expect(diagonal?.backgroundImage).toContain('repeating-linear-gradient(-45deg,')
    expect(diagonal?.backgroundImage).toContain('48px')

    const cross = patternLayer({ kind: 'cross', opacity: 30, scale: 32, color: '#ffffff' })
    expect(cross).toMatchObject({ backgroundSize: '32px 32px', opacity: 0.3 })
    expect(cross?.backgroundImage).toContain('linear-gradient(45deg,')
    expect(cross?.backgroundImage).toContain('linear-gradient(-45deg,')
  })
})

describe('grainCss', () => {
  it('returns null when grain is zero, negative, or non-finite', () => {
    expect(grainCss(0)).toBeNull()
    expect(grainCss(-5)).toBeNull()
    expect(grainCss(Number.NaN)).toBeNull()
  })

  it('returns a deterministic offline SVG data URI tile with clamped opacity', () => {
    const a = grainCss(35)
    const b = grainCss(35)
    expect(a).not.toBeNull()
    expect(a).toEqual(b)
    expect(a?.opacity).toBe(0.35)
    expect(a?.backgroundImage).toMatch(/^url\("data:image\/svg\+xml;utf8,/)
    expect(a?.backgroundSize).toBe('128px 128px')
    expect(grainCss(150)?.opacity).toBe(1)
  })
})

describe('sceneLayer', () => {
  it('has no layer for None', () => {
    expect(sceneLayer('none')).toBeNull()
  })

  it('casts shadow overlays in front of the device and shapes behind it', () => {
    expect(sceneLayer('blinds')?.front).toBe(true)
    expect(sceneLayer('window')?.front).toBe(true)
    expect(sceneLayer('vignette')?.front).toBe(true)
    expect(sceneLayer('shapes')?.front).toBe(false)
  })

  it('lists every scene with None first', () => {
    expect(SCENES.map((s) => s.id)).toEqual(['none', 'blinds', 'window', 'vignette', 'shapes'])
  })
})

describe('panoramic panels', () => {
  it('keeps the canvas at the frame size with one panel', () => {
    for (const id of ['4:3', 'app-store-iphone', 'og'] as const) expect(canvasSize(id, 1)).toEqual(frameSize(id))
  })

  it('makes the canvas N panels wide at the same height', () => {
    expect(canvasSize('app-store-iphone', 5)).toEqual({ width: 1290 * 5, height: 2796 })
    expect(canvasSize('9:16', 3)).toEqual({ width: 1080 * 3, height: 1920 })
  })

  it('clamps the panel count to 1..10 whole panels', () => {
    expect(clampPanels(0)).toBe(1)
    expect(clampPanels(12)).toBe(MAX_PANELS)
    expect(clampPanels(2.6)).toBe(3)
    expect(clampPanels(Number.NaN)).toBe(1)
    expect(clampPanels(undefined)).toBe(1)
  })

  it('slices a render of the whole canvas into one rect per panel at the export scale', () => {
    expect(panelSlices('app-store-iphone', 3, 2)).toEqual([
      { x: 0, y: 0, width: 2580, height: 5592 },
      { x: 2580, y: 0, width: 2580, height: 5592 },
      { x: 5160, y: 0, width: 2580, height: 5592 },
    ])
    expect(panelSlices('4:3', 1, 1)).toEqual([{ x: 0, y: 0, width: 1920, height: 1440 }])
  })
})
