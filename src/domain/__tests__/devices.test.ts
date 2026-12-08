import { describe, expect, it } from 'vitest'
import { ANGLE_PRESETS } from '../../render3d/angles'
import { projectedAspect } from '../../render3d/fit'
import {
  DEVICES,
  DEVICE_GROUPS,
  GEOMETRY,
  deviceAspect,
  deviceGroupOf,
  devicesInGroup,
  fitBox,
  getDevice,
  supportsOrientation,
} from '../devices'

describe('fitBox', () => {
  it('fills the width when the box is relatively taller', () => {
    expect(fitBox({ width: 1000, height: 1000 }, 2)).toEqual({ width: 1000, height: 500 })
  })

  it('fills the height when the box is relatively wider', () => {
    expect(fitBox({ width: 1000, height: 400 }, 0.5)).toEqual({ width: 200, height: 400 })
  })
})

describe('deviceAspect', () => {
  const media = 1.5

  it('follows the media for the screenshot frame', () => {
    expect(deviceAspect(getDevice('screenshot'), media)).toBe(1.5)
  })

  it('adds the toolbar height to browser and desktop windows (with style pad)', () => {
    // 100em wide; content is 100/1.5em tall plus a 5em Safari toolbar.
    expect(deviceAspect(getDevice('safari-light'), media)).toBeCloseTo(100 / (100 / 1.5 + 5))
    // Desktop window adds toolbar.window plus frame style padding.
    expect(deviceAspect(getDevice('macos-light'), media)).toBeCloseTo(100 / (100 / 1.5 + GEOMETRY.toolbar.window))
    expect(deviceAspect(getDevice('windows-dark'), media, 5)).toBeCloseTo(
      100 / (90 / 1.5 + GEOMETRY.toolbar.window + 10),
    )
  })

  it('ignores the media for fixed-screen hardware', () => {
    const phone = getDevice('iphone-17-pro')
    expect(deviceAspect(phone, media)).toBe(deviceAspect(phone, 0.3))
    expect(deviceAspect(phone, media)).toBeLessThan(0.5)
    expect(deviceAspect(getDevice('pixel-9-pro'), media)).toBeLessThan(0.5)
    expect(deviceAspect(getDevice('galaxy-s25-ultra'), media)).toBeLessThan(0.5)
    expect(deviceAspect(getDevice('macbook-pro-14'), media)).toBeGreaterThan(1.5)
  })

  it('rotates phones and tablets cleanly into landscape while leaving laptops unaffected', () => {
    for (const id of ['iphone-17-pro', 'pixel-9-pro', 'galaxy-s25-ultra', 'ipad-pro-11', 'ipad-pro-13']) {
      const device = getDevice(id)
      const portrait = deviceAspect(device, media, 0, 'front', 'portrait')
      const landscape = deviceAspect(device, media, 0, 'front', 'landscape')
      expect(portrait).toBeLessThan(1)
      expect(landscape).toBeGreaterThan(1)
      expect(landscape).toBeCloseTo(1 / portrait, 5)
    }
    const laptop = getDevice('macbook-pro-14')
    expect(deviceAspect(laptop, media, 0, 'front', 'landscape')).toBe(deviceAspect(laptop, media, 0, 'front', 'portrait'))
    const laptop3d = getDevice('laptop-3d')
    expect(deviceAspect(laptop3d, media, 0, 'front', 'landscape')).toBe(
      deviceAspect(laptop3d, media, 0, 'front', 'portrait'),
    )
  })
})

describe('supportsOrientation', () => {
  it('enables orientation only for phones, tablets, and 3D phones', () => {
    expect(supportsOrientation(getDevice('iphone-17-pro'))).toBe(true)
    expect(supportsOrientation(getDevice('pixel-9-pro'))).toBe(true)
    expect(supportsOrientation(getDevice('galaxy-s25-ultra'))).toBe(true)
    expect(supportsOrientation(getDevice('ipad-pro-11'))).toBe(true)
    expect(supportsOrientation(getDevice('phone-3d'))).toBe(true)

    expect(supportsOrientation(getDevice('screenshot'))).toBe(false)
    expect(supportsOrientation(getDevice('safari-light'))).toBe(false)
    expect(supportsOrientation(getDevice('macos-light'))).toBe(false)
    expect(supportsOrientation(getDevice('windows-dark'))).toBe(false)
    expect(supportsOrientation(getDevice('macbook-pro-14'))).toBe(false)
    expect(supportsOrientation(getDevice('laptop-3d'))).toBe(false)
  })
})

describe('realistic devices', () => {
  it('offers a 3D phone and a 3D laptop', () => {
    expect(getDevice('phone-3d')).toMatchObject({ kind: '3d', model: 'phone', label: 'Phone 3D' })
    expect(getDevice('laptop-3d')).toMatchObject({ kind: '3d', model: 'laptop', label: 'Laptop 3D' })
  })

  it('takes the aspect the renderer frames for each angle, whatever the media', () => {
    for (const model of ['phone', 'laptop'] as const)
      for (const angle of ANGLE_PRESETS) {
        const device = getDevice(`${model}-3d`)
        expect(deviceAspect(device, 1.5, 0, angle)).toBeCloseTo(projectedAspect(model, angle), 3)
        expect(deviceAspect(device, 0.4, 3, angle)).toBe(deviceAspect(device, 1.5, 0, angle))
      }
  })

  it('keeps 3D landscape phone aspects in sync with the 3D renderer for every preset', () => {
    const phone3d = getDevice('phone-3d')
    for (const angle of ANGLE_PRESETS) {
      const expected = projectedAspect('phone', angle, { orientation: 'landscape' })
      expect(deviceAspect(phone3d, 1.5, 0, angle, 'landscape')).toBeCloseTo(expected, 3)
      expect(deviceAspect(phone3d, 1.5, 0, angle, 'landscape')).toBeGreaterThan(1.5)
    }
  })
})

describe('DEVICES', () => {
  it('has unique ids and covers every family from the spec', () => {
    const ids = DEVICES.map((d) => d.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(DEVICES.map((d) => d.kind))).toEqual(
      new Set(['screenshot', 'browser', 'window', 'phone', 'tablet', 'laptop', '3d']),
    )
    expect(ids).toEqual(
      expect.arrayContaining([
        'safari-light',
        'safari-dark',
        'chrome-light',
        'chrome-dark',
        'macos-light',
        'macos-dark',
        'windows-light',
        'windows-dark',
        'pixel-9-pro',
        'galaxy-s25-ultra',
      ]),
    )
  })

  it('groups Apple iPhones, Android phones, and Desktop windows cleanly', () => {
    expect(DEVICE_GROUPS.map((g) => g.label)).toEqual([
      'Screenshot',
      'Browser',
      'Desktop',
      'iPhone',
      'Android',
      'iPad',
      'Mac',
      'Realistic',
    ])
    expect(deviceGroupOf(getDevice('iphone-17-pro')).id).toBe('iphone')
    expect(deviceGroupOf(getDevice('pixel-9-pro')).id).toBe('android')
    expect(deviceGroupOf(getDevice('windows-dark')).id).toBe('window')
    expect(devicesInGroup(deviceGroupOf(getDevice('pixel-9-pro'))).map((d) => d.id)).toEqual([
      'pixel-9-pro',
      'galaxy-s25-ultra',
    ])
    expect(devicesInGroup(deviceGroupOf(getDevice('macos-light'))).map((d) => d.id)).toEqual([
      'macos-light',
      'macos-dark',
      'windows-light',
      'windows-dark',
    ])
  })

  it('falls back to the screenshot frame for unknown ids', () => {
    expect(getDevice('nope').id).toBe('screenshot')
  })
})
