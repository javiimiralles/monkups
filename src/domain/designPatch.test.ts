import { describe, expect, it } from 'vitest'
import { DesignPatchSchema, applyDesignPatch, describeDesign } from './designPatch'
import { newOverlay } from './overlays'
import { DEFAULT_SETTINGS, newScreen, type Settings } from './project'

const logo = { ...newOverlay('logo', { src: 'blob:logo', size: { width: 10, height: 5 } }), id: 'logo' }
const text = { ...newOverlay('text'), id: 'title', text: 'Old' }
const design: Settings = {
  ...DEFAULT_SETTINGS,
  screens: [newScreen('iphone-16', 'a'), { ...newScreen('screenshot', 'b'), scale: 0.8 }],
  overlays: [logo, text],
}

const parse = (input: unknown) => DesignPatchSchema.parse(input)

describe('DesignPatchSchema', () => {
  it('rejects unknown devices, keys and colours', () => {
    expect(DesignPatchSchema.safeParse({ screens: [{ deviceId: 'nokia' }] }).success).toBe(false)
    expect(DesignPatchSchema.safeParse({ wallpaper: 'red' }).success).toBe(false)
    expect(DesignPatchSchema.safeParse({ background: { kind: 'solid', color: 'red' } }).success).toBe(false)
    expect(DesignPatchSchema.safeParse({ background: { kind: 'image', url: 'x' } }).success).toBe(false)
    const twice = { kind: 'text', id: 'title' }
    expect(DesignPatchSchema.safeParse({ overlays: [twice, twice] }).success).toBe(false)
  })

  it('validates browserUrl and browserTitle length limits', () => {
    expect(
      DesignPatchSchema.safeParse({
        screens: [{ deviceId: 'chrome-light', browserUrl: 'https://example.com', browserTitle: 'Home' }],
      }).success,
    ).toBe(true)
    expect(
      DesignPatchSchema.safeParse({
        screens: [{ deviceId: 'safari-light', browserUrl: 'x'.repeat(121) }],
      }).success,
    ).toBe(false)
    expect(
      DesignPatchSchema.safeParse({
        screens: [{ deviceId: 'chrome-dark', browserTitle: 'x'.repeat(81) }],
      }).success,
    ).toBe(false)
  })

  it('validates 3D camera orbit and laptop lidAngle bounds', () => {
    expect(
      DesignPatchSchema.safeParse({
        screens: [{ deviceId: 'laptop-3d', camera: { azimuth: -45, elevation: 30 }, lidAngle: 120 }],
      }).success,
    ).toBe(true)
    expect(
      DesignPatchSchema.safeParse({
        screens: [{ deviceId: 'laptop-3d', camera: { azimuth: 200, elevation: 10 } }],
      }).success,
    ).toBe(false)
    expect(
      DesignPatchSchema.safeParse({
        screens: [{ deviceId: 'phone-3d', camera: { azimuth: 0, elevation: 90 } }],
      }).success,
    ).toBe(false)
    expect(
      DesignPatchSchema.safeParse({
        screens: [{ deviceId: 'laptop-3d', lidAngle: 145 }],
      }).success,
    ).toBe(false)
    expect(
      DesignPatchSchema.safeParse({
        screens: [{ deviceId: 'laptop-3d', lidAngle: -5 }],
      }).success,
    ).toBe(false)
  })
})

describe('applyDesignPatch', () => {
  it('keeps every key the patch leaves out', () => {
    const out = applyDesignPatch(design, parse({ ratio: '16:9' }))
    expect(out).toEqual({ ...design, ratio: '16:9' })
  })

  it('maps screens by index, keeping ids and unspecified placement', () => {
    const out = applyDesignPatch(design, parse({ screens: [{ deviceId: 'laptop-3d' }, { deviceId: 'phone-3d', dx: 5 }] }))
    expect(out.screens.map((s) => [s.id, s.deviceId])).toEqual([
      ['a', 'laptop-3d'],
      ['b', 'phone-3d'],
    ])
    expect(out.screens[1]).toMatchObject({ scale: 0.8, dx: 5 })
  })

  it('removes extra screens and adds new ones with fresh ids', () => {
    expect(applyDesignPatch(design, parse({ screens: [{ deviceId: 'iphone-16' }] })).screens.map((s) => s.id)).toEqual(['a'])
    const grown = applyDesignPatch(design, parse({ screens: Array(3).fill({ deviceId: 'iphone-16' }) })).screens
    expect(grown).toHaveLength(3)
    expect(grown[2].id).not.toMatch(/^(a|b)$/)
  })

  it('updates listed overlays, adds new ones, drops missing ones and keeps logos', () => {
    const out = applyDesignPatch(
      design,
      parse({ overlays: [{ kind: 'text', id: 'title', text: 'New' }, { kind: 'button', text: 'Get it' }] }),
    )
    expect(out.overlays[0]).toBe(logo)
    expect(out.overlays[1]).toEqual({ ...text, text: 'New' })
    expect(out.overlays[2]).toMatchObject({ kind: 'button', text: 'Get it', fill: '#ffffff' })
    expect(applyDesignPatch(design, parse({ overlays: [] })).overlays).toEqual([logo])
  })

  it('applies, preserves, and clears browserUrl and browserTitle on screens', () => {
    const set = applyDesignPatch(
      design,
      parse({
        screens: [
          { deviceId: 'chrome-light', browserUrl: 'https://monkups.app', browserTitle: 'Monkups' },
          { deviceId: 'safari-dark', browserUrl: 'https://example.com' },
        ],
      }),
    )
    expect(set.screens[0]).toMatchObject({
      id: 'a',
      deviceId: 'chrome-light',
      browserUrl: 'https://monkups.app',
      browserTitle: 'Monkups',
    })
    expect(set.screens[1]).toMatchObject({
      id: 'b',
      deviceId: 'safari-dark',
      browserUrl: 'https://example.com',
    })

    const kept = applyDesignPatch(set, parse({ screens: [{ deviceId: 'chrome-dark' }, { deviceId: 'safari-light', browserUrl: '' }] }))
    expect(kept.screens[0]).toMatchObject({ browserUrl: 'https://monkups.app', browserTitle: 'Monkups' })
    expect(kept.screens[1].browserUrl).toBe('')
  })

  it('applies, preserves, and resets 3D camera and lidAngle on screens', () => {
    const custom = applyDesignPatch(
      design,
      parse({
        screens: [{ deviceId: 'laptop-3d', camera: { azimuth: 42, elevation: 24 }, lidAngle: 125 }],
      }),
    )
    expect(custom.screens[0]).toMatchObject({
      deviceId: 'laptop-3d',
      camera: { azimuth: 42, elevation: 24 },
      lidAngle: 125,
    })

    // Unrelated updates keep custom camera and lidAngle intact.
    const recolored = applyDesignPatch(custom, parse({ screens: [{ deviceId: 'laptop-3d', color: 'space-black' }] }))
    expect(recolored.screens[0]).toMatchObject({
      color: 'space-black',
      camera: { azimuth: 42, elevation: 24 },
      lidAngle: 125,
    })

    // Switching to an angle preset without passing camera clears the stale custom camera.
    const resetAngle = applyDesignPatch(recolored, parse({ screens: [{ deviceId: 'laptop-3d', angle: 'top' }] }))
    expect(resetAngle.screens[0].angle).toBe('top')
    expect(resetAngle.screens[0].camera).toBeUndefined()
    expect(resetAngle.screens[0].lidAngle).toBe(125)
  })
})

describe('describeDesign', () => {
  it('hides blob URLs and reports screen images', () => {
    const out = describeDesign(
      { ...design, background: { kind: 'image', url: 'blob:bg', blur: 2 } },
      { a: { size: { width: 1206, height: 2622 } } },
    )
    expect(out.screens.map((s) => s.image)).toEqual(['1206x2622', null])
    expect(JSON.stringify(out)).not.toContain('blob:')
  })

  it('includes browserUrl and browserTitle on described screens', () => {
    const withBrowser = applyDesignPatch(
      design,
      parse({ screens: [{ deviceId: 'chrome-light', browserUrl: 'https://monkups.app', browserTitle: 'Docs' }] }),
    )
    const out = describeDesign(withBrowser, {})
    expect(out.screens[0]).toMatchObject({ browserUrl: 'https://monkups.app', browserTitle: 'Docs' })
  })

  it('includes 3D camera and lidAngle on described screens', () => {
    const with3d = applyDesignPatch(
      design,
      parse({ screens: [{ deviceId: 'laptop-3d', camera: { azimuth: -30, elevation: 20 }, lidAngle: 95 }] }),
    )
    const out = describeDesign(with3d, {})
    expect(out.screens[0]).toMatchObject({ camera: { azimuth: -30, elevation: 20 }, lidAngle: 95 })
  })
})
