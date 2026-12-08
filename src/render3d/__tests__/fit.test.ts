import { Matrix4, PerspectiveCamera, Texture, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { ANGLE_PRESETS, DEFAULT_LID_ANGLE } from '../angles'
import { applyFraming, framing, projectedAspect } from '../fit'
import { LAPTOP, laptopBounds } from '../laptop'
import { PHONE, phoneBounds } from '../phone'
import { fitScreen } from '../shapes'

describe('projectedAspect', () => {
  it('frames the front phone close to its real proportions', () => {
    const aspect = projectedAspect('phone', 'front')
    expect(aspect).toBeGreaterThan(PHONE.w / PHONE.h)
    expect(aspect).toBeLessThan((PHONE.w / PHONE.h) * 1.35)
  })

  it('frames the open laptop wider than tall except from above', () => {
    for (const angle of ANGLE_PRESETS.filter((a) => a !== 'top'))
      expect(projectedAspect('laptop', angle)).toBeGreaterThan(1)
    expect(projectedAspect('laptop', 'top')).toBeGreaterThan(0.7)
  })

  it('frames the phone wider when it lies flat for the top view', () => {
    expect(projectedAspect('phone', 'top')).toBeGreaterThan(projectedAspect('phone', 'front'))
  })

  it('frames the landscape phone much wider than tall across all presets', () => {
    for (const angle of ANGLE_PRESETS) {
      const landscape = projectedAspect('phone', angle, { orientation: 'landscape' })
      const portrait = projectedAspect('phone', angle, { orientation: 'portrait' })
      expect(landscape).toBeGreaterThan(1.8)
      expect(landscape).toBeGreaterThan(portrait)
    }
  })
})

describe('framing', () => {
  it('keeps every device corner inside the framed region', () => {
    for (const angle of ANGLE_PRESETS) {
      const f = framing('laptop', angle)
      for (const p of laptopBounds()) {
        const q = new Vector3(...p).project(f.camera)
        expect(q.x).toBeGreaterThanOrEqual(f.region.minX)
        expect(q.x).toBeLessThanOrEqual(f.region.maxX)
        expect(q.y).toBeGreaterThanOrEqual(f.region.minY)
        expect(q.y).toBeLessThanOrEqual(f.region.maxY)
      }
    }
  })

  it('puts the laptop on the floor and the open lid above the base', () => {
    const f = framing('laptop', 'front')
    expect(f.floorY).toBe(0)
    const top = Math.max(...laptopBounds().map((p) => p[1]))
    expect(top).toBeGreaterThan(LAPTOP.lidH * 0.9)
  })

  it('crops the camera to the canvas aspect without stretching', () => {
    const f = framing('phone', 'front')
    const cam = new PerspectiveCamera()
    applyFraming(cam, f, 2)
    expect(cam.view!.width / cam.view!.height).toBeCloseTo(2)
    applyFraming(cam, f, 0.25)
    expect(cam.view!.width / cam.view!.height).toBeCloseTo(0.25)
  })

  it('recomputes laptop bounds accurately for custom lid angles', () => {
    expect(laptopBounds()).toEqual(laptopBounds(DEFAULT_LID_ANGLE))

    const closed = laptopBounds(0)
    const upright = laptopBounds(90)
    const wide = laptopBounds(135)

    const maxY = (pts: [number, number, number][]) => Math.max(...pts.map((p) => p[1]))
    const minZ = (pts: [number, number, number][]) => Math.min(...pts.map((p) => p[2]))

    // Closed lid lies flat on the base; upright lid reaches full vertical height; wide lid leans further back.
    expect(maxY(closed)).toBeLessThan(LAPTOP.baseH + LAPTOP.lidT + 5)
    expect(maxY(upright)).toBeGreaterThan(LAPTOP.lidH + LAPTOP.baseH)
    expect(maxY(upright)).toBeGreaterThan(maxY(wide))
    expect(minZ(wide)).toBeLessThan(minZ(laptopBounds(DEFAULT_LID_ANGLE)))
  })

  it('keeps every corner inside the framed region for custom camera angles and lid angles', () => {
    const cameras = [
      { azimuth: -160, elevation: 25 },
      { azimuth: -90, elevation: 15 },
      { azimuth: 45, elevation: -30 },
      { azimuth: 135, elevation: 75 },
    ]
    for (const camera of cameras) {
      for (const lidAngle of [0, 90, 130]) {
        const f = framing('laptop', 'front', { camera, lidAngle })
        for (const p of laptopBounds(lidAngle)) {
          const q = new Vector3(...p).project(f.camera)
          expect(q.x).toBeGreaterThanOrEqual(f.region.minX)
          expect(q.x).toBeLessThanOrEqual(f.region.maxX)
          expect(q.y).toBeGreaterThanOrEqual(f.region.minY)
          expect(q.y).toBeLessThanOrEqual(f.region.maxY)
        }
      }
    }
  })

  it('scales the framed NDC region by zoom while preserving aspect ratio', () => {
    const base = framing('phone', 'three-quarter-left')
    const zoomedIn = framing('phone', 'three-quarter-left', { zoom: 1.5 })
    const zoomedOut = framing('phone', 'three-quarter-left', { zoom: 0.7 })

    const width = (f: ReturnType<typeof framing>) => f.region.maxX - f.region.minX
    expect(width(zoomedIn)).toBeCloseTo(width(base) / 1.5)
    expect(width(zoomedOut)).toBeCloseTo(width(base) / 0.7)
    expect(zoomedIn.aspect).toBeCloseTo(base.aspect)
    expect(zoomedOut.aspect).toBeCloseTo(base.aspect)
  })

  it('anchors animated framing on stableBounds so layout aspect never jumps while footprint tracks lid angle', () => {
    const baseCamera = { azimuth: -30, elevation: 18 }
    const staticFrame = framing('laptop', 'front', { camera: baseCamera, lidAngle: 106 })
    const identityAnim = framing('laptop', 'front', {
      camera: baseCamera,
      lidAngle: 106,
      zoom: 1,
      stableBounds: { camera: baseCamera, lidAngle: 106 },
    })
    expect(identityAnim.region).toEqual(staticFrame.region)
    expect(identityAnim.aspect).toBeCloseTo(staticFrame.aspect)

    const midAnim = framing('laptop', 'front', {
      camera: { azimuth: -54, elevation: 30 },
      lidAngle: 72,
      zoom: 0.8,
      stableBounds: { camera: baseCamera, lidAngle: 106 },
    })
    // Aspect stays locked to the resting pose while footprint follows the partially closed lid.
    expect(midAnim.aspect).toBeCloseTo(staticFrame.aspect)
    expect(midAnim.footprint[2]).toBeGreaterThan(staticFrame.footprint[2])
  })

  it('rotates the 3D phone 90° around Z in landscape and keeps every corner framed', () => {
    for (const angle of ANGLE_PRESETS) {
      const f = framing('phone', angle, { orientation: 'landscape' })
      expect(f.roll).toBeCloseTo(Math.PI / 2)
      const rot = new Matrix4().makeRotationX(f.tilt).multiply(new Matrix4().makeRotationZ(f.roll))
      for (const p of phoneBounds()) {
        const q = new Vector3(...p).applyMatrix4(rot).project(f.camera)
        expect(q.x).toBeGreaterThanOrEqual(f.region.minX)
        expect(q.x).toBeLessThanOrEqual(f.region.maxX)
        expect(q.y).toBeGreaterThanOrEqual(f.region.minY)
        expect(q.y).toBeLessThanOrEqual(f.region.maxY)
      }
    }
    expect(framing('laptop', 'front', { orientation: 'landscape' }).roll).toBe(0)
  })
})

describe('fitScreen', () => {
  it('uses videoWidth and videoHeight when the texture source is a video element', () => {
    const tex = new Texture({ width: 0, height: 0, videoWidth: 1920, videoHeight: 1080 } as unknown as HTMLVideoElement)
    fitScreen(tex, 0.5)
    expect(tex.repeat.x).toBeCloseTo(0.5 / (16 / 9))
    expect(tex.repeat.y).toBe(1)
    expect(tex.offset.x).toBeCloseTo((1 - tex.repeat.x) / 2)
    expect(tex.offset.y).toBe(0)
  })

  it('falls back to width and height for images and ignores zero-sized sources', () => {
    const imgTex = new Texture({ width: 1000, height: 2000 } as unknown as HTMLImageElement)
    fitScreen(imgTex, 1)
    expect(imgTex.repeat.x).toBe(1)
    expect(imgTex.repeat.y).toBeCloseTo(0.5)

    const emptyTex = new Texture({ width: 0, height: 0 } as unknown as HTMLImageElement)
    fitScreen(emptyTex, 1)
    expect(emptyTex.repeat.x).toBe(1)
    expect(emptyTex.repeat.y).toBe(1)
  })
})
