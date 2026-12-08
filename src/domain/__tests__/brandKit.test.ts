import { describe, expect, it } from 'vitest'
import {
  applyBrandKit,
  applyCustomTemplate,
  extractBrandKitDraft,
  type BrandKitRecord,
  type CustomTemplateRecord,
} from '../brandKit'
import { FONTS, newOverlay, type ButtonOverlay, type LogoOverlay, type TextOverlay } from '../overlays'
import { DEFAULT_SETTINGS, newScreen, type Settings } from '../project'
import { GRADIENT_PRESETS } from '../scene'

describe('extractBrandKitDraft', () => {
  it('extracts primary and secondary colors from a gradient background', () => {
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      background: { kind: 'gradient', from: '#112233', to: '#445566', angle: 90 },
      watermark: { text: 'acme.io', position: 'top-left', opacity: 85 },
    }
    expect(extractBrandKitDraft(settings)).toEqual({
      colors: { primary: '#112233', secondary: '#445566' },
      font: FONTS[0].id,
      watermark: { text: 'acme.io', position: 'top-left', opacity: 85 },
    })
  })

  it('extracts primary and secondary colors from a solid background', () => {
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      background: { kind: 'solid', color: '#223344' },
    }
    expect(extractBrandKitDraft(settings).colors).toEqual({
      primary: '#223344',
      secondary: '#223344',
    })
  })

  it('falls back to default gradient colors for transparent or image backgrounds', () => {
    const transparent: Settings = { ...DEFAULT_SETTINGS, background: { kind: 'transparent' } }
    const image: Settings = { ...DEFAULT_SETTINGS, background: { kind: 'image', url: 'https://example.com/bg.jpg', blur: 0 } }
    const expected = { primary: GRADIENT_PRESETS[0][0], secondary: GRADIENT_PRESETS[0][1] }

    expect(extractBrandKitDraft(transparent).colors).toEqual(expected)
    expect(extractBrandKitDraft(image).colors).toEqual(expected)
  })

  it('picks the font from the first text or button overlay, skipping leading logos', () => {
    const logo = newOverlay('logo', { src: 'blob:logo', size: { width: 100, height: 50 } })
    const btn = { ...(newOverlay('button') as ButtonOverlay), font: 'space-grotesk' as const }
    const txt = { ...(newOverlay('text') as TextOverlay), font: 'fraunces' as const }
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      overlays: [logo, btn, txt],
    }

    expect(extractBrandKitDraft(settings).font).toBe('space-grotesk')
  })

  it('returns an independent copy of watermark settings', () => {
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      watermark: { text: 'brand.dev', position: 'bottom-left', opacity: 55 },
    }
    const draft = extractBrandKitDraft(settings)
    draft.watermark.text = 'changed'
    expect(settings.watermark.text).toBe('brand.dev')
  })
})

describe('applyCustomTemplate', () => {
  const makeRecord = (settings: Settings, overrides: Partial<CustomTemplateRecord> = {}): CustomTemplateRecord => ({
    id: 'tpl-1',
    name: 'My Template',
    updatedAt: 100,
    settings,
    ...overrides,
  })

  it('preserves current screen ids so existing screenshot media stays intact', () => {
    const currentScreens = [
      newScreen('screenshot', 'existing-a'),
      newScreen('screenshot', 'existing-b'),
    ]
    const templateSettings: Settings = {
      ...DEFAULT_SETTINGS,
      ratio: '16:9',
      screens: [
        { ...newScreen('iphone-17-pro', 'saved-1'), dx: 12, dy: -4, scale: 0.9, angle: 'three-quarter-left', color: 'space-black' },
        { ...newScreen('ipad-pro-13', 'saved-2'), dx: -8, dy: 6, scale: 1.1 },
        { ...newScreen('macbook-pro-14', 'saved-3'), dx: 0, dy: 0, scale: 1 },
      ],
    }

    const result = applyCustomTemplate(makeRecord(templateSettings), currentScreens, [])
    expect(result.ratio).toBe('16:9')
    expect(result.screens).toHaveLength(3)
    expect(result.screens[0]).toMatchObject({
      id: 'existing-a',
      deviceId: 'iphone-17-pro',
      dx: 12,
      dy: -4,
      scale: 0.9,
      angle: 'three-quarter-left',
      color: 'space-black',
    })
    expect(result.screens[1]).toMatchObject({
      id: 'existing-b',
      deviceId: 'ipad-pro-13',
      dx: -8,
      dy: 6,
      scale: 1.1,
    })
    expect(result.screens[2].deviceId).toBe('macbook-pro-14')
    expect(result.screens[2].id).not.toBe('saved-3')
  })

  it('keeps extra current screens when the template has fewer screens', () => {
    const currentScreens = [
      newScreen('screenshot', 's1'),
      newScreen('screenshot', 's2'),
    ]
    const templateSettings: Settings = {
      ...DEFAULT_SETTINGS,
      screens: [newScreen('chrome-dark', 'saved-only')],
    }

    const result = applyCustomTemplate(makeRecord(templateSettings), currentScreens, [])
    expect(result.screens.map((s) => [s.id, s.deviceId])).toEqual([
      ['s1', 'chrome-dark'],
      ['s2', 'chrome-dark'],
    ])
  })

  it('assigns fresh UUIDs to template overlays and resolves logo and background asset URLs', () => {
    const savedText: TextOverlay = { ...(newOverlay('text') as TextOverlay), id: 'old-text', text: 'Ship faster' }
    const savedLogo: LogoOverlay = {
      ...newOverlay('logo', { src: 'blob:dead-logo', size: { width: 200, height: 80 } }),
      id: 'old-logo',
    }
    const templateSettings: Settings = {
      ...DEFAULT_SETTINGS,
      background: { kind: 'image', url: 'blob:dead-bg', blur: 8 },
      overlays: [savedText, savedLogo],
    }

    const result = applyCustomTemplate(makeRecord(templateSettings), [newScreen('screenshot', 's1')], [], {
      backgroundUrl: 'blob:fresh-bg',
      overlayUrls: { 'old-logo': 'blob:fresh-logo' },
    })

    expect(result.background).toEqual({ kind: 'image', url: 'blob:fresh-bg', blur: 8 })
    expect(result.overlays).toHaveLength(2)
    expect(result.overlays[0].id).not.toBe('old-text')
    expect(result.overlays[0]).toMatchObject({ kind: 'text', text: 'Ship faster' })
    expect(result.overlays[1].id).not.toBe('old-logo')
    expect(result.overlays[1]).toMatchObject({
      kind: 'logo',
      src: 'blob:fresh-logo',
      size: { width: 200, height: 80 },
    })
  })

  it('clears dead blob logo URLs when no resolved asset is supplied, while keeping remote URLs', () => {
    const deadLogo: LogoOverlay = {
      ...newOverlay('logo', { src: 'blob:dead', size: { width: 50, height: 50 } }),
      id: 'logo-blob',
    }
    const remoteLogo: LogoOverlay = {
      ...newOverlay('logo', { src: 'https://cdn.example.com/logo.svg', size: { width: 60, height: 30 } }),
      id: 'logo-remote',
    }
    const templateSettings: Settings = {
      ...DEFAULT_SETTINGS,
      background: { kind: 'image', url: 'https://images.unsplash.com/photo', blur: 0 },
      overlays: [deadLogo, remoteLogo],
    }

    const result = applyCustomTemplate(makeRecord(templateSettings), [], [])
    expect(result.background).toEqual({ kind: 'image', url: 'https://images.unsplash.com/photo', blur: 0 })
    expect((result.overlays[0] as LogoOverlay).src).toBe('')
    expect((result.overlays[1] as LogoOverlay).src).toBe('https://cdn.example.com/logo.svg')
  })

  it('preserves current overlays when the custom template has none', () => {
    const existing = [newOverlay('text')]
    const templateSettings: Settings = {
      ...DEFAULT_SETTINGS,
      frameStyle: 'glass-light',
      overlays: [],
    }

    const result = applyCustomTemplate(makeRecord(templateSettings), [newScreen('screenshot', 's1')], existing)
    expect(result.frameStyle).toBe('glass-light')
    expect(result.overlays).toBe(existing)
  })
})

describe('applyBrandKit', () => {
  const kit: BrandKitRecord = {
    id: 'kit-1',
    name: 'Acme',
    updatedAt: 200,
    colors: { primary: '#0f766e', secondary: '#14b8a6' },
    font: 'dm-sans',
    watermark: { text: 'acme.io', position: 'bottom-right', opacity: 80 },
  }

  it('applies gradient colors, preserves existing gradient angle, updates text/button fonts and button fill, and sets watermark', () => {
    const text = { ...newOverlay('text'), id: 't1', font: 'inter' as const }
    const button = { ...newOverlay('button'), id: 'b1', font: 'fraunces' as const, fill: '#ffffff' }
    const current: Settings = {
      ...DEFAULT_SETTINGS,
      ratio: '16:9',
      screens: [newScreen('iphone-17-pro', 'keep-me')],
      background: { kind: 'gradient', from: '#000000', to: '#111111', angle: 210 },
      overlays: [text, button],
    }

    const result = applyBrandKit(current, kit)

    expect(result.background).toEqual({
      kind: 'gradient',
      from: '#0f766e',
      to: '#14b8a6',
      angle: 210,
    })
    expect(result.watermark).toEqual({ text: 'acme.io', position: 'bottom-right', opacity: 80 })
    expect(result.overlays[0]).toMatchObject({ id: 't1', kind: 'text', font: 'dm-sans' })
    expect(result.overlays[1]).toMatchObject({ id: 'b1', kind: 'button', font: 'dm-sans', fill: '#0f766e' })
    expect(result.screens).toEqual(current.screens)
    expect(result.ratio).toBe('16:9')
  })

  it('defaults gradient angle to 135 when current background is not a gradient', () => {
    const current: Settings = {
      ...DEFAULT_SETTINGS,
      background: { kind: 'solid', color: '#ffffff' },
    }
    const result = applyBrandKit(current, kit)
    expect(result.background).toEqual({
      kind: 'gradient',
      from: '#0f766e',
      to: '#14b8a6',
      angle: 135,
    })
  })

  it('appends a new top-left logo overlay when kit has a logo and none exists yet', () => {
    const kitWithLogo: BrandKitRecord = {
      ...kit,
      logo: { blob: new Blob(['logo']), size: { width: 400, height: 120 } },
    }
    const current: Settings = {
      ...DEFAULT_SETTINGS,
      overlays: [newOverlay('text')],
    }

    const result = applyBrandKit(current, kitWithLogo, 'blob:kit-logo')
    expect(result.overlays).toHaveLength(2)
    expect(result.overlays[1]).toMatchObject({
      kind: 'logo',
      src: 'blob:kit-logo',
      size: { width: 400, height: 120 },
      x: 5,
      y: 5,
      width: 12,
    })
  })

  it('replaces only the first existing logo overlay src and size, preserving its placement and other logos', () => {
    const firstLogo: LogoOverlay = {
      ...newOverlay('logo', { src: 'blob:old-1', size: { width: 100, height: 100 } }),
      id: 'logo-1',
      x: 15,
      y: 20,
      width: 18,
    }
    const secondLogo: LogoOverlay = {
      ...newOverlay('logo', { src: 'blob:old-2', size: { width: 80, height: 80 } }),
      id: 'logo-2',
      x: 70,
      y: 80,
      width: 10,
    }
    const kitWithLogo: BrandKitRecord = {
      ...kit,
      logo: { blob: new Blob(['logo']), size: { width: 320, height: 160 } },
    }
    const current: Settings = {
      ...DEFAULT_SETTINGS,
      overlays: [firstLogo, secondLogo],
    }

    const result = applyBrandKit(current, kitWithLogo, 'blob:new-logo')
    expect(result.overlays).toHaveLength(2)
    expect(result.overlays[0]).toMatchObject({
      id: 'logo-1',
      kind: 'logo',
      src: 'blob:new-logo',
      size: { width: 320, height: 160 },
      x: 15,
      y: 20,
      width: 18,
    })
    expect(result.overlays[1]).toEqual(secondLogo)
  })

  it('does not add or modify logos when logoUrl is omitted even if kit has a logo blob', () => {
    const existingLogo = newOverlay('logo', { src: 'blob:keep', size: { width: 50, height: 50 } })
    const kitWithLogo: BrandKitRecord = {
      ...kit,
      logo: { blob: new Blob(['logo']), size: { width: 320, height: 160 } },
    }
    const current: Settings = {
      ...DEFAULT_SETTINGS,
      overlays: [existingLogo],
    }

    const result = applyBrandKit(current, kitWithLogo)
    expect(result.overlays).toEqual([existingLogo])
  })
})
