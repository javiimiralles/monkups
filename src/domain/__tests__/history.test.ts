import { describe, expect, it } from 'vitest'
import {
  COALESCE_WINDOW_MS,
  MAX_HISTORY,
  clearHistory,
  collectHistoryBlobUrls,
  createHistory,
  deepEqual,
  pushHistory,
  redoHistory,
  settingsBlobUrls,
  undoHistory,
} from '../history'
import { newOverlay } from '../overlays'
import { DEFAULT_SETTINGS, type Settings } from '../project'

const withRadius = (radius: number): Settings => ({ ...DEFAULT_SETTINGS, radius })

describe('deepEqual', () => {
  it('compares primitives, arrays, nested objects, key order, and undefined fields', () => {
    expect(deepEqual({ a: 1, b: [2, { c: 3 }] }, { b: [2, { c: 3 }], a: 1 })).toBe(true)
    expect(deepEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true)
    expect(deepEqual({ a: 1, b: [2, 3] }, { a: 1, b: [2, 4] })).toBe(false)
    expect(deepEqual([1, 2], { 0: 1, 1: 2 })).toBe(false)
    expect(deepEqual(NaN, NaN)).toBe(true)
  })
})

describe('history stack', () => {
  it('starts empty and treats undo/redo on empty stacks as no-ops', () => {
    const h = createHistory<Settings>()
    expect(h.past).toEqual([])
    expect(h.future).toEqual([])
    expect(undoHistory(h, DEFAULT_SETTINGS)).toEqual({ history: h, snapshot: null })
    expect(redoHistory(h, DEFAULT_SETTINGS)).toEqual({ history: h, snapshot: null })
  })

  it('pushes snapshots immutably and supports multi-step undo and redo', () => {
    const s0 = withRadius(10)
    const s1 = withRadius(20)
    const s2 = withRadius(30)

    let h = createHistory<Settings>()
    h = pushHistory(h, s0, { next: s1, now: 1000 })
    h = pushHistory(h, s1, { next: s2, now: 2000 })

    expect(h.past.map((s) => s.radius)).toEqual([10, 20])
    expect(h.future).toEqual([])

    const u1 = undoHistory(h, s2)
    expect(u1.snapshot?.radius).toBe(20)
    expect(u1.history.past.map((s) => s.radius)).toEqual([10])
    expect(u1.history.future.map((s) => s.radius)).toEqual([30])

    const u2 = undoHistory(u1.history, u1.snapshot!)
    expect(u2.snapshot?.radius).toBe(10)
    expect(u2.history.past).toEqual([])
    expect(u2.history.future.map((s) => s.radius)).toEqual([30, 20])

    const r1 = redoHistory(u2.history, u2.snapshot!)
    expect(r1.snapshot?.radius).toBe(20)
    expect(r1.history.past.map((s) => s.radius)).toEqual([10])
    expect(r1.history.future.map((s) => s.radius)).toEqual([30])

    const r2 = redoHistory(r1.history, r1.snapshot!)
    expect(r2.snapshot?.radius).toBe(30)
    expect(r2.history.past.map((s) => s.radius)).toEqual([10, 20])
    expect(r2.history.future).toEqual([])
  })

  it('clones stored snapshots so external mutations cannot corrupt history', () => {
    const mutable = structuredClone(DEFAULT_SETTINGS)
    const h = pushHistory(createHistory<Settings>(), mutable, { next: withRadius(40), now: 1000 })
    mutable.rotation.x = 99
    expect(h.past[0].rotation.x).toBe(0)
  })

  it('skips pushing when next equals previousSnapshot and preserves future', () => {
    const s0 = withRadius(10)
    const s1 = withRadius(20)
    let h = pushHistory(createHistory<Settings>(), s0, { next: s1, now: 1000 })
    const undone = undoHistory(h, s1)
    h = undone.history

    const same = pushHistory(h, structuredClone(s0), { next: structuredClone(s0), now: 1500 })
    expect(same).toBe(h)
    expect(same.future).toHaveLength(1)
  })

  it('clears future when a new edit is pushed after undo', () => {
    const s0 = withRadius(10)
    const s1 = withRadius(20)
    const s2 = withRadius(30)
    let h = pushHistory(createHistory<Settings>(), s0, { next: s1, now: 1000 })
    const u = undoHistory(h, s1)
    h = pushHistory(u.history, u.snapshot!, { next: s2, now: 2000 })
    expect(h.future).toEqual([])
    expect(h.past.map((s) => s.radius)).toEqual([10])
  })

  it('coalesces rapid consecutive edits with the same coalesceKey inside the window', () => {
    let h = createHistory<Settings>()
    h = pushHistory(h, withRadius(10), { next: withRadius(11), now: 1000, coalesceKey: 'set:radius' })
    h = pushHistory(h, withRadius(11), { next: withRadius(12), now: 1150, coalesceKey: 'set:radius' })
    h = pushHistory(h, withRadius(12), { next: withRadius(15), now: 1450, coalesceKey: 'set:radius' })

    expect(h.past).toHaveLength(1)
    expect(h.past[0].radius).toBe(10)

    // Beyond COALESCE_WINDOW_MS from the last coalesced tick (1450 + 401 = 1851) starts a new entry.
    h = pushHistory(h, withRadius(15), {
      next: withRadius(25),
      now: 1450 + COALESCE_WINDOW_MS + 1,
      coalesceKey: 'set:radius',
    })
    expect(h.past.map((s) => s.radius)).toEqual([10, 15])
  })

  it('does not coalesce edits with different keys, omitted keys, or immediately after undo', () => {
    let h = createHistory<Settings>()
    h = pushHistory(h, withRadius(10), { next: withRadius(11), now: 1000, coalesceKey: 'set:radius' })
    h = pushHistory(h, withRadius(11), { next: withRadius(12), now: 1050, coalesceKey: 'set:rotation' })
    h = pushHistory(h, withRadius(12), { next: withRadius(13), now: 1060 })
    h = pushHistory(h, withRadius(13), { next: withRadius(14), now: 1070 })
    expect(h.past.map((s) => s.radius)).toEqual([10, 11, 12, 13])

    const u = undoHistory(h, withRadius(14))
    const afterUndo = pushHistory(u.history, u.snapshot!, {
      next: withRadius(99),
      now: 1080,
      coalesceKey: 'set:radius',
    })
    expect(afterUndo.past.map((s) => s.radius)).toEqual([10, 11, 12, 13])
  })

  it('caps history at MAX_HISTORY by evicting the oldest entries', () => {
    let h = createHistory<Settings>()
    for (let i = 0; i < MAX_HISTORY + 10; i++) {
      h = pushHistory(h, withRadius(i), { next: withRadius(i + 1), now: i * 1000 })
    }
    expect(h.past).toHaveLength(MAX_HISTORY)
    expect(h.past[0].radius).toBe(10)
    expect(h.past[MAX_HISTORY - 1].radius).toBe(MAX_HISTORY + 9)
  })

  it('clears past, future, and coalescing state', () => {
    let h = pushHistory(createHistory<Settings>(), withRadius(10), {
      next: withRadius(20),
      now: 1000,
      coalesceKey: 'set:radius',
    })
    h = undoHistory(h, withRadius(20)).history
    const cleared = clearHistory<Settings>()
    expect(cleared).toEqual({ past: [], future: [], lastPushedAt: null, lastKey: null })
    expect(h.future).toHaveLength(1)
  })
})

describe('history blob URL collection', () => {
  it('collects only blob: URLs from backgrounds and logos across past, present, and future', () => {
    const logo1 = newOverlay('logo', { src: 'blob:logo-1', size: { width: 10, height: 10 } })
    const logo2 = newOverlay('logo', { src: 'blob:logo-2', size: { width: 10, height: 10 } })
    const remoteLogo = newOverlay('logo', { src: 'https://example.com/logo.png', size: { width: 10, height: 10 } })

    const past: Settings[] = [
      { ...DEFAULT_SETTINGS, background: { kind: 'image', url: 'blob:bg-1', blur: 0 }, overlays: [logo1] },
    ]
    const present: Settings = {
      ...DEFAULT_SETTINGS,
      background: { kind: 'image', url: 'https://images.unsplash.com/photo', blur: 0 },
      overlays: [remoteLogo],
    }
    const future: Settings[] = [
      { ...DEFAULT_SETTINGS, background: { kind: 'image', url: 'blob:bg-2', blur: 0 }, overlays: [logo2] },
    ]

    expect(settingsBlobUrls(past[0])).toEqual(['blob:bg-1', 'blob:logo-1'])
    expect(settingsBlobUrls(present)).toEqual([])
    expect([...collectHistoryBlobUrls(past, present, future)].sort()).toEqual([
      'blob:bg-1',
      'blob:bg-2',
      'blob:logo-1',
      'blob:logo-2',
    ])
  })
})
