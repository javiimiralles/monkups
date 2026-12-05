import { describe, expect, it } from 'vitest'
import {
  MESH_PRESETS,
  PATTERNS,
  RATIOS,
  SCENES,
  backgroundCss,
  frameSize,
  grainCss,
  patternLayer,
  sceneLayer,
  shadowCss,
} from './scene'

describe('frameSize', () => {
  it('keeps the Shots default of 1920×1440 for 4:3', () => {
    expect(frameSize('4:3')).toEqual({ width: 1920, height: 1440 })
  })

  it('uses a 1920px long side for portrait and square ratios', () => {
    expect(frameSize('9:16')).toEqual({ width: 1080, height: 1920 })
    expect(frameSize('1:1')).toEqual({ width: 1920, height: 1920 })
  })

  it('offers every ratio from the spec, 4:3 first', () => {
    expect(RATIOS.map((r) => r.id)).toEqual(['4:3', '1:1', '4:5', '3:4', '2:3', '9:16', '16:9', '3:2', '5:4'])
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
