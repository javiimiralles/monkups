import {
  AppStoreIcon,
  InstagramIcon,
  Linkedin01Icon,
  NewTwitterIcon,
  PinterestIcon,
  RocketIcon,
  Share08Icon,
  YoutubeIcon,
} from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import type { BatchPackId, RatioId } from '../domain/scene'

// Hugeicons' free set has no Product Hunt mark; this draws its "P" in a circle in the same 24px stroke grid.
const ProductHuntIcon: IconSvgElement = [
  ['circle', { cx: 12, cy: 12, r: 9, stroke: 'currentColor', strokeWidth: 1.5, key: '0' }],
  [
    'path',
    {
      d: 'M10 16.5V7.5h3a2.5 2.5 0 0 1 0 5h-3',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      fill: 'none',
      key: '1',
    },
  ],
]

/** The platform each preset is sized for; presets without one show only their ratio shape. */
export const RATIO_ICONS: Partial<Record<RatioId, IconSvgElement>> = {
  '1:1': InstagramIcon,
  '4:5': InstagramIcon,
  '9:16': InstagramIcon,
  '2:3': PinterestIcon,
  '16:9': YoutubeIcon,
  og: Share08Icon,
  'x-post': NewTwitterIcon,
  linkedin: Linkedin01Icon,
  'product-hunt': ProductHuntIcon,
  'app-store-iphone': AppStoreIcon,
  'app-store-ipad': AppStoreIcon,
}

export const PACK_ICONS: Record<BatchPackId, IconSvgElement> = {
  'launch-pack': RocketIcon,
  'social-pack': InstagramIcon,
  'app-store-pack': AppStoreIcon,
}
