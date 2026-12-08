import { describe, expect, it } from 'vitest'
import {
  ANIMATION_PRESETS,
  CAMERA_ANIMATION_IDENTITY,
  IDENTITY,
  MAX_VIDEO_DURATION,
  MIN_VIDEO_DURATION,
  CANVAS_CAMERA_IDENTITY,
  DEFAULT_FOCUS_ZOOM,
  canvasCameraAt,
  canvasCameraCss,
  cameraAnimationAt,
  effectiveDuration,
  frameTimes,
  poseAt,
  poseCss,
  videoTrim,
} from '../animation'
import { DEFAULT_SETTINGS, restoreSettings } from '../project'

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

describe('existing presets', () => {
  it('keep their pose and 3D camera output unchanged', () => {
    const old = ['none', 'zoom-in', 'zoom-out', 'pan-down', 'tilt', 'pop', 'float'] as const
    const sample = old.map((p) => [p, [0, 0.25, 0.5, 1].map((t) => [poseAt(p, t), cameraAnimationAt(p, t)])])
    expect(JSON.stringify(sample)).toBe(BASELINE)
  })
})

describe('canvasCameraAt (Focus Zoom)', () => {
  const focusZoom = (focusPoint: { x: number; y: number }, focusZoom = 2) => ({
    preset: 'focus-zoom' as const,
    duration: 4,
    focus: { x: 50, y: 50 },
    focusPoint,
    focusZoom,
  })
  // Where a canvas point lands on screen, as a fraction of the canvas.
  const project = (c: { scale: number; tx: number; ty: number }, p: { x: number; y: number }) => ({
    x: c.scale * p.x + c.tx,
    y: c.scale * p.y + c.ty,
  })

  it('starts and ends on the untouched canvas', () => {
    const anim = focusZoom({ x: 0.3, y: 0.6 })
    expect(canvasCameraAt(anim, 0)).toEqual(CANVAS_CAMERA_IDENTITY)
    expect(canvasCameraAt(anim, 1)).toEqual(CANVAS_CAMERA_IDENTITY)
  })

  it('holds the full zoom with the focus point centered through the middle of the clip', () => {
    const focus = { x: 0.4, y: 0.55 }
    for (const t of [0.3, 0.5, 0.7]) {
      const c = canvasCameraAt(focusZoom(focus, 2.5), t)
      expect(c.scale).toBeCloseTo(2.5)
      expect(project(c, focus).x).toBeCloseTo(0.5)
      expect(project(c, focus).y).toBeCloseTo(0.5)
    }
  })

  it('clamps the pan so no edge past the canvas shows', () => {
    for (const focus of [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0.05, y: 0.95 }]) {
      for (const t of [0.1, 0.2, 0.5, 0.85]) {
        const c = canvasCameraAt(focusZoom(focus, 3), t)
        // The canvas corners must stay at or beyond the visible frame.
        expect(c.tx).toBeLessThanOrEqual(1e-9)
        expect(c.ty).toBeLessThanOrEqual(1e-9)
        expect(c.scale + c.tx).toBeGreaterThanOrEqual(1 - 1e-9)
        expect(c.scale + c.ty).toBeGreaterThanOrEqual(1 - 1e-9)
      }
    }
    const corner = canvasCameraAt(focusZoom({ x: 0, y: 0 }), 0.5)
    expect(corner).toEqual({ scale: 2, tx: 0, ty: 0 })
  })

  it('eases in, holds, then eases out symmetrically', () => {
    const scale = (t: number) => canvasCameraAt(focusZoom({ x: 0.5, y: 0.5 }), t).scale
    expect(scale(0.03) - scale(0)).toBeLessThan(scale(0.16) - scale(0.13))
    expect(scale(0.1)).toBeLessThan(scale(0.2))
    expect(scale(0.8)).toBeGreaterThan(scale(0.9))
    expect(scale(0.15)).toBeCloseTo(scale(0.85))
  })

  it('defaults focus to the center at 2x for projects saved without them', () => {
    const c = canvasCameraAt({ preset: 'focus-zoom', duration: 4, focus: { x: 50, y: 50 } }, 0.5)
    expect(c.scale).toBeCloseTo(DEFAULT_FOCUS_ZOOM)
    expect(DEFAULT_FOCUS_ZOOM).toBe(2)
    expect(project(c, { x: 0.5, y: 0.5 }).x).toBeCloseTo(0.5)
  })

  it('leaves the canvas still for every other preset', () => {
    for (const p of ANIMATION_PRESETS.filter((a) => a.id !== 'focus-zoom')) {
      expect(canvasCameraAt({ ...focusZoom({ x: 0.1, y: 0.1 }), preset: p.id }, 0.5)).toEqual(CANVAS_CAMERA_IDENTITY)
    }
  })

  it('does not move the device pose or the 3D camera, which zoom with the canvas', () => {
    expect(poseAt('focus-zoom', 0.5)).toEqual(IDENTITY)
    expect(cameraAnimationAt('focus-zoom', 0.5)).toEqual(CAMERA_ANIMATION_IDENTITY)
  })
})

describe('canvasCameraCss', () => {
  it('is none at rest and translates then scales from the top-left otherwise', () => {
    expect(canvasCameraCss(CANVAS_CAMERA_IDENTITY)).toBe('none')
    expect(canvasCameraCss({ scale: 2, tx: -0.25, ty: -0.5 })).toBe('translate(-25%, -50%) scale(2)')
  })
})

// Output of the presets before Focus Zoom was added.
const BASELINE =
  '[["none",[[{"scale":1,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":0,"dElevation":0,"dFov":0,"zoom":1,"dLidAngle":0}],[{"scale":1,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":0,"dElevation":0,"dFov":0,"zoom":1,"dLidAngle":0}],[{"scale":1,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":0,"dElevation":0,"dFov":0,"zoom":1,"dLidAngle":0}],[{"scale":1,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":0,"dElevation":0,"dFov":0,"zoom":1,"dLidAngle":0}]]],["zoom-in",[[{"scale":1,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":0,"dElevation":0,"dFov":0,"zoom":1,"dLidAngle":0}],[{"scale":1.0375,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":-0.875,"dElevation":0.25,"dFov":-0.25,"zoom":1.02375,"dLidAngle":0}],[{"scale":1.3,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":-7,"dElevation":2,"dFov":-2,"zoom":1.19,"dLidAngle":0}],[{"scale":1.6,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":-14,"dElevation":4,"dFov":-4,"zoom":1.38,"dLidAngle":0}]]],["zoom-out",[[{"scale":1.6,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":14,"dElevation":4,"dFov":-4,"zoom":1.38,"dLidAngle":0}],[{"scale":1.5625,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":13.125,"dElevation":3.75,"dFov":-3.75,"zoom":1.35625,"dLidAngle":0}],[{"scale":1.3,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":7,"dElevation":2,"dFov":-2,"zoom":1.19,"dLidAngle":0}],[{"scale":1,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":0,"dElevation":0,"dFov":0,"zoom":1,"dLidAngle":0}]]],["pan-down",[[{"scale":1.5,"tx":0,"ty":25,"rx":0,"ry":0,"rz":0},{"dAzimuth":-6,"dElevation":22,"dFov":0,"zoom":1.22,"dLidAngle":0}],[{"scale":1.5,"tx":0,"ty":21.875,"rx":0,"ry":0,"rz":0},{"dAzimuth":-5.25,"dElevation":19.75,"dFov":0,"zoom":1.22,"dLidAngle":0}],[{"scale":1.5,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":0,"dElevation":4,"dFov":0,"zoom":1.22,"dLidAngle":0}],[{"scale":1.5,"tx":0,"ty":-25,"rx":0,"ry":0,"rz":0},{"dAzimuth":6,"dElevation":-14,"dFov":0,"zoom":1.22,"dLidAngle":0}]]],["tilt",[[{"scale":1,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":0,"dElevation":0,"dFov":0,"zoom":1,"dLidAngle":0}],[{"scale":1,"tx":0,"ty":0,"rx":0.75,"ry":-1.25,"rz":0.25},{"dAzimuth":-1.75,"dElevation":0.75,"dFov":0.1875,"zoom":0.99625,"dLidAngle":0}],[{"scale":1,"tx":0,"ty":0,"rx":6,"ry":-10,"rz":2},{"dAzimuth":-14,"dElevation":6,"dFov":1.5,"zoom":0.97,"dLidAngle":0}],[{"scale":1,"tx":0,"ty":0,"rx":12,"ry":-20,"rz":4},{"dAzimuth":-28,"dElevation":12,"dFov":3,"zoom":0.94,"dLidAngle":0}]]],["pop",[[{"scale":0.6000000000000001,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":-24,"dElevation":12,"dFov":4,"zoom":0.6800000000000002,"dLidAngle":-34}],[{"scale":0.9269638750000001,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":-10.125,"dElevation":5.0625,"dFov":1.6875,"zoom":0.9415711,"dLidAngle":-14.34375}],[{"scale":1.035079,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":-3,"dElevation":1.5,"dFov":0.5,"zoom":1.0280632,"dLidAngle":-4.25}],[{"scale":1,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":0,"dElevation":0,"dFov":0,"zoom":1,"dLidAngle":0}]]],["float",[[{"scale":1,"tx":0,"ty":0,"rx":0,"ry":0,"rz":0},{"dAzimuth":0,"dElevation":0,"dFov":0,"zoom":1,"dLidAngle":0}],[{"scale":1,"tx":0,"ty":-3,"rx":0,"ry":0,"rz":1.5},{"dAzimuth":8,"dElevation":1.9999999999999998,"dFov":0,"zoom":0.985,"dLidAngle":0}],[{"scale":1,"tx":0,"ty":-3.6739403974420594e-16,"rx":0,"ry":0,"rz":1.8369701987210297e-16},{"dAzimuth":9.797174393178826e-16,"dElevation":4,"dFov":0,"zoom":0.97,"dLidAngle":0}],[{"scale":1,"tx":0,"ty":7.347880794884119e-16,"rx":0,"ry":0,"rz":-3.6739403974420594e-16},{"dAzimuth":-1.959434878635765e-15,"dElevation":0,"dFov":0,"zoom":1,"dLidAngle":0}]]]]'
