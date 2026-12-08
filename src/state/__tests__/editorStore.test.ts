import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyDesignPatch } from '../../domain/designPatch'
import { COALESCE_WINDOW_MS, MAX_HISTORY } from '../../domain/history'
import { newOverlay, type Overlay } from '../../domain/overlays'
import { DEFAULT_SETTINGS, pickSettings } from '../../domain/project'
import {
  MAX_SCREENS,
  hasDesignContent,
  hasUnsavedDesign,
  hasVideoMedia,
  isVideoMedia,
  toRecord,
  trimmedVideoDurations,
  textLocale,
  useEditor,
} from '../editorStore'

const animated = { ...DEFAULT_SETTINGS.animation, preset: 'zoom-in' as const }

describe('video export formats need an animation', () => {
  beforeEach(() => useEditor.getState().set({ animation: animated, exportFormat: 'gif' }))

  it('falls back to PNG when the preset is set back to None', () => {
    useEditor.getState().set({ animation: DEFAULT_SETTINGS.animation })
    expect(useEditor.getState().exportFormat).toBe('png')
  })

  it('falls back to PNG on New', () => {
    useEditor.getState().newProject()
    expect(useEditor.getState().exportFormat).toBe('png')
  })

  it('falls back to PNG when opening a project saved without animation', () => {
    const { animation, ...older } = DEFAULT_SETTINGS
    useEditor.getState().openProject({ id: 'p', name: 'Old', updatedAt: 1, settings: older as typeof DEFAULT_SETTINGS })
    expect(useEditor.getState().exportFormat).toBe('png')
  })

  it('keeps the video format while an animation is set', () => {
    useEditor.getState().set({ radius: 10 })
    expect(useEditor.getState().exportFormat).toBe('gif')
  })

  it('keeps WebP as an image format when animation is set to None', () => {
    useEditor.getState().set({ exportFormat: 'webp', animation: DEFAULT_SETTINGS.animation })
    expect(useEditor.getState().exportFormat).toBe('webp')
  })
})

// Node has no Image; this one reports a fixed size as soon as its source is set.
class FakeImage {
  naturalWidth = 300
  naturalHeight = 600
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  set src(_: string) {
    queueMicrotask(() => this.onload?.())
  }
}

const png = () => new File(['x'], 'a.png', { type: 'image/png' })
const flush = () => new Promise((r) => setTimeout(r))
const state = () => useEditor.getState()

describe('screens', () => {
  beforeEach(() => {
    vi.stubGlobal('Image', FakeImage)
    state().newProject()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('fills the selected empty screen first, then appends', async () => {
    const first = state().screens[0].id
    expect(state().addScreens([png(), png()])).toBe(0)
    await flush()
    expect(state().screens).toHaveLength(2)
    expect(state().screens[0].id).toBe(first)
    expect(Object.keys(state().media).sort()).toEqual(state().screens.map((s) => s.id).sort())
    expect(state().media[first].size).toEqual({ width: 300, height: 600 })
  })

  it('fills the other empty screens before appending new ones', async () => {
    state().set({ screens: ['a', 'b', 'c'].map((id) => ({ id, deviceId: 'iphone-16', dx: 0, dy: 0, scale: 1, angle: 'front' as const, color: 'silver' as const })) })
    state().set({ selection: { kind: 'screen', id: 'a' } })
    state().addScreens([png()])
    await flush()
    state().addScreens([png(), png(), png()])
    await flush()
    expect(state().screens.map((s) => s.id).slice(0, 3)).toEqual(['a', 'b', 'c'])
    expect(state().screens).toHaveLength(4)
    expect(Object.keys(state().media)).toHaveLength(4)
  })

  it('caps the design at six screens and reports how many files were refused', async () => {
    expect(state().addScreens(Array.from({ length: 8 }, png))).toBe(2)
    await flush()
    expect(state().screens).toHaveLength(MAX_SCREENS)
    expect(state().notice).toMatch(/2/)
    expect(state().addScreens([png()])).toBe(1)
    expect(state().screens).toHaveLength(MAX_SCREENS)
  })

  it('ignores files that are not images', () => {
    expect(state().addScreens([new File(['x'], 'a.txt', { type: 'text/plain' })])).toBe(0)
    expect(state().screens).toHaveLength(1)
  })

  it('removing a screen revokes its media URL and keeps a valid selection', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    state().addScreens([png(), png()])
    await flush()
    const [a, b] = state().screens
    const url = state().media[b.id].url
    state().set({ selection: { kind: 'screen', id: b.id } })
    state().removeScreen(b.id)
    expect(revoke).toHaveBeenCalledWith(url)
    expect(state().screens.map((s) => s.id)).toEqual([a.id])
    expect(state().media[b.id]).toBeUndefined()
    expect(state().selection).toEqual({ kind: 'screen', id: a.id })
  })

  it('removing the last screen only clears its media', async () => {
    state().addScreens([png()])
    await flush()
    const only = state().screens[0].id
    state().removeScreen(only)
    expect(state().screens.map((s) => s.id)).toEqual([only])
    expect(state().media).toEqual({})
  })

  it('reorders screens', async () => {
    state().addScreens([png(), png()])
    await flush()
    const [a, b] = state().screens.map((s) => s.id)
    state().moveScreen(a, 1)
    expect(state().screens.map((s) => s.id)).toEqual([b, a])
    state().moveScreen(a, 1)
    expect(state().screens.map((s) => s.id)).toEqual([b, a])
  })

  it('opens a legacy single-media project as one screen with that media', () => {
    const { screens, layout, ...rest } = DEFAULT_SETTINGS
    state().openProject({
      id: 'old',
      name: 'Old',
      updatedAt: 1,
      settings: { ...rest, deviceId: 'iphone-16' } as unknown as typeof DEFAULT_SETTINGS,
      media: new Blob(['x']),
      mediaSize: { width: 10, height: 20 },
    })
    expect(state().screens).toHaveLength(1)
    expect(state().screens[0].deviceId).toBe('iphone-16')
    const media = state().media[state().screens[0].id]
    expect(media.url).toMatch(/^blob:/)
    expect(media.size).toEqual({ width: 10, height: 20 })
    expect(state().selection).toEqual({ kind: 'screen', id: state().screens[0].id })
  })
})

describe('overlays', () => {
  beforeEach(() => {
    vi.stubGlobal('Image', FakeImage)
    state().newProject()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const ids = () => state().overlays.map((o) => o.id)
  const logoOf = (o: Overlay | undefined) => (o?.kind === 'logo' ? o : null)

  it('adds a text or button overlay and selects it', () => {
    const id = state().addOverlay('text')
    expect(state().overlays).toMatchObject([{ id, kind: 'text' }])
    expect(state().selection).toEqual({ kind: 'overlay', id })
    state().addOverlay('button')
    expect(state().overlays.map((o) => o.kind)).toEqual(['text', 'button'])
  })

  it('adds a logo once its image size is known, and ignores files that are not images', async () => {
    state().addLogo(new File(['x'], 'a.txt', { type: 'text/plain' }))
    await flush()
    expect(state().overlays).toEqual([])
    state().addLogo(png())
    await flush()
    const logo = logoOf(state().overlays[0])!
    expect(logo.src).toMatch(/^blob:/)
    expect(logo.size).toEqual({ width: 300, height: 600 })
    expect(state().selection).toEqual({ kind: 'overlay', id: logo.id })
  })

  it('updates, duplicates, reorders and removes overlays', () => {
    const a = state().addOverlay('text')
    const b = state().addOverlay('button')
    state().setOverlay(a, { x: 40, text: 'Hi' })
    expect(state().overlays[0]).toMatchObject({ x: 40, text: 'Hi' })
    const copy = state().duplicateOverlay(a)!
    expect(ids()).toEqual([a, b, copy])
    expect(state().overlays[2]).toMatchObject({ text: 'Hi', x: 42 })
    expect(state().selection).toEqual({ kind: 'overlay', id: copy })
    state().moveOverlay(copy, -1)
    expect(ids()).toEqual([a, copy, b])
    state().moveOverlay(a, -1)
    expect(ids()).toEqual([a, copy, b])
    state().removeOverlay(copy)
    expect(ids()).toEqual([a, b])
    expect(state().selection).toBeNull()
  })

  it('switches the selection between screens and overlays', () => {
    const screen = state().screens[0].id
    const text = state().addOverlay('text')
    expect(state().selection).toEqual({ kind: 'overlay', id: text })
    state().set({ selection: { kind: 'screen', id: screen } })
    expect(state().selection).toEqual({ kind: 'screen', id: screen })
    state().set({ selection: null })
    expect(state().selection).toBeNull()
  })

  it('revokes a logo URL only once no overlay or history snapshot uses it', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    state().addLogo(png())
    await flush()
    const logo = logoOf(state().overlays[0])!
    const copy = state().duplicateOverlay(logo.id)!
    state().removeOverlay(logo.id)
    expect(revoke).not.toHaveBeenCalledWith(logo.src)
    state().removeOverlay(copy)
    // Undo still references the removed copy, so its blob URL stays alive until history is cleared.
    expect(revoke).not.toHaveBeenCalledWith(logo.src)
    state().undo()
    expect(logoOf(state().overlays[0])?.src).toBe(logo.src)
    state().newProject()
    expect(revoke).toHaveBeenCalledWith(logo.src)
  })

  it('replaces a logo image and releases the old one once it leaves history', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    state().addLogo(png())
    await flush()
    const before = logoOf(state().overlays[0])!
    state().replaceLogo(before.id, png())
    await flush()
    const after = logoOf(state().overlays[0])!
    expect(after.id).toBe(before.id)
    expect(after.src).not.toBe(before.src)
    // Old logo remains undoable until cleared from history.
    expect(revoke).not.toHaveBeenCalledWith(before.src)
    state().undo()
    expect(logoOf(state().overlays[0])?.src).toBe(before.src)
    // A new edit drops `after` from future and revokes its URL; `before` stays alive as present.
    state().set({ ratio: '16:9' })
    expect(revoke).toHaveBeenCalledWith(after.src)
    expect(revoke).not.toHaveBeenCalledWith(before.src)
    state().newProject()
    expect(revoke).toHaveBeenCalledWith(before.src)
  })

  it('commits an inline edit once and cancels without changing the text', () => {
    const id = state().addOverlay('text')
    const before = (state().overlays[0] as { text: string }).text
    state().startEditing(id)
    expect(state().editing).toBe(id)
    state().cancelEditing()
    expect(state().editing).toBeNull()
    state().commitEditing(id, 'ignored after cancel')
    expect(state().overlays[0]).toMatchObject({ text: before })
    state().startEditing(id)
    state().commitEditing(id, 'Premiamos tus compras')
    expect(state().editing).toBeNull()
    expect(state().overlays[0]).toMatchObject({ text: 'Premiamos tus compras' })
  })

  it('adds redact, arrow, and callout annotations and selects each one', () => {
    const redactId = state().addOverlay('redact')
    expect(state().selection).toEqual({ kind: 'overlay', id: redactId })
    const arrowId = state().addOverlay('arrow')
    expect(state().selection).toEqual({ kind: 'overlay', id: arrowId })
    const calloutId = state().addOverlay('callout')
    expect(state().selection).toEqual({ kind: 'overlay', id: calloutId })
    expect(state().overlays.map((o) => o.kind)).toEqual(['redact', 'arrow', 'callout'])
  })

  it('only edits text and button overlays inline', async () => {
    state().addLogo(png())
    await flush()
    const redactId = state().addOverlay('redact')
    const arrowId = state().addOverlay('arrow')
    const calloutId = state().addOverlay('callout')

    for (const id of [state().overlays[0].id, redactId, arrowId, calloutId]) {
      state().startEditing(id)
      expect(state().editing).toBeNull()
    }
  })

  it('updates, duplicates, reorders, removes, and saves annotations across project records', async () => {
    const redactId = state().addOverlay('redact')
    state().setOverlay(redactId, { mode: 'pixelate', intensity: 22, height: 18 })
    const copyId = state().duplicateOverlay(redactId)!
    expect(state().overlays[1]).toMatchObject({ kind: 'redact', mode: 'pixelate', intensity: 22, height: 18 })
    expect(state().overlays[1].x).toBe(state().overlays[0].x + 2)

    state().moveOverlay(copyId, -1)
    expect(ids()).toEqual([copyId, redactId])

    const record = await toRecord('ann', 'Annotations')
    expect(record.overlayImages).toEqual({})
    state().newProject()
    state().openProject(record)
    expect(state().overlays.map((o) => o.id)).toEqual([copyId, redactId])
    expect(state().overlays[0]).toMatchObject({ kind: 'redact', mode: 'pixelate', intensity: 22 })

    state().removeOverlay(copyId)
    expect(ids()).toEqual([redactId])
  })

  it('saves and reopens a logo with its image blob', async () => {
    state().addLogo(png())
    await flush()
    state().addOverlay('text')
    const record = await toRecord('p', 'P')
    const logo = logoOf(record.settings.overlays[0])!
    expect(Object.keys(record.overlayImages!)).toEqual([logo.id])
    expect(await record.overlayImages![logo.id].text()).toBe('x')

    state().newProject()
    expect(state().overlays).toEqual([])
    state().openProject(record)
    const reopened = logoOf(state().overlays[0])!
    expect(reopened.id).toBe(logo.id)
    expect(reopened.src).toMatch(/^blob:/)
    expect(reopened.src).not.toBe(logo.src)
    expect(await (await fetch(reopened.src)).text()).toBe('x')
    expect(state().overlays[1].kind).toBe('text')
  })

  it('opens a phase 6 project without overlays', () => {
    const { overlays, ...phase6 } = DEFAULT_SETTINGS
    state().addOverlay('text')
    state().openProject({ id: 'p6', name: 'P6', updatedAt: 1, settings: phase6 as typeof DEFAULT_SETTINGS })
    expect(state().overlays).toEqual([])
  })

  it('a template keeps the screen media', async () => {
    state().addScreens([png()])
    await flush()
    const media = state().media
    state().set({ overlays: [newOverlay('button')] })
    expect(state().media).toBe(media)
  })

  it('restores a draft with its blobs and preserves the given project reference', async () => {
    state().addScreens([png()])
    state().addLogo(png())
    await flush()
    state().set({ ratio: '16:9' })
    const record = await toRecord('__draft__', 'Draft')

    state().newProject()
    state().restoreDraft(record, null)
    expect(state().project).toBeNull()
    expect(state().ratio).toBe('16:9')
    expect(Object.keys(state().media)).toHaveLength(1)
    expect(logoOf(state().overlays[0])?.src).toMatch(/^blob:/)

    state().restoreDraft(record, { id: 'p-1', name: 'Launch' })
    expect(state().project).toEqual({ id: 'p-1', name: 'Launch' })
  })
})

describe('undo and redo', () => {
  beforeEach(() => {
    vi.stubGlobal('Image', FakeImage)
    state().newProject()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('starts empty and treats undo/redo as no-ops when stacks are empty', () => {
    expect(state().canUndo).toBe(false)
    expect(state().canRedo).toBe(false)
    expect(state().past).toEqual([])
    expect(state().future).toEqual([])
    state().undo()
    state().redo()
    expect(state().ratio).toBe(DEFAULT_SETTINGS.ratio)
  })

  it('undoes and redoes design settings and clears future on a new edit', () => {
    state().set({ ratio: '16:9' })
    state().set({ frameStyle: 'border' })
    expect(state().canUndo).toBe(true)
    expect(state().canRedo).toBe(false)
    expect(state().past).toHaveLength(2)

    state().undo()
    expect(state().frameStyle).toBe(DEFAULT_SETTINGS.frameStyle)
    expect(state().ratio).toBe('16:9')
    expect(state().canRedo).toBe(true)

    state().undo()
    expect(state().ratio).toBe(DEFAULT_SETTINGS.ratio)
    expect(state().canUndo).toBe(false)

    state().redo()
    expect(state().ratio).toBe('16:9')
    expect(state().canUndo).toBe(true)

    // A new design change clears the redo stack.
    state().set({ ratio: '1:1' })
    expect(state().canRedo).toBe(false)
    expect(state().future).toEqual([])
  })

  it('ignores ephemeral-only updates without recording history or clearing future', () => {
    state().set({ ratio: '16:9' })
    state().undo()
    expect(state().canRedo).toBe(true)

    state().set({ selection: null })
    state().set({ notice: 'heads up' })
    state().set({ playhead: 0.5 })
    state().set({ exportFormat: 'jpeg', exportScale: 2 })
    state().set({ project: { id: 'p1', name: 'Demo' } })

    expect(state().canUndo).toBe(false)
    expect(state().canRedo).toBe(true)
    expect(state().future).toHaveLength(1)
  })

  it('skips no-op design updates', () => {
    state().set({ ratio: DEFAULT_SETTINGS.ratio })
    expect(state().canUndo).toBe(false)
    const id = state().addOverlay('text')
    const initialText = (state().overlays[0] as { text: string }).text
    const pastBefore = state().past.length
    state().startEditing(id)
    state().commitEditing(id, initialText)
    expect(state().past).toHaveLength(pastBefore)
  })

  it('undoes and redoes overlay edits, inline commits, duplicates, reorders, and removals', () => {
    const id = state().addOverlay('text')
    state().startEditing(id)
    state().commitEditing(id, 'Launch day')
    const copyId = state().duplicateOverlay(id)!
    state().moveOverlay(copyId, -1)
    state().removeOverlay(id)

    expect(state().overlays.map((o) => o.id)).toEqual([copyId])

    state().undo()
    expect(state().overlays.map((o) => o.id)).toEqual([copyId, id])

    state().undo()
    expect(state().overlays.map((o) => o.id)).toEqual([id, copyId])

    state().undo()
    expect(state().overlays.map((o) => o.id)).toEqual([id])

    state().undo()
    expect((state().overlays[0] as { text: string }).text).toBe('Your headline')

    state().undo()
    expect(state().overlays).toEqual([])
    expect(state().selection).toBeNull()

    state().redo()
    expect(state().overlays.map((o) => o.id)).toEqual([id])
  })

  it('undoes and redoes screen additions, updates, reorders, and removals', async () => {
    state().addScreens([png(), png()])
    await flush()
    const [a, b] = state().screens.map((s) => s.id)
    state().setScreen(b, { deviceId: 'iphone-17-pro' })
    state().moveScreen(a, 1)
    state().removeScreen(a)

    expect(state().screens.map((s) => s.id)).toEqual([b])

    state().undo()
    expect(state().screens.map((s) => s.id)).toEqual([b, a])

    state().undo()
    expect(state().screens.map((s) => s.id)).toEqual([a, b])

    state().undo()
    expect(state().screens[1].deviceId).toBe(DEFAULT_SETTINGS.screens[0].deviceId)

    state().undo()
    expect(state().screens.map((s) => s.id)).toEqual([a])
  })

  it('sanitizes selection and cancels active editing on undo and redo', async () => {
    const id = state().addOverlay('text')
    state().startEditing(id)
    expect(state().editing).toBe(id)
    expect(state().selection).toEqual({ kind: 'overlay', id })

    state().undo()
    expect(state().editing).toBeNull()
    expect(state().selection).toBeNull()

    state().addScreens([png(), png()])
    await flush()
    const [first, second] = state().screens.map((s) => s.id)
    state().set({ selection: { kind: 'screen', id: second } })
    state().undo()
    expect(state().screens.map((s) => s.id)).toEqual([first])
    expect(state().selection).toEqual({ kind: 'screen', id: first })
  })

  it('falls back to PNG export format when undoing removes animation', () => {
    state().set({ animation: animated, exportFormat: 'mp4' })
    expect(state().exportFormat).toBe('mp4')
    state().undo()
    expect(state().animation.preset).toBe('none')
    expect(state().exportFormat).toBe('png')
  })

  it('coalesces rapid slider and nudge updates within 400ms and separates them after the window', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)

    state().set({ radius: 25 })
    vi.advanceTimersByTime(100)
    state().set({ radius: 35 })
    vi.advanceTimersByTime(100)
    state().set({ radius: 45 })
    expect(state().past).toHaveLength(1)

    vi.advanceTimersByTime(COALESCE_WINDOW_MS + 50)
    state().set({ radius: 60 })
    expect(state().past).toHaveLength(2)

    state().undo()
    expect(state().radius).toBe(45)
    state().undo()
    expect(state().radius).toBe(DEFAULT_SETTINGS.radius)

    const id = state().addOverlay('text')
    const startX = state().overlays[0].x
    vi.advanceTimersByTime(500)
    state().setOverlay(id, { x: startX + 0.5, y: state().overlays[0].y })
    vi.advanceTimersByTime(80)
    state().setOverlay(id, { x: startX + 1.0, y: state().overlays[0].y })
    vi.advanceTimersByTime(80)
    state().setOverlay(id, { x: startX + 1.5, y: state().overlays[0].y })
    state().undo()
    expect(state().overlays[0].x).toBe(startX)
  })

  it('coalesces continuous annotation slider edits and keeps discrete mode changes separate', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)

    const redactId = state().addOverlay('redact')
    const arrowId = state().addOverlay('arrow')
    const calloutId = state().addOverlay('callout')
    const basePast = state().past.length

    // Rapid intensity updates coalesce into a single undo entry.
    vi.advanceTimersByTime(500)
    state().setOverlay(redactId, { intensity: 16 })
    vi.advanceTimersByTime(80)
    state().setOverlay(redactId, { intensity: 20 })
    vi.advanceTimersByTime(80)
    state().setOverlay(redactId, { intensity: 24 })
    expect(state().past).toHaveLength(basePast + 1)

    // Rapid arrow curve + strokeWidth updates coalesce per key set.
    vi.advanceTimersByTime(500)
    state().setOverlay(arrowId, { curve: 10 })
    vi.advanceTimersByTime(80)
    state().setOverlay(arrowId, { curve: 25 })
    expect(state().past).toHaveLength(basePast + 2)

    vi.advanceTimersByTime(500)
    state().setOverlay(arrowId, { strokeWidth: 6 })
    vi.advanceTimersByTime(80)
    state().setOverlay(arrowId, { strokeWidth: 9 })
    expect(state().past).toHaveLength(basePast + 3)

    // Rapid callout height + fillOpacity updates coalesce.
    vi.advanceTimersByTime(500)
    state().setOverlay(calloutId, { height: 28 })
    vi.advanceTimersByTime(80)
    state().setOverlay(calloutId, { height: 36 })
    expect(state().past).toHaveLength(basePast + 4)

    vi.advanceTimersByTime(500)
    state().setOverlay(calloutId, { fillOpacity: 25 })
    vi.advanceTimersByTime(80)
    state().setOverlay(calloutId, { fillOpacity: 40 })
    expect(state().past).toHaveLength(basePast + 5)

    // Discrete mode changes never coalesce even within 400ms.
    vi.advanceTimersByTime(50)
    state().setOverlay(redactId, { mode: 'pixelate' })
    vi.advanceTimersByTime(50)
    state().setOverlay(redactId, { mode: 'solid' })
    expect(state().past).toHaveLength(basePast + 7)

    state().undo()
    expect(state().overlays[0]).toMatchObject({ mode: 'pixelate' })
    state().undo()
    expect(state().overlays[0]).toMatchObject({ mode: 'blur' })
  })

  it('coalesces rapid 3D camera and lidAngle drags while keeping angle presets discrete', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)

    const id = state().screens[0].id
    state().setScreen(id, { deviceId: 'laptop-3d' })
    const pastAfterDevice = state().past.length

    state().setScreen(id, { camera: { azimuth: 10, elevation: 14 } })
    vi.advanceTimersByTime(80)
    state().setScreen(id, { camera: { azimuth: 20, elevation: 14 } })
    vi.advanceTimersByTime(80)
    state().setScreen(id, { camera: { azimuth: 30, elevation: 14 } })
    expect(state().past).toHaveLength(pastAfterDevice + 1)

    vi.advanceTimersByTime(80)
    state().setScreen(id, { lidAngle: 112 })
    vi.advanceTimersByTime(80)
    state().setScreen(id, { lidAngle: 120 })
    expect(state().past).toHaveLength(pastAfterDevice + 2)

    // Clicking an angle preset creates a discrete undo step even inside the coalesce window.
    vi.advanceTimersByTime(50)
    state().setScreen(id, { angle: 'top', camera: undefined })
    expect(state().past).toHaveLength(pastAfterDevice + 3)

    state().undo()
    expect(state().screens[0].camera).toEqual({ azimuth: 30, elevation: 14 })
    expect(state().screens[0].lidAngle).toBe(120)

    state().undo()
    expect(state().screens[0].lidAngle).toBeUndefined()

    state().undo()
    expect(state().screens[0].camera).toBeUndefined()
  })

  it('records discrete undoable entries for MCP apply_design patches', () => {
    const first = applyDesignPatch(pickSettings(state()), { ratio: '16:9', radius: 32 })
    state().set(first)
    const second = applyDesignPatch(pickSettings(state()), { radius: 48 })
    state().set(second)

    expect(state().past).toHaveLength(2)
    expect(state().radius).toBe(48)

    state().undo()
    expect(state().radius).toBe(32)
    expect(state().ratio).toBe('16:9')

    state().undo()
    expect(state().radius).toBe(DEFAULT_SETTINGS.radius)
    expect(state().ratio).toBe(DEFAULT_SETTINGS.ratio)
  })

  it('retains uploaded background blob URLs while in history and revokes them once unreferenced', () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    state().setBackgroundImage(png())
    const bgState1 = state().background
    const bg1 = bgState1.kind === 'image' ? bgState1.url : ''
    expect(bg1).toMatch(/^blob:/)

    state().setBackgroundImage(png())
    const bgState2 = state().background
    const bg2 = bgState2.kind === 'image' ? bgState2.url : ''
    expect(bg2).toMatch(/^blob:/)
    expect(bg2).not.toBe(bg1)
    expect(revoke).not.toHaveBeenCalledWith(bg1)

    state().undo()
    expect(state().background).toMatchObject({ kind: 'image', url: bg1 })
    expect(revoke).not.toHaveBeenCalledWith(bg2)

    // Overwriting future drops bg2 -> revokes bg2 immediately while bg1 stays in past.
    state().set({ background: { kind: 'solid', color: '#111111' } })
    expect(revoke).toHaveBeenCalledWith(bg2)
    expect(revoke).not.toHaveBeenCalledWith(bg1)

    // Clearing history on openProject revokes bg1 too.
    state().openProject({ id: 'p', name: 'P', updatedAt: 1, settings: DEFAULT_SETTINGS })
    expect(revoke).toHaveBeenCalledWith(bg1)
    expect(state().canUndo).toBe(false)
    expect(state().canRedo).toBe(false)
  })

  it('caps history at MAX_HISTORY and revokes blob URLs evicted by the cap', () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    state().setBackgroundImage(png())
    const bgState = state().background
    const bg = bgState.kind === 'image' ? bgState.url : ''
    state().set({ background: { kind: 'solid', color: '#222222' } })
    expect(revoke).not.toHaveBeenCalledWith(bg)

    // Push enough discrete ratio changes to evict the snapshot holding `bg`.
    for (let i = 0; i < MAX_HISTORY; i++) {
      state().set({ ratio: i % 2 === 0 ? '16:9' : '1:1' })
    }
    expect(state().past).toHaveLength(MAX_HISTORY)
    expect(revoke).toHaveBeenCalledWith(bg)
  })

  it('clears history on newProject and openProject', () => {
    state().set({ ratio: '16:9' })
    state().set({ frameStyle: 'border' })
    state().undo()
    expect(state().canUndo).toBe(true)
    expect(state().canRedo).toBe(true)

    state().newProject()
    expect(state().canUndo).toBe(false)
    expect(state().canRedo).toBe(false)
    expect(state().past).toEqual([])
    expect(state().future).toEqual([])

    state().set({ ratio: '1:1' })
    expect(state().canUndo).toBe(true)

    state().openProject({ id: 'p2', name: 'Opened', updatedAt: 2, settings: DEFAULT_SETTINGS })
    expect(state().canUndo).toBe(false)
    expect(state().canRedo).toBe(false)
    expect(state().past).toEqual([])
    expect(state().future).toEqual([])
  })

  it('coalesces continuous framing sliders while keeping mediaFit changes discrete', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)

    const id = state().screens[0].id
    state().setScreen(id, { mediaPosX: 60 })
    vi.advanceTimersByTime(100)
    state().setScreen(id, { mediaPosX: 75 })
    vi.advanceTimersByTime(100)
    state().setScreen(id, { mediaPosX: 90 })
    expect(state().past).toHaveLength(1)
    expect(state().screens[0].mediaPosX).toBe(90)

    vi.advanceTimersByTime(50)
    state().setScreen(id, { mediaZoom: 1.5 })
    vi.advanceTimersByTime(100)
    state().setScreen(id, { mediaZoom: 2.0 })
    expect(state().past).toHaveLength(2)

    // mediaFit is discrete and must not coalesce with adjacent edits.
    state().setScreen(id, { mediaFit: 'contain' })
    state().setScreen(id, { mediaFit: 'cover' })
    expect(state().past).toHaveLength(4)

    state().undo()
    expect(state().screens[0].mediaFit).toBe('contain')
    state().undo()
    expect(state().screens[0].mediaFit).toBeUndefined()
    state().undo()
    expect(state().screens[0].mediaZoom).toBeUndefined()
    state().undo()
    expect(state().screens[0].mediaPosX).toBeUndefined()
  })

  it('coalesces rapid grain, mesh, and same-kind pattern drags while keeping pattern kind switches discrete', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)

    // Rapid grain slider drags coalesce into one undo step.
    state().set({ grain: 10 })
    vi.advanceTimersByTime(80)
    state().set({ grain: 25 })
    vi.advanceTimersByTime(80)
    state().set({ grain: 40 })
    expect(state().past).toHaveLength(1)
    expect(state().grain).toBe(40)

    // Switching pattern kind is discrete even within 400ms.
    vi.advanceTimersByTime(50)
    state().set({ pattern: { ...state().pattern, kind: 'dots' } })
    expect(state().past).toHaveLength(2)

    // Rapid opacity/scale/color drags for the same pattern kind coalesce.
    vi.advanceTimersByTime(80)
    state().set({ pattern: { ...state().pattern, opacity: 45 } })
    vi.advanceTimersByTime(80)
    state().set({ pattern: { ...state().pattern, scale: 48 } })
    vi.advanceTimersByTime(80)
    state().set({ pattern: { ...state().pattern, color: '#00ffaa' } })
    expect(state().past).toHaveLength(3)

    // Switching to another pattern kind stays a separate undo entry.
    vi.advanceTimersByTime(50)
    state().set({ pattern: { ...state().pattern, kind: 'grid' } })
    expect(state().past).toHaveLength(4)

    // Switching to mesh is discrete, then rapid mesh angle tweaks coalesce.
    vi.advanceTimersByTime(50)
    const meshBase = {
      kind: 'mesh' as const,
      base: '#0f172a',
      colors: ['#22d3ee', '#818cf8', '#c084fc', '#34d399'] as [string, string, string, string],
      angle: 0,
    }
    state().set({ background: meshBase })
    expect(state().past).toHaveLength(5)

    vi.advanceTimersByTime(80)
    state().set({ background: { ...meshBase, angle: 45 } })
    vi.advanceTimersByTime(80)
    state().set({ background: { ...meshBase, angle: 90 } })
    expect(state().past).toHaveLength(6)

    state().undo()
    expect(state().background).toEqual(meshBase)
    state().undo()
    expect(state().background).toEqual(DEFAULT_SETTINGS.background)
    state().undo()
    expect(state().pattern).toEqual({ kind: 'dots', opacity: 45, scale: 48, color: '#00ffaa' })
    state().undo()
    expect(state().pattern).toEqual({ ...DEFAULT_SETTINGS.pattern, kind: 'dots' })
    state().undo()
    expect(state().pattern).toEqual(DEFAULT_SETTINGS.pattern)
    state().undo()
    expect(state().grain).toBe(0)
  })
})

describe('video screens', () => {
  const mp4 = () => new File(['video-bytes'], 'demo.mp4', { type: 'video/mp4' })

  const stubVideoMetadata = (opts: { width?: number; height?: number; duration?: number; fail?: boolean } = {}) => {
    const { width = 1920, height = 1080, duration = 6.25, fail = false } = opts
    vi.stubGlobal('document', {
      createElement: (tag: string) => {
        if (tag !== 'video') throw new Error(`unexpected tag ${tag}`)
        const video = {
          preload: '',
          muted: false,
          playsInline: false,
          videoWidth: width,
          videoHeight: height,
          duration,
          onloadedmetadata: null as (() => void) | null,
          onerror: null as (() => void) | null,
          removeAttribute: () => {},
          load: () => {},
          set src(_: string) {
            queueMicrotask(() => {
              if (fail) video.onerror?.()
              else video.onloadedmetadata?.()
            })
          },
        }
        return video
      },
    })
  }

  beforeEach(() => {
    vi.stubGlobal('Image', FakeImage)
    stubVideoMetadata()
    state().newProject()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('loads video files with intrinsic dimensions, kind="video", and duration', async () => {
    const id = state().screens[0].id
    expect(state().addScreens([mp4()])).toBe(0)
    await flush()
    const item = state().media[id]
    expect(item.url).toMatch(/^blob:/)
    expect(item.size).toEqual({ width: 1920, height: 1080 })
    expect(item.kind).toBe('video')
    expect(item.duration).toBe(6.25)
    expect(isVideoMedia(item)).toBe(true)
    expect(hasVideoMedia(state().media)).toBe(true)
  })

  it('falls back to 4s duration when video metadata reports Infinity or NaN', async () => {
    stubVideoMetadata({ width: 1280, height: 720, duration: Number.POSITIVE_INFINITY })
    const id = state().screens[0].id
    state().addScreens([mp4()])
    await flush()
    expect(state().media[id].kind).toBe('video')
    expect(state().media[id].duration).toBe(4)
  })

  it('revokes object URL on video error or when dimensions are zero', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    stubVideoMetadata({ fail: true })
    state().addScreens([mp4()])
    await flush()
    expect(state().media).toEqual({})
    expect(revoke).toHaveBeenCalledTimes(1)

    stubVideoMetadata({ width: 0, height: 0, duration: 5 })
    state().addScreens([mp4()])
    await flush()
    expect(state().media).toEqual({})
    expect(revoke).toHaveBeenCalledTimes(2)
  })

  it('keeps video export formats enabled with video screens even when animation is None, and falls back when removed or replaced by an image', async () => {
    const id = state().screens[0].id
    state().addScreens([mp4()])
    await flush()

    state().set({ exportFormat: 'mp4' })
    expect(state().animation.preset).toBe('none')
    expect(state().exportFormat).toBe('mp4')

    // Replacing the video with an image removes the last video -> falls back to PNG.
    state().replaceScreenMedia(id, png())
    await flush()
    expect(isVideoMedia(state().media[id])).toBe(false)
    expect(state().exportFormat).toBe('png')

    // Replacing back with a video enables WebM again; removing the last video screen falls back to PNG.
    state().replaceScreenMedia(id, mp4())
    await flush()
    state().set({ exportFormat: 'webm' })
    expect(state().exportFormat).toBe('webm')

    state().removeScreen(id)
    expect(state().exportFormat).toBe('png')
  })

  it('keeps video export format on undo to preset=none while a video screen is loaded', async () => {
    state().addScreens([mp4()])
    await flush()
    state().set({ animation: animated, exportFormat: 'mp4' })
    state().undo()
    expect(state().animation.preset).toBe('none')
    expect(state().exportFormat).toBe('mp4')
  })

  it('persists video blobs with mediaDuration in toRecord and restores them via openProject and restoreDraft', async () => {
    const id = state().screens[0].id
    state().addScreens([mp4()])
    await flush()

    const record = await toRecord('vid-1', 'Product Demo')
    expect(record.screens![0].media?.type).toBe('video/mp4')
    expect(record.screens![0].mediaDuration).toBe(6.25)

    state().newProject()
    expect(hasVideoMedia(state().media)).toBe(false)

    state().openProject(record)
    expect(state().media[id].kind).toBe('video')
    expect(state().media[id].duration).toBe(6.25)
    expect(state().media[id].size).toEqual({ width: 1920, height: 1080 })

    // Also works when mediaDuration was omitted on a video record (uses fallback then probes metadata).
    stubVideoMetadata({ duration: 9.5 })
    const withoutDuration = {
      ...record,
      screens: [{ id, media: record.screens![0].media, mediaSize: record.screens![0].mediaSize }],
    }
    state().restoreDraft(withoutDuration, null)
    expect(state().media[id].kind).toBe('video')
    expect(state().media[id].duration).toBe(4)
    await flush()
    expect(state().media[id].duration).toBe(9.5)
  })
})

describe('designs without screen media (FS-015)', () => {
  beforeEach(() => state().newProject())

  it('reports empty canvas as having no content and no unsaved changes', () => {
    expect(hasDesignContent(state())).toBe(false)
    expect(hasUnsavedDesign(state())).toBe(false)
  })

  it('detects overlays as design content and unsaved work even without screen media', () => {
    state().addOverlay('text')
    expect(Object.keys(state().media)).toHaveLength(0)
    expect(hasDesignContent(state())).toBe(true)
    expect(hasUnsavedDesign(state())).toBe(true)
  })

  it('detects non-blank watermark text as design content and unsaved work', () => {
    state().set({ watermark: { ...state().watermark, text: '   ' } })
    expect(hasDesignContent(state())).toBe(false)
    expect(hasUnsavedDesign(state())).toBe(true)

    state().newProject()
    state().set({ watermark: { ...state().watermark, text: '@monkups' } })
    expect(hasDesignContent(state())).toBe(true)
    expect(hasUnsavedDesign(state())).toBe(true)
  })

  it('detects background-only edits as unsaved work via undo history', () => {
    state().set({ background: { kind: 'solid', color: '#111827' } })
    expect(hasDesignContent(state())).toBe(false)
    expect(hasUnsavedDesign(state())).toBe(true)
  })
})

describe('video trim', () => {
  const size = { width: 100, height: 200 }

  it('derives export lengths from trimmed video screens and ignores images', () => {
    const screens = [
      { ...DEFAULT_SETTINGS.screens[0], id: 'a', trimStart: 1, trimEnd: 3.5 },
      { ...DEFAULT_SETTINGS.screens[0], id: 'b' },
      { ...DEFAULT_SETTINGS.screens[0], id: 'c' },
    ]
    const media = {
      a: { url: 'blob:a', size, kind: 'video' as const, duration: 8 },
      b: { url: 'blob:b', size, kind: 'video' as const, duration: 6 },
      c: { url: 'blob:c', size, kind: 'image' as const },
    }
    expect(trimmedVideoDurations(screens, media)).toEqual([2.5, 6])
  })

  it('records trim edits in undo history and saves them with the project', async () => {
    useEditor.getState().newProject()
    const id = useEditor.getState().screens[0].id
    useEditor.getState().setScreen(id, { trimStart: 1, trimEnd: 3 })
    expect(useEditor.getState().screens[0]).toMatchObject({ trimStart: 1, trimEnd: 3 })
    expect((await toRecord('p', 'P')).settings.screens[0]).toMatchObject({ trimStart: 1, trimEnd: 3 })
    useEditor.getState().undo()
    expect(useEditor.getState().screens[0].trimStart).toBeUndefined()
  })
})

describe('step markers and highlighter annotations (FS-018)', () => {
  beforeEach(() => state().newProject())

  it('auto-numbers sequential step overlays on add and duplicate', () => {
    const id1 = state().addOverlay('step')
    const id2 = state().addOverlay('step')
    const id3 = state().duplicateOverlay(id1)
    const steps = state().overlays.filter((o) => o.kind === 'step')
    expect(steps.map((o) => o.step)).toEqual([1, 2, 3])
    expect(id2).toBeTruthy()
    expect(id3).toBeTruthy()
  })

  it('adds translucent highlighters and records edits in undo history', () => {
    const id = state().addOverlay('highlight')
    const hl = state().overlays.find((o) => o.id === id)
    expect(hl).toMatchObject({ kind: 'highlight', opacity: 45 })
    state().setOverlay(id, { color: '#4ade80', radius: 16 })
    expect(state().overlays.find((o) => o.id === id)).toMatchObject({ color: '#4ade80', radius: 16 })
    state().undo()
    expect(state().overlays.find((o) => o.id === id)).toMatchObject({ color: '#facc15', radius: 8 })
  })
})

describe('localized text editing', () => {
  beforeEach(() => state().newProject())

  it('writes inline edits to the active locale and keeps the base text', () => {
    const id = state().addOverlay('text')
    const base = (state().overlays[0] as { text: string }).text
    state().set({ locales: ['es'], activeLocale: 'es' })
    state().startEditing(id)
    state().commitEditing(id, 'Hola')
    expect(state().overlays[0]).toMatchObject({ text: base, translations: { es: 'Hola' } })
    state().set({ activeLocale: null })
    state().startEditing(id)
    state().commitEditing(id, 'Hello')
    expect(state().overlays[0]).toMatchObject({ text: 'Hello', translations: { es: 'Hola' } })
  })

  it('ignores an active locale that is no longer in the list', () => {
    const id = state().addOverlay('text')
    state().set({ locales: [], activeLocale: 'es' })
    expect(textLocale(state())).toBeNull()
    state().startEditing(id)
    state().commitEditing(id, 'Base')
    expect(state().overlays[0]).toMatchObject({ text: 'Base' })
    expect(state().overlays[0]).not.toHaveProperty('translations')
  })

  it('records panels and locales in undo history and resets the active locale on New', () => {
    state().set({ panels: 3 })
    state().set({ locales: ['es'], activeLocale: 'es' })
    state().undo()
    expect(state().locales).toEqual([])
    expect(state().panels).toBe(3)
    state().newProject()
    expect(state()).toMatchObject({ panels: 1, locales: [], activeLocale: null })
  })
})
