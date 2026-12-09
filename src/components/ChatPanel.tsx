import type Anthropic from '@anthropic-ai/sdk'
import { useRef, useState, type FormEvent } from 'react'
import type { OpenRouterMessage } from '../services/designChat'

const KEY_STORAGE = 'monkups:anthropic-key'
const MODEL_STORAGE = 'monkups:openrouter-model'
// Mirrors OPENROUTER_DEFAULT_MODEL; duplicated so the chat module still loads only on first send.
const DEFAULT_MODEL = 'anthropic/claude-opus-5.5'

const readModel = () => {
  try {
    return localStorage.getItem(MODEL_STORAGE) ?? DEFAULT_MODEL
  } catch {
    return DEFAULT_MODEL
  }
}

// Browser storage can throw (private mode, blocked site data); the chat then just asks for the key again.
const readKey = () => {
  try {
    return sessionStorage.getItem(KEY_STORAGE) ?? localStorage.getItem(KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}
const storeKey = (key: string, remember: boolean) => {
  try {
    ;(remember ? localStorage : sessionStorage).setItem(KEY_STORAGE, key)
  } catch {
    /* kept in memory only */
  }
}
const forgetKey = () => {
  try {
    sessionStorage.removeItem(KEY_STORAGE)
    localStorage.removeItem(KEY_STORAGE)
  } catch {
    /* nothing stored */
  }
}

type Line = { role: 'user' | 'assistant' | 'error'; text: string }

/** Design chat in a popover, opened from the topbar "Chat" button. Uses the user's own Anthropic or OpenRouter key. */
export function ChatPanel() {
  const [apiKey, setApiKey] = useState(readKey)
  const [lines, setLines] = useState<Line[]>([])
  const [busy, setBusy] = useState(false)
  const [model, setModel] = useState(readModel)
  // Anthropic or OpenRouter message format, depending on the key; cleared whenever the key changes.
  const history = useRef<unknown[]>([])
  const sending = useRef(false)
  const openRouter = apiKey.startsWith('sk-or-')

  const saveKey = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const key = String(form.get('key') ?? '').trim()
    if (!key) return
    storeKey(key, form.get('remember') === 'on')
    setApiKey(key)
  }

  const resetKey = () => {
    forgetKey()
    setApiKey('')
    history.current = []
    setLines([])
  }

  const changeModel = (value: string) => {
    setModel(value)
    try {
      localStorage.setItem(MODEL_STORAGE, value)
    } catch {
      /* kept for this session only */
    }
  }

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const input = e.currentTarget.elements.namedItem('message') as HTMLTextAreaElement
    const text = input.value.trim()
    // A ref, not `busy`: two fast Enters both run before React re-renders.
    if (!text || sending.current) return
    sending.current = true
    input.value = ''
    setLines((l) => [...l, { role: 'user', text }])
    setBusy(true)
    // A failed request may leave a dangling user turn; roll back so the next message starts clean.
    const mark = history.current.length
    try {
      const chat = await import('../services/designChat')
      const reply = openRouter
        ? await chat.sendOpenRouterMessage(
            apiKey,
            model.trim() || chat.OPENROUTER_DEFAULT_MODEL,
            history.current as OpenRouterMessage[],
            text,
          )
        : await chat.sendChatMessage(
            chat.createChatClient(apiKey),
            history.current as Anthropic.Beta.BetaMessageParam[],
            text,
          )
      setLines((l) => [...l, { role: 'assistant', text: reply }])
    } catch (err) {
      history.current.length = mark
      const { default: Anthropic } = await import('@anthropic-ai/sdk')
      const message =
        err instanceof Anthropic.AuthenticationError
          ? 'Invalid API key. Use "Change key" to enter another one.'
          : err instanceof Anthropic.RateLimitError
            ? 'Rate limited by the provider. Wait a moment and try again.'
            : (err as Error).message
      setLines((l) => [...l, { role: 'error', text: message }])
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  return (
    <div id="chat-panel" className="chat-panel" popover="manual" role="region" aria-label="Design chat">
      <header className="chat-head">
        <strong>Design chat</strong>
        {apiKey && (
          <button className="ghost" onClick={resetKey}>
            Change key
          </button>
        )}
        <button className="ghost" popoverTarget="chat-panel" popoverTargetAction="hide" aria-label="Close chat">
          ✕
        </button>
      </header>

      {!apiKey ? (
        <form className="chat-key" onSubmit={saveKey}>
          <label>
            Anthropic or OpenRouter API key
            <input name="key" type="password" autoComplete="off" placeholder="sk-ant-… or sk-or-…" required />
          </label>
          <label className="chat-remember">
            <input name="remember" type="checkbox" /> Remember on this device
          </label>
          <p className="chat-note">
            Your key is sent only to api.anthropic.com or openrouter.ai, never to us. Without "Remember" it is
            forgotten when you close the tab. Tip: set a spend limit on the key.
          </p>
          <button className="primary" type="submit">
            Save key
          </button>
        </form>
      ) : (
        <>
          {openRouter && (
            <label className="chat-model">
              Model
              <input
                value={model}
                onChange={(e) => changeModel(e.target.value)}
                placeholder={DEFAULT_MODEL}
                spellCheck={false}
                title="Any OpenRouter model id that supports tool calling"
              />
            </label>
          )}
          <ol className="chat-log" aria-live="polite">
            {lines.length === 0 && <li className="chat-note">Describe a change, e.g. "make the background dark blue".</li>}
            {lines.map((line, i) => (
              // Model output is rendered as plain text only, never as HTML.
              <li key={i} className={`chat-line ${line.role}`}>
                {line.text}
              </li>
            ))}
            {busy && <li className="chat-note">Thinking…</li>}
          </ol>
          <form className="chat-input" onSubmit={send}>
            <textarea
              name="message"
              rows={2}
              placeholder="Ask for a change…"
              aria-label="Message"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  e.currentTarget.form?.requestSubmit()
                }
              }}
            />
            <button className="primary" type="submit" disabled={busy}>
              Send
            </button>
          </form>
        </>
      )}
    </div>
  )
}
