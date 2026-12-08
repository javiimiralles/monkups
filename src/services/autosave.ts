import { DEFAULT_SETTINGS, pickSettings, restoreSettings, savedMedia, type ProjectRecord, type Settings } from '../domain/project'
import { toRecord, useEditor, type ScreenMedia } from '../state/editorStore'
import { DRAFT_KEY, clearDraft, loadDraft, saveDraft, type DraftRecord } from './draftDb'

export const AUTOSAVE_DELAY_MS = 1000
export const DRAFT_RECORD_ID = '__draft__'

const SETTINGS_KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]

export type DraftableState = Settings & {
  media: Record<string, ScreenMedia>
  project: { id: string; name: string } | null
}

export type DraftStorage = {
  loadDraft: () => Promise<DraftRecord | null>
  saveDraft: (draft: DraftRecord) => Promise<void>
  clearDraft: () => Promise<void>
}

export type AutosaveOptions = {
  debounceMs?: number
  storage?: DraftStorage
  serialize?: (id: string, name: string) => Promise<ProjectRecord>
  onRestored?: () => void
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => deepEqual(v, b[i]))
  }
  const ak = Object.keys(a as Record<string, unknown>)
  const bk = Object.keys(b as Record<string, unknown>)
  if (ak.length !== bk.length) return false
  return ak.every(
    (k) =>
      Object.prototype.hasOwnProperty.call(b, k) &&
      deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  )
}

/** True when the editor holds any media, overlays, active project reference, or non-default settings. */
export function hasDraftContent(state: DraftableState): boolean {
  if (Object.keys(state.media).length > 0) return true
  if (state.overlays.length > 0) return true
  if (state.project !== null) return true
  return !deepEqual(pickSettings(state), DEFAULT_SETTINGS)
}

/** True when a stored draft record represents a non-empty design worth restoring. */
export function draftRecordHasContent(draft: DraftRecord): boolean {
  const settings = restoreSettings(draft.record.settings)
  const saved = savedMedia(draft.record, settings.screens)
  const media = Object.fromEntries(Object.entries(saved).map(([id, m]) => [id, { url: '', size: m.size }]))
  return hasDraftContent({ ...settings, media, project: draft.project })
}

function hasRelevantChange(prev: DraftableState, next: DraftableState): boolean {
  if (prev.media !== next.media || prev.project !== next.project) return true
  return SETTINGS_KEYS.some((k) => prev[k] !== next[k])
}

const defaultStorage: DraftStorage = { loadDraft, saveDraft, clearDraft }

/**
 * Restores any saved active draft on startup and debounces persistence of design/media/project changes.
 * Ephemeral UI fields (playhead, selection, editing, notice, exportFormat, exportScale) are ignored.
 * Returns a cleanup function that stops autosave and cancels pending timers.
 */
export function startAutosave(options: AutosaveOptions = {}): () => void {
  const { debounceMs = AUTOSAVE_DELAY_MS, storage = defaultStorage, serialize = toRecord, onRestored } = options
  let disposed = false
  let restoring = false
  let userModified = false
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | null = null

  const cancelPending = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const persist = async (gen: number) => {
    if (disposed || gen !== generation) return
    const st = useEditor.getState()
    if (!hasDraftContent(st)) {
      await storage.clearDraft().catch(() => {})
      return
    }
    try {
      const project = st.project
      const record = await serialize(DRAFT_RECORD_ID, project?.name ?? 'Draft')
      if (disposed || gen !== generation || !hasDraftContent(useEditor.getState())) return
      await storage.saveDraft({ id: DRAFT_KEY, record, project })
    } catch {
      // Ignore storage failures (private browsing, quota exceeded, revoked blob URLs).
    }
  }

  const unsubscribe = useEditor.subscribe((next, prev) => {
    if (disposed || restoring) return
    if (!hasRelevantChange(prev, next)) return
    userModified = true
    const gen = ++generation
    cancelPending()
    if (!hasDraftContent(next)) {
      void storage.clearDraft().catch(() => {})
      return
    }
    timer = setTimeout(() => {
      timer = null
      void persist(gen)
    }, debounceMs)
  })

  // A reload or tab close inside the debounce window would drop the last change; save it now instead.
  const flushPending = () => {
    if (timer === null) return
    cancelPending()
    void persist(generation)
  }
  const win = typeof window === 'undefined' ? null : window
  win?.addEventListener('pagehide', flushPending)

  void storage
    .loadDraft()
    .then((draft) => {
      if (disposed || userModified || !draft || !draftRecordHasContent(draft)) return
      restoring = true
      try {
        useEditor.getState().restoreDraft(draft.record, draft.project)
      } finally {
        restoring = false
      }
      onRestored?.()
    })
    .catch(() => {
      // Ignore IndexedDB errors (e.g. private browsing).
    })

  return () => {
    disposed = true
    cancelPending()
    unsubscribe()
    win?.removeEventListener('pagehide', flushPending)
  }
}
