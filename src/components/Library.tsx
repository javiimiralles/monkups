import { useEffect, useRef, useState, type ChangeEvent, type RefObject } from 'react'
import { getDevice } from '../domain/devices'
import { TEMPLATES, applyTemplate, type ProjectRecord } from '../domain/project'
import { archiveFilename, parseProjectArchive, serializeProjectArchive } from '../domain/projectArchive'
import { backgroundCss } from '../domain/scene'
import { thumbnailBlob } from '../export/exportImage'
import { deleteProject, duplicateProject, listProjects, renameProject, saveProject } from '../services/projectDb'
import { toRecord, useEditor } from '../state/editorStore'

export type LibraryTab = 'templates' | 'projects'

type Props = { tab: LibraryTab; stageRef: RefObject<HTMLDivElement | null>; onClose: () => void }

/** Opening a project replaces the current image; ask first so unsaved work is not lost silently. */
export const confirmDiscard = () =>
  !Object.keys(useEditor.getState().media).length || window.confirm('Discard the current design? Unsaved changes will be lost.')

async function snapshot(node: HTMLElement, id: string, name: string): Promise<ProjectRecord> {
  return { ...(await toRecord(id, name)), thumbnail: await thumbnailBlob(node) }
}

export function Library({ tab: initialTab, stageRef, onClose }: Props) {
  const [tab, setTab] = useState(initialTab)
  const { project, screens, overlays, set, openProject } = useEditor()
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [name, setName] = useState(project?.name ?? 'Untitled')
  const [status, setStatus] = useState('')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const importInputRef = useRef<HTMLInputElement>(null)

  const refresh = () =>
    listProjects()
      .then(setProjects)
      .catch((err) => setStatus(`Could not read projects: ${err.message}`))

  useEffect(() => {
    refresh()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (renamingId) {
        setRenamingId(null)
        return
      }
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, renamingId])

  const save = async (asNew: boolean) => {
    if (!stageRef.current) return
    const id = !asNew && project ? project.id : crypto.randomUUID()
    const finalName = name.trim() || 'Untitled'
    setStatus('Saving…')
    try {
      await saveProject(await snapshot(stageRef.current, id, finalName))
      set({ project: { id, name: finalName } })
      setStatus(`Saved “${finalName}”`)
      refresh()
    } catch (err) {
      setStatus(`Save failed: ${(err as Error).message}`)
    }
  }

  const remove = async (p: ProjectRecord) => {
    if (!window.confirm(`Delete “${p.name}”? This cannot be undone.`)) return
    await deleteProject(p.id)
    if (renamingId === p.id) setRenamingId(null)
    if (project?.id === p.id) set({ project: null })
    refresh()
  }

  const startRename = (p: ProjectRecord) => {
    setRenamingId(p.id)
    setRenameDraft(p.name)
  }

  const cancelRename = () => setRenamingId(null)

  const commitRename = async (p: ProjectRecord) => {
    try {
      const updated = await renameProject(p.id, renameDraft)
      setRenamingId(null)
      if (!updated) {
        setStatus('Project not found.')
        return
      }
      if (project?.id === updated.id) {
        set({ project: { id: updated.id, name: updated.name } })
        setName(updated.name)
      }
      setStatus(`Renamed to “${updated.name}”`)
      refresh()
    } catch (err) {
      setStatus(`Rename failed: ${(err as Error).message}`)
    }
  }

  const duplicate = async (p: ProjectRecord) => {
    try {
      const copy = await duplicateProject(p.id)
      if (!copy) {
        setStatus('Project not found.')
        return
      }
      setStatus(`Duplicated as “${copy.name}”`)
      refresh()
    } catch (err) {
      setStatus(`Duplicate failed: ${(err as Error).message}`)
    }
  }

  const exportArchive = async (p: ProjectRecord) => {
    setStatus(`Exporting “${p.name}”…`)
    try {
      const json = await serializeProjectArchive(p)
      const filename = archiveFilename(p.name)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setStatus(`Exported “${filename}”`)
    } catch (err) {
      setStatus(`Export failed: ${(err as Error).message}`)
    }
  }

  const importArchive = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setStatus('Importing…')
    try {
      const record = await parseProjectArchive(await file.text())
      await saveProject(record)
      setStatus(`Imported “${record.name}”`)
      refresh()
    } catch (err) {
      setStatus(`Import failed: ${(err as Error).message}`)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Library" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div className="seg" role="group" aria-label="Library section">
            <button aria-pressed={tab === 'templates'} onClick={() => setTab('templates')}>
              Templates
            </button>
            <button aria-pressed={tab === 'projects'} onClick={() => setTab('projects')}>
              Projects
            </button>
          </div>
          <button className="icon" aria-label="Close" onClick={onClose}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        {tab === 'templates' ? (
          <div className="cards">
            {TEMPLATES.map((t) => {
              const settings = applyTemplate(t, screens, overlays)
              return (
                <button
                  key={t.id}
                  className="card"
                  onClick={() => {
                    set(settings)
                    onClose()
                  }}
                >
                  <div className="card-preview" style={{ background: backgroundCss(settings.background) }}>
                    <span className="tag">
                      {getDevice(settings.screens[0].deviceId).label}
                      {settings.screens.length > 1 && ` ×${settings.screens.length}`}
                    </span>
                  </div>
                  <span>{t.name}</span>
                </button>
              )
            })}
          </div>
        ) : (
          <>
            <div className="save-row">
              <input type="text" aria-label="Project name" value={name} onChange={(e) => setName(e.target.value)} />
              <button className="primary" onClick={() => save(false)}>
                {project ? 'Save' : 'Save project'}
              </button>
              {project && <button onClick={() => save(true)}>Save as new</button>}
              <button type="button" onClick={() => importInputRef.current?.click()}>
                Import
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,.monkups.json,application/json"
                hidden
                onChange={importArchive}
              />
            </div>
            {status && <p className="hint">{status}</p>}
            <div className="cards">
              {projects.length === 0 && <p className="hint">No saved projects yet. Name this design and save it.</p>}
              {projects.map((p) => (
                <div key={p.id} className={`card ${project?.id === p.id ? 'on' : ''}`}>
                  <Thumb blob={p.thumbnail} />
                  {renamingId === p.id ? (
                    <form
                      className="card-rename"
                      onSubmit={(e) => {
                        e.preventDefault()
                        commitRename(p)
                      }}
                    >
                      <input
                        type="text"
                        aria-label={`Rename ${p.name}`}
                        value={renameDraft}
                        autoFocus
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault()
                            e.stopPropagation()
                            cancelRename()
                          }
                        }}
                      />
                      <div className="card-rename-actions">
                        <button type="submit" className="primary">
                          Save
                        </button>
                        <button type="button" onClick={cancelRename}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <span className="card-title">{p.name}</span>
                  )}
                  <small>{new Date(p.updatedAt).toLocaleString()}</small>
                  <div className="card-actions">
                    <button
                      onClick={() => {
                        if (!confirmDiscard()) return
                        openProject(p)
                        onClose()
                      }}
                    >
                      Open
                    </button>
                    <button onClick={() => startRename(p)}>Rename</button>
                    <button onClick={() => duplicate(p)}>Duplicate</button>
                    <button onClick={() => exportArchive(p)}>Export</button>
                    <button className="danger" onClick={() => remove(p)}>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Thumb({ blob }: { blob?: Blob }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url ? <img className="card-preview" src={url} alt="" /> : <div className="card-preview" />
}
