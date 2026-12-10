import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { FONT_CATEGORIES, FONTS, fontMeta, type FontCategory, type FontId, type FontMeta } from '../domain/overlays'
import { ensureAllFontStylesLoaded, ensureFontLoaded } from '../services/fontLoader'

type CategoryFilter = 'all' | FontCategory

const CATEGORY_PILLS: readonly { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'sans', label: 'Sans' },
  { id: 'serif', label: 'Serif' },
  { id: 'display', label: 'Display' },
  { id: 'mono', label: 'Mono' },
  { id: 'handwriting', label: 'Hand' },
]

const CATEGORY_LABEL: Record<FontCategory, string> = Object.fromEntries(
  FONT_CATEGORIES.map((c) => [c.id, c.label]),
) as Record<FontCategory, string>

type Props = {
  id?: string
  ariaLabel?: string
  value: FontId
  onChange: (font: FontId) => void
}

/**
 * Searchable, categorized font selector using the native Popover API and CSS Anchor Positioning.
 * Loads all bundled `@font-face` CSS rules lazily the first time the picker opens so previews
 * render in their real typeface without paying initial startup cost.
 */
export function FontPicker({ id, ariaLabel, value, onChange }: Props) {
  const popoverId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('all')

  const selected = fontMeta(value)

  // Always ensure the currently active font is loaded so the trigger button displays its real face.
  useEffect(() => {
    void ensureFontLoaded(value)
  }, [value])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return FONTS.filter((f) => {
      if (category !== 'all' && f.category !== category) return false
      if (!q) return true
      return f.label.toLowerCase().includes(q) || CATEGORY_LABEL[f.category].toLowerCase().includes(q)
    })
  }, [query, category])

  const grouped = useMemo(() => {
    if (category !== 'all' || query.trim()) return null
    return FONT_CATEGORIES.map((cat) => ({
      ...cat,
      fonts: FONTS.filter((f) => f.category === cat.id),
    }))
  }, [category, query])

  const close = () => {
    popoverRef.current?.hidePopover()
  }

  const pick = (font: FontMeta) => {
    void ensureFontLoaded(font.id)
    onChange(font.id)
    close()
    triggerRef.current?.focus()
  }

  const handleToggle = (e: React.ToggleEvent<HTMLDivElement>) => {
    const isOpen = e.newState === 'open'
    setOpen(isOpen)
    if (isOpen) {
      void ensureAllFontStylesLoaded()
      requestAnimationFrame(() => {
        searchRef.current?.focus()
        const active = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
        active?.scrollIntoView({ block: 'nearest' })
      })
    } else {
      setQuery('')
      setCategory('all')
    }
  }

  const focusOptionAt = (index: number) => {
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]')
    if (!buttons || !buttons.length) return
    const next = buttons[Math.max(0, Math.min(buttons.length - 1, index))]
    next?.focus()
  }

  const handlePanelKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      // Stop Escape from bubbling to parent modal listeners (e.g. Library modal).
      e.preventDefault()
      e.stopPropagation()
      close()
      triggerRef.current?.focus()
    }
  }

  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      focusOptionAt(0)
    } else if (e.key === 'Enter' && filtered.length > 0) {
      e.preventDefault()
      pick(filtered[0])
    }
  }

  const handleListKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])
    if (!buttons.length) return
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      focusOptionAt(current < 0 ? 0 : current + 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (current <= 0) searchRef.current?.focus()
      else focusOptionAt(current - 1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      focusOptionAt(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      focusOptionAt(buttons.length - 1)
    }
  }

  const renderOption = (f: FontMeta, showCategory: boolean) => {
    const isSelected = f.id === value
    return (
      <button
        key={f.id}
        type="button"
        role="option"
        aria-selected={isSelected}
        className={`font-picker-option${isSelected ? ' selected' : ''}`}
        onClick={() => pick(f)}
      >
        <span className="font-picker-sample" style={{ fontFamily: f.family }}>
          {f.label}
        </span>
        {showCategory && <span className="font-picker-tag">{CATEGORY_LABEL[f.category]}</span>}
      </button>
    )
  }

  return (
    <div className="font-picker">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="font-picker-trigger"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={popoverId}
        popoverTarget={popoverId}
      >
        <span className="font-picker-value" style={{ fontFamily: selected.family }}>
          {selected.label}
        </span>
        <span className="font-picker-chevron" aria-hidden="true" />
      </button>

      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        className="font-picker-panel"
        onToggle={handleToggle}
        onKeyDown={handlePanelKeyDown}
      >
        <div className="font-picker-head">
          <input
            ref={searchRef}
            type="search"
            className="font-picker-search"
            aria-label="Search fonts"
            placeholder={`Search ${FONTS.length} fonts…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
          />
          <div className="font-picker-cats" role="group" aria-label="Font categories">
            {CATEGORY_PILLS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={category === c.id}
                onClick={() => setCategory(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div
          ref={listRef}
          className="font-picker-list"
          role="listbox"
          aria-label="Fonts"
          onKeyDown={handleListKeyDown}
        >
          {grouped ? (
            grouped.map((group) => (
              <div key={group.id} className="font-picker-group">
                <div className="font-picker-group-label" aria-hidden="true">
                  {group.label}
                </div>
                {group.fonts.map((f) => renderOption(f, false))}
              </div>
            ))
          ) : filtered.length > 0 ? (
            filtered.map((f) => renderOption(f, category === 'all'))
          ) : (
            <p className="font-picker-empty">No fonts match “{query.trim()}”</p>
          )}
        </div>
      </div>
    </div>
  )
}
