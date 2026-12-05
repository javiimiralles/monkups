import { describe, expect, it } from 'vitest'
import { ANGLE_PRESETS, DEVICE_COLORS, cameraPose, coverFit, deviceColors, screenFit } from './angles'

const len = (v: readonly number[]) => Math.hypot(...v)

describe('cameraPose', () => {
  it('lists the five presets and two colours', () => {
    expect(ANGLE_PRESETS).toEqual(['front', 'three-quarter-left', 'three-quarter-right', 'low-hero', 'top'])
    expect(DEVICE_COLORS).toEqual(['silver', 'space-black'])
  })

  it('returns a unit view direction and a sane field of view for every model and preset', () => {
    for (const model of ['phone', 'laptop'] as const)
      for (const angle of ANGLE_PRESETS) {
        const pose = cameraPose(model, angle)
        expect(len(pose.direction)).toBeCloseTo(1)
        expect(pose.fov).toBeGreaterThanOrEqual(15)
        expect(pose.fov).toBeLessThanOrEqual(50)
      }
  })

  it('looks straight at the phone screen from the front', () => {
    const pose = cameraPose('phone', 'front')
    expect(pose.direction[0]).toBeCloseTo(0)
    expect(pose.direction[1]).toBeCloseTo(0)
    expect(pose.direction[2]).toBeCloseTo(1)
    expect(pose.tilt).toBe(0)
  })

  it('places the camera on the left for 3/4 left and mirrors it for 3/4 right', () => {
    for (const model of ['phone', 'laptop'] as const) {
      const left = cameraPose(model, 'three-quarter-left').direction
      const right = cameraPose(model, 'three-quarter-right').direction
      expect(left[0]).toBeLessThan(0)
      expect(right[0]).toBeCloseTo(-left[0])
      expect(right[1]).toBeCloseTo(left[1])
      expect(right[2]).toBeCloseTo(left[2])
    }
  })

  it('shoots the hero from below the top view and the top view from high above', () => {
    for (const model of ['phone', 'laptop'] as const) {
      expect(cameraPose(model, 'low-hero').direction[1]).toBeLessThan(cameraPose(model, 'front').direction[1] + 0.2)
      expect(cameraPose(model, 'top').direction[1]).toBeGreaterThan(0.75)
    }
  })

  it('lays the phone flat, screen up, for the top view only', () => {
    expect(cameraPose('phone', 'top').tilt).toBeCloseTo(-Math.PI / 2)
    expect(cameraPose('laptop', 'top').tilt).toBe(0)
  })
})

describe('deviceColors', () => {
  it('makes space black darker than silver', () => {
    const lum = (hex: number) => ((hex >> 16) & 255) + ((hex >> 8) & 255) + (hex & 255)
    expect(lum(deviceColors('space-black').body)).toBeLessThan(lum(deviceColors('silver').body))
  })
})

describe('coverFit', () => {
  it('keeps a matching image untouched', () => {
    expect(coverFit(2, 2)).toEqual({ repeat: [1, 1], offset: [0, 0] })
  })

  it('crops the sides of an image wider than the screen, centred', () => {
    const fit = coverFit(2, 1)
    expect(fit.repeat[0]).toBeCloseTo(0.5)
    expect(fit.repeat[1]).toBe(1)
    expect(fit.offset[0]).toBeCloseTo(0.25)
  })

  it('crops the bottom of an image taller than the screen, keeping its top', () => {
    const fit = coverFit(0.5, 1)
    expect(fit.repeat[0]).toBe(1)
    expect(fit.repeat[1]).toBeCloseTo(0.5)
    expect(fit.offset[1]).toBe(0)
  })
})

describe('screenFit', () => {
  it('defaults to centered cover fit with 1x zoom', () => {
    const wide = screenFit(2, 1)
    expect(wide.repeat[0]).toBeCloseTo(0.5)
    expect(wide.repeat[1]).toBe(1)
    expect(wide.offset[0]).toBeCloseTo(0.25)
    expect(wide.offset[1]).toBe(0)

    const tall = screenFit(0.5, 1)
    expect(tall.repeat[0]).toBe(1)
    expect(tall.repeat[1]).toBeCloseTo(0.5)
    expect(tall.offset[0]).toBe(0)
    expect(tall.offset[1]).toBeCloseTo(0.25)
  })

  it('matches coverFit when posX is 50 and posY is 0', () => {
    expect(screenFit(2, 1, { fit: 'cover', posX: 50, posY: 0, zoom: 1 })).toEqual(coverFit(2, 1))
    expect(screenFit(0.5, 1, { fit: 'cover', posX: 50, posY: 0, zoom: 1 })).toEqual(coverFit(0.5, 1))
  })

  it('pans cover crops across 0..100% focal positions', () => {
    expect(screenFit(2, 1, { fit: 'cover', posX: 0 }).offset[0]).toBeCloseTo(0)
    expect(screenFit(2, 1, { fit: 'cover', posX: 100 }).offset[0]).toBeCloseTo(0.5)
    expect(screenFit(0.5, 1, { fit: 'cover', posY: 0 }).offset[1]).toBeCloseTo(0)
    expect(screenFit(0.5, 1, { fit: 'cover', posY: 100 }).offset[1]).toBeCloseTo(0.5)
  })

  it('letterboxes wide and tall images in contain mode', () => {
    // 2:1 image on 1:1 screen -> fits full width, half height (repeatY = 2, centered offsetY = -0.5)
    const wide = screenFit(2, 1, { fit: 'contain', posX: 50, posY: 50 })
    expect(wide.repeat[0]).toBe(1)
    expect(wide.repeat[1]).toBeCloseTo(2)
    expect(wide.offset[0]).toBe(0)
    expect(wide.offset[1]).toBeCloseTo(-0.5)

    // Top-aligned contain: v = 0 -> t = 0, v = 0.5 -> t = 1
    const wideTop = screenFit(2, 1, { fit: 'contain', posY: 0 })
    expect(wideTop.offset[1]).toBeCloseTo(0)
    // Bottom-aligned contain: v = 0.5 -> t = 0, v = 1 -> t = 1
    const wideBottom = screenFit(2, 1, { fit: 'contain', posY: 100 })
    expect(wideBottom.offset[1]).toBeCloseTo(-1)

    // 0.5:1 image on 1:1 screen -> fits full height, half width (repeatX = 2, centered offsetX = -0.5)
    const tall = screenFit(0.5, 1, { fit: 'contain', posX: 50, posY: 50 })
    expect(tall.repeat[0]).toBeCloseTo(2)
    expect(tall.repeat[1]).toBe(1)
    expect(tall.offset[0]).toBeCloseTo(-0.5)
    expect(tall.offset[1]).toBe(0)
  })

  it('applies zoom around the focal point in both cover and contain modes', () => {
    for (const fit of ['cover', 'contain'] as const) {
      const px = 25
      const py = 75
      const zoom = 2
      const { repeat, offset } = screenFit(1.6, 0.9, { fit, posX: px, posY: py, zoom })
      const base = screenFit(1.6, 0.9, { fit, posX: px, posY: py, zoom: 1 })
      expect(repeat[0]).toBeCloseTo(base.repeat[0] / zoom)
      expect(repeat[1]).toBeCloseTo(base.repeat[1] / zoom)
      // At u = px/100 and v = py/100, texture coordinate stays pinned at (px/100, py/100).
      expect((px / 100) * repeat[0] + offset[0]).toBeCloseTo(px / 100)
      expect((py / 100) * repeat[1] + offset[1]).toBeCloseTo(py / 100)
    }
  })

  it('clamps out-of-range focal positions and zoom values', () => {
    expect(screenFit(2, 1, { posX: -20, posY: 150, zoom: 0.2 })).toEqual(
      screenFit(2, 1, { posX: 0, posY: 100, zoom: 1 }),
    )
    expect(screenFit(2, 1, { posX: 50, posY: 50, zoom: 10 })).toEqual(
      screenFit(2, 1, { posX: 50, posY: 50, zoom: 3 }),
    )
  })
})
