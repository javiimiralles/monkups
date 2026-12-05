import { describe, expect, it } from 'vitest'
import {
  ANGLE_PRESETS,
  DEFAULT_LID_ANGLE,
  DEVICE_COLORS,
  cameraPose,
  clampElevation,
  clampLidAngle,
  coverFit,
  deviceColors,
  presetAngles,
} from './angles'

const len = (v: readonly number[]) => Math.hypot(...v)

describe('cameraPose', () => {
  it('lists the five presets and two colours', () => {
    expect(ANGLE_PRESETS).toEqual(['front', 'three-quarter-left', 'three-quarter-right', 'low-hero', 'top'])
    expect(DEVICE_COLORS).toEqual(['silver', 'space-black'])
  })

  it('exposes exact preset angles that match cameraPose', () => {
    for (const model of ['phone', 'laptop'] as const)
      for (const angle of ANGLE_PRESETS) {
        const preset = presetAngles(model, angle)
        const fromPreset = cameraPose(model, angle)
        const fromCustom = cameraPose(model, angle, preset)
        expect(fromCustom.direction[0]).toBeCloseTo(fromPreset.direction[0])
        expect(fromCustom.direction[1]).toBeCloseTo(fromPreset.direction[1])
        expect(fromCustom.direction[2]).toBeCloseTo(fromPreset.direction[2])
        expect(fromCustom.fov).toBe(fromPreset.fov)
        expect(fromCustom.tilt).toBe(fromPreset.tilt)
      }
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

  it('computes unit directions for arbitrary custom azimuth, elevation, and fov', () => {
    for (const azimuth of [-180, -135, -90, -30, 0, 45, 90, 180])
      for (const elevation of [-60, -20, 0, 35, 85]) {
        const pose = cameraPose('laptop', 'front', { azimuth, elevation, fov: 32 })
        expect(len(pose.direction)).toBeCloseTo(1)
        expect(pose.fov).toBe(32)
        expect(Number.isFinite(pose.direction[0])).toBe(true)
        expect(Number.isFinite(pose.direction[1])).toBe(true)
        expect(Number.isFinite(pose.direction[2])).toBe(true)
      }
    const back = cameraPose('phone', 'front', { azimuth: 180, elevation: 0 })
    expect(back.direction[0]).toBeCloseTo(0)
    expect(back.direction[2]).toBeCloseTo(-1)
  })

  it('clamps extreme elevations away from ±90° poles to prevent gimbal lock', () => {
    const high = cameraPose('phone', 'front', { azimuth: 30, elevation: 90 })
    const higher = cameraPose('phone', 'front', { azimuth: 30, elevation: 120 })
    const low = cameraPose('phone', 'front', { azimuth: -40, elevation: -90 })
    expect(len(high.direction)).toBeCloseTo(1)
    expect(high.direction[1]).toBeLessThan(1)
    expect(higher.direction).toEqual(high.direction)
    expect(len(low.direction)).toBeCloseTo(1)
    expect(low.direction[1]).toBeGreaterThan(-1)
    expect(clampElevation(90)).toBe(85)
    expect(clampElevation(-90)).toBe(-80)
  })

  it('defines default laptop lid angle and clamps valid opening angles', () => {
    expect(DEFAULT_LID_ANGLE).toBe(106)
    expect(clampLidAngle(-10)).toBe(0)
    expect(clampLidAngle(90)).toBe(90)
    expect(clampLidAngle(200)).toBe(140)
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
