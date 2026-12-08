import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BrandKitRecord, CustomTemplateRecord } from '../../domain/brandKit'
import { DEFAULT_SETTINGS } from '../../domain/project'

type RecordWithId = { id: string }

function createFakeIndexedDB() {
  const databases = new Map<string, Map<string, Map<string, unknown>>>()
  const openedNames: string[] = []

  const fakeIndexedDB = {
    open(name: string) {
      openedNames.push(name)
      let stores = databases.get(name)
      const isNew = !stores
      if (!stores) {
        stores = new Map()
        databases.set(name, stores)
      }

      const db = {
        objectStoreNames: {
          contains: (storeName: string) => stores!.has(storeName),
        },
        createObjectStore(storeName: string) {
          stores!.set(storeName, new Map())
        },
        transaction(storeName: string) {
          const storeMap = stores!.get(storeName)!
          const tx: {
            oncomplete: (() => void) | null
            onerror: (() => void) | null
            onabort: (() => void) | null
            error: null
            objectStore: () => {
              put: (val: RecordWithId) => { result: unknown }
              delete: (id: string) => { result: undefined }
              getAll: () => { result: unknown[] }
            }
          } = {
            oncomplete: null,
            onerror: null,
            onabort: null,
            error: null,
            objectStore: () => ({
              put: (val: RecordWithId) => {
                storeMap.set(val.id, val)
                const req = { result: val.id }
                queueMicrotask(() => tx.oncomplete?.())
                return req
              },
              delete: (id: string) => {
                storeMap.delete(id)
                const req = { result: undefined }
                queueMicrotask(() => tx.oncomplete?.())
                return req
              },
              getAll: () => {
                const req = { result: [...storeMap.values()] }
                queueMicrotask(() => tx.oncomplete?.())
                return req
              },
            }),
          }
          return tx
        },
      }

      const openReq: {
        result: typeof db
        error: null
        onupgradeneeded: (() => void) | null
        onsuccess: (() => void) | null
        onerror: (() => void) | null
      } = {
        result: db,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      }

      queueMicrotask(() => {
        if (isNew) openReq.onupgradeneeded?.()
        openReq.onsuccess?.()
      })

      return openReq
    },
  }

  return { fakeIndexedDB, openedNames, databases }
}

describe('libraryDb', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('uses the dedicated monkups-library database and persists custom templates sorted by updatedAt desc', async () => {
    const { fakeIndexedDB, openedNames, databases } = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', fakeIndexedDB)

    const { saveCustomTemplate, listCustomTemplates, deleteCustomTemplate } = await import('../libraryDb')

    const older: CustomTemplateRecord = { id: 't1', name: 'Older', updatedAt: 100, settings: DEFAULT_SETTINGS }
    const newer: CustomTemplateRecord = { id: 't2', name: 'Newer', updatedAt: 300, settings: DEFAULT_SETTINGS }

    await saveCustomTemplate(older)
    await saveCustomTemplate(newer)

    expect(openedNames).toEqual(['monkups-library'])
    expect([...databases.get('monkups-library')!.keys()].sort()).toEqual(['brandKits', 'templates'])
    expect((await listCustomTemplates()).map((t) => t.id)).toEqual(['t2', 't1'])

    await deleteCustomTemplate('t2')
    expect((await listCustomTemplates()).map((t) => t.id)).toEqual(['t1'])
  })

  it('persists, sorts, and deletes brand kits in the brandKits store', async () => {
    const { fakeIndexedDB } = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', fakeIndexedDB)

    const { saveBrandKit, listBrandKits, deleteBrandKit } = await import('../libraryDb')

    const a: BrandKitRecord = {
      id: 'k1',
      name: 'First',
      updatedAt: 50,
      colors: { primary: '#111111', secondary: '#222222' },
      font: 'inter',
      watermark: { text: '', position: 'bottom-right', opacity: 70 },
    }
    const b: BrandKitRecord = {
      id: 'k2',
      name: 'Second',
      updatedAt: 150,
      colors: { primary: '#ff0000', secondary: '#00ff00' },
      font: 'fraunces',
      watermark: { text: 'acme.co', position: 'top-left', opacity: 90 },
    }

    await saveBrandKit(a)
    await saveBrandKit(b)
    expect((await listBrandKits()).map((k) => k.id)).toEqual(['k2', 'k1'])

    await deleteBrandKit('k1')
    expect((await listBrandKits()).map((k) => k.id)).toEqual(['k2'])
  })
})
