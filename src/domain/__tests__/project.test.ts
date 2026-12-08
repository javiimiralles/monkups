import { describe, expect, it } from 'vitest'
import { DEVICES } from '../devices'
import {
  DEFAULT_SETTINGS,
  TEMPLATES,
  applyTemplate,
  pickSettings,
  restoreSettings,
  savedMedia,
  sortProjects,
  type ProjectRecord,
  type Settings,
} from '../project'

describe('pickSettings', () => {
  it('keeps only the persistable design settings', () => {
    const state = { ...DEFAULT_SETTINGS, mediaUrl: 'blob:x', exportScale: 2, set: () => {} }
    expect(pickSettings(state)).toEqual(DEFAULT_SETTINGS)
  })
})

describe('applyTemplate', () => {
  it('starts from the defaults so earlier tweaks do not leak into a template', () => {
    const tilted = TEMPLATES.find((t) => t.id === 'tilted-iphone')!
    const minimal = TEMPLATES.find((t) => t.id === 'clean-gradient')!
    expect(applyTemplate(tilted).rotation).not.toEqual({ x: 0, y: 0, z: 0 })
    expect(applyTemplate(minimal).rotation).toEqual({ x: 0, y: 0, z: 0 })
  })

  it('maps the legacy deviceId shorthand to a single screen', () => {
    const settings = applyTemplate({ id: 't', name: 'T', settings: { deviceId: 'iphone-16' } })
    expect(settings.screens).toHaveLength(1)
    expect(settings.screens[0]).toMatchObject({ deviceId: 'iphone-16', dx: 0, dy: 0, scale: 1 })
    expect(settings).not.toHaveProperty('deviceId')
  })

  it('keeps the ids of the current screens so their media survives', () => {
    const current = [
      { id: 'a', deviceId: 'screenshot', dx: 5, dy: 5, scale: 1.2, angle: 'front' as const, color: 'silver' as const },
      { id: 'b', deviceId: 'screenshot', dx: 0, dy: 0, scale: 1, angle: 'front' as const, color: 'silver' as const },
    ]
    const trio = TEMPLATES.find((t) => t.id === 'app-trio')!
    const three = applyTemplate(trio, current).screens
    expect(three.map((s) => s.id).slice(0, 2)).toEqual(['a', 'b'])
    expect(three).toHaveLength(3)
    expect(three.every((s) => s.deviceId === 'iphone-17-pro' && s.dx === 0 && s.scale === 1)).toBe(true)
    const single = applyTemplate(TEMPLATES.find((t) => t.id === 'dark-browser')!, current).screens
    expect(single.map((s) => [s.id, s.deviceId])).toEqual([
      ['a', 'chrome-dark'],
      ['b', 'chrome-dark'],
    ])
  })

  it('applies template browserUrl and browserTitle without leaking earlier browser text', () => {
    const current = [
      {
        id: 'a',
        deviceId: 'chrome-light',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'front' as const,
        color: 'silver' as const,
        browserUrl: 'https://old.example.com',
        browserTitle: 'Old Tab',
      },
    ]
    const withChromeText = applyTemplate(
      {
        id: 'browser-demo',
        name: 'Browser Demo',
        settings: {
          screens: [{ deviceId: 'chrome-dark', browserUrl: 'https://monkups.app', browserTitle: 'Monkups' }],
        },
      },
      current,
    )
    expect(withChromeText.screens[0]).toMatchObject({
      id: 'a',
      deviceId: 'chrome-dark',
      browserUrl: 'https://monkups.app',
      browserTitle: 'Monkups',
    })

    const plainBrowser = applyTemplate(TEMPLATES.find((t) => t.id === 'dark-browser')!, current)
    expect(plainBrowser.screens[0].browserUrl).toBeUndefined()
    expect(plainBrowser.screens[0].browserTitle).toBeUndefined()
  })

  it('applies template 3D camera and lidAngle without leaking earlier custom camera values', () => {
    const current = [
      {
        id: 'a',
        deviceId: 'laptop-3d',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'front' as const,
        color: 'silver' as const,
        camera: { azimuth: 55, elevation: 30 },
        lidAngle: 80,
      },
    ]
    const customTemplate = applyTemplate(
      {
        id: 'custom-3d',
        name: 'Custom 3D',
        settings: {
          screens: [{ deviceId: 'laptop-3d', camera: { azimuth: -20, elevation: 15 }, lidAngle: 120 }],
        },
      },
      current,
    )
    expect(customTemplate.screens[0]).toMatchObject({
      id: 'a',
      deviceId: 'laptop-3d',
      camera: { azimuth: -20, elevation: 15 },
      lidAngle: 120,
    })

    const hero = applyTemplate(TEMPLATES.find((t) => t.id === 'laptop-hero-3d')!, current)
    expect(hero.screens[0].camera).toBeUndefined()
    expect(hero.screens[0].lidAngle).toBeUndefined()
  })

  it('applies template framing fields without leaking earlier framing into plain templates', () => {
    const current = [
      {
        id: 'a',
        deviceId: 'iphone-17-pro',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'front' as const,
        color: 'silver' as const,
        mediaFit: 'contain' as const,
        mediaPosX: 20,
        mediaPosY: 80,
        mediaZoom: 1.8,
      },
    ]
    const framed = applyTemplate(
      {
        id: 'framed-demo',
        name: 'Framed Demo',
        settings: {
          screens: [{ deviceId: 'phone-3d', mediaFit: 'contain', mediaPosX: 30, mediaPosY: 40, mediaZoom: 1.5 }],
        },
      },
      current,
    )
    expect(framed.screens[0]).toMatchObject({
      id: 'a',
      deviceId: 'phone-3d',
      mediaFit: 'contain',
      mediaPosX: 30,
      mediaPosY: 40,
      mediaZoom: 1.5,
    })

    const plain = applyTemplate(TEMPLATES.find((t) => t.id === 'clean-gradient')!, current)
    expect(plain.screens[0].mediaFit).toBeUndefined()
    expect(plain.screens[0].mediaPosX).toBeUndefined()
    expect(plain.screens[0].mediaPosY).toBeUndefined()
    expect(plain.screens[0].mediaZoom).toBeUndefined()
  })

  it('applies template orientation and clay finishes without leaking them into plain templates', () => {
    const current = [
      {
        id: 'a',
        deviceId: 'phone-3d',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'front' as const,
        color: 'clay-light' as const,
        orientation: 'landscape' as const,
      },
    ]
    const clayTemplate = applyTemplate(
      {
        id: 'clay-phone',
        name: 'Clay Phone',
        settings: {
          screens: [{ deviceId: 'phone-3d', color: 'matte-sand', orientation: 'landscape' }],
        },
      },
      current,
    )
    expect(clayTemplate.screens[0]).toMatchObject({
      id: 'a',
      deviceId: 'phone-3d',
      color: 'matte-sand',
      orientation: 'landscape',
    })

    const plain = applyTemplate(TEMPLATES.find((t) => t.id === 'clean-gradient')!, current)
    expect(plain.screens[0].orientation).toBeUndefined()
    expect(plain.screens[0].color).toBe('silver')
  })
})

describe('TEMPLATES', () => {
  it('puts a 3D laptop and a 3D phone on one 16:9 canvas', () => {
    const t = TEMPLATES.find((x) => x.id === 'laptop-phone-3d')!
    const settings = applyTemplate(t)
    expect(settings.ratio).toBe('16:9')
    expect(settings.screens.map((s) => s.deviceId)).toEqual(['laptop-3d', 'phone-3d'])
  })

  it('gives template screens without an angle the defaults', () => {
    for (const t of TEMPLATES)
      for (const s of applyTemplate(t).screens) {
        expect(s.angle).toBeTruthy()
        expect(s.color).toBeTruthy()
      }
    const hero = applyTemplate(TEMPLATES.find((x) => x.id === 'laptop-hero-3d')!)
    expect(hero.screens[0]).toMatchObject({ deviceId: 'laptop-3d', angle: 'three-quarter-left' })
  })

  it('has unique ids and only uses known devices', () => {
    const ids = TEMPLATES.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    const known = new Set(DEVICES.map((d) => d.id))
    for (const t of TEMPLATES) for (const s of applyTemplate(t).screens) expect(known.has(s.deviceId)).toBe(true)
  })
})

describe('restoreSettings', () => {
  it('turns a project saved before multi-screen into one screen with its device', () => {
    const { screens, layout, ...rest } = DEFAULT_SETTINGS
    const legacy = { ...rest, deviceId: 'macbook-pro-14' } as unknown as Partial<Settings>
    const restored = restoreSettings(legacy)
    expect(restored.screens).toEqual([
      { id: 'screen-1', deviceId: 'macbook-pro-14', dx: 0, dy: 0, scale: 1, angle: 'front', color: 'silver' },
    ])
    expect(restored.layout).toEqual(DEFAULT_SETTINGS.layout)
    expect(restored).not.toHaveProperty('deviceId')
  })

  it('keeps saved screens as they are', () => {
    const screens = [
      { id: 'x', deviceId: 'laptop-3d', dx: 1, dy: 2, scale: 0.8, angle: 'top' as const, color: 'space-black' as const },
      { id: 'y', deviceId: 'phone-3d', dx: 0, dy: 0, scale: 1, angle: 'low-hero' as const, color: 'silver' as const },
    ]
    expect(restoreSettings({ screens }).screens).toEqual(screens)
  })

  it('gives screens saved before realistic devices the default angle and colour', () => {
    const old = [{ id: 'x', deviceId: 'iphone-16', dx: 1, dy: 2, scale: 0.8 }] as Settings['screens']
    expect(restoreSettings({ screens: old }).screens).toEqual([{ ...old[0], angle: 'front', color: 'silver' }])
  })

  it('restores saved browserUrl and browserTitle and keeps older screens without them unchanged', () => {
    const withText = [
      {
        id: 'b1',
        deviceId: 'chrome-light',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'front' as const,
        color: 'silver' as const,
        browserUrl: 'https://docs.example.com',
        browserTitle: 'Documentation',
      },
      {
        id: 'b2',
        deviceId: 'safari-dark',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'front' as const,
        color: 'silver' as const,
      },
    ]
    const restored = restoreSettings({ screens: withText }).screens
    expect(restored).toEqual(withText)
    expect(restored[0].browserUrl).toBe('https://docs.example.com')
    expect(restored[0].browserTitle).toBe('Documentation')
    expect(restored[1].browserUrl).toBeUndefined()
    expect(restored[1].browserTitle).toBeUndefined()
  })

  it('restores saved 3D camera and lidAngle while keeping older screens without them unchanged', () => {
    const screens = [
      {
        id: 'c1',
        deviceId: 'laptop-3d',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'three-quarter-left' as const,
        color: 'space-black' as const,
        camera: { azimuth: -45, elevation: 28 },
        lidAngle: 118,
      },
      {
        id: 'c2',
        deviceId: 'phone-3d',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'front' as const,
        color: 'silver' as const,
      },
    ]
    const restored = restoreSettings({ screens }).screens
    expect(restored).toEqual(screens)
    expect(restored[0].camera).toEqual({ azimuth: -45, elevation: 28 })
    expect(restored[0].lidAngle).toBe(118)
    expect(restored[1].camera).toBeUndefined()
    expect(restored[1].lidAngle).toBeUndefined()
  })

  it('restores saved media framing settings and leaves legacy screens without them unchanged', () => {
    const saved = [
      {
        id: 'f1',
        deviceId: 'iphone-17-pro',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'front' as const,
        color: 'silver' as const,
        mediaFit: 'contain' as const,
        mediaPosX: 25,
        mediaPosY: 75,
        mediaZoom: 2.2,
      },
      {
        id: 'f2',
        deviceId: 'macbook-pro-14',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'front' as const,
        color: 'silver' as const,
      },
    ]
    const restored = restoreSettings({ screens: saved }).screens
    expect(restored).toEqual(saved)
    expect(restored[0]).toMatchObject({ mediaFit: 'contain', mediaPosX: 25, mediaPosY: 75, mediaZoom: 2.2 })
    expect(restored[1].mediaFit).toBeUndefined()
    expect(restored[1].mediaZoom).toBeUndefined()
  })

  it('restores saved orientation, Android/desktop devices, and clay 3D finishes while keeping legacy screens unchanged', () => {
    const saved = [
      {
        id: 'o1',
        deviceId: 'pixel-9-pro',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'front' as const,
        color: 'silver' as const,
        orientation: 'landscape' as const,
      },
      {
        id: 'o2',
        deviceId: 'phone-3d',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'three-quarter-left' as const,
        color: 'clay-dark' as const,
        orientation: 'landscape' as const,
      },
      {
        id: 'o3',
        deviceId: 'windows-light',
        dx: 0,
        dy: 0,
        scale: 1,
        angle: 'front' as const,
        color: 'silver' as const,
        browserTitle: 'Release Notes',
      },
    ]
    const restored = restoreSettings({ screens: saved }).screens
    expect(restored).toEqual(saved)
    expect(restored[0].orientation).toBe('landscape')
    expect(restored[1].color).toBe('clay-dark')
    expect(restored[2].orientation).toBeUndefined()
  })

  it('fills pattern and grain defaults for older saved projects and partial pattern objects', () => {
    const { pattern, grain, ...older } = DEFAULT_SETTINGS
    const fromOlder = restoreSettings(older)
    expect(fromOlder.pattern).toEqual({ kind: 'none', opacity: 25, scale: 32, color: '#ffffff' })
    expect(fromOlder.grain).toBe(0)

    const fromPartialPattern = restoreSettings({
      pattern: { kind: 'dots' } as Settings['pattern'],
      grain: 42,
      background: { kind: 'mesh', base: '#0f172a', colors: ['#22d3ee', '#818cf8', '#c084fc', '#34d399'], angle: 45 },
    })
    expect(fromPartialPattern.pattern).toEqual({ kind: 'dots', opacity: 25, scale: 32, color: '#ffffff' })
    expect(fromPartialPattern.grain).toBe(42)
    expect(fromPartialPattern.background).toEqual({
      kind: 'mesh',
      base: '#0f172a',
      colors: ['#22d3ee', '#818cf8', '#c084fc', '#34d399'],
      angle: 45,
    })
  })
})

describe('savedMedia', () => {
  const blob = new Blob(['x'])
  const size = { width: 10, height: 20 }
  const base = { id: 'p', name: 'P', updatedAt: 1 }

  it('reads the single media of a legacy record into the first screen', () => {
    const settings = restoreSettings({})
    const record = { ...base, settings, media: blob, mediaSize: size } as ProjectRecord
    expect(savedMedia(record, settings.screens)).toEqual({ [settings.screens[0].id]: { blob, size } })
  })

  it('reads per-screen media and skips empty screens', () => {
    const settings = restoreSettings({})
    const record: ProjectRecord = {
      ...base,
      settings,
      screens: [{ id: 'a', media: blob, mediaSize: size }, { id: 'b' }],
    }
    expect(savedMedia(record, settings.screens)).toEqual({ a: { blob, size } })
  })

  it('preserves valid mediaDuration for video screens and ignores invalid durations', () => {
    const settings = restoreSettings({})
    const videoBlob = new Blob(['v'], { type: 'video/mp4' })
    const record: ProjectRecord = {
      ...base,
      settings,
      screens: [
        { id: 'v1', media: videoBlob, mediaSize: { width: 1280, height: 720 }, mediaDuration: 6.5 },
        { id: 'v2', media: videoBlob, mediaSize: { width: 1280, height: 720 }, mediaDuration: Number.NaN },
      ],
    }
    expect(savedMedia(record, settings.screens)).toEqual({
      v1: { blob: videoBlob, size: { width: 1280, height: 720 }, duration: 6.5 },
      v2: { blob: videoBlob, size: { width: 1280, height: 720 } },
    })
  })
})

describe('sortProjects', () => {
  it('lists the most recently saved project first', () => {
    const list = [
      { id: 'a', updatedAt: 1 },
      { id: 'b', updatedAt: 3 },
      { id: 'c', updatedAt: 2 },
    ]
    expect(sortProjects(list).map((p) => p.id)).toEqual(['b', 'c', 'a'])
  })
})

describe('App Store set settings', () => {
  it('defaults panels and locales for projects saved before sets', () => {
    const { panels, locales, baseLocale, ...older } = DEFAULT_SETTINGS
    const restored = restoreSettings(older as Partial<Settings>)
    expect(restored).toMatchObject({ panels: 1, locales: [], baseLocale: 'default' })
  })

  it('keeps saved panels and locales', () => {
    const restored = restoreSettings({ ...DEFAULT_SETTINGS, panels: 4, locales: ['es', 'fr'], baseLocale: 'en' })
    expect(restored).toMatchObject({ panels: 4, locales: ['es', 'fr'], baseLocale: 'en' })
  })
})
