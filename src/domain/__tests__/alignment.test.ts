import { describe, expect, it } from 'vitest'
import { alignRectDelta, computeScreenRects, computeSnap, type AlignEdge } from '../alignment'
import type { Rect } from '../layout'
import { newScreen } from '../project'

const stage = { width: 1200, height: 900 }

describe('computeSnap', () => {
  it('returns raw deltas and no guides when nothing is within threshold', () => {
    const rect: Rect = { x: 100, y: 100, width: 200, height: 150 }
    const res = computeSnap(rect, 37, 41, stage, [])
    expect(res).toEqual({ dx: 37, dy: 41, guides: [] })
  })

  it('snaps horizontal and vertical centers to stage center with full-stage guides', () => {
    // Center of rect at (100 + 100, 100 + 75) = (200, 175); stage center is (600, 450).
    // Moving by (395, 280) puts center at (595, 455) -> within 8px of (600, 450).
    const rect: Rect = { x: 100, y: 100, width: 200, height: 150 }
    const res = computeSnap(rect, 395, 280, stage, [])
    expect(res.dx).toBe(400)
    expect(res.dy).toBe(275)
    expect(res.guides).toEqual([
      { orientation: 'v', pos: 600, start: 0, end: 900 },
      { orientation: 'h', pos: 450, start: 0, end: 1200 },
    ])
  })

  it('snaps dragged edges to stage left, right, top, and bottom edges', () => {
    const rect: Rect = { x: 100, y: 100, width: 200, height: 150 }

    const topLeft = computeSnap(rect, -95, -104, stage, [])
    expect(topLeft.dx).toBe(-100)
    expect(topLeft.dy).toBe(-100)
    expect(topLeft.guides).toEqual([
      { orientation: 'v', pos: 0, start: 0, end: 900 },
      { orientation: 'h', pos: 0, start: 0, end: 1200 },
    ])

    const bottomRight = computeSnap(rect, 896, 654, stage, [])
    expect(bottomRight.dx).toBe(900)
    expect(bottomRight.dy).toBe(650)
    expect(bottomRight.guides).toEqual([
      { orientation: 'v', pos: 1200, start: 0, end: 900 },
      { orientation: 'h', pos: 900, start: 0, end: 1200 },
    ])
  })

  it('snaps to sibling edges and centers with segments spanning between the aligned rects', () => {
    const dragged: Rect = { x: 100, y: 100, width: 200, height: 120 }
    const sibling: Rect = { x: 350, y: 500, width: 160, height: 200 }

    // Drag left edge near sibling left edge (x = 350): rawDx = 246 -> tentative x = 346 (4px away)
    const res = computeSnap(dragged, 246, 10, stage, [sibling])
    expect(res.dx).toBe(250)
    expect(res.dy).toBe(10)
    expect(res.guides).toEqual([{ orientation: 'v', pos: 350, start: 110, end: 700 }])

    // Drag dragged right edge (x + 200) near sibling center (x = 430): tentative x = 230 -> rawDx = 135 (5px off)
    const rightToCenter = computeSnap(dragged, 135, 0, stage, [sibling])
    expect(rightToCenter.dx).toBe(130)
    expect(rightToCenter.guides).toEqual([{ orientation: 'v', pos: 430, start: 100, end: 700 }])

    // Dragged bottom edge (y + 120) near sibling top edge (y = 500): tentative y = 380 -> rawDy = 277 (3px off)
    const bottomToTop = computeSnap(dragged, 0, 277, stage, [sibling])
    expect(bottomToTop.dy).toBe(280)
    expect(bottomToTop.guides).toEqual([{ orientation: 'h', pos: 500, start: 100, end: 510 }])
  })

  it('picks the closest snap independently on X and Y when multiple candidates are within threshold', () => {
    const dragged: Rect = { x: 100, y: 100, width: 100, height: 100 }
    const sibA: Rect = { x: 300, y: 200, width: 100, height: 100 }
    const sibB: Rect = { x: 306, y: 207, width: 100, height: 100 }

    // Tentative x = 304 (4px from sibA.x=300, 2px from sibB.x=306) -> snaps to sibB (x=306)
    // Tentative y = 202 (2px from sibA.y=200, 5px from sibB.y=207) -> snaps to sibA (y=200)
    const res = computeSnap(dragged, 204, 102, stage, [sibA, sibB], 8)
    expect(res.dx).toBe(206)
    expect(res.dy).toBe(100)
    expect(res.guides).toEqual([
      { orientation: 'v', pos: 306, start: 200, end: 307 },
      { orientation: 'h', pos: 200, start: 300, end: 406 },
    ])
  })

  it('respects custom threshold and disables snapping when threshold is 0', () => {
    const rect: Rect = { x: 100, y: 100, width: 200, height: 100 }
    // 5px away from left edge (0): snaps at threshold 8, does not snap at threshold 4 or 0.
    expect(computeSnap(rect, -95, 0, stage, [], 8).dx).toBe(-100)
    expect(computeSnap(rect, -95, 0, stage, [], 4)).toEqual({ dx: -95, dy: 0, guides: [] })
    expect(computeSnap(rect, -95, 0, stage, [], 0)).toEqual({ dx: -95, dy: 0, guides: [] })
  })

  it('deduplicates overlapping guides and prefers full stage span when aligned with both stage and sibling', () => {
    const dragged: Rect = { x: 100, y: 100, width: 200, height: 100 }
    // Sibling is also centered horizontally at x = 600.
    const centeredSibling: Rect = { x: 520, y: 600, width: 160, height: 100 }
    const res = computeSnap(dragged, 398, 0, stage, [centeredSibling])
    expect(res.dx).toBe(400)
    expect(res.guides).toEqual([{ orientation: 'v', pos: 600, start: 0, end: 900 }])
  })
})

describe('alignRectDelta', () => {
  const rect: Rect = { x: 120, y: 80, width: 300, height: 200 }

  it('computes exact deltas for all six stage alignment edges', () => {
    const cases: [AlignEdge, { dx: number; dy: number }][] = [
      ['left', { dx: -120, dy: 0 }],
      ['center-x', { dx: 330, dy: 0 }],
      ['right', { dx: 780, dy: 0 }],
      ['top', { dx: 0, dy: -80 }],
      ['center-y', { dx: 0, dy: 270 }],
      ['bottom', { dx: 0, dy: 620 }],
    ]
    for (const [edge, expected] of cases) {
      expect(alignRectDelta(rect, stage, edge)).toEqual(expected)
    }
  })

  it('returns zero delta when rect is already aligned', () => {
    const centered: Rect = { x: 450, y: 350, width: 300, height: 200 }
    expect(alignRectDelta(centered, stage, 'center-x')).toEqual({ dx: 0, dy: 0 })
    expect(alignRectDelta(centered, stage, 'center-y')).toEqual({ dx: 0, dy: 0 })
  })
})

describe('computeScreenRects', () => {
  it('places screens using layout preset and screen offset/scale', () => {
    const screen = { ...newScreen('iphone-17-pro', 's1'), dx: 10, dy: -5, scale: 1 }
    const [rect] = computeScreenRects([screen], {}, { preset: 'row', gap: 4 }, 'default', stage)
    // Screen center should be shifted by +10% stage width (+120) and -5% stage height (-45) from stage center.
    expect(rect.x + rect.width / 2).toBeCloseTo(stage.width / 2 + 120)
    expect(rect.y + rect.height / 2).toBeCloseTo(stage.height / 2 - 45)
  })

  it('threads screen orientation into deviceAspect when computing placed screen rects', () => {
    const portrait = { ...newScreen('pixel-9-pro', 's1'), orientation: 'portrait' as const }
    const landscape = { ...newScreen('pixel-9-pro', 's1'), orientation: 'landscape' as const }
    const [pRect] = computeScreenRects([portrait], {}, { preset: 'row', gap: 4 }, 'default', stage)
    const [lRect] = computeScreenRects([landscape], {}, { preset: 'row', gap: 4 }, 'default', stage)
    expect(pRect.height).toBeGreaterThan(pRect.width)
    expect(lRect.width).toBeGreaterThan(lRect.height)
  })
})
