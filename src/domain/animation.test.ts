import { describe, expect, it } from 'vitest'
import {
  ANIMATION_PRESETS,
  CAMERA_ANIMATION_IDENTITY,
  IDENTITY,
  MAX_VIDEO_DURATION,
  MIN_VIDEO_DURATION,
  cameraAnimationAt,
  effectiveDuration,
  frameTimes,
  poseAt,
  poseCss,
  videoTrim,
} from './animation'
import { DEFAULT_SETTINGS, restoreSettings } from './project'

describe('poseAt', () => {
  it('starts and ends each zoom at its keyframes', () => {
    expect(poseAt('zoom-in', 0).scale).toBe(1)
    expect(poseAt('zoom-in', 1).scale).toBeCloseTo(1.6)
    expect(poseAt('zoom-out', 0).scale).toBeCloseTo(1.6)
    expect(poseAt('zoom-out', 1).scale).toBe(1)
  })

  it('eases in and out, moving slowest at both ends', () => {
    const early = poseAt('zoom-in', 0.1).scale - poseAt('zoom-in', 0).scale
    const middle = poseAt('zoom-in', 0.55).scale - poseAt('zoom-in', 0.45).scale
    expect(middle).toBeGreaterThan(early)
  })

  it('pans a zoomed device from its top to its bottom', () => {
    expect(poseAt('pan-down', 0).ty).toBeGreaterThan(0)
    expect(poseAt('pan-down', 1).ty).toBeLessThan(0)
  })

  it('loops float so the last frame matches the first (seamless GIFs)', () => {
    expect(poseAt('float', 1).ty).toBeCloseTo(poseAt('float', 0).ty)
  })

  it('stays still for None', () => {
    expect(poseAt('none', 0.5)).toEqual(IDENTITY)
  })

  it('offers None first', () => {
    expect(ANIMATION_PRESETS[0].id).toBe('none')
  })
})

describe('poseCss', () => {
  it('is none for the identity pose', () => {
    expect(poseCss(IDENTITY)).toBe('none')
  })

  it('composes translate, scale and rotation', () => {
    expect(poseCss({ scale: 1.5, tx: 0, ty: 10, rx: 5, ry: 0, rz: 0 })).toBe(
      'translate(0%, 10%) scale(1.5) perspective(4000px) rotateX(5deg) rotateY(0deg) rotateZ(0deg)',
    )
  })
})

describe('frameTimes', () => {
  it('samples the whole animation including both ends', () => {
    expect(frameTimes(1, 5)).toEqual([0, 0.25, 0.5, 0.75, 1])
  })
})

describe('effectiveDuration', () => {
  it('keeps animation.duration when an animation preset is active', () => {
    const anim = { preset: 'zoom-in' as const, duration: 6, focus: { x: 50, y: 50 } }
    expect(effectiveDuration(anim, [12, 8])).toBe(6)
  })

  it('uses the longest valid video duration clamped to [1, 30]s when preset is none', () => {
    const anim = { preset: 'none' as const, duration: 4, focus: { x: 50, y: 50 } }
    expect(effectiveDuration(anim, [3.2, 7.84])).toBe(7.8)
    expect(effectiveDuration(anim, [0.4])).toBe(MIN_VIDEO_DURATION)
    expect(effectiveDuration(anim, [45])).toBe(MAX_VIDEO_DURATION)
    expect(effectiveDuration(anim, [Number.NaN, Number.POSITIVE_INFINITY, 0, -2])).toBe(4)
    expect(effectiveDuration(anim, [])).toBe(4)
  })
})

describe('restoreSettings', () => {
  it('fills settings added after a project was saved', () => {
    const { animation, ...older } = DEFAULT_SETTINGS
    expect(restoreSettings(older).animation).toEqual(animation)
  })
})

describe('cameraAnimationAt', () => {
  it('returns neutral deltas for None', () => {
    expect(cameraAnimationAt('none', 0)).toEqual(CAMERA_ANIMATION_IDENTITY)
    expect(cameraAnimationAt('none', 0.5)).toEqual(CAMERA_ANIMATION_IDENTITY)
    expect(cameraAnimationAt('none', 1)).toEqual(CAMERA_ANIMATION_IDENTITY)
  })

  it('zooms in smoothly from resting pose and zooms out back to resting pose', () => {
    const inStart = cameraAnimationAt('zoom-in', 0)
    const inEnd = cameraAnimationAt('zoom-in', 1)
    expect(inStart).toEqual(CAMERA_ANIMATION_IDENTITY)
    expect(inEnd.zoom).toBeGreaterThan(1.2)
    expect(inEnd.dAzimuth).not.toBe(0)

    const outStart = cameraAnimationAt('zoom-out', 0)
    const outEnd = cameraAnimationAt('zoom-out', 1)
    expect(outStart.zoom).toBeGreaterThan(1.2)
    expect(outEnd).toEqual(CAMERA_ANIMATION_IDENTITY)
  })

  it('descends camera elevation smoothly during pan-down', () => {
    const start = cameraAnimationAt('pan-down', 0)
    const mid = cameraAnimationAt('pan-down', 0.5)
    const end = cameraAnimationAt('pan-down', 1)
    expect(start.dElevation).toBeGreaterThan(mid.dElevation)
    expect(mid.dElevation).toBeGreaterThan(end.dElevation)
    expect(start.dElevation).toBeGreaterThan(0)
    expect(end.dElevation).toBeLessThan(0)
  })

  it('orbits azimuth and elevation in 3D during tilt', () => {
    expect(cameraAnimationAt('tilt', 0)).toEqual(CAMERA_ANIMATION_IDENTITY)
    const end = cameraAnimationAt('tilt', 1)
    expect(Math.abs(end.dAzimuth)).toBeGreaterThan(15)
    expect(end.dElevation).toBeGreaterThan(0)
  })

  it('reveals from zoomed-out turned pose with closed lid and settles at rest for pop', () => {
    const start = cameraAnimationAt('pop', 0)
    const end = cameraAnimationAt('pop', 1)
    expect(start.zoom).toBeLessThan(1)
    expect(start.dAzimuth).not.toBe(0)
    expect(start.dLidAngle).toBeLessThan(0)
    expect(end.zoom).toBeCloseTo(1)
    expect(end.dAzimuth).toBeCloseTo(0)
    expect(end.dElevation).toBeCloseTo(0)
    expect(end.dLidAngle).toBeCloseTo(0)
  })

  it('loops float seamlessly so start and end frames match', () => {
    const start = cameraAnimationAt('float', 0)
    const quarter = cameraAnimationAt('float', 0.25)
    const mid = cameraAnimationAt('float', 0.5)
    const end = cameraAnimationAt('float', 1)
    expect(quarter.dAzimuth).not.toBeCloseTo(0)
    expect(mid.dElevation).toBeGreaterThan(0)
    expect(end.dAzimuth).toBeCloseTo(start.dAzimuth)
    expect(end.dElevation).toBeCloseTo(start.dElevation)
    expect(end.zoom).toBeCloseTo(start.zoom)
    expect(end.dLidAngle).toBeCloseTo(start.dLidAngle)
  })

  it('clamps out-of-range playhead times safely', () => {
    expect(cameraAnimationAt('zoom-in', -0.5)).toEqual(cameraAnimationAt('zoom-in', 0))
    expect(cameraAnimationAt('zoom-in', 1.5)).toEqual(cameraAnimationAt('zoom-in', 1))
  })
})

describe('videoTrim', () => {
  it('defaults to the full clip', () => {
    expect(videoTrim(8)).toEqual({ start: 0, end: 8 })
  })

  it('clamps to 0 <= start < end <= duration', () => {
    expect(videoTrim(8, 1.5, 6)).toEqual({ start: 1.5, end: 6 })
    expect(videoTrim(8, -2, 20)).toEqual({ start: 0, end: 8 })
    const crossed = videoTrim(8, 7, 3)
    expect(crossed.end).toBe(3)
    expect(crossed.start).toBeLessThan(crossed.end)
    expect(crossed.start).toBeGreaterThanOrEqual(0)
  })

  it('returns an empty range for unknown durations', () => {
    expect(videoTrim(Number.NaN, 1, 2)).toEqual({ start: 0, end: 0 })
  })
})
