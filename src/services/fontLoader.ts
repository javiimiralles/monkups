import { FONTS, fontMeta, type FontId } from '../domain/overlays'

type FontImport = () => Promise<unknown>

/**
 * Dynamic CSS loaders for every locally bundled text overlay font.
 * Vite code-splits each package into local assets served from `'self'`, keeping
 * initial startup light while preserving strict offline/CSP guarantees.
 *
 * `hanken-grotesk` is eagerly imported in `src/main.tsx` because it is also the app UI font.
 */
const FONT_LOADERS: Record<FontId, FontImport> = {
  // Sans-serif
  'hanken-grotesk': () => Promise.resolve(),
  inter: () =>
    Promise.all([import('@fontsource-variable/inter/wght.css'), import('@fontsource-variable/inter/wght-italic.css')]),
  'dm-sans': () =>
    Promise.all([import('@fontsource-variable/dm-sans/wght.css'), import('@fontsource-variable/dm-sans/wght-italic.css')]),
  'space-grotesk': () => import('@fontsource-variable/space-grotesk/wght.css'),
  'plus-jakarta-sans': () =>
    Promise.all([
      import('@fontsource-variable/plus-jakarta-sans/wght.css'),
      import('@fontsource-variable/plus-jakarta-sans/wght-italic.css'),
    ]),
  outfit: () => import('@fontsource-variable/outfit/wght.css'),
  manrope: () => import('@fontsource-variable/manrope/wght.css'),
  'bricolage-grotesque': () => import('@fontsource-variable/bricolage-grotesque/wght.css'),
  sora: () => import('@fontsource-variable/sora/wght.css'),
  montserrat: () =>
    Promise.all([
      import('@fontsource-variable/montserrat/wght.css'),
      import('@fontsource-variable/montserrat/wght-italic.css'),
    ]),
  poppins: () =>
    Promise.all([
      import('@fontsource/poppins/300.css'),
      import('@fontsource/poppins/400.css'),
      import('@fontsource/poppins/400-italic.css'),
      import('@fontsource/poppins/500.css'),
      import('@fontsource/poppins/600.css'),
      import('@fontsource/poppins/600-italic.css'),
      import('@fontsource/poppins/700.css'),
      import('@fontsource/poppins/700-italic.css'),
      import('@fontsource/poppins/800.css'),
      import('@fontsource/poppins/900.css'),
    ]),
  figtree: () =>
    Promise.all([import('@fontsource-variable/figtree/wght.css'), import('@fontsource-variable/figtree/wght-italic.css')]),
  geist: () =>
    Promise.all([import('@fontsource-variable/geist/wght.css'), import('@fontsource-variable/geist/wght-italic.css')]),
  urbanist: () =>
    Promise.all([
      import('@fontsource-variable/urbanist/wght.css'),
      import('@fontsource-variable/urbanist/wght-italic.css'),
    ]),
  'work-sans': () =>
    Promise.all([
      import('@fontsource-variable/work-sans/wght.css'),
      import('@fontsource-variable/work-sans/wght-italic.css'),
    ]),
  rubik: () =>
    Promise.all([import('@fontsource-variable/rubik/wght.css'), import('@fontsource-variable/rubik/wght-italic.css')]),

  // Serif
  fraunces: () =>
    Promise.all([import('@fontsource-variable/fraunces/wght.css'), import('@fontsource-variable/fraunces/wght-italic.css')]),
  'instrument-serif': () =>
    Promise.all([import('@fontsource/instrument-serif/400.css'), import('@fontsource/instrument-serif/400-italic.css')]),
  'playfair-display': () =>
    Promise.all([
      import('@fontsource-variable/playfair-display/wght.css'),
      import('@fontsource-variable/playfair-display/wght-italic.css'),
    ]),
  lora: () =>
    Promise.all([import('@fontsource-variable/lora/wght.css'), import('@fontsource-variable/lora/wght-italic.css')]),
  newsreader: () =>
    Promise.all([
      import('@fontsource-variable/newsreader/wght.css'),
      import('@fontsource-variable/newsreader/wght-italic.css'),
    ]),
  'cormorant-garamond': () =>
    Promise.all([
      import('@fontsource-variable/cormorant-garamond/wght.css'),
      import('@fontsource-variable/cormorant-garamond/wght-italic.css'),
    ]),
  merriweather: () =>
    Promise.all([
      import('@fontsource-variable/merriweather/wght.css'),
      import('@fontsource-variable/merriweather/wght-italic.css'),
    ]),
  'dm-serif-display': () =>
    Promise.all([import('@fontsource/dm-serif-display/400.css'), import('@fontsource/dm-serif-display/400-italic.css')]),

  // Display
  syne: () => import('@fontsource-variable/syne/wght.css'),
  'bebas-neue': () => import('@fontsource/bebas-neue/400.css'),
  oswald: () => import('@fontsource-variable/oswald/wght.css'),
  anton: () => import('@fontsource/anton/400.css'),
  'archivo-black': () => import('@fontsource/archivo-black/400.css'),
  unbounded: () => import('@fontsource-variable/unbounded/wght.css'),
  righteous: () => import('@fontsource/righteous/400.css'),
  silkscreen: () =>
    Promise.all([import('@fontsource/silkscreen/400.css'), import('@fontsource/silkscreen/700.css')]),

  // Monospace
  'jetbrains-mono': () =>
    Promise.all([
      import('@fontsource-variable/jetbrains-mono/wght.css'),
      import('@fontsource-variable/jetbrains-mono/wght-italic.css'),
    ]),
  'fira-code': () => import('@fontsource-variable/fira-code/wght.css'),
  'geist-mono': () =>
    Promise.all([
      import('@fontsource-variable/geist-mono/wght.css'),
      import('@fontsource-variable/geist-mono/wght-italic.css'),
    ]),
  'space-mono': () =>
    Promise.all([
      import('@fontsource/space-mono/400.css'),
      import('@fontsource/space-mono/400-italic.css'),
      import('@fontsource/space-mono/700.css'),
      import('@fontsource/space-mono/700-italic.css'),
    ]),
  'ibm-plex-mono': () =>
    Promise.all([
      import('@fontsource/ibm-plex-mono/300.css'),
      import('@fontsource/ibm-plex-mono/400.css'),
      import('@fontsource/ibm-plex-mono/400-italic.css'),
      import('@fontsource/ibm-plex-mono/500.css'),
      import('@fontsource/ibm-plex-mono/600.css'),
      import('@fontsource/ibm-plex-mono/700.css'),
      import('@fontsource/ibm-plex-mono/700-italic.css'),
    ]),

  // Handwriting
  caveat: () => import('@fontsource-variable/caveat/wght.css'),
  'dancing-script': () => import('@fontsource-variable/dancing-script/wght.css'),
  pacifico: () => import('@fontsource/pacifico/400.css'),
  'permanent-marker': () => import('@fontsource/permanent-marker/400.css'),
  'shantell-sans': () =>
    Promise.all([
      import('@fontsource-variable/shantell-sans/wght.css'),
      import('@fontsource-variable/shantell-sans/wght-italic.css'),
    ]),
}

const cssInFlight = new Map<FontId, Promise<void>>()
const cssSettled = new Set<FontId>(['hanken-grotesk'])
const faceReady = new Set<FontId>()

async function waitForFace(family: string): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return
  try {
    await document.fonts.load(`400 16px ${family}`)
  } catch {
    // FontFaceSet.load can reject in non-browser or restricted test environments; CSS is still injected.
  }
}

/** Injects the local `@font-face` CSS bundle for `id` once without forcing glyph downloads. */
export function ensureFontStylesLoaded(id: FontId): Promise<void> {
  if (cssSettled.has(id)) return Promise.resolve()
  const existing = cssInFlight.get(id)
  if (existing) return existing

  const loader = FONT_LOADERS[id]
  if (!loader) return Promise.resolve()

  const task = Promise.resolve()
    .then(() => loader())
    .then(() => {
      cssSettled.add(id)
    })
    .catch((err) => {
      cssInFlight.delete(id)
      throw err
    })

  cssInFlight.set(id, task)
  return task
}

/** Loads the local CSS bundle for `id` and waits for its primary font face to be usable. */
export async function ensureFontLoaded(id: FontId): Promise<void> {
  await ensureFontStylesLoaded(id)
  if (faceReady.has(id)) return
  await waitForFace(fontMeta(id).family)
  faceReady.add(id)
}

/** Loads all listed font ids in parallel; ignores duplicate ids. */
export async function ensureFontsLoaded(ids: Iterable<FontId>): Promise<void> {
  const unique = new Set(ids)
  if (!unique.size) return
  await Promise.all([...unique].map((id) => ensureFontLoaded(id)))
}

/** Injects `@font-face` CSS bundles for all fonts so picker previews render in their real typeface. */
export async function ensureAllFontStylesLoaded(): Promise<void> {
  await Promise.all(FONTS.map((f) => ensureFontStylesLoaded(f.id).catch(() => undefined)))
}

export const isFontLoaded = (id: FontId): boolean => cssSettled.has(id)

/** Exposed for verification tests so every entry in `FONTS` is guaranteed to have a loader. */
export const REGISTERED_FONT_LOADERS: readonly FontId[] = Object.keys(FONT_LOADERS) as FontId[]
