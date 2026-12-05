import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import {
  DEFAULT_LID_ANGLE,
  cameraPose,
  type AnglePreset,
  type CameraAngles,
  type DeviceModel,
  type Orientation,
  type Vec3,
} from './angles'
import { laptopBounds } from './laptop'
import { phoneBounds } from './phone'

export interface Framing {
  /** Device rotation around X (the phone lies flat for the top view). */
  tilt: number
  /** Device rotation around Z (90° for landscape phone). */
  roll: number
  /** Height of the surface the device rests on, after tilting. */
  floorY: number
  /** Floor area the contact shadow covers: [minX, maxX, minZ, maxZ]. */
  footprint: [number, number, number, number]
  /** Square-aspect camera looking at the device. */
  camera: PerspectiveCamera
  /** Region of the camera's NDC square that holds the device and its shadow. */
  region: { minX: number; maxX: number; minY: number; maxY: number }
  /** Width / height of that region: the aspect the canvas should have to frame the device tightly. */
  aspect: number
}

export interface FramingOptions {
  /** Custom camera angles (azimuth, elevation, optional fov); omitted fields fall back to the preset. */
  camera?: Partial<CameraAngles>
  /** Laptop lid opening angle in degrees (defaults to DEFAULT_LID_ANGLE). */
  lidAngle?: number
  /** Phone orientation ('portrait' default; 'landscape' rotates the 3D phone 90° around Z). */
  orientation?: Orientation
  /** Camera zoom factor (> 1 zooms closer, < 1 zooms further out; defaults to 1). */
  zoom?: number
  /**
   * Resting pose used as a stable framing anchor during 3D camera animations, so orbiting or moving
   * the laptop lid never causes auto-framing to pump scale or jump frame-to-frame.
   */
  stableBounds?: {
    camera?: Partial<CameraAngles>
    lidAngle?: number
  }
}

const PADDING = 0.04

function buildBounds(model: DeviceModel, tilt: number, lidAngle: number, roll = 0) {
  const rotM = new Matrix4().makeRotationX(tilt).multiply(new Matrix4().makeRotationZ(roll))
  const pts = (model === 'phone' ? phoneBounds() : laptopBounds(lidAngle)).map((p) =>
    new Vector3(...p).applyMatrix4(rotM),
  )

  const min = new Vector3(Infinity, Infinity, Infinity)
  const max = new Vector3(-Infinity, -Infinity, -Infinity)
  for (const p of pts) {
    min.min(p)
    max.max(p)
  }
  // The soft shadow spreads a little beyond the device on the floor.
  const spread = 0.1 * Math.max(max.x - min.x, max.z - min.z)
  const footprint: Framing['footprint'] = [min.x - spread, max.x + spread, min.z - spread, max.z + spread]
  for (const x of footprint.slice(0, 2)) for (const z of footprint.slice(2)) pts.push(new Vector3(x, min.y, z))

  const center = new Vector3()
  for (const p of pts) center.add(p)
  center.divideScalar(pts.length)
  const radius = Math.max(...pts.map((p) => p.distanceTo(center)))

  return { pts, floorY: min.y, footprint, center, radius }
}

function buildCamera(center: Vector3, radius: number, direction: Vec3, fov: number, clipRadius = radius) {
  const camera = new PerspectiveCamera(fov, 1, 1, 10_000)
  const dist = (radius / Math.sin(((fov / 2) * Math.PI) / 180)) * 1.05
  camera.position.copy(center).addScaledVector(new Vector3(...direction), dist)
  camera.near = Math.max(dist - clipRadius * 1.5, 1)
  camera.far = dist + clipRadius * 1.5
  camera.lookAt(center)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  return camera
}

function projectRegion(pts: Vector3[], camera: PerspectiveCamera) {
  const region = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
  for (const p of pts) {
    const q = p.clone().project(camera)
    region.minX = Math.min(region.minX, q.x)
    region.maxX = Math.max(region.maxX, q.x)
    region.minY = Math.min(region.minY, q.y)
    region.maxY = Math.max(region.maxY, q.y)
  }
  const padX = (region.maxX - region.minX) * PADDING
  const padY = (region.maxY - region.minY) * PADDING
  region.minX -= padX
  region.maxX += padX
  region.minY -= padY
  region.maxY += padY
  return region
}

export function framing(model: DeviceModel, angle: AnglePreset, options?: FramingOptions): Framing {
  const pose = cameraPose(model, angle, options?.camera)
  const lidAngle = options?.lidAngle ?? DEFAULT_LID_ANGLE
  const roll = model === 'phone' && options?.orientation === 'landscape' ? Math.PI / 2 : 0
  const current = buildBounds(model, pose.tilt, lidAngle, roll)

  let camera: PerspectiveCamera
  let region: Framing['region']

  if (options?.stableBounds) {
    const basePose = cameraPose(model, angle, options.stableBounds.camera)
    const baseLid = options.stableBounds.lidAngle ?? DEFAULT_LID_ANGLE
    const base = buildBounds(model, basePose.tilt, baseLid, roll)
    const baseCamera = buildCamera(base.center, base.radius, basePose.direction, basePose.fov)
    region = projectRegion(base.pts, baseCamera)
    camera = buildCamera(
      base.center,
      base.radius,
      pose.direction,
      pose.fov,
      Math.max(base.radius, current.radius),
    )
  } else {
    camera = buildCamera(current.center, current.radius, pose.direction, pose.fov)
    region = projectRegion(current.pts, camera)
  }

  const zoom = Math.max(0.25, options?.zoom ?? 1)
  if (zoom !== 1) {
    const cx = (region.minX + region.maxX) / 2
    const cy = (region.minY + region.maxY) / 2
    const halfW = (region.maxX - region.minX) / (2 * zoom)
    const halfH = (region.maxY - region.minY) / (2 * zoom)
    region.minX = cx - halfW
    region.maxX = cx + halfW
    region.minY = cy - halfH
    region.maxY = cy + halfH
  }

  return {
    tilt: pose.tilt,
    roll,
    floorY: current.floorY,
    footprint: current.footprint,
    camera,
    region,
    aspect: (region.maxX - region.minX) / (region.maxY - region.minY),
  }
}

/** Width / height of the device (with its shadow) as seen from `angle`, so a layout can size the canvas. */
export const projectedAspect = (model: DeviceModel, angle: AnglePreset, options?: FramingOptions) =>
  framing(model, angle, options).aspect

/**
 * Crops `f.camera` to the device region, widened to `canvasAspect` so nothing is stretched,
 * and copies the result into `target`.
 */
export function applyFraming(target: PerspectiveCamera, f: Framing, canvasAspect: number) {
  let { minX, maxX, minY, maxY } = f.region
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  let w = maxX - minX
  let h = maxY - minY
  if (w / h < canvasAspect) w = h * canvasAspect
  else h = w / canvasAspect
  minX = cx - w / 2
  maxY = cy + h / 2
  target.copy(f.camera)
  const full = 10_000
  // NDC [-1, 1] maps to [0, full] pixels, y downwards.
  target.setViewOffset(full, full, ((minX + 1) / 2) * full, ((1 - maxY) / 2) * full, (w / 2) * full, (h / 2) * full)
}
