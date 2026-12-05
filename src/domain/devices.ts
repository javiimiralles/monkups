import type { AnglePreset, DeviceModel, Orientation } from '../render3d/angles'

export type { Orientation }

export type DeviceKind = 'screenshot' | 'browser' | 'window' | 'phone' | 'tablet' | 'laptop' | '3d'

export type Device = {
  id: string
  label: string
  kind: DeviceKind
  /** Native screen resolution in pixels, for fixed-screen hardware. */
  screen?: [number, number]
  /** Phone family distinguishing Apple Dynamic Island frames from Android punch-hole frames. */
  variant?: 'iphone' | 'android'
  browser?: 'safari' | 'chrome'
  /** Desktop operating system chrome for `window` frames. */
  platform?: 'macos' | 'windows'
  theme?: 'light' | 'dark'
  /** Realistic devices: the model the 3D renderer draws. */
  model?: DeviceModel
}

export type DeviceGroup = {
  id: string
  label: string
  kind: DeviceKind
  variant?: 'iphone' | 'android'
}

/**
 * Frame geometry in em, where every device is 100em wide (or 100em tall for landscape phone/tablet hardware).
 * The frame component sets font-size to the short edge / 100 for phone/tablet and width / 100 otherwise.
 */
export const GEOMETRY = {
  phoneBezel: 4.5,
  tabletBezel: 5,
  laptopLidWidth: 88,
  laptopBezel: 2,
  laptopBase: 3.5,
  toolbar: { safari: 5, chrome: 8, window: 4.5 },
} as const

export const DEVICES: Device[] = [
  { id: 'screenshot', label: 'Screenshot', kind: 'screenshot' },
  { id: 'safari-light', label: 'Safari Light', kind: 'browser', browser: 'safari', theme: 'light' },
  { id: 'safari-dark', label: 'Safari Dark', kind: 'browser', browser: 'safari', theme: 'dark' },
  { id: 'chrome-light', label: 'Chrome Light', kind: 'browser', browser: 'chrome', theme: 'light' },
  { id: 'chrome-dark', label: 'Chrome Dark', kind: 'browser', browser: 'chrome', theme: 'dark' },
  { id: 'macos-light', label: 'macOS Light', kind: 'window', platform: 'macos', theme: 'light' },
  { id: 'macos-dark', label: 'macOS Dark', kind: 'window', platform: 'macos', theme: 'dark' },
  { id: 'windows-light', label: 'Windows Light', kind: 'window', platform: 'windows', theme: 'light' },
  { id: 'windows-dark', label: 'Windows Dark', kind: 'window', platform: 'windows', theme: 'dark' },
  { id: 'iphone-17-pro', label: 'iPhone 17 Pro', kind: 'phone', variant: 'iphone', screen: [1206, 2622] },
  { id: 'iphone-17-pro-max', label: 'iPhone 17 Pro Max', kind: 'phone', variant: 'iphone', screen: [1320, 2868] },
  { id: 'iphone-16', label: 'iPhone 16', kind: 'phone', variant: 'iphone', screen: [1179, 2556] },
  { id: 'pixel-9-pro', label: 'Pixel 9 Pro', kind: 'phone', variant: 'android', screen: [1280, 2856] },
  { id: 'galaxy-s25-ultra', label: 'Galaxy S25 Ultra', kind: 'phone', variant: 'android', screen: [1440, 3120] },
  { id: 'ipad-pro-11', label: 'iPad Pro 11"', kind: 'tablet', screen: [1668, 2420] },
  { id: 'ipad-pro-13', label: 'iPad Pro 13"', kind: 'tablet', screen: [2064, 2752] },
  { id: 'macbook-air-13', label: 'MacBook Air 13"', kind: 'laptop', screen: [2560, 1664] },
  { id: 'macbook-pro-14', label: 'MacBook Pro 14"', kind: 'laptop', screen: [3024, 1964] },
  { id: 'phone-3d', label: 'Phone 3D', kind: '3d', model: 'phone' },
  { id: 'laptop-3d', label: 'Laptop 3D', kind: '3d', model: 'laptop' },
]

export const DEVICE_GROUPS: DeviceGroup[] = [
  { id: 'screenshot', label: 'Screenshot', kind: 'screenshot' },
  { id: 'browser', label: 'Browser', kind: 'browser' },
  { id: 'window', label: 'Desktop', kind: 'window' },
  { id: 'iphone', label: 'iPhone', kind: 'phone', variant: 'iphone' },
  { id: 'android', label: 'Android', kind: 'phone', variant: 'android' },
  { id: 'tablet', label: 'iPad', kind: 'tablet' },
  { id: 'laptop', label: 'Mac', kind: 'laptop' },
  { id: '3d', label: 'Realistic', kind: '3d' },
]

/** Returns the inspector group a device belongs to. */
export function deviceGroupOf(device: Device): DeviceGroup {
  return (
    DEVICE_GROUPS.find((g) => g.kind === device.kind && (g.variant === undefined || g.variant === device.variant)) ??
    DEVICE_GROUPS[0]
  )
}

/** Returns every device belonging to `group`. */
export function devicesInGroup(group: DeviceGroup): Device[] {
  return DEVICES.filter((d) => d.kind === group.kind && (group.variant === undefined || d.variant === group.variant))
}

/** True for devices that can rotate between portrait and landscape orientation. */
export function supportsOrientation(device: Device): boolean {
  return device.kind === 'phone' || device.kind === 'tablet' || (device.kind === '3d' && device.model === 'phone')
}

/**
 * Width / height the 3D renderer frames each model at (`projectedAspect` in src/render3d/fit.ts).
 * Copied here so layout never loads three.js; a unit test keeps both in sync.
 */
const REALISTIC_ASPECT: Record<DeviceModel, Record<AnglePreset, number>> = {
  phone: { front: 0.5879, 'three-quarter-left': 0.5296, 'three-quarter-right': 0.5296, 'low-hero': 0.6058, top: 0.7055 },
  laptop: { front: 1.4925, 'three-quarter-left': 1.3584, 'three-quarter-right': 1.3584, 'low-hero': 1.915, top: 0.981 },
}

const REALISTIC_LANDSCAPE_ASPECT: Record<'phone', Record<AnglePreset, number>> = {
  phone: { front: 2.5313, 'three-quarter-left': 1.9287, 'three-quarter-right': 1.9287, 'low-hero': 2.0447, top: 2.0853 },
}

export function getDevice(id: string): Device {
  return DEVICES.find((d) => d.id === id) ?? DEVICES[0]
}

/**
 * Width / height of the whole device, frame included.
 * `stylePad` (em) is the frame style drawn around screenshots, browser windows, and desktop windows;
 * `angle` frames realistic devices; `orientation` rotates phones, tablets, and 3D phones into landscape.
 */
export function deviceAspect(
  device: Device,
  mediaAspect: number,
  stylePad = 0,
  angle: AnglePreset = 'front',
  orientation: Orientation = 'portrait',
): number {
  const landscape = orientation === 'landscape' && supportsOrientation(device)
  const screen = device.screen
  const screenAspect = screen ? (landscape ? screen[1] / screen[0] : screen[0] / screen[1]) : mediaAspect
  const g = GEOMETRY
  const inner = 100 - 2 * stylePad
  switch (device.kind) {
    case 'screenshot':
      return 100 / (inner / mediaAspect + 2 * stylePad)
    case 'browser':
      return 100 / (inner / mediaAspect + g.toolbar[device.browser ?? 'safari'] + 2 * stylePad)
    case 'window':
      return 100 / (inner / mediaAspect + g.toolbar.window + 2 * stylePad)
    case 'phone': {
      const bezel = g.phoneBezel
      if (landscape) {
        // Height is 100em (same short-edge em scale as portrait), so bezel thickness stays physically identical.
        const screenHeight = 100 - 2 * bezel
        return (screenHeight * screenAspect + 2 * bezel) / 100
      }
      const screenWidth = 100 - 2 * bezel
      return 100 / (screenWidth / screenAspect + 2 * bezel)
    }
    case 'tablet': {
      const bezel = g.tabletBezel
      if (landscape) {
        const screenHeight = 100 - 2 * bezel
        return (screenHeight * screenAspect + 2 * bezel) / 100
      }
      const screenWidth = 100 - 2 * bezel
      return 100 / (screenWidth / screenAspect + 2 * bezel)
    }
    case 'laptop': {
      const screenWidth = g.laptopLidWidth - 2 * g.laptopBezel
      return 100 / (screenWidth / screenAspect + 2 * g.laptopBezel + g.laptopBase)
    }
    case '3d':
      if (device.model === 'phone' && landscape) return REALISTIC_LANDSCAPE_ASPECT.phone[angle]
      return REALISTIC_ASPECT[device.model ?? 'phone'][angle]
  }
}

/** Largest box with the given aspect (width / height) that fits inside `box`. */
export function fitBox(box: { width: number; height: number }, aspect: number) {
  const width = Math.min(box.width, box.height * aspect)
  return { width, height: width / aspect }
}
