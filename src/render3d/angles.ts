/** Camera presets, device colours and screen fitting: pure data, no three.js. */

export type DeviceModel = 'phone' | 'laptop'
export type AnglePreset = 'front' | 'three-quarter-left' | 'three-quarter-right' | 'low-hero' | 'top'
export type DeviceColor = 'silver' | 'space-black' | 'clay-light' | 'clay-dark' | 'matte-sand'
export type Orientation = 'portrait' | 'landscape'

export const ANGLE_PRESETS: readonly AnglePreset[] = [
  'front',
  'three-quarter-left',
  'three-quarter-right',
  'low-hero',
  'top',
]
export const DEVICE_COLORS: readonly DeviceColor[] = [
  'silver',
  'space-black',
  'clay-light',
  'clay-dark',
  'matte-sand',
]

export type Vec3 = [number, number, number]

/** Custom 3D camera orbit angles in degrees; azimuth 0 faces the screen, negative moves camera left. */
export interface CameraAngles {
  azimuth: number
  elevation: number
  fov?: number
}

/** Default laptop lid opening angle in degrees from closed (90° = vertical, 106° = 16° lean back). */
export const DEFAULT_LID_ANGLE = 106
export const LID_ANGLE_RANGE = { min: 0, max: 140 } as const
export const ELEVATION_LIMITS = { min: -80, max: 85 } as const
export const FOV_LIMITS = { min: 15, max: 70 } as const

export interface CameraPose {
  /** Unit vector from the device towards the camera. */
  direction: Vec3
  /** Vertical field of view in degrees. */
  fov: number
  /** Rotation of the device around X before framing (the phone lies flat for the top view). */
  tilt: number
}

// [azimuth, elevation, fov] in degrees; azimuth 0 faces the screen, negative moves the camera left.
const POSES: Record<DeviceModel, Record<AnglePreset, [number, number, number]>> = {
  phone: {
    front: [0, 0, 26],
    'three-quarter-left': [-34, 8, 26],
    'three-quarter-right': [34, 8, 26],
    'low-hero': [22, -14, 30],
    top: [0, 62, 28],
  },
  laptop: {
    front: [0, 14, 26],
    'three-quarter-left': [-38, 20, 28],
    'three-quarter-right': [38, 20, 28],
    'low-hero': [26, 5, 32],
    top: [0, 58, 28],
  },
}

const rad = (deg: number) => (deg * Math.PI) / 180
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export function clampLidAngle(deg: number): number {
  return clamp(deg, LID_ANGLE_RANGE.min, LID_ANGLE_RANGE.max)
}

export function clampElevation(deg: number): number {
  return clamp(deg, ELEVATION_LIMITS.min, ELEVATION_LIMITS.max)
}

/** Exact azimuth, elevation and FOV (in degrees) of a named preset for `model`. */
export function presetAngles(model: DeviceModel, angle: AnglePreset): { azimuth: number; elevation: number; fov: number } {
  const [azimuth, elevation, fov] = POSES[model][angle]
  return { azimuth, elevation, fov }
}

export function cameraPose(model: DeviceModel, angle: AnglePreset, customCamera?: Partial<CameraAngles>): CameraPose {
  const base = presetAngles(model, angle)
  const az = customCamera?.azimuth ?? base.azimuth
  // Clamp elevation away from ±90° so lookAt with world-up (0, 1, 0) never hits pole singularity.
  const el = clampElevation(customCamera?.elevation ?? base.elevation)
  const fov = clamp(customCamera?.fov ?? base.fov, FOV_LIMITS.min, FOV_LIMITS.max)
  const tilt = model === 'phone' && angle === 'top' ? -Math.PI / 2 : 0
  const direction: Vec3 = [
    Math.sin(rad(az)) * Math.cos(rad(el)),
    Math.sin(rad(el)),
    Math.cos(rad(az)) * Math.cos(rad(el)),
  ]
  return { direction, fov, tilt }
}

export interface DeviceMaterialColors {
  body: number
  back: number
  keys: number
  hinge: number
  /** PBR metalness of the chassis (1 for anodized metal, ~0.04 for matte clay). */
  metalness: number
  /** PBR roughness of the chassis (laptop body). */
  roughness: number
  /** Optional phone-specific chassis roughness when different from laptop. */
  phoneRoughness?: number
  /** True for matte/clay studio finishes. */
  clay?: boolean
}

const MATERIALS: Record<DeviceColor, DeviceMaterialColors> = {
  silver: {
    body: 0xc4c7cc,
    back: 0xd9dbde,
    keys: 0x0b0b0c,
    hinge: 0x8c8f94,
    metalness: 1,
    roughness: 0.36,
    phoneRoughness: 0.28,
  },
  'space-black': {
    body: 0x3a3b3f,
    back: 0x2e2f33,
    keys: 0x070708,
    hinge: 0x1f2023,
    metalness: 1,
    roughness: 0.36,
    phoneRoughness: 0.28,
  },
  'clay-light': {
    body: 0xe6e7ea,
    back: 0xedeef0,
    keys: 0xd3d5da,
    hinge: 0xc9ccd2,
    metalness: 0.04,
    roughness: 0.78,
    clay: true,
  },
  'clay-dark': {
    body: 0x2f3237,
    back: 0x282a2f,
    keys: 0x1f2125,
    hinge: 0x24262b,
    metalness: 0.04,
    roughness: 0.78,
    clay: true,
  },
  'matte-sand': {
    body: 0xd8cec0,
    back: 0xe1d8cb,
    keys: 0xc2b6a6,
    hinge: 0xb5a897,
    metalness: 0.04,
    roughness: 0.78,
    clay: true,
  },
}

/** sRGB hex colours and PBR surface properties of the device materials. */
export function deviceColors(color: DeviceColor): DeviceMaterialColors {
  return MATERIALS[color] ?? MATERIALS.silver
}

export type ScreenFraming = {
  fit?: 'cover' | 'contain'
  /** Horizontal focal position (0 = left, 50 = center, 100 = right). */
  posX?: number
  /** Vertical focal position (0 = top, 50 = center, 100 = bottom). */
  posY?: number
  /** Zoom factor (1..3, default 1). */
  zoom?: number
}

/**
 * Texture repeat/offset that fills a screen of `screenAspect` (width / height) with an image of
 * `imageAspect` like CSS `object-fit: cover`; tall images keep their top, wide ones stay centred.
 * Texture space has v = 0 at the image top (textures are uploaded with `flipY = false`).
 */
export function coverFit(imageAspect: number, screenAspect: number) {
  if (imageAspect > screenAspect) {
    const rx = screenAspect / imageAspect
    return { repeat: [rx, 1] as const, offset: [(1 - rx) / 2, 0] as const }
  }
  const ry = imageAspect / screenAspect
  return { repeat: [1, ry] as const, offset: [0, 0] as const }
}

/**
 * Texture repeat/offset for a 3D device screen supporting `cover` and `contain` fit modes,
 * focal position (`posX`/`posY` in 0..100%), and `zoom` (1..3x).
 * Texture space has v = 0 at the image top (`flipY = false`).
 */
export function screenFit(imageAspect: number, screenAspect: number, framing: ScreenFraming = {}) {
  const fit = framing.fit ?? 'cover'
  const px = clamp(framing.posX ?? 50, 0, 100) / 100
  const py = clamp(framing.posY ?? 50, 0, 100) / 100
  const zoom = clamp(framing.zoom ?? 1, 1, 3)

  let baseRx = 1
  let baseRy = 1
  if (fit === 'contain') {
    if (imageAspect > screenAspect) baseRy = imageAspect / screenAspect
    else baseRx = screenAspect / imageAspect
  } else {
    if (imageAspect > screenAspect) baseRx = screenAspect / imageAspect
    else baseRy = imageAspect / screenAspect
  }

  const rx = baseRx / zoom
  const ry = baseRy / zoom
  return {
    repeat: [rx, ry] as const,
    offset: [(1 - rx) * px, (1 - ry) * py] as const,
  }
}
