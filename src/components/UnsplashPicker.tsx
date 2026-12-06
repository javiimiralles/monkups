import { useState } from 'react'
import type { RatioId } from '../domain/scene'
import { orientationForRatio, searchPhotos, trackDownload, type Photo } from '../services/unsplash'

const KEY_STORAGE = 'monkups.unsplashKey'

const readKey = () => {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}

const saveKey = (key: string) => {
  try {
    localStorage.setItem(KEY_STORAGE, key)
  } catch {
    // Storage blocked: the key just lasts for this session.
  }
}

export function UnsplashPicker({ ratio, onPick }: { ratio?: RatioId; onPick: (photo: Photo) => void }) {
  const [key, setKey] = useState(readKey)
  const [keyDraft, setKeyDraft] = useState('')
  const [query, setQuery] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [searching, setSearching] = useState(false)
  const [status, setStatus] = useState('')
  const orientation = ratio ? orientationForRatio(ratio) : 'landscape'

  const search = async () => {
    const trimmed = query.trim()
    if (!key || !trimmed || searching) return
    setSearching(true)
    setStatus('Searching…')
    try {
      const found = await searchPhotos(key, trimmed, orientation)
      setPhotos(found)
      setStatus(found.length ? '' : 'No results')
    } catch (err) {
      setStatus((err as Error).message)
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="unsplash-picker">
      {!key ? (
        <>
          <form
            className="unsplash-search"
            onSubmit={(e) => {
              e.preventDefault()
              const value = keyDraft.trim()
              if (!value) return
              saveKey(value)
              setKey(value)
              setKeyDraft('')
            }}
          >
            <input
              type="password"
              aria-label="Unsplash access key"
              placeholder="Unsplash access key"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
            />
            <button type="submit" disabled={!keyDraft.trim()}>
              Save
            </button>
          </form>
          <p className="hint">
            Paste your access key to search. Get one free at{' '}
            <a href="https://unsplash.com/developers" target="_blank" rel="noreferrer">
              unsplash.com/developers
            </a>
            .
          </p>
        </>
      ) : (
        <>
          <form
            className="unsplash-search"
            onSubmit={(e) => {
              e.preventDefault()
              void search()
            }}
          >
            <input
              type="search"
              aria-label="Search Unsplash photos"
              placeholder="Search photos"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit" disabled={searching || !query.trim()}>
              Search
            </button>
          </form>
          {status && <p className="hint">{status}</p>}
          <div className={`photos ${orientation}`}>
            {photos.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label={`Photo by ${p.credit.name}`}
                onClick={() => {
                  trackDownload(key, p)
                  onPick(p)
                }}
              >
                <img src={p.thumb} alt="" />
              </button>
            ))}
          </div>
          <p className="hint">
            <a
              className="link"
              href="#"
              onClick={(e) => {
                e.preventDefault()
                saveKey('')
                setKey('')
              }}
            >
              Change access key
            </a>
          </p>
        </>
      )}
    </div>
  )
}
