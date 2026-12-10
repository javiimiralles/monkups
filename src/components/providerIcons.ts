import { ChatGptIcon, ClaudeIcon, GoogleGeminiIcon } from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import type { ChatProvider } from '../services/chatProviders'

// Hugeicons' free set has no OpenCode mark; draws its geometric framed-square emblem in the same 24px 1.5px grid.
const OpenCodeIcon: IconSvgElement = [
  ['rect', { x: 3.5, y: 3.5, width: 17, height: 17, rx: 3.5, stroke: 'currentColor', strokeWidth: 1.5, fill: 'none', key: '0' }],
  ['rect', { x: 8.5, y: 8.5, width: 7, height: 7, rx: 1, stroke: 'currentColor', strokeWidth: 1.5, fill: 'none', key: '1' }],
]

// Hugeicons' free set has no OpenRouter mark; draws its branching route arrows in the same 24px 1.5px grid.
const OpenRouterIcon: IconSvgElement = [
  [
    'path',
    {
      d: 'M4 12h4.5c1.5 0 2.5-.6 3.5-2l1.8-2.5C14.5 6.5 15.4 6 16.5 6H20',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      fill: 'none',
      key: '0',
    },
  ],
  [
    'path',
    {
      d: 'M8.5 12c1.5 0 2.5.6 3.5 2l1.8 2.5c.7 1 1.6 1.5 2.7 1.5H20',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      fill: 'none',
      key: '1',
    },
  ],
  [
    'path',
    {
      d: 'M17.5 3.5 20 6l-2.5 2.5M17.5 15.5 20 18l-2.5 2.5',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      fill: 'none',
      key: '2',
    },
  ],
]

export const PROVIDER_ICONS: Record<ChatProvider, IconSvgElement> = {
  anthropic: ClaudeIcon,
  openai: ChatGptIcon,
  gemini: GoogleGeminiIcon,
  opencode: OpenCodeIcon,
  openrouter: OpenRouterIcon,
}
