import { useEffect, useId, useState, type FormEvent } from 'react'
import { applyCustomTemplate, type CustomTemplateRecord } from '../domain/brandKit'
import { getDevice } from '../domain/devices'
import { TEMPLATES, applyTemplate, pickSettings, type Settings } from '../domain/project'
import { backgroundCss } from '../domain/scene'
import { deleteCustomTemplate, listCustomTemplates, saveCustomTemplate } from '../services/libraryDb'
import { useEditor } from '../state/editorStore'

type Props = {
  onClose: () => void
}

const blobOf = (url: string) => fetch(url).then((r) => r.blob())

const revokeIfReplacedBackground = (previous: Settings['background'], next: Settings['background']) => {
  if (previous.kind === 'image' && previous.url.startsWith('blob:') && (next.kind !== 'image' || next.url !== previous.url)) {
    URL.revokeObjectURL(previous.url)
  }
}

export function TemplatesTab({ onClose }: Props) {
  const { screens, overlays, set } = useEditor()
  const [customTemplates, setCustomTemplates] = useState<CustomTemplateRecord[]>([])
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const nameId = useId()

  const refresh = () =>
    listCustomTemplates()
      .then(setCustomTemplates)
      .catch((err) => setStatus(`Could not read templates: ${(err as Error).message}`))

  useEffect(() => {
    refresh()
  }, [])

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    const finalName = name.trim() || 'Custom template'
    setSaving(true)
    setStatus('Saving…')
    try {
      const st = useEditor.getState()
      const settings = pickSettings(st)
      const bg = settings.background
      const backgroundImage = bg.kind === 'image' && bg.url.startsWith('blob:') ? await blobOf(bg.url) : undefined
      const logos = settings.overlays.flatMap((o) => (o.kind === 'logo' && o.src.startsWith('blob:') ? [o] : []))
      const overlayImages = logos.length
        ? Object.fromEntries(await Promise.all(logos.map(async (o) => [o.id, await blobOf(o.src)] as const)))
        : undefined

      const record: CustomTemplateRecord = {
        id: crypto.randomUUID(),
        name: finalName,
        updatedAt: Date.now(),
        settings,
        backgroundImage,
        overlayImages,
      }
      await saveCustomTemplate(record)
      setName('')
      setStatus(`Saved “${finalName}”`)
      refresh()
    } catch (err) {
      setStatus(`Save failed: ${(err as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleApplyCustom = (record: CustomTemplateRecord) => {
    const st = useEditor.getState()
    const backgroundUrl = record.backgroundImage ? URL.createObjectURL(record.backgroundImage) : undefined
    const overlayUrls = record.overlayImages
      ? Object.fromEntries(Object.entries(record.overlayImages).map(([id, blob]) => [id, URL.createObjectURL(blob)]))
      : undefined
    const next = applyCustomTemplate(record, st.screens, st.overlays, { backgroundUrl, overlayUrls })
    revokeIfReplacedBackground(st.background, next.background)
    set(next)
    onClose()
  }

  const handleDeleteCustom = async (record: CustomTemplateRecord) => {
    if (!window.confirm(`Delete template “${record.name}”? This cannot be undone.`)) return
    try {
      await deleteCustomTemplate(record.id)
      setStatus(`Deleted “${record.name}”`)
      refresh()
    } catch (err) {
      setStatus(`Delete failed: ${(err as Error).message}`)
    }
  }

  return (
    <div className="templates-tab">
      <form className="save-row" onSubmit={handleSave} aria-label="Save current design as template">
        <label htmlFor={nameId} className="sr-only">
          Template name
        </label>
        <input
          id={nameId}
          name="templateName"
          type="text"
          placeholder="Template name, e.g. Dark SaaS Hero"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="primary" disabled={saving}>
          Save current as template
        </button>
      </form>
      {status && (
        <p className="hint" role="status" aria-live="polite">
          {status}
        </p>
      )}

      {customTemplates.length > 0 && (
        <section className="library-section" aria-label="My templates">
          <h4 className="library-section-title">My templates</h4>
          <div className="cards">
            {customTemplates.map((t) => (
              <div key={t.id} className="card">
                <button type="button" className="card-hit" onClick={() => handleApplyCustom(t)}>
                  <CustomTemplatePreview record={t} />
                  <span>{t.name}</span>
                </button>
                <div className="card-actions">
                  <button type="button" onClick={() => handleApplyCustom(t)}>
                    Apply
                  </button>
                  <button type="button" className="danger" onClick={() => handleDeleteCustom(t)}>
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="library-section" aria-label="Built-in templates">
        <h4 className="library-section-title">Built-in templates</h4>
        <div className="cards">
          {TEMPLATES.map((t) => {
            const settings = applyTemplate(t, screens, overlays)
            return (
              <button
                key={t.id}
                type="button"
                className="card"
                onClick={() => {
                  const prevBg = useEditor.getState().background
                  revokeIfReplacedBackground(prevBg, settings.background)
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
      </section>
    </div>
  )
}

function CustomTemplatePreview({ record }: { record: CustomTemplateRecord }) {
  const [blobUrl, setBlobUrl] = useState<string>()

  useEffect(() => {
    if (!record.backgroundImage) {
      setBlobUrl(undefined)
      return
    }
    const url = URL.createObjectURL(record.backgroundImage)
    setBlobUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [record.backgroundImage])

  const bg =
    record.settings.background.kind === 'image' && blobUrl
      ? { ...record.settings.background, url: blobUrl }
      : record.settings.background

  const firstScreen = record.settings.screens[0]
  const label = firstScreen ? getDevice(firstScreen.deviceId).label : 'Screenshot'
  const count = record.settings.screens.length

  return (
    <div className="card-preview" style={{ background: backgroundCss(bg) }}>
      <span className="tag">
        {label}
        {count > 1 && ` ×${count}`}
      </span>
    </div>
  )
}
