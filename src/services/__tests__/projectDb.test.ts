import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, type ProjectRecord } from '../../domain/project'

type StoreMap = Map<string, ProjectRecord>

function installFakeIndexedDb() {
  const opened: { name: string; version: number }[] = []
  const stores = new Map<string, StoreMap>()

  const makeReq = <T,>(run: () => T) => {
    const req = { result: undefined as unknown as T, error: null as DOMException | null }
    queueMicrotask(() => {
      req.result = run()
    })
    return req
  }

  const fakeIdb = {
    open(name: string, version: number) {
      opened.push({ name, version })
      const req: {
        result: unknown
        error: DOMException | null
        onupgradeneeded: (() => void) | null
        onsuccess: (() => void) | null
        onerror: (() => void) | null
      } = {
        result: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      }

      const db = {
        createObjectStore(storeName: string) {
          stores.set(storeName, new Map())
        },
        transaction(storeName: string) {
          const map = stores.get(storeName)!
          const tx = {
            oncomplete: null as (() => void) | null,
            onerror: null as (() => void) | null,
            onabort: null as (() => void) | null,
            error: null as DOMException | null,
            objectStore() {
              const complete = <T,>(fn: () => T) => {
                const opReq = makeReq(fn)
                queueMicrotask(() => tx.oncomplete?.())
                return opReq
              }
              return {
                get: (id: string) => complete(() => map.get(id)),
                put: (record: ProjectRecord) => complete(() => map.set(record.id, structuredClone(record))),
                delete: (id: string) => complete(() => map.delete(id)),
                getAll: () => complete(() => Array.from(map.values()).map((r) => structuredClone(r))),
              }
            },
          }
          return tx
        },
      }

      queueMicrotask(() => {
        req.result = db
        req.onupgradeneeded?.()
        req.onsuccess?.()
      })

      return req
    },
  }

  vi.stubGlobal('indexedDB', fakeIdb)
  return { opened, stores }
}

describe('projectDb', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('keeps the monkups v1 database and supports get, rename, and duplicate', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(2_000)
    const { opened, stores } = installFakeIndexedDb()
    const db = await import('../projectDb')

    const original: ProjectRecord = {
      id: 'proj-1',
      name: 'Landing Hero',
      updatedAt: 1_000,
      settings: { ...DEFAULT_SETTINGS, radius: 24 },
      screens: [{ id: 'screen-1', media: new Blob(['hello'], { type: 'image/png' }), mediaSize: { width: 10, height: 20 } }],
      backgroundImage: new Blob(['bg'], { type: 'image/jpeg' }),
      overlayImages: { o1: new Blob(['logo'], { type: 'image/svg+xml' }) },
      thumbnail: new Blob(['thumb'], { type: 'image/jpeg' }),
    }

    await db.saveProject(original)
    expect(opened).toEqual([{ name: 'monkups', version: 1 }])
    expect(stores.has('projects')).toBe(true)

    const fetched = await db.getProject('proj-1')
    expect(fetched?.name).toBe('Landing Hero')
    expect(await db.getProject('missing')).toBeUndefined()

    const renamed = await db.renameProject('proj-1', '  New Hero Name  ')
    expect(renamed?.name).toBe('New Hero Name')
    expect(renamed!.updatedAt).toBeGreaterThan(original.updatedAt)
    expect((await db.getProject('proj-1'))?.name).toBe('New Hero Name')

    const fallbackRenamed = await db.renameProject('proj-1', '   ')
    expect(fallbackRenamed?.name).toBe('Untitled')
    expect(await db.renameProject('missing', 'Nope')).toBeUndefined()

    vi.setSystemTime(3_000)
    await db.renameProject('proj-1', 'Final Name')
    vi.setSystemTime(4_000)
    const copy = await db.duplicateProject('proj-1')
    expect(copy).toBeDefined()
    expect(copy!.id).not.toBe('proj-1')
    expect(copy!.name).toBe('Final Name (Copy)')
    expect(copy!.settings).toEqual(original.settings)
    expect(await copy!.screens![0].media!.text()).toBe('hello')
    expect(await copy!.backgroundImage!.text()).toBe('bg')
    expect(await copy!.overlayImages!.o1.text()).toBe('logo')
    expect(await copy!.thumbnail!.text()).toBe('thumb')
    expect(await db.duplicateProject('missing')).toBeUndefined()

    const list = await db.listProjects()
    expect(list).toHaveLength(2)
    expect(list.map((p) => p.name)).toEqual(['Final Name (Copy)', 'Final Name'])
  })
})
