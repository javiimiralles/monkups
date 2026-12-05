import type { BrandKitRecord, CustomTemplateRecord } from '../domain/brandKit'
import { sortProjects } from '../domain/project'

// Separate IndexedDB database from `monkups` projects to avoid schema version conflicts.
const DB_NAME = 'monkups-library'
const TEMPLATES_STORE = 'templates'
const BRAND_KITS_STORE = 'brandKits'

type StoreName = typeof TEMPLATES_STORE | typeof BRAND_KITS_STORE

let dbPromise: Promise<IDBDatabase> | null = null

function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const database = req.result
      if (!database.objectStoreNames.contains(TEMPLATES_STORE)) {
        database.createObjectStore(TEMPLATES_STORE, { keyPath: 'id' })
      }
      if (!database.objectStoreNames.contains(BRAND_KITS_STORE)) {
        database.createObjectStore(BRAND_KITS_STORE, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      dbPromise = null
      reject(req.error)
    }
  })
  return dbPromise
}

async function run<T>(
  storeName: StoreName,
  mode: IDBTransactionMode,
  op: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const tx = (await db()).transaction(storeName, mode)
  const req = op(tx.objectStore(storeName))
  return new Promise((resolve, reject) => {
    // Resolve on transaction completion so writes are durable before callers continue.
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export const listCustomTemplates = () =>
  run(TEMPLATES_STORE, 'readonly', (s) => s.getAll() as IDBRequest<CustomTemplateRecord[]>).then(sortProjects)

export const saveCustomTemplate = (record: CustomTemplateRecord) =>
  run(TEMPLATES_STORE, 'readwrite', (s) => s.put(record)).then(() => record)

export const deleteCustomTemplate = (id: string) =>
  run(TEMPLATES_STORE, 'readwrite', (s) => s.delete(id)).then(() => undefined)

export const listBrandKits = () =>
  run(BRAND_KITS_STORE, 'readonly', (s) => s.getAll() as IDBRequest<BrandKitRecord[]>).then(sortProjects)

export const saveBrandKit = (record: BrandKitRecord) =>
  run(BRAND_KITS_STORE, 'readwrite', (s) => s.put(record)).then(() => record)

export const deleteBrandKit = (id: string) =>
  run(BRAND_KITS_STORE, 'readwrite', (s) => s.delete(id)).then(() => undefined)
