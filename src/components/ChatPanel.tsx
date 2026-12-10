import {
  AiSparklesIcon,
  ArrowDown01Icon,
  ArrowUp02Icon,
  Cancel01Icon,
  Delete02Icon,
  Key01Icon,
  SidebarLeftIcon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  CHAT_PROVIDERS,
  PROVIDER_BY_ID,
  forgetProviderKey,
  isProviderKeyRemembered,
  readActiveProvider,
  readProviderKey,
  readProviderModel,
  storeActiveProvider,
  storeProviderKey,
  storeProviderModel,
  type ChatProvider,
} from '../services/chatProviders'
import { PROVIDER_ICONS } from './providerIcons'

type Line = { id: number; role: 'user' | 'assistant' | 'error'; text: string; authError?: boolean }

type ChatPanelProps = {
  open: boolean
  onCollapse: () => void
}

const SUGGESTIONS = [
  'Switch to a dark indigo gradient background',
  'Make it a 1:1 square for social',
  'Tilt the device slightly in 3D',
  'Add a clean headline at the top',
] as const

/** Collapsible left-hand AI Assistant panel. Supports Anthropic, OpenAI, Gemini, OpenCode, and OpenRouter keys. */
export function ChatPanel({ open, onCollapse }: ChatPanelProps) {
  const [provider, setProvider] = useState<ChatProvider>(readActiveProvider)
  const [keys, setKeys] = useState<Record<ChatProvider, string>>(() => ({
    anthropic: readProviderKey('anthropic'),
    openai: readProviderKey('openai'),
    gemini: readProviderKey('gemini'),
    opencode: readProviderKey('opencode'),
    openrouter: readProviderKey('openrouter'),
  }))
  const [models, setModels] = useState<Record<ChatProvider, string>>(() => ({
    anthropic: readProviderModel('anthropic'),
    openai: readProviderModel('openai'),
    gemini: readProviderModel('gemini'),
    opencode: readProviderModel('opencode'),
    openrouter: readProviderModel('openrouter'),
  }))
  const [settingsOpen, setSettingsOpen] = useState(() => !readProviderKey(readActiveProvider()))
  const [draftKey, setDraftKey] = useState(() => readProviderKey(readActiveProvider()))
  const [draftModel, setDraftModel] = useState(() => readProviderModel(readActiveProvider()))
  const [remember, setRemember] = useState(() => isProviderKeyRemembered(readActiveProvider()))
  const [draftMessage, setDraftMessage] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [busy, setBusy] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)

  // Provider-specific message history; cleared when switching providers, resetting keys, or starting a new chat.
  const history = useRef<unknown[]>([])
  const sending = useRef(false)
  const nextLineId = useRef(1)
  const logRef = useRef<HTMLOListElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const pickerRef = useRef<HTMLDivElement>(null)

  const inputId = useId()
  const providerLabelId = useId()
  const pickerId = useId()
  const keyInputId = useId()
  const modelInputId = useId()

  const activeInfo = PROVIDER_BY_ID[provider]
  const activeKey = keys[provider]
  const activeModel = models[provider] || activeInfo.defaultModel
  const showSettings = settingsOpen || !activeKey

  useEffect(() => {
    if (!open || showSettings) return
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [lines, busy, open, showSettings])

  useEffect(() => {
    if (!open) pickerRef.current?.hidePopover?.()
  }, [open])

  const selectProvider = (next: ChatProvider) => {
    pickerRef.current?.hidePopover?.()
    if (next === provider) return
    setProvider(next)
    storeActiveProvider(next)
    setDraftKey(keys[next])
    setDraftModel(models[next])
    setRemember(isProviderKeyRemembered(next))
    history.current = []
    setLines([])
    if (!keys[next]) setSettingsOpen(true)
  }

  const openSettings = () => {
    setDraftKey(keys[provider])
    setDraftModel(models[provider])
    setRemember(isProviderKeyRemembered(provider))
    setSettingsOpen(true)
  }

  const saveSettings = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmedKey = draftKey.trim()
    if (!trimmedKey) return
    const trimmedModel = draftModel.trim() || activeInfo.defaultModel
    storeProviderKey(provider, trimmedKey, remember)
    storeProviderModel(provider, trimmedModel)
    const keyChanged = trimmedKey !== keys[provider]
    setKeys((prev) => ({ ...prev, [provider]: trimmedKey }))
    setModels((prev) => ({ ...prev, [provider]: trimmedModel }))
    if (keyChanged) {
      history.current = []
      setLines([])
    }
    setSettingsOpen(false)
    requestAnimationFrame(() => textareaRef.current?.focus())
  }

  const removeActiveKey = () => {
    forgetProviderKey(provider)
    setKeys((prev) => ({ ...prev, [provider]: '' }))
    setDraftKey('')
    history.current = []
    setLines([])
    setSettingsOpen(true)
  }

  const clearChat = () => {
    if (busy) return
    history.current = []
    setLines([])
    textareaRef.current?.focus()
  }

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim()
    // A ref, not `busy`: two fast Enters both run before React re-renders.
    if (!text || sending.current || !activeKey) return
    sending.current = true
    setDraftMessage('')
    setLines((prev) => [...prev, { id: nextLineId.current++, role: 'user', text }])
    setBusy(true)
    // A failed request may leave a dangling user turn; roll back so the next message starts clean.
    const mark = history.current.length
    try {
      const chat = await import('../services/designChat')
      const reply = await chat.sendProviderMessage(provider, activeKey, activeModel, history.current, text)
      setLines((prev) => [...prev, { id: nextLineId.current++, role: 'assistant', text: reply }])
    } catch (err) {
      history.current.length = mark
      const message = (err as Error).message || 'Something went wrong.'
      setLines((prev) => [
        ...prev,
        { id: nextLineId.current++, role: 'error', text: message, authError: /invalid api key/i.test(message) },
      ])
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void sendMessage(draftMessage)
  }

  return (
    <div className={`chat-shell${open ? ' open' : ''}`} aria-hidden={!open} inert={!open}>
      <aside id="chat-panel" className="chat-sidebar" aria-label="AI Assistant">
        <header className="chat-head">
          <div className="chat-title-group">
            <span className="chat-mark" aria-hidden="true">
              <HugeiconsIcon icon={AiSparklesIcon} size={16} />
            </span>
            <h2>AI Assistant</h2>
          </div>
          <div className="chat-head-actions">
            {lines.length > 0 && !showSettings && (
              <button
                type="button"
                className="icon ghost"
                aria-label="New conversation"
                title="New conversation"
                disabled={busy}
                onClick={clearChat}
              >
                <HugeiconsIcon icon={Delete02Icon} size={16} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="icon ghost"
              aria-label={showSettings ? 'Close API settings' : 'API keys and model'}
              aria-pressed={showSettings}
              title="API keys & model"
              disabled={!activeKey && showSettings}
              onClick={() => (showSettings ? setSettingsOpen(false) : openSettings())}
            >
              <HugeiconsIcon icon={showSettings && activeKey ? Cancel01Icon : Key01Icon} size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon ghost"
              aria-label="Collapse AI Assistant"
              title="Collapse AI Assistant"
              onClick={onCollapse}
            >
              <HugeiconsIcon icon={SidebarLeftIcon} size={16} aria-hidden="true" />
            </button>
          </div>
        </header>

        {showSettings ? (
          <form className="chat-settings" onSubmit={saveSettings}>
            <div className="chat-field">
              <span id={providerLabelId} className="chat-field-label">
                Provider
              </span>
              <button
                type="button"
                className="chat-provider-trigger"
                aria-labelledby={providerLabelId}
                aria-haspopup="listbox"
                aria-expanded={pickerOpen}
                aria-controls={pickerId}
                popoverTarget={pickerId}
              >
                <span className="chat-provider-trigger-value">
                  <HugeiconsIcon icon={PROVIDER_ICONS[provider]} size={16} aria-hidden="true" />
                  <span>{activeInfo.label}</span>
                  {keys[provider] && <span className="chat-key-dot" aria-label="Key saved" />}
                </span>
                <HugeiconsIcon icon={ArrowDown01Icon} size={15} className="chat-provider-chevron" aria-hidden="true" />
              </button>
              <div
                id={pickerId}
                ref={pickerRef}
                className="chat-provider-menu"
                popover="auto"
                role="listbox"
                aria-labelledby={providerLabelId}
                onToggle={(e) => setPickerOpen((e.nativeEvent as ToggleEvent).newState === 'open')}
              >
                {CHAT_PROVIDERS.map((item) => {
                  const selected = provider === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className="chat-provider-option"
                      onClick={() => selectProvider(item.id)}
                    >
                      <HugeiconsIcon icon={PROVIDER_ICONS[item.id]} size={16} aria-hidden="true" />
                      <span className="chat-provider-option-label">{item.label}</span>
                      {keys[item.id] && <span className="chat-key-dot" title="Key saved" aria-label="Key saved" />}
                      {selected && (
                        <HugeiconsIcon icon={Tick02Icon} size={15} className="chat-provider-check" aria-hidden="true" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="chat-field">
              <label className="chat-field-label" htmlFor={keyInputId}>
                {activeInfo.label} API key
              </label>
              <input
                id={keyInputId}
                name="key"
                type="password"
                autoComplete="off"
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder={activeInfo.keyPlaceholder}
                required
              />
            </div>

            <div className="chat-field">
              <label className="chat-field-label" htmlFor={modelInputId}>
                Model
              </label>
              <input
                id={modelInputId}
                name="model"
                type="text"
                spellCheck={false}
                value={draftModel}
                onChange={(e) => setDraftModel(e.target.value)}
                placeholder={activeInfo.defaultModel}
              />
            </div>

            <label className="chat-remember">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              <span>Remember key on this device</span>
            </label>

            <p className="chat-note">
              Sent directly to {activeInfo.host} from your browser, never to our servers. Without &ldquo;Remember&rdquo;,
              the key clears when you close the tab.
            </p>

            <div className="chat-settings-actions">
              <button className="primary" type="submit" disabled={!draftKey.trim()}>
                {activeKey ? 'Save changes' : 'Save & start chatting'}
              </button>
              {activeKey && (
                <button type="button" className="ghost danger" onClick={removeActiveKey}>
                  Remove key
                </button>
              )}
            </div>
          </form>
        ) : (
          <>
            <div className="chat-body">
              {lines.length === 0 ? (
                <div className="chat-empty">
                  <div className="chat-empty-badge" aria-hidden="true">
                    <HugeiconsIcon icon={AiSparklesIcon} size={22} />
                  </div>
                  <h3>What should we tweak?</h3>
                  <p>Describe any change to the background, frame, 3D angle, or text.</p>
                  <div className="chat-suggestions" aria-label="Suggested prompts">
                    {SUGGESTIONS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        className="chat-suggestion"
                        disabled={busy}
                        onClick={() => void sendMessage(prompt)}
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <ol ref={logRef} className="chat-log" aria-live="polite">
                  {lines.map((line) => (
                    <li key={line.id} className={`chat-msg ${line.role}`}>
                      {line.role === 'assistant' && (
                        <span className="chat-avatar" aria-hidden="true">
                          <HugeiconsIcon icon={AiSparklesIcon} size={13} />
                        </span>
                      )}
                      {/* Model output is rendered as plain text only, never as HTML. */}
                      <div className="chat-bubble">
                        {line.text}
                        {line.authError && (
                          <button type="button" className="link chat-inline-action" onClick={openSettings}>
                            Update API key
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                  {busy && (
                    <li className="chat-msg assistant">
                      <span className="chat-avatar" aria-hidden="true">
                        <HugeiconsIcon icon={AiSparklesIcon} size={13} />
                      </span>
                      <div className="chat-thinking" aria-label="Thinking">
                        <span />
                        <span />
                        <span />
                      </div>
                    </li>
                  )}
                </ol>
              )}
            </div>

            <form className="chat-composer" onSubmit={onSubmit}>
              <label htmlFor={inputId} className="sr-only">
                Message
              </label>
              <textarea
                ref={textareaRef}
                id={inputId}
                name="message"
                rows={1}
                value={draftMessage}
                onChange={(e) => setDraftMessage(e.target.value)}
                placeholder="Ask to edit your mockup…"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    // IME-safe enter-to-submit: never send while confirming composition (including Safari keyCode 229).
                    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return
                    e.currentTarget.form?.requestSubmit()
                  }
                }}
              />
              <div className="chat-composer-bar">
                <button
                  type="button"
                  className="chat-model-chip"
                  title="Switch provider or model"
                  onClick={openSettings}
                >
                  <HugeiconsIcon icon={PROVIDER_ICONS[provider]} size={13} aria-hidden="true" />
                  <span className="chat-model-provider">{activeInfo.label}</span>
                  <span className="chat-model-name">{activeModel}</span>
                </button>
                <button
                  className="primary chat-send"
                  type="submit"
                  aria-label="Send message"
                  disabled={busy || !draftMessage.trim()}
                >
                  <HugeiconsIcon icon={ArrowUp02Icon} size={16} aria-hidden="true" />
                </button>
              </div>
            </form>
          </>
        )}
      </aside>
    </div>
  )
}
