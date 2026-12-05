import type { CSSProperties, ReactNode } from 'react'
import { GEOMETRY, type Device, type Orientation } from '../domain/devices'
import { stylePad, type FrameStyle } from '../domain/styles'

type Props = {
  device: Device
  /** Device width in stage pixels; all frame geometry is expressed in em of width / 100 (or height / 100 for landscape hardware). */
  width: number
  height: number
  radius: number
  shadow: string
  /** Applies to screenshots, browser windows, and desktop windows only; hardware has its own body. */
  frameStyle: FrameStyle
  orientation?: Orientation
  browserUrl?: string
  browserTitle?: string
  mediaFit?: 'cover' | 'contain'
  children: ReactNode
}

/** Draws the hardware, browser, or desktop window chrome around `children` (the media or placeholder). */
export function DeviceFrame({
  device,
  width,
  height,
  radius,
  shadow,
  frameStyle,
  orientation = 'portrait',
  browserUrl,
  browserTitle,
  mediaFit,
  children,
}: Props) {
  const fitAttr = mediaFit === 'contain' ? 'contain' : undefined
  const box: CSSProperties = { width, height, fontSize: width / 100 }
  const drop: CSSProperties = shadow === 'none' ? {} : { filter: `drop-shadow(${shadow})` }
  const g = GEOMETRY
  const pad = stylePad(frameStyle)
  const styled = (inner: ReactNode) => (
    <div
      className={`frame-style ${frameStyle}`}
      style={{ ...box, padding: `${pad}em`, borderRadius: radius + (pad * width) / 100, boxShadow: shadow }}
    >
      {inner}
    </div>
  )

  switch (device.kind) {
    case 'browser': {
      const dark = device.theme === 'dark'
      const url = browserUrl?.trim() ?? ''
      const title = browserTitle?.trim() ?? ''
      const secure = /^https:\/\//i.test(url)
      return styled(
        <div className={`browser ${device.browser} ${dark ? 'dark' : 'light'}`} style={{ borderRadius: radius }}>
          {device.browser === 'chrome' ? (
            <div className="toolbar-chrome" style={{ height: `${g.toolbar.chrome}em` }}>
              <div className="tabs">
                <Lights />
                <div className="tab">{title && <span className="chrome-text">{title}</span>}</div>
              </div>
              <div className="bar">
                <div className="omnibox">
                  {secure && <LockIcon />}
                  {url && <span className="chrome-text">{url}</span>}
                </div>
              </div>
            </div>
          ) : (
            <div className="toolbar-safari" style={{ height: `${g.toolbar.safari}em` }}>
              <Lights />
              <div className="address">
                {secure && <LockIcon />}
                {url && <span className="chrome-text">{url}</span>}
              </div>
            </div>
          )}
          <div className="screen" data-fit={fitAttr}>
            {children}
          </div>
        </div>,
      )
    }
    case 'window': {
      const dark = device.theme === 'dark'
      const platform = device.platform ?? 'macos'
      const title = browserTitle?.trim() ?? ''
      return styled(
        <div className={`window ${platform} ${dark ? 'dark' : 'light'}`} style={{ borderRadius: radius }}>
          <div className={`titlebar-${platform}`} style={{ height: `${g.toolbar.window}em` }}>
            {platform === 'macos' ? (
              <>
                <Lights />
                <div className="window-title">{title && <span className="chrome-text">{title}</span>}</div>
                <div className="window-spacer" aria-hidden="true" />
              </>
            ) : (
              <>
                <div className="window-title">{title && <span className="chrome-text">{title}</span>}</div>
                <WindowsControls />
              </>
            )}
          </div>
          <div className="screen" data-fit={fitAttr}>
            {children}
          </div>
        </div>,
      )
    }
    case 'phone':
    case 'tablet': {
      const bezel = device.kind === 'phone' ? g.phoneBezel : g.tabletBezel
      const landscape = orientation === 'landscape'
      const hwBox: CSSProperties = { width, height, fontSize: (landscape ? height : width) / 100 }
      const variantClass = device.variant ? ` ${device.variant}` : ''
      const sharpClass = device.id === 'galaxy-s25-ultra' ? ' sharp' : ''
      return (
        <div
          className={`hardware ${device.kind}${variantClass}${sharpClass}`}
          data-orientation={orientation}
          style={{ ...hwBox, ...drop, padding: `${bezel}em` }}
        >
          <div className="screen" data-fit={fitAttr}>
            {children}
            {device.kind === 'phone' &&
              (device.variant === 'android' ? <div className="punch-hole" /> : <div className="island" />)}
          </div>
        </div>
      )
    }
    case 'laptop':
      return (
        <div className="laptop" style={{ ...box, ...drop }}>
          <div className="lid" style={{ width: `${g.laptopLidWidth}em`, padding: `${g.laptopBezel}em` }}>
            <div className="screen" data-fit={fitAttr}>
              {children}
              <div className="notch" />
            </div>
          </div>
          <div className="base" style={{ height: `${g.laptopBase}em` }} />
        </div>
      )
    default:
      return styled(
        <div className="screenshot" data-fit={fitAttr} style={{ borderRadius: radius }}>
          {children}
        </div>,
      )
  }
}

function Lights() {
  return (
    <div className="lights">
      <span />
      <span />
      <span />
    </div>
  )
}

function WindowsControls() {
  return (
    <div className="win-controls" aria-hidden="true">
      <span className="win-btn">
        <svg viewBox="0 0 12 12">
          <path d="M2 6h8" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      </span>
      <span className="win-btn">
        <svg viewBox="0 0 12 12">
          <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.1" />
        </svg>
      </span>
      <span className="win-btn win-close">
        <svg viewBox="0 0 12 12">
          <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      </span>
    </div>
  )
}

function LockIcon() {
  return (
    <svg className="chrome-lock" viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M3.5 5.2V3.8a2.5 2.5 0 0 1 5 0v1.4M2.7 5.2h6.6c.44 0 .8.36.8.8v3.7c0 .44-.36.8-.8.8H2.7a.8.8 0 0 1-.8-.8V6c0-.44.36-.8.8-.8Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
