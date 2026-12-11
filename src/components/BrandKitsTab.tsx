import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { applyBrandKit, extractBrandKitDraft, type BrandKitRecord } from '../domain/brandKit'
import { FONTS, fontFamily, type FontId, type LogoOverlay } from '../domain/overlays'
import { pickSettings, type MediaSize, type Settings } from '../domain/project'
import type { WatermarkPosition } from '../domain/scene'
import { ensureFontsLoaded } from '../services/fontLoader'
import { deleteBrandKit, listBrandKits, saveBrandKit } from '../services/libraryDb'
import { useEditor } from '../state/editorStore'
import { FontPicker } from './FontPicker'

type Props = {
  onClose: () => void
}

const IMAGE_TYPES = 'image/png,image/jpeg,image/svg+xml,image/webp'

const blobOf = (url: string) => fetch(url).then((r) => r.blob())

const revokeIfReplacedBackground = (previous: Settings['background'], next: Settings['background']) => {
  if (previous.kind === 'image' && previous.url.startsWith('blob:') && (next.kind !== 'image' || next.url !== previous.url)) {
    URL.revokeObjectURL(previous.url)
  }
}

function readImageSize(file: File): Promise<MediaSize> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read logo image'))
    }
    img.src = url
  })
}

export function BrandKitsTab({ onClose }: Props) {
  const { overlays, set } = useEditor()
  const currentLogo = overlays.find((o): o is LogoOverlay => o.kind === 'logo' && Boolean(o.src))

  const [initialDraft] = useState(() => extractBrandKitDraft(pickSettings(useEditor.getState())))
  const [name, setName] = useState('')
  const [primary, setPrimary] = useState(initialDraft.colors.primary)
  const [secondary, setSecondary] = useState(initialDraft.colors.secondary)
  const [font, setFont] = useState<FontId>(initialDraft.font)
  const [watermarkText, setWatermarkText] = useState(initialDraft.watermark.text)
  const [watermarkPosition, setWatermarkPosition] = useState<WatermarkPosition>(initialDraft.watermark.position)
  const [watermarkOpacity] = useState(initialDraft.watermark.opacity)
  const [includeCurrentLogo, setIncludeCurrentLogo] = useState(Boolean(currentLogo))
  const [uploadedLogo, setUploadedLogo] = useState<{ file: File; size: MediaSize } | null>(null)
  const [kits, setKits] = useState<BrandKitRecord[]>([])
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')

  const logoInputRef = useRef<HTMLInputElement>(null)
  const nameId = useId()
  const primaryId = useId()
  const secondaryId = useId()
  const fontId = useId()
  const watermarkId = useId()
  const positionId = useId()
  const includeLogoId = useId()

  const refresh = () =>
    listBrandKits()
      .then(setKits)
      .catch((err) => setStatus(`Could not read brand kits: ${(err as Error).message}`))

  useEffect(() => {
    refresh()
  }, [])

  useEffect(() => {
    if (kits.length) void ensureFontsLoaded(kits.map((k) => k.font))
  }, [kits])

  const handleUploadLogo = async (file: File) => {
    if (!file.type.startsWith('image/')) return
    try {
      const size = await readImageSize(file)
      setUploadedLogo({ file, size })
      setIncludeCurrentLogo(false)
    } catch (err) {
      setStatus((err as Error).message)
    }
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    const finalName = name.trim() || 'Brand kit'
    setSaving(true)
    setStatus('Saving…')
    try {
      let logo: BrandKitRecord['logo']
      if (uploadedLogo) {
        logo = { blob: uploadedLogo.file, size: uploadedLogo.size }
      } else if (includeCurrentLogo && currentLogo) {
        logo = { blob: await blobOf(currentLogo.src), size: currentLogo.size }
      }

      const record: BrandKitRecord = {
        id: crypto.randomUUID(),
        name: finalName,
        updatedAt: Date.now(),
        colors: { primary, secondary },
        font,
        watermark: {
          text: watermarkText.trim(),
          position: watermarkPosition,
          opacity: watermarkOpacity,
        },
        logo,
      }
      await saveBrandKit(record)
      setName('')
      setUploadedLogo(null)
      setStatus(`Saved “${finalName}”`)
      refresh()
    } catch (err) {
      setStatus(`Save failed: ${(err as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleApply = (kit: BrandKitRecord) => {
    const st = useEditor.getState()
    const logoUrl = kit.logo ? URL.createObjectURL(kit.logo.blob) : undefined
    const next = applyBrandKit(pickSettings(st), kit, logoUrl)
    revokeIfReplacedBackground(st.background, next.background)
    set(next)
    onClose()
  }

  const handleDelete = async (kit: BrandKitRecord) => {
    if (!window.confirm(`Delete brand kit “${kit.name}”? This cannot be undone.`)) return
    try {
      await deleteBrandKit(kit.id)
      setStatus(`Deleted “${kit.name}”`)
      refresh()
    } catch (err) {
      setStatus(`Delete failed: ${(err as Error).message}`)
    }
  }

  return (
    <div className="brand-kits-tab">
      <form className="kit-form" onSubmit={handleSave} aria-label="Create brand kit">
        <div className="kit-form-grid">
          <div className="kit-field">
            <label htmlFor={nameId}>Kit name</label>
            <input
              id={nameId}
              name="kitName"
              type="text"
              placeholder="e.g. Acme Corp"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="kit-field">
            <label htmlFor={fontId}>Font</label>
            <FontPicker id={fontId} value={font} onChange={setFont} />
          </div>

          <fieldset className="kit-field kit-colors-group">
            <legend>Colors</legend>
            <div className="kit-colors">
              <label htmlFor={primaryId} className="color">
                <span>Primary</span>
                <input
                  id={primaryId}
                  name="primaryColor"
                  type="color"
                  value={primary}
                  onChange={(e) => setPrimary(e.target.value)}
                />
              </label>
              <label htmlFor={secondaryId} className="color">
                <span>Secondary</span>
                <input
                  id={secondaryId}
                  name="secondaryColor"
                  type="color"
                  value={secondary}
                  onChange={(e) => setSecondary(e.target.value)}
                />
              </label>
            </div>
          </fieldset>

          <div className="kit-field">
            <label htmlFor={watermarkId}>Watermark text</label>
            <input
              id={watermarkId}
              name="watermarkText"
              type="text"
              placeholder="e.g. acme.io"
              value={watermarkText}
              onChange={(e) => setWatermarkText(e.target.value)}
            />
          </div>

          <div className="kit-field">
            <label htmlFor={positionId}>Watermark position</label>
            <select
              id={positionId}
              name="watermarkPosition"
              value={watermarkPosition}
              onChange={(e) => setWatermarkPosition(e.target.value as WatermarkPosition)}
            >
              <option value="bottom-right">Bottom right</option>
              <option value="bottom-left">Bottom left</option>
              <option value="top-right">Top right</option>
              <option value="top-left">Top left</option>
            </select>
          </div>
        </div>

        <div className="kit-form-footer">
          <div className="kit-logo-controls">
            {currentLogo && !uploadedLogo && (
              <label htmlFor={includeLogoId} className="check">
                <input
                  id={includeLogoId}
                  name="includeCurrentLogo"
                  type="checkbox"
                  checked={includeCurrentLogo}
                  onChange={(e) => setIncludeCurrentLogo(e.target.checked)}
                />
                <span>Include canvas logo</span>
              </label>
            )}
            <button type="button" onClick={() => logoInputRef.current?.click()}>
              {uploadedLogo ? 'Change logo' : 'Upload logo'}
            </button>
            <input
              ref={logoInputRef}
              type="file"
              aria-label="Upload brand kit logo"
              accept={IMAGE_TYPES}
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) handleUploadLogo(file)
              }}
            />
            {uploadedLogo && (
              <span className="kit-logo-file">
                <span className="hint">{uploadedLogo.file.name}</span>
                <button type="button" className="link" onClick={() => setUploadedLogo(null)}>
                  Clear
                </button>
              </span>
            )}
          </div>

          <button type="submit" className="primary" disabled={saving}>
            Save brand kit
          </button>
        </div>
      </form>

      {status && (
        <p className="hint" role="status" aria-live="polite">
          {status}
        </p>
      )}

      <div className="cards">
        {kits.length === 0 && (
          <p className="hint">No brand kits yet. Save your colors, font, watermark, and logo above to reuse across designs.</p>
        )}
        {kits.map((kit) => {
          const fontMeta = FONTS.find((f) => f.id === kit.font) ?? FONTS[0]
          return (
            <div key={kit.id} className="card">
              <KitPreview kit={kit} />
              <span>{kit.name}</span>
              <small style={{ fontFamily: fontFamily(kit.font) }}>{fontMeta.label}</small>
              {(kit.watermark.text || kit.logo) && (
                <div className="kit-badges">
                  {kit.watermark.text && <span className="kit-badge">Watermark</span>}
                  {kit.logo && <span className="kit-badge">Logo</span>}
                </div>
              )}
              <div className="card-actions">
                <button type="button" onClick={() => handleApply(kit)}>
                  Apply
                </button>
                <button type="button" className="danger" onClick={() => handleDelete(kit)}>
                  Delete
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function KitPreview({ kit }: { kit: BrandKitRecord }) {
  const [logoUrl, setLogoUrl] = useState<string>()

  useEffect(() => {
    if (!kit.logo) {
      setLogoUrl(undefined)
      return
    }
    const url = URL.createObjectURL(kit.logo.blob)
    setLogoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [kit.logo])

  return (
    <div
      className="card-preview kit-preview"
      style={{ background: `linear-gradient(135deg, ${kit.colors.primary}, ${kit.colors.secondary})` }}
    >
      {logoUrl && <img className="kit-preview-logo" src={logoUrl} alt="" />}
      <div className="kit-swatches" aria-hidden="true">
        <span style={{ background: kit.colors.primary }} />
        <span style={{ background: kit.colors.secondary }} />
      </div>
    </div>
  )
}
