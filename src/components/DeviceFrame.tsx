import type { CSSProperties, ReactNode } from 'react'
import { GEOMETRY, type Device } from '../domain/devices'
import { stylePad, type FrameStyle } from '../domain/styles'

type Props = {
  device: Device
  /** Device width in stage pixels; all frame geometry is expressed in em of width / 100. */
  width: number
  height: number
  radius: number
  shadow: string
  /** Applies to screenshots and browser windows only; hardware has its own body. */
  frameStyle: FrameStyle
  browserUrl?: string
  browserTitle?: string
  mediaFit?: 'cover' | 'contain'
  children: ReactNode
}

/** Draws the hardware or browser chrome around `children` (the media or placeholder). */
export function DeviceFrame({
  device,
  width,
  height,
  radius,
  shadow,
  frameStyle,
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
    case 'phone':
    case 'tablet': {
      const bezel = device.kind === 'phone' ? g.phoneBezel : g.tabletBezel
      return (
        <div className={`hardware ${device.kind}`} style={{ ...box, ...drop, padding: `${bezel}em` }}>
          <div className="screen" data-fit={fitAttr}>
            {children}
            {device.kind === 'phone' && <div className="island" />}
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
