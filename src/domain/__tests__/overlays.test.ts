import { describe, expect, it } from 'vitest'
import {
  localizeOverlays,
  normalizeLocale,
  overlayText,
  withOverlayText,
  FONT_CATEGORIES,
  FONTS,
  fontFamily,
  fontMeta,
  arrowGeometry,
  hexToRgba,
  isAnnotationOverlay,
  isTextOverlay,
  mixHex,
  newOverlay,
  nextStepNumber,
  overlayPx,
  redactBlurPx,
  redactPixelCellPx,
  strokeWidthPx,
} from '../overlays'
import { REGISTERED_FONT_LOADERS } from '../../services/fontLoader'
import { DEFAULT_SETTINGS, TEMPLATES, applyTemplate, restoreSettings } from '../project'

describe('newOverlay', () => {
  it('gives text, button and logo overlays usable defaults with a fresh id', () => {
    const text = newOverlay('text')
    const button = newOverlay('button')
    const logo = newOverlay('logo', { src: 'blob:x', size: { width: 200, height: 100 } })
    expect(text).toMatchObject({ kind: 'text', rotation: 0, opacity: 100 })
    expect(text.kind === 'text' && text.text.length).toBeGreaterThan(0)
    expect(button).toMatchObject({ kind: 'button', uppercase: true })
    expect(button.kind === 'button' && button.fill).toMatch(/^#/)
    expect(logo).toMatchObject({ kind: 'logo', src: 'blob:x', size: { width: 200, height: 100 } })
    expect(new Set([text.id, button.id, logo.id]).size).toBe(3)
    for (const o of [text, button]) expect(FONTS.map((f) => f.id)).toContain(o.font)
  })

  it('gives redact, arrow, and callout annotations centered, visible defaults with fresh ids', () => {
    const redact = newOverlay('redact')
    const arrow = newOverlay('arrow')
    const callout = newOverlay('callout')

    expect(redact).toMatchObject({
      kind: 'redact',
      mode: 'blur',
      rotation: 0,
      opacity: 100,
    })
    expect(redact.height).toBeGreaterThan(0)
    expect(redact.intensity).toBeGreaterThanOrEqual(1)
    expect(redact.intensity).toBeLessThanOrEqual(30)
    expect(redact.color).toMatch(/^#[0-9a-f]{6}$/i)

    expect(arrow).toMatchObject({
      kind: 'arrow',
      head: 'end',
      rotation: 0,
      opacity: 100,
    })
    expect(arrow.height).toBeGreaterThan(0)
    expect(arrow.strokeWidth).toBeGreaterThanOrEqual(1)
    expect(arrow.strokeWidth).toBeLessThanOrEqual(12)
    expect(arrow.curve).toBeGreaterThanOrEqual(-50)
    expect(arrow.curve).toBeLessThanOrEqual(50)

    expect(callout).toMatchObject({
      kind: 'callout',
      shape: 'rect',
      rotation: 0,
      opacity: 100,
    })
    expect(callout.height).toBeGreaterThan(0)
    expect(callout.strokeWidth).toBeGreaterThanOrEqual(1)
    expect(callout.fillOpacity).toBeGreaterThanOrEqual(0)
    expect(callout.fillOpacity).toBeLessThanOrEqual(100)

    expect(new Set([redact.id, arrow.id, callout.id]).size).toBe(3)
  })
})

describe('overlay type guards', () => {
  it('distinguishes text overlays, annotations, and logos', () => {
    const text = newOverlay('text')
    const button = newOverlay('button')
    const logo = newOverlay('logo', { src: 'blob:x', size: { width: 100, height: 100 } })
    const redact = newOverlay('redact')
    const arrow = newOverlay('arrow')
    const callout = newOverlay('callout')

    expect([text, button].every(isTextOverlay)).toBe(true)
    expect([logo, redact, arrow, callout].some(isTextOverlay)).toBe(false)
    expect([redact, arrow, callout].every(isAnnotationOverlay)).toBe(true)
    expect([text, button, logo].some(isAnnotationOverlay)).toBe(false)
  })
})

describe('overlayPx', () => {
  const text = { ...newOverlay('text'), x: 10, y: 20, width: 50, size: 5 }

  it('places and sizes overlays in percent of the stage, so they keep their look at any export scale', () => {
    const one = overlayPx(text, { width: 1600, height: 900 })
    expect(one).toEqual({ left: 160, top: 180, width: 800, height: undefined, fontSize: 80 })
    const two = overlayPx(text, { width: 3200, height: 1800 })
    expect(two).toEqual({ left: 320, top: 360, width: 1600, height: undefined, fontSize: 160 })
  })

  it('measures width and text size against the stage width across aspect ratios', () => {
    const tall = overlayPx(text, { width: 1600, height: 2000 })
    expect(tall.width).toBe(800)
    expect(tall.fontSize).toBe(80)
    expect(tall.top).toBe(400)
  })

  it('gives a logo the height of its image aspect', () => {
    const logo = { ...newOverlay('logo', { src: 'blob:x', size: { width: 400, height: 100 } }), width: 20 }
    expect(overlayPx(logo, { width: 1000, height: 1000 })).toMatchObject({ width: 200, height: 50 })
  })

  it('returns explicit percent height and undefined fontSize for redact, arrow, and callout annotations', () => {
    const redact = { ...newOverlay('redact'), x: 10, y: 25, width: 30, height: 15 }
    const arrow = { ...newOverlay('arrow'), x: 20, y: 30, width: 25, height: 20 }
    const callout = { ...newOverlay('callout'), x: 5, y: 10, width: 40, height: 50 }

    expect(overlayPx(redact, { width: 1600, height: 1000 })).toEqual({
      left: 160,
      top: 250,
      width: 480,
      height: 150,
      fontSize: undefined,
    })
    expect(overlayPx(arrow, { width: 1200, height: 900 })).toEqual({
      left: 240,
      top: 270,
      width: 300,
      height: 180,
      fontSize: undefined,
    })
    expect(overlayPx(callout, { width: 1000, height: 2000 })).toEqual({
      left: 50,
      top: 200,
      width: 400,
      height: 1000,
      fontSize: undefined,
    })
  })
})

describe('annotation rendering helpers', () => {
  it('converts hex colors to rgba and mixes colors deterministically', () => {
    expect(hexToRgba('#ef4444', 0.25)).toBe('rgba(239, 68, 68, 0.25)')
    expect(hexToRgba('#fff', 1.5)).toBe('rgba(255, 255, 255, 1)')
    expect(hexToRgba('invalid', 0.5)).toBe('rgba(27, 29, 31, 0.5)')
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('rgb(128, 128, 128)')
  })

  it('scales stroke, blur, and pixel cell sizes proportionally to stage width', () => {
    expect(strokeWidthPx(4, 1200)).toBe(8)
    expect(strokeWidthPx(4, 2400)).toBe(16)
    expect(redactBlurPx(10, 1600)).toBe(20)
    expect(redactPixelCellPx(10, 1600)).toBeGreaterThan(redactPixelCellPx(2, 1600))
  })

  it('builds valid quadratic arrow paths and arrowheads for every head mode', () => {
    const end = arrowGeometry(300, 180, 10, -25, 'end')
    expect(end.shaft).toMatch(/^M .+ Q .+/)
    expect(end.endHead).toMatch(/^M .+ L .+ L .+/)
    expect(end.startHead).toBeNull()

    const both = arrowGeometry(300, 180, 10, 0, 'both')
    expect(both.endHead).toMatch(/^M .+ L .+ L .+/)
    expect(both.startHead).toMatch(/^M .+ L .+ L .+/)

    const none = arrowGeometry(300, 180, 10, 35, 'none')
    expect(none.endHead).toBeNull()
    expect(none.startHead).toBeNull()

    // Tiny dimensions never produce NaN.
    const tiny = arrowGeometry(1, 1, 20, 50, 'both')
    expect(tiny.shaft).not.toContain('NaN')
    expect(tiny.endHead).not.toContain('NaN')
    expect(tiny.startHead).not.toContain('NaN')
  })
})

describe('CTA templates', () => {
  const ctas = TEMPLATES.filter((t) => t.settings.overlays?.length)

  it('ship a headline and a button with placeholder text next to one phone', () => {
    expect(ctas.map((t) => t.name)).toEqual(expect.arrayContaining(['CTA Left', 'Hero Headline']))
    for (const t of ctas) {
      const settings = applyTemplate(t)
      expect(settings.overlays.map((o) => o.kind)).toEqual(['text', 'button'])
      expect(settings.overlays.map((o) => (isTextOverlay(o) ? o.text : ''))).toEqual(['Your headline', 'Download app'])
      expect(settings.screens).toHaveLength(1)
      expect(settings.screens[0].deviceId).toMatch(/^iphone/)
    }
  })

  it('CTA Left is 16:9 with the phone on the right, and keeps the current screens (and so their media)', () => {
    const cta = TEMPLATES.find((t) => t.name === 'CTA Left')!
    const settings = applyTemplate(cta, [{ id: 'mine', deviceId: 'screenshot', dx: 0, dy: 0, scale: 1, angle: 'front' as const, color: 'silver' as const }])
    expect(settings.ratio).toBe('16:9')
    expect(settings.screens[0].id).toBe('mine')
    expect(settings.screens[0].dx).toBeGreaterThan(0)
  })

  it('applying a template twice gives new overlay ids, so copies never share an id', () => {
    const cta = TEMPLATES.find((t) => t.name === 'CTA Left')!
    const a = applyTemplate(cta).overlays.map((o) => o.id)
    const b = applyTemplate(cta).overlays.map((o) => o.id)
    expect(a.some((id) => b.includes(id))).toBe(false)
  })
})

describe('overlays in settings', () => {
  it('defaults to no overlays, so projects saved before overlays open unchanged', () => {
    expect(DEFAULT_SETTINGS.overlays).toEqual([])
    const { overlays, ...phase6 } = DEFAULT_SETTINGS
    expect(restoreSettings(phase6).overlays).toEqual([])
  })

  it('keeps saved overlays including annotations, step markers, and highlighters', () => {
    const overlays = [
      newOverlay('text'),
      newOverlay('redact'),
      newOverlay('arrow'),
      newOverlay('callout'),
      newOverlay('step'),
      newOverlay('highlight'),
    ]
    expect(restoreSettings({ overlays }).overlays).toEqual(overlays)
  })

  it('creates circular step badges and translucent highlighters with proper geometry and auto-numbering', () => {
    const step = newOverlay('step')
    const highlight = newOverlay('highlight')

    expect(step).toMatchObject({ kind: 'step', step: 1, opacity: 100 })
    expect(isAnnotationOverlay(step)).toBe(false)
    expect(isTextOverlay(step)).toBe(false)
    const stepPx = overlayPx({ ...step, x: 10, y: 20, width: 10 }, { width: 1000, height: 2000 })
    expect(stepPx).toEqual({ left: 100, top: 400, width: 100, height: 100, fontSize: 52 })

    expect(highlight).toMatchObject({ kind: 'highlight', opacity: 45 })
    expect(highlight.height).toBeGreaterThan(0)
    expect(isAnnotationOverlay(highlight)).toBe(true)
    const hlPx = overlayPx({ ...highlight, x: 10, y: 25, width: 30, height: 10 }, { width: 1600, height: 1000 })
    expect(hlPx).toEqual({ left: 160, top: 250, width: 480, height: 100, fontSize: undefined })

    expect(nextStepNumber([])).toBe(1)
    expect(nextStepNumber([highlight, { ...step, step: 1 }])).toBe(2)
    expect(nextStepNumber([{ ...step, step: 2 }, { ...step, step: 5 }])).toBe(6)
    expect(nextStepNumber([{ ...step, step: 99 }])).toBe(99)
  })

  it('keeps the current overlays when a template has none, and replaces them when it brings its own', () => {
    const mine = [newOverlay('text')]
    const clean = TEMPLATES.find((t) => t.id === 'clean-gradient')!
    expect(applyTemplate(clean, [], mine).overlays).toBe(mine)
    const withText = { id: 't', name: 'T', settings: { overlays: [newOverlay('button')] } }
    const { id, ...button } = withText.settings.overlays[0]
    expect(applyTemplate(withText, [], mine).overlays).toEqual([{ ...button, id: expect.any(String) }])
  })
})

describe('localized texts', () => {
  const headline = { ...newOverlay('text'), text: 'Ship faster', translations: { es: 'Envía más rápido', fr: '' } }

  it('shows the base text without a locale and the translation with one', () => {
    expect(overlayText(headline, null)).toBe('Ship faster')
    expect(overlayText(headline, 'es')).toBe('Envía más rápido')
  })

  it('falls back to the base text when the translation is missing or empty', () => {
    expect(overlayText(headline, 'de')).toBe('Ship faster')
    expect(overlayText(headline, 'fr')).toBe('Ship faster')
    expect(overlayText(newOverlay('button'), 'es')).toBe(newOverlay('button').text)
  })

  it('writes the base text or the locale translation, keeping the others', () => {
    expect(withOverlayText(headline, null, 'Go')).toMatchObject({ text: 'Go', translations: headline.translations })
    expect(withOverlayText(headline, 'de', 'Schneller')).toMatchObject({
      text: 'Ship faster',
      translations: { es: 'Envía más rápido', fr: '', de: 'Schneller' },
    })
  })

  it('resolves only text and button overlays for a locale', () => {
    const arrow = newOverlay('arrow')
    expect(localizeOverlays([headline, arrow], 'es')).toEqual([{ ...headline, text: 'Envía más rápido' }, arrow])
    const list = [headline, arrow]
    expect(localizeOverlays(list, null)).toBe(list)
  })

  it('normalizes locale codes to safe folder names', () => {
    expect(normalizeLocale('  pt-BR ')).toBe('pt-BR')
    expect(normalizeLocale('es/../x')).toBe('esx')
    expect(normalizeLocale('   ')).toBe('')
  })
})

describe('font catalog', () => {
  it('exposes unique font ids across all categories with registered local loaders', () => {
    const ids = FONTS.map((f) => f.id)
    expect(new Set(ids).size).toBe(FONTS.length)
    expect(FONTS.length).toBeGreaterThanOrEqual(40)

    const validCategories = new Set(FONT_CATEGORIES.map((c) => c.id))
    for (const font of FONTS) {
      expect(validCategories.has(font.category)).toBe(true)
      expect(font.label.trim().length).toBeGreaterThan(0)
      expect(font.family.trim().length).toBeGreaterThan(0)
      expect(fontMeta(font.id)).toEqual(font)
      expect(fontFamily(font.id)).toBe(font.family)
    }

    for (const cat of FONT_CATEGORIES) {
      expect(FONTS.filter((f) => f.category === cat.id).length).toBeGreaterThanOrEqual(4)
    }

    expect(new Set(REGISTERED_FONT_LOADERS)).toEqual(new Set(ids))
  })

  it('falls back to the default font when given an unknown font id', () => {
    // @ts-expect-error testing runtime fallback for legacy or corrupted project data
    expect(fontFamily('unknown-font')).toBe(FONTS[0].family)
  })
})
