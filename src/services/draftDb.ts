import type { ProjectRecord } from '../domain/project'

// Separate IndexedDB database so active-draft persistence never touches the saved-projects schema.
const DB_NAME = 'monkups-draft'
const STORE = 'drafts'

export const DRAFT_KEY = 'active' as const

export type DraftRecord = {
  id: typeof DRAFT_KEY
  record: ProjectRecord
  project: { id: string; name: string } | null
}

let dbPromise: Promise<IDBDatabase> | null = null

function db(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB is unavailable'))
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => {
      const conn = req.result
      conn.onversionchange = () => {
        conn.close()
        dbPromise = null
      }
      resolve(conn)
    }
    req.onerror = () => {
      dbPromise = null
      reject(req.error)
    }
  })
  return dbPromise
}

async function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await db()).transaction(STORE, mode)
  const req = op(tx.objectStore(STORE))
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export const saveDraft = (draft: DraftRecord): Promise<void> =>
  run('readwrite', (s) => s.put(draft)).then(() => undefined)

export const loadDraft = (): Promise<DraftRecord | null> =>
  run('readonly', (s) => s.get(DRAFT_KEY) as IDBRequest<DraftRecord | undefined>).then((r) => r ?? null)

export const clearDraft = (): Promise<void> =>
  run('readwrite', (s) => s.delete(DRAFT_KEY)).then(() => undefined)
