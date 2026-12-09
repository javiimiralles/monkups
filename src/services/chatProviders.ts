/**
 * Provider metadata and browser-storage helpers for the in-app design chat.
 * Kept separate from designChat.ts so the chat SDK and zod stay out of the main bundle.
 */

export type ChatProvider = 'anthropic' | 'openai' | 'gemini' | 'opencode' | 'openrouter'

export type ChatProviderInfo = {
  id: ChatProvider
  label: string
  defaultModel: string
  keyPlaceholder: string
  host: string
}

export const CHAT_PROVIDERS: readonly ChatProviderInfo[] = [
  {
    id: 'anthropic',
    label: 'Anthropic',
    defaultModel: 'claude-opus-5-5',
    keyPlaceholder: 'sk-ant-…',
    host: 'api.anthropic.com',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    defaultModel: 'gpt-5',
    keyPlaceholder: 'sk-…',
    host: 'api.openai.com',
  },
  {
    id: 'gemini',
    label: 'Gemini',
    defaultModel: 'gemini-2.5-flash',
    keyPlaceholder: 'AIza…',
    host: 'generativelanguage.googleapis.com',
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    defaultModel: 'gpt-5',
    keyPlaceholder: 'sk-…',
    host: 'opencode.ai',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultModel: 'anthropic/claude-opus-5.5',
    keyPlaceholder: 'sk-or-…',
    host: 'openrouter.ai',
  },
] as const

export const PROVIDER_BY_ID: Record<ChatProvider, ChatProviderInfo> = Object.fromEntries(
  CHAT_PROVIDERS.map((p) => [p.id, p]),
) as Record<ChatProvider, ChatProviderInfo>

const LEGACY_KEY_STORAGE = 'monkups:anthropic-key'
const LEGACY_OR_MODEL_STORAGE = 'monkups:openrouter-model'
const PROVIDER_STORAGE = 'monkups:chat-provider'
const OPEN_STORAGE = 'monkups:chat-open'

const keyStorageFor = (provider: ChatProvider) => `monkups:chat-key:${provider}`
const modelStorageFor = (provider: ChatProvider) => `monkups:chat-model:${provider}`

const isProvider = (value: string | null): value is ChatProvider =>
  value !== null && Object.prototype.hasOwnProperty.call(PROVIDER_BY_ID, value)

/** Migrates keys saved by the initial Anthropic/OpenRouter popover into per-provider slots. */
function migrateLegacyKey(provider: ChatProvider): string {
  try {
    const legacy = sessionStorage.getItem(LEGACY_KEY_STORAGE) ?? localStorage.getItem(LEGACY_KEY_STORAGE)
    if (!legacy) return ''
    const inferred: ChatProvider = legacy.startsWith('sk-or-') ? 'openrouter' : 'anthropic'
    return inferred === provider ? legacy : ''
  } catch {
    return ''
  }
}

export function readChatOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_STORAGE) === '1'
  } catch {
    return false
  }
}

export function storeChatOpen(open: boolean): void {
  try {
    localStorage.setItem(OPEN_STORAGE, open ? '1' : '0')
  } catch {
    /* ignore storage failures */
  }
}

export function readActiveProvider(): ChatProvider {
  try {
    const saved = localStorage.getItem(PROVIDER_STORAGE)
    if (isProvider(saved)) return saved
    const legacy = sessionStorage.getItem(LEGACY_KEY_STORAGE) ?? localStorage.getItem(LEGACY_KEY_STORAGE)
    if (legacy?.startsWith('sk-or-')) return 'openrouter'
  } catch {
    /* default below */
  }
  return 'anthropic'
}

export function storeActiveProvider(provider: ChatProvider): void {
  try {
    localStorage.setItem(PROVIDER_STORAGE, provider)
  } catch {
    /* kept in memory only */
  }
}

export function readProviderKey(provider: ChatProvider): string {
  try {
    const k = keyStorageFor(provider)
    return sessionStorage.getItem(k) ?? localStorage.getItem(k) ?? migrateLegacyKey(provider)
  } catch {
    return ''
  }
}

export function isProviderKeyRemembered(provider: ChatProvider): boolean {
  try {
    const k = keyStorageFor(provider)
    if (localStorage.getItem(k)) return true
    if (provider === 'anthropic' || provider === 'openrouter') {
      const legacy = localStorage.getItem(LEGACY_KEY_STORAGE)
      if (legacy && (legacy.startsWith('sk-or-') ? 'openrouter' : 'anthropic') === provider) return true
    }
  } catch {
    /* ignore */
  }
  return false
}

export function storeProviderKey(provider: ChatProvider, key: string, remember: boolean): void {
  try {
    const k = keyStorageFor(provider)
    sessionStorage.removeItem(k)
    localStorage.removeItem(k)
    ;(remember ? localStorage : sessionStorage).setItem(k, key)
    // Clear legacy slot once the migrated provider has its own key stored.
    const legacy = sessionStorage.getItem(LEGACY_KEY_STORAGE) ?? localStorage.getItem(LEGACY_KEY_STORAGE)
    if (legacy && (legacy.startsWith('sk-or-') ? 'openrouter' : 'anthropic') === provider) {
      sessionStorage.removeItem(LEGACY_KEY_STORAGE)
      localStorage.removeItem(LEGACY_KEY_STORAGE)
    }
  } catch {
    /* kept in memory only */
  }
}

export function forgetProviderKey(provider: ChatProvider): void {
  try {
    const k = keyStorageFor(provider)
    sessionStorage.removeItem(k)
    localStorage.removeItem(k)
    const legacy = sessionStorage.getItem(LEGACY_KEY_STORAGE) ?? localStorage.getItem(LEGACY_KEY_STORAGE)
    if (legacy && (legacy.startsWith('sk-or-') ? 'openrouter' : 'anthropic') === provider) {
      sessionStorage.removeItem(LEGACY_KEY_STORAGE)
      localStorage.removeItem(LEGACY_KEY_STORAGE)
    }
  } catch {
    /* nothing stored */
  }
}

export function readProviderModel(provider: ChatProvider): string {
  const fallback = PROVIDER_BY_ID[provider].defaultModel
  try {
    const saved = localStorage.getItem(modelStorageFor(provider))
    if (saved) return saved
    if (provider === 'openrouter') {
      return localStorage.getItem(LEGACY_OR_MODEL_STORAGE) ?? fallback
    }
    return fallback
  } catch {
    return fallback
  }
}

export function storeProviderModel(provider: ChatProvider, model: string): void {
  try {
    const trimmed = model.trim()
    if (!trimmed) localStorage.removeItem(modelStorageFor(provider))
    else localStorage.setItem(modelStorageFor(provider), trimmed)
  } catch {
    /* kept for this session only */
  }
}
