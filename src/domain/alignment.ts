import { deviceAspect, getDevice } from './devices.ts'
import { PADDING, layoutScreens, placeScreen, type Layout, type Rect } from './layout.ts'
import type { MediaSize, ScreenSettings } from './project.ts'
import { stylePad, type FrameStyle } from './styles.ts'

export type SnapGuide = {
  orientation: 'v' | 'h'
  /** X coordinate (stage px) for vertical guides; Y coordinate (stage px) for horizontal guides. */
  pos: number
  /** Starting coordinate along the perpendicular axis (stage px). */
  start: number
  /** Ending coordinate along the perpendicular axis (stage px). */
  end: number
}

export type AlignEdge = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom'

export const DEFAULT_SNAP_THRESHOLD = 8

type Target = {
  pos: number
  start: number
  end: number
  isStage: boolean
}

const EPS = 1e-4

function findBestAxisSnap(
  anchors: readonly number[],
  targets: readonly Target[],
  threshold: number,
): { diff: number; pos: number } | null {
  let best: { diff: number; pos: number } | null = null
  let bestDist = Infinity
  for (const target of targets) {
    for (const anchor of anchors) {
      const diff = target.pos - anchor
      const dist = Math.abs(diff)
      if (dist <= threshold && dist < bestDist - EPS) {
        bestDist = dist
        best = { diff, pos: target.pos }
      }
    }
  }
  return best
}

function buildGuide(
  orientation: 'v' | 'h',
  pos: number,
  draggedSpanStart: number,
  draggedSpanEnd: number,
  stageSpan: number,
  targets: readonly Target[],
): SnapGuide {
  let start = draggedSpanStart
  let end = draggedSpanEnd
  for (const target of targets) {
    if (Math.abs(target.pos - pos) > EPS) continue
    if (target.isStage) return { orientation, pos, start: 0, end: stageSpan }
    start = Math.min(start, target.start)
    end = Math.max(end, target.end)
  }
  return { orientation, pos, start, end }
}

/**
 * Computes magnetic snap deltas and visual alignment guides for a dragged rectangle.
 * Snaps left/center/right and top/middle/bottom edges independently against stage bounds,
 * stage center, and every sibling rectangle.
 */
export function computeSnap(
  draggedRect: Rect,
  rawDx: number,
  rawDy: number,
  stage: { width: number; height: number },
  siblings: Rect[],
  threshold = DEFAULT_SNAP_THRESHOLD,
): { dx: number; dy: number; guides: SnapGuide[] } {
  if (threshold <= 0) return { dx: rawDx, dy: rawDy, guides: [] }

  const tx = draggedRect.x + rawDx
  const ty = draggedRect.y + rawDy
  const { width: w, height: h } = draggedRect

  const xTargets: Target[] = [
    { pos: stage.width / 2, start: 0, end: stage.height, isStage: true },
    { pos: 0, start: 0, end: stage.height, isStage: true },
    { pos: stage.width, start: 0, end: stage.height, isStage: true },
  ]
  const yTargets: Target[] = [
    { pos: stage.height / 2, start: 0, end: stage.width, isStage: true },
    { pos: 0, start: 0, end: stage.width, isStage: true },
    { pos: stage.height, start: 0, end: stage.width, isStage: true },
  ]

  for (const s of siblings) {
    const sBottom = s.y + s.height
    const sRight = s.x + s.width
    xTargets.push(
      { pos: s.x, start: s.y, end: sBottom, isStage: false },
      { pos: s.x + s.width / 2, start: s.y, end: sBottom, isStage: false },
      { pos: sRight, start: s.y, end: sBottom, isStage: false },
    )
    yTargets.push(
      { pos: s.y, start: s.x, end: sRight, isStage: false },
      { pos: s.y + s.height / 2, start: s.x, end: sRight, isStage: false },
      { pos: sBottom, start: s.x, end: sRight, isStage: false },
    )
  }

  const rawXAnchors = [tx, tx + w / 2, tx + w]
  const rawYAnchors = [ty, ty + h / 2, ty + h]

  const snapX = findBestAxisSnap(rawXAnchors, xTargets, threshold)
  const snapY = findBestAxisSnap(rawYAnchors, yTargets, threshold)

  const dx = snapX !== null ? rawDx + snapX.diff : rawDx
  const dy = snapY !== null ? rawDy + snapY.diff : rawDy

  const finalX = draggedRect.x + dx
  const finalY = draggedRect.y + dy

  const guides: SnapGuide[] = []
  if (snapX !== null) {
    guides.push(buildGuide('v', snapX.pos, finalY, finalY + h, stage.height, xTargets))
  }
  if (snapY !== null) {
    guides.push(buildGuide('h', snapY.pos, finalX, finalX + w, stage.width, yTargets))
  }

  return { dx, dy, guides }
}

/**
 * Returns the stage-pixel delta required to align `rect` to the requested edge or center of `stage`.
 */
export function alignRectDelta(
  rect: Rect,
  stage: { width: number; height: number },
  align: AlignEdge,
): { dx: number; dy: number } {
  switch (align) {
    case 'left':
      return { dx: -rect.x, dy: 0 }
    case 'center-x':
      return { dx: (stage.width - rect.width) / 2 - rect.x, dy: 0 }
    case 'right':
      return { dx: stage.width - rect.width - rect.x, dy: 0 }
    case 'top':
      return { dx: 0, dy: -rect.y }
    case 'center-y':
      return { dx: 0, dy: (stage.height - rect.height) / 2 - rect.y }
    case 'bottom':
      return { dx: 0, dy: stage.height - rect.height - rect.y }
  }
}

/** Computes the placed stage-pixel rectangle of every screen in the current design. */
export function computeScreenRects(
  screens: ScreenSettings[],
  media: Record<string, { size: MediaSize }>,
  layout: Layout,
  frameStyle: FrameStyle,
  stage: { width: number; height: number },
): Rect[] {
  const single = screens.length === 1
  const pad = PADDING * stage.width
  const innerAspect = (stage.width - 2 * pad) / (stage.height - 2 * pad)
  const aspects = screens.map((s) => {
    const device = getDevice(s.deviceId)
    const size = media[s.id]?.size
    const fallback = device.kind === 'screenshot' && single ? innerAspect : 16 / 10
    return deviceAspect(device, size ? size.width / size.height : fallback, stylePad(frameStyle), s.angle, s.orientation)
  })
  return layoutScreens(layout.preset, layout.gap, stage, aspects).map((slot, i) => placeScreen(slot, screens[i], stage))
}
