import type { Settings } from './project.ts'

export const MAX_HISTORY = 50
export const COALESCE_WINDOW_MS = 400

export type History<T = Settings> = {
  readonly past: readonly T[]
  readonly future: readonly T[]
  readonly lastPushedAt: number | null
  readonly lastKey: string | null
}

export type PushHistoryOptions<T = Settings> = {
  /** Next snapshot after the edit; when structurally equal to `previousSnapshot`, the push is skipped. */
  next?: T
  /** Timestamp in milliseconds used for coalescing (defaults to `Date.now()`). */
  now?: number
  /** Identifies rapid consecutive edits of the same kind that should coalesce within `coalesceWindowMs`. */
  coalesceKey?: string | null
  /** Maximum elapsed time in milliseconds for coalescing consecutive edits (defaults to `COALESCE_WINDOW_MS`). */
  coalesceWindowMs?: number
  /** Maximum number of past snapshots retained (defaults to `MAX_HISTORY`). */
  limit?: number
}

export type HistoryStep<T = Settings> = {
  history: History<T>
  snapshot: T | null
}

/** Structural equality for plain JSON-like settings snapshots. */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false
    }
    return true
  }
  const objA = a as Record<string, unknown>
  const objB = b as Record<string, unknown>
  const keysA = Object.keys(objA).filter((k) => objA[k] !== undefined)
  const keysB = Object.keys(objB).filter((k) => objB[k] !== undefined)
  if (keysA.length !== keysB.length) return false
  for (const k of keysA) {
    if (!(k in objB) || !deepEqual(objA[k], objB[k])) return false
  }
  return true
}

export function createHistory<T = Settings>(): History<T> {
  return { past: [], future: [], lastPushedAt: null, lastKey: null }
}

export function clearHistory<T = Settings>(): History<T> {
  return createHistory<T>()
}

/**
 * Records the snapshot from before an edit.
 * Skips no-op changes when `options.next` equals `previousSnapshot`, coalesces rapid edits with the
 * same `coalesceKey` inside the window, clears the redo stack, and caps `past` at `limit`.
 */
export function pushHistory<T = Settings>(
  history: History<T>,
  previousSnapshot: T,
  options: PushHistoryOptions<T> = {},
): History<T> {
  const {
    next,
    now = Date.now(),
    coalesceKey = null,
    coalesceWindowMs = COALESCE_WINDOW_MS,
    limit = MAX_HISTORY,
  } = options

  if (next !== undefined && deepEqual(previousSnapshot, next)) return history

  const key = coalesceKey || null
  const canCoalesce =
    key !== null &&
    history.past.length > 0 &&
    history.lastKey === key &&
    history.lastPushedAt !== null &&
    now >= history.lastPushedAt &&
    now - history.lastPushedAt <= coalesceWindowMs

  if (canCoalesce) {
    return { past: history.past, future: [], lastPushedAt: now, lastKey: key }
  }

  const entry = structuredClone(previousSnapshot)
  const appended = [...history.past, entry]
  const past = limit <= 0 ? [] : appended.length > limit ? appended.slice(appended.length - limit) : appended

  return { past, future: [], lastPushedAt: now, lastKey: key }
}

/** Steps back one snapshot, pushing `currentSnapshot` onto `future`. */
export function undoHistory<T = Settings>(history: History<T>, currentSnapshot: T): HistoryStep<T> {
  if (history.past.length === 0) return { history, snapshot: null }
  const snapshot = structuredClone(history.past[history.past.length - 1])
  const past = history.past.slice(0, -1)
  const future = [...history.future, structuredClone(currentSnapshot)]
  return {
    history: { past, future, lastPushedAt: null, lastKey: null },
    snapshot,
  }
}

/** Steps forward one snapshot, pushing `currentSnapshot` onto `past`. */
export function redoHistory<T = Settings>(history: History<T>, currentSnapshot: T): HistoryStep<T> {
  if (history.future.length === 0) return { history, snapshot: null }
  const snapshot = structuredClone(history.future[history.future.length - 1])
  const future = history.future.slice(0, -1)
  const past = [...history.past, structuredClone(currentSnapshot)]
  return {
    history: { past, future, lastPushedAt: null, lastKey: null },
    snapshot,
  }
}

/** Returns every `blob:` URL referenced by a single `Settings` snapshot (uploaded background and logo overlays). */
export function settingsBlobUrls(settings: Settings): string[] {
  const urls: string[] = []
  if (settings.background.kind === 'image' && settings.background.url.startsWith('blob:')) {
    urls.push(settings.background.url)
  }
  for (const overlay of settings.overlays) {
    if (overlay.kind === 'logo' && overlay.src.startsWith('blob:')) {
      urls.push(overlay.src)
    }
  }
  return urls
}

/** Collects every `blob:` URL still referenced anywhere in `past`, `present`, or `future`. */
export function collectHistoryBlobUrls(
  past: readonly Settings[],
  present: Settings,
  future: readonly Settings[],
): Set<string> {
  const urls = new Set<string>()
  for (const snap of past) {
    for (const url of settingsBlobUrls(snap)) urls.add(url)
  }
  for (const url of settingsBlobUrls(present)) urls.add(url)
  for (const snap of future) {
    for (const url of settingsBlobUrls(snap)) urls.add(url)
  }
  return urls
}
