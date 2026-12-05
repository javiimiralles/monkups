/**
 * Work the stage must do before it is rasterized, such as drawing 3D canvases at the export pixel ratio
 * or swapping live `<video>` screens onto snapshot canvases.
 * Stage parts register hooks; every export runs inside `withCapture`, and video exports call `prepareFrame`
 * before capturing each frame.
 */
type CaptureHook = (pixelRatio: number, capturing: boolean) => void | Promise<void>
type FrameHook = (timeSec: number) => void | Promise<void>

/** Pixel ratio of on-screen rendering: one canvas pixel per stage pixel (the stage is shown scaled down). */
export const DISPLAY_RATIO = 1

const hooks = new Set<CaptureHook>()
const frameHooks = new Set<FrameHook>()

/** Registers a capture lifecycle hook; returns its removal. */
export function beforeCapture(hook: CaptureHook) {
  hooks.add(hook)
  return () => {
    hooks.delete(hook)
  }
}

/** Registers a per-frame hook called with the frame timestamp in seconds during video export; returns its removal. */
export function beforeFrame(hook: FrameHook) {
  frameHooks.add(hook)
  return () => {
    frameHooks.delete(hook)
  }
}

const prepare = (pixelRatio: number, capturing: boolean) =>
  Promise.all([...hooks].map((hook) => hook(pixelRatio, capturing)))

/** Prepares stage parts (such as seeking video screens and redrawing 3D textures) for the frame at `timeSec`. */
export async function prepareFrame(timeSec: number): Promise<void> {
  await Promise.all([...frameHooks].map((hook) => hook(timeSec)))
}

/** Excludes elements marked `data-capture-ignore` (such as live `<video>` nodes) from DOM rasterization. */
export const captureFilter = (node: Node): boolean =>
  typeof Element === 'undefined' || !(node instanceof Element && node.hasAttribute('data-capture-ignore'))

/** Runs `job` with the stage prepared at `pixelRatio`, then returns it to the display ratio. */
export async function withCapture<T>(pixelRatio: number, job: () => Promise<T>): Promise<T> {
  await prepare(pixelRatio, true)
  try {
    return await job()
  } finally {
    await prepare(DISPLAY_RATIO, false)
  }
}
