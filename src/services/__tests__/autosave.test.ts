import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newOverlay } from '../../domain/overlays'
import { DEFAULT_SETTINGS, pickSettings, type ProjectRecord } from '../../domain/project'
import { useEditor } from '../../state/editorStore'
import {
  AUTOSAVE_DELAY_MS,
  DRAFT_RECORD_ID,
  draftRecordHasContent,
  hasDraftContent,
  startAutosave,
  type DraftStorage,
} from '../autosave'
import { DRAFT_KEY, type DraftRecord } from '../draftDb'

const baseState = () => ({
  ...DEFAULT_SETTINGS,
  media: {},
  project: null,
})

const makeRecord = (overrides: Partial<ProjectRecord> = {}): ProjectRecord => ({
  id: DRAFT_RECORD_ID,
  name: 'Draft',
  updatedAt: 1,
  settings: pickSettings(DEFAULT_SETTINGS),
  screens: DEFAULT_SETTINGS.screens.map(({ id }) => ({ id })),
  overlayImages: {},
  ...overrides,
})

const flushMicrotasks = async () => {
  await Promise.resolve()
  await Promise.resolve()
}

describe('hasDraftContent', () => {
  it('returns false for a fresh default editor state', () => {
    expect(hasDraftContent(baseState())).toBe(false)
  })

  it('returns true when screen media is present', () => {
    expect(
      hasDraftContent({
        ...baseState(),
        media: { 'screen-1': { url: 'blob:1', size: { width: 100, height: 200 } } },
      }),
    ).toBe(true)
  })

  it('returns true when overlays are present', () => {
    expect(hasDraftContent({ ...baseState(), overlays: [newOverlay('text')] })).toBe(true)
  })

  it('returns true when an active project reference is set', () => {
    expect(hasDraftContent({ ...baseState(), project: { id: 'p1', name: 'Launch' } })).toBe(true)
  })

  it('returns true when design settings differ from DEFAULT_SETTINGS', () => {
    expect(hasDraftContent({ ...baseState(), radius: 12 })).toBe(true)
    expect(hasDraftContent({ ...baseState(), ratio: '16:9' })).toBe(true)
    expect(hasDraftContent({ ...baseState(), background: { kind: 'solid', color: '#ffffff' } })).toBe(true)
  })

  it('ignores object key order when comparing settings', () => {
    expect(hasDraftContent({ ...baseState(), rotation: { z: 0, y: 0, x: 0 } })).toBe(false)
  })
})

describe('draftRecordHasContent', () => {
  it('returns false for an empty default draft record', () => {
    expect(draftRecordHasContent({ id: DRAFT_KEY, record: makeRecord(), project: null })).toBe(false)
  })

  it('returns true for a draft with media, project ref, or non-default settings', () => {
    expect(
      draftRecordHasContent({
        id: DRAFT_KEY,
        record: makeRecord({
          screens: [{ id: 'screen-1', media: new Blob(['a']), mediaSize: { width: 10, height: 20 } }],
        }),
        project: null,
      }),
    ).toBe(true)
    expect(
      draftRecordHasContent({
        id: DRAFT_KEY,
        record: makeRecord(),
        project: { id: 'p1', name: 'Saved' },
      }),
    ).toBe(true)
    expect(
      draftRecordHasContent({
        id: DRAFT_KEY,
        record: makeRecord({ settings: { ...DEFAULT_SETTINGS, ratio: '16:9' } }),
        project: null,
      }),
    ).toBe(true)
  })
})

describe('startAutosave', () => {
  let storage: {
    loadDraft: ReturnType<typeof vi.fn<DraftStorage['loadDraft']>>
    saveDraft: ReturnType<typeof vi.fn<DraftStorage['saveDraft']>>
    clearDraft: ReturnType<typeof vi.fn<DraftStorage['clearDraft']>>
  }
  let serialize: ReturnType<typeof vi.fn<(id: string, name: string) => Promise<ProjectRecord>>>
  let stop: (() => void) | null = null

  beforeEach(() => {
    vi.useFakeTimers()
    useEditor.getState().newProject()
    storage = {
      loadDraft: vi.fn<DraftStorage['loadDraft']>().mockResolvedValue(null),
      saveDraft: vi.fn<DraftStorage['saveDraft']>().mockResolvedValue(undefined),
      clearDraft: vi.fn<DraftStorage['clearDraft']>().mockResolvedValue(undefined),
    }
    serialize = vi.fn(async (id: string, name: string) =>
      makeRecord({ id, name, settings: pickSettings(useEditor.getState()) }),
    )
  })

  afterEach(() => {
    stop?.()
    stop = null
    useEditor.getState().newProject()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('debounces design changes and persists draft with active project metadata', async () => {
    stop = startAutosave({ storage, serialize })
    await flushMicrotasks()

    useEditor.getState().set({ radius: 32 })
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS - 100)
    useEditor.getState().set({ project: { id: 'p1', name: 'Launch Hero' } })
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS - 100)
    expect(storage.saveDraft).not.toHaveBeenCalled()

    vi.advanceTimersByTime(100)
    await flushMicrotasks()

    expect(serialize).toHaveBeenCalledTimes(1)
    expect(serialize).toHaveBeenCalledWith(DRAFT_RECORD_ID, 'Launch Hero')
    expect(storage.saveDraft).toHaveBeenCalledTimes(1)
    expect(storage.saveDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        id: DRAFT_KEY,
        project: { id: 'p1', name: 'Launch Hero' },
        record: expect.objectContaining({ id: DRAFT_RECORD_ID, name: 'Launch Hero' }),
      }),
    )
  })

  it('flushes a pending save when the page is hidden (reload or close)', async () => {
    const win = new EventTarget()
    vi.stubGlobal('window', win)
    try {
      stop = startAutosave({ storage, serialize })
      await flushMicrotasks()

      useEditor.getState().set({ radius: 32 })
      win.dispatchEvent(new Event('pagehide'))
      await flushMicrotasks()

      expect(storage.saveDraft).toHaveBeenCalledTimes(1)
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS)
      await flushMicrotasks()
      expect(storage.saveDraft).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('ignores ephemeral UI state changes', async () => {
    stop = startAutosave({ storage, serialize })
    await flushMicrotasks()

    const id = useEditor.getState().screens[0].id
    useEditor.getState().set({
      playhead: 0.5,
      selection: { kind: 'screen', id },
      editing: null,
      notice: 'Temporary notice',
      exportFormat: 'webp',
      exportScale: 2,
    })

    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2)
    await flushMicrotasks()

    expect(serialize).not.toHaveBeenCalled()
    expect(storage.saveDraft).not.toHaveBeenCalled()
    expect(storage.clearDraft).not.toHaveBeenCalled()
  })

  it('clears the saved draft immediately and cancels pending saves on newProject or empty canvas', async () => {
    stop = startAutosave({ storage, serialize })
    await flushMicrotasks()

    useEditor.getState().set({ radius: 10 })
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS / 2)
    expect(storage.saveDraft).not.toHaveBeenCalled()

    useEditor.getState().newProject()
    await flushMicrotasks()

    expect(storage.clearDraft).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2)
    await flushMicrotasks()
    expect(storage.saveDraft).not.toHaveBeenCalled()

    // Returning settings manually back to default also clears the draft.
    useEditor.getState().set({ radius: 14 })
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS)
    await flushMicrotasks()
    expect(storage.saveDraft).toHaveBeenCalledTimes(1)

    useEditor.getState().set({ radius: DEFAULT_SETTINGS.radius })
    await flushMicrotasks()
    expect(storage.clearDraft).toHaveBeenCalledTimes(2)
  })

  it('restores a saved draft on startup, preserves project ref, notifies caller, and avoids immediate re-save', async () => {
    const savedDraft: DraftRecord = {
      id: DRAFT_KEY,
      project: { id: 'proj-42', name: 'App Store Shots' },
      record: makeRecord({
        name: 'App Store Shots',
        settings: { ...DEFAULT_SETTINGS, ratio: '16:9', radius: 28 },
        screens: [{ id: 'screen-1', media: new Blob(['img']), mediaSize: { width: 800, height: 600 } }],
      }),
    }
    storage.loadDraft.mockResolvedValue(savedDraft)
    const onRestored = vi.fn()

    stop = startAutosave({ storage, serialize, onRestored })
    await flushMicrotasks()

    const st = useEditor.getState()
    expect(st.ratio).toBe('16:9')
    expect(st.radius).toBe(28)
    expect(st.project).toEqual({ id: 'proj-42', name: 'App Store Shots' })
    expect(st.media['screen-1'].size).toEqual({ width: 800, height: 600 })
    expect(st.media['screen-1'].url).toMatch(/^blob:/)
    expect(onRestored).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2)
    await flushMicrotasks()
    expect(storage.saveDraft).not.toHaveBeenCalled()
  })

  it('restores an unnamed draft with project set to null', async () => {
    const savedDraft: DraftRecord = {
      id: DRAFT_KEY,
      project: null,
      record: makeRecord({
        name: 'Draft',
        settings: { ...DEFAULT_SETTINGS, radius: 36 },
      }),
    }
    storage.loadDraft.mockResolvedValue(savedDraft)
    const onRestored = vi.fn()

    stop = startAutosave({ storage, serialize, onRestored })
    await flushMicrotasks()

    expect(useEditor.getState().radius).toBe(36)
    expect(useEditor.getState().project).toBeNull()
    expect(onRestored).toHaveBeenCalledTimes(1)
  })

  it('skips restoring a draft when the user edits before async load finishes', async () => {
    let resolveLoad!: (draft: DraftRecord | null) => void
    storage.loadDraft.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLoad = resolve
        }),
    )
    const onRestored = vi.fn()

    stop = startAutosave({ storage, serialize, onRestored })
    useEditor.getState().set({ ratio: '9:16' })

    resolveLoad({
      id: DRAFT_KEY,
      project: { id: 'old', name: 'Old' },
      record: makeRecord({ settings: { ...DEFAULT_SETTINGS, ratio: '16:9' } }),
    })
    await flushMicrotasks()

    expect(useEditor.getState().ratio).toBe('9:16')
    expect(useEditor.getState().project).toBeNull()
    expect(onRestored).not.toHaveBeenCalled()
  })

  it('handles storage failures gracefully without crashing', async () => {
    storage.loadDraft.mockRejectedValue(new Error('IndexedDB blocked'))
    storage.saveDraft.mockRejectedValue(new Error('QuotaExceededError'))
    storage.clearDraft.mockRejectedValue(new Error('IndexedDB blocked'))

    stop = startAutosave({ storage, serialize })
    await flushMicrotasks()

    useEditor.getState().set({ radius: 8 })
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS)
    await flushMicrotasks()
    expect(storage.saveDraft).toHaveBeenCalledTimes(1)

    useEditor.getState().newProject()
    await flushMicrotasks()
    expect(storage.clearDraft).toHaveBeenCalledTimes(1)
  })
})
