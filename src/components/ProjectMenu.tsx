import {
  Copy01Icon,
  Delete02Icon,
  Download04Icon,
  FolderOpenIcon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

type ProjectMenuProps = {
  projectName: string
  onOpen: () => void
  onRename: () => void
  onDuplicate: () => void
  onExport: () => void
  onDelete: () => void
}

const supportsInvoker =
  typeof HTMLButtonElement !== 'undefined' && 'commandForElement' in HTMLButtonElement.prototype
const supportsFocusGroup =
  typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype
const supportsPositionArea =
  typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('position-area: block-end')

function positionFallbackMenu(trigger: HTMLElement, popover: HTMLElement) {
  const triggerRect = trigger.getBoundingClientRect()
  const menuRect = popover.getBoundingClientRect()
  const margin = 8
  const gap = 6

  let top = triggerRect.bottom + gap
  if (top + menuRect.height > window.innerHeight - margin) {
    top = Math.max(margin, triggerRect.top - menuRect.height - gap)
  }

  let left = triggerRect.right - menuRect.width
  if (left < margin) {
    left = Math.min(window.innerWidth - menuRect.width - margin, triggerRect.left)
  }
  left = Math.max(margin, Math.min(left, window.innerWidth - menuRect.width - margin))

  popover.style.top = `${Math.round(top)}px`
  popover.style.left = `${Math.round(left)}px`
}

export function ProjectMenu({
  projectName,
  onOpen,
  onRename,
  onDuplicate,
  onExport,
  onDelete,
}: ProjectMenuProps) {
  const rawId = useId()
  const safeId = rawId.replace(/:/g, '')
  const triggerId = `project-menu-trigger-${safeId}`
  const menuId = `project-menu-${safeId}`

  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const groupRef = useRef<HTMLDivElement>(null)
  const pointerDownRef = useRef(false)
  const enterOnOpenRef = useRef(false)
  const [open, setOpen] = useState(false)

  const getItems = () => {
    const group = groupRef.current
    if (!group) return [] as HTMLButtonElement[]
    return Array.from(group.querySelectorAll<HTMLButtonElement>('button')).filter(
      (item) => !item.disabled && item.getAttribute('aria-disabled') !== 'true',
    )
  }

  const closeMenu = (restoreFocus: boolean) => {
    const popover = popoverRef.current
    if (popover?.matches(':popover-open')) {
      popover.hidePopover()
    }
    if (restoreFocus) {
      triggerRef.current?.focus({ preventScroll: true })
    }
  }

  // Fallback ARIA roles and arrow-key navigation when native focusgroup is unsupported.
  useEffect(() => {
    if (supportsFocusGroup) return
    const group = groupRef.current
    if (!group) return
    group.setAttribute('role', 'menu')
    group.querySelectorAll<HTMLButtonElement>('button:not([role])').forEach((item) => {
      item.setAttribute('role', 'menuitem')
    })
  }, [])

  // Close when focus moves outside the trigger and menu.
  useEffect(() => {
    if (!open) return
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (popoverRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      closeMenu(false)
    }
    document.addEventListener('focusin', onFocusIn)
    return () => document.removeEventListener('focusin', onFocusIn)
  }, [open])

  const onTriggerPointerDown = () => {
    pointerDownRef.current = true
    enterOnOpenRef.current = false
  }

  const onTriggerClick = () => {
    if (!pointerDownRef.current) {
      enterOnOpenRef.current = true
    }
    pointerDownRef.current = false
  }

  const onTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (open) {
        getItems()[0]?.focus({ preventScroll: true })
      } else {
        enterOnOpenRef.current = true
        pointerDownRef.current = false
        triggerRef.current?.click()
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      enterOnOpenRef.current = true
      pointerDownRef.current = false
    }
  }

  const onPopoverToggle = (e: React.ToggleEvent<HTMLDivElement>) => {
    const isOpen = (e.nativeEvent as ToggleEvent).newState === 'open'
    setOpen(isOpen)
    if (!isOpen) {
      enterOnOpenRef.current = false
      return
    }
    if (!supportsPositionArea && triggerRef.current && popoverRef.current) {
      positionFallbackMenu(triggerRef.current, popoverRef.current)
    }
    if (enterOnOpenRef.current) {
      enterOnOpenRef.current = false
      getItems()[0]?.focus({ preventScroll: true })
    }
  }

  const onGroupKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      closeMenu(true)
      return
    }
    if (e.key === 'Tab') {
      closeMenu(false)
      return
    }
    if (e.key === 'Home' || e.key === 'End') {
      const items = getItems()
      if (items.length === 0) return
      e.preventDefault()
      ;(e.key === 'Home' ? items[0] : items[items.length - 1]).focus({ preventScroll: true })
      return
    }
    if (!supportsFocusGroup && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const items = getItems()
      if (items.length === 0) return
      const current = items.indexOf(document.activeElement as HTMLButtonElement)
      const next =
        current < 0
          ? 0
          : (current + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
      e.preventDefault()
      items[next].focus({ preventScroll: true })
    }
  }

  const onItemPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (document.activeElement !== e.currentTarget) {
      e.currentTarget.focus({ preventScroll: true })
    }
  }

  const runAction = (action: () => void, restoreFocus = false) => {
    closeMenu(restoreFocus)
    action()
  }

  const invokerProps = supportsInvoker
    ? ({ commandfor: menuId, command: 'toggle-popover' } as Record<string, string>)
    : { popoverTarget: menuId }

  return (
    <div className="project-menu-wrap">
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        className="icon project-menu-trigger"
        aria-label={`Actions for ${projectName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onPointerDown={onTriggerPointerDown}
        onClick={onTriggerClick}
        onKeyDown={onTriggerKeyDown}
        {...invokerProps}
      >
        <HugeiconsIcon icon={MoreHorizontalIcon} size={16} aria-hidden="true" />
      </button>
      <div
        ref={popoverRef}
        id={menuId}
        className="project-menu"
        popover="auto"
        onToggle={onPopoverToggle}
      >
        <div
          ref={groupRef}
          className="project-menu-list"
          aria-labelledby={triggerId}
          onKeyDown={onGroupKeyDown}
          {...({ focusgroup: 'menu nomemory' } as Record<string, string>)}
        >
          <button
            type="button"
            className="project-menu-item"
            onPointerMove={onItemPointerMove}
            onClick={() => runAction(onOpen)}
          >
            <HugeiconsIcon icon={FolderOpenIcon} size={15} className="project-menu-icon" aria-hidden="true" />
            <span>Open</span>
          </button>
          <button
            type="button"
            className="project-menu-item"
            onPointerMove={onItemPointerMove}
            onClick={() => runAction(onRename)}
          >
            <HugeiconsIcon icon={PencilEdit02Icon} size={15} className="project-menu-icon" aria-hidden="true" />
            <span>Rename</span>
          </button>
          <button
            type="button"
            className="project-menu-item"
            onPointerMove={onItemPointerMove}
            onClick={() => runAction(onDuplicate, true)}
          >
            <HugeiconsIcon icon={Copy01Icon} size={15} className="project-menu-icon" aria-hidden="true" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            className="project-menu-item"
            onPointerMove={onItemPointerMove}
            onClick={() => runAction(onExport, true)}
          >
            <HugeiconsIcon icon={Download04Icon} size={15} className="project-menu-icon" aria-hidden="true" />
            <span>Export</span>
          </button>
          <hr className="project-menu-sep" aria-hidden="true" />
          <button
            type="button"
            className="project-menu-item danger"
            onPointerMove={onItemPointerMove}
            onClick={() => runAction(onDelete)}
          >
            <HugeiconsIcon icon={Delete02Icon} size={15} className="project-menu-icon" aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
      </div>
    </div>
  )
}
