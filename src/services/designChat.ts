/**
 * In-app design chat: calls the user's own API key (Anthropic, OpenAI, Gemini, OpenCode, or OpenRouter)
 * straight from the browser (no backend). Loaded on demand so the SDK and zod stay out of the main bundle.
 */
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { DesignPatchSchema } from '../domain/designPatch'
import { handleBridgeRequest } from '../mcp/bridge'
import { PROVIDER_BY_ID, type ChatProvider } from './chatProviders'

const MAX_TOOL_ROUNDS = 6
const TOO_MANY_ROUNDS = 'Stopped after too many design changes in one turn. Try a smaller request.'
const INVALID_KEY_MSG = 'Invalid API key. Open chat settings to enter another one.'
const RATE_LIMIT_MSG = 'Rate limited by the provider. Wait a moment and try again.'

export const ANTHROPIC_MODEL = PROVIDER_BY_ID.anthropic.defaultModel
export const OPENAI_DEFAULT_MODEL = PROVIDER_BY_ID.openai.defaultModel
export const GEMINI_DEFAULT_MODEL = PROVIDER_BY_ID.gemini.defaultModel
export const OPENCODE_DEFAULT_MODEL = PROVIDER_BY_ID.opencode.defaultModel
export const OPENROUTER_DEFAULT_MODEL = PROVIDER_BY_ID.openrouter.defaultModel

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions'
const OPENCODE_URL = 'https://opencode.ai/zen/v1/chat/completions'
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models'

const SYSTEM = `You edit designs in Monkups, an editor for App Store and marketing screenshot mockups.
Each user message ends with the current design as JSON inside <current_design>.
To change the design, call apply_design with only the keys you change; omitted keys keep their value.
"screens" and "overlays" are complete lists: overlays you list by id are updated, unlisted ones are removed, and new ones need no id.
Images, image backgrounds and logos belong to the user and cannot be changed; say so if asked.
If a request is unclear, ask one short question instead of guessing.
After applying changes, reply in the user's language with one or two short sentences about what changed.`

const { $schema: _, ...inputSchema } = z.toJSONSchema(DesignPatchSchema) as Record<string, unknown>
const TOOL_NAME = 'apply_design'
const TOOL_DESCRIPTION = 'Apply a partial change to the current design. Returns the updated design.'

const TOOL: Anthropic.Beta.BetaTool = {
  name: TOOL_NAME,
  description: TOOL_DESCRIPTION,
  input_schema: inputSchema as Anthropic.Beta.BetaTool.InputSchema,
  eager_input_streaming: true,
}

export type ChatClient = { beta: { messages: Pick<Anthropic['beta']['messages'], 'stream'> } }
export type ApplyPatch = (patch: unknown) => Promise<unknown>
type Design = () => Promise<unknown>

// The key is the user's own, typed into this page; see the CSP in vite.config.ts for what limits its reach.
export const createChatClient = (apiKey: string): ChatClient => new Anthropic({ apiKey, dangerouslyAllowBrowser: true })

const applyViaBridge: ApplyPatch = (patch) => handleBridgeRequest({ id: 'chat', tool: 'apply_design', args: patch })
const currentDesign: Design = () => handleBridgeRequest({ id: 'chat', tool: 'get_design' })

const userTurn = async (text: string, design: Design) =>
  `${text}\n\n<current_design>${JSON.stringify(await design())}</current_design>`

/** Validates and applies one tool call; the result goes back to the model either way. */
async function runPatch(input: unknown, apply: ApplyPatch): Promise<{ content: string; isError: boolean }> {
  const parsed = DesignPatchSchema.safeParse(input)
  if (!parsed.success) return { content: z.prettifyError(parsed.error), isError: true }
  try {
    return { content: JSON.stringify(await apply(parsed.data)), isError: false }
  } catch (err) {
    return { content: (err as Error).message, isError: true }
  }
}

const textOf = (content: Anthropic.Beta.BetaContentBlock[]) =>
  content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim()

/**
 * Anthropic: sends one user message, runs the apply_design tool loop, and returns the assistant's reply.
 * `history` is appended to in place (append-only, as preserved thinking requires).
 */
export async function sendChatMessage(
  client: ChatClient,
  history: Anthropic.Beta.BetaMessageParam[],
  text: string,
  apply: ApplyPatch = applyViaBridge,
  design: Design = currentDesign,
  model: string = ANTHROPIC_MODEL,
): Promise<string> {
  history.push({ role: 'user', content: await userTurn(text, design) })

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const message = await client.beta.messages
      .stream({
        model,
        max_tokens: 64000,
        output_config: { effort: 'medium' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM,
        tools: [TOOL],
        messages: history,
      })
      .finalMessage()
    history.push({ role: 'assistant', content: message.content })

    if (message.stop_reason === 'refusal') return 'Claude declined this request.'
    if (message.stop_reason !== 'tool_use') {
      // A cut-off tool call may carry truncated input: never apply it, and drop the turn, since a tool_use
      // without its tool_result would make every later request fail.
      if (message.content.some((b) => b.type === 'tool_use')) history.pop()
      return textOf(message.content) || 'Done.'
    }

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = []
    for (const block of message.content) {
      if (block.type !== 'tool_use') continue
      const { content, isError } = await runPatch(block.input, apply)
      results.push({ type: 'tool_result', tool_use_id: block.id, content, ...(isError && { is_error: true }) })
    }
    history.push({ role: 'user', content: results })
  }
  return TOO_MANY_ROUNDS
}

/** OpenAI-style chat message, shared by OpenAI, OpenCode Zen, and OpenRouter /chat/completions. */
export type OpenAICompatMessage =
  | { role: 'user'; content: string }
  | {
      role: 'assistant'
      content: string | null
      tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]
    }
  | { role: 'tool'; tool_call_id: string; content: string }

export type OpenRouterMessage = OpenAICompatMessage

type OpenAICompatResponse = {
  choices?: { finish_reason: string | null; message: Extract<OpenAICompatMessage, { role: 'assistant' }> }[]
  error?: { code?: number | string; message?: string }
}

type OpenAICompatEndpoint = {
  url: string
  label: string
  extraHeaders?: Record<string, string>
}

async function openAICompatError(res: Response, label: string) {
  const body = (await res.json().catch(() => null)) as OpenAICompatResponse | null
  if (res.status === 401) return new Error(INVALID_KEY_MSG)
  if (res.status === 429) return new Error(RATE_LIMIT_MSG)
  return new Error(`${label} error ${res.status}: ${body?.error?.message ?? res.statusText}`)
}

async function sendOpenAICompatibleMessage(
  endpoint: OpenAICompatEndpoint,
  apiKey: string,
  model: string,
  history: OpenAICompatMessage[],
  text: string,
  apply: ApplyPatch = applyViaBridge,
  design: Design = currentDesign,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  history.push({ role: 'user', content: await userTurn(text, design) })

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await fetchFn(endpoint.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...endpoint.extraHeaders,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: SYSTEM }, ...history],
        tools: [{ type: 'function', function: { name: TOOL_NAME, description: TOOL_DESCRIPTION, parameters: inputSchema } }],
      }),
    })
    if (!res.ok) throw await openAICompatError(res, endpoint.label)
    const data = (await res.json()) as OpenAICompatResponse
    const choice = data.choices?.[0]
    if (!choice) throw new Error(`${endpoint.label} error: ${data.error?.message ?? 'empty response'}`)

    const { message, finish_reason } = choice
    const calls = message.tool_calls ?? []
    // A response cut off by length may carry truncated arguments: never apply them, and keep the call out of history.
    if (calls.length === 0 || finish_reason === 'length') {
      history.push({ role: 'assistant', content: message.content ?? '' })
      return message.content?.trim() || 'Done.'
    }

    history.push({ role: 'assistant', content: message.content ?? null, tool_calls: calls })
    for (const call of calls) {
      let input: unknown
      try {
        input = JSON.parse(call.function.arguments || '{}')
      } catch {
        history.push({ role: 'tool', tool_call_id: call.id, content: 'Error: arguments were not valid JSON' })
        continue
      }
      const { content, isError } = await runPatch(input, apply)
      history.push({ role: 'tool', tool_call_id: call.id, content: isError ? `Error: ${content}` : content })
    }
  }
  return TOO_MANY_ROUNDS
}

export const sendOpenRouterMessage = (
  apiKey: string,
  model: string,
  history: OpenRouterMessage[],
  text: string,
  apply: ApplyPatch = applyViaBridge,
  design: Design = currentDesign,
  fetchFn: typeof fetch = fetch,
) =>
  sendOpenAICompatibleMessage(
    { url: OPENROUTER_URL, label: 'OpenRouter', extraHeaders: { 'X-Title': 'Monkups' } },
    apiKey,
    model,
    history,
    text,
    apply,
    design,
    fetchFn,
  )

export const sendOpenAIMessage = (
  apiKey: string,
  model: string,
  history: OpenAICompatMessage[],
  text: string,
  apply: ApplyPatch = applyViaBridge,
  design: Design = currentDesign,
  fetchFn: typeof fetch = fetch,
) =>
  sendOpenAICompatibleMessage(
    { url: OPENAI_URL, label: 'OpenAI' },
    apiKey,
    model,
    history,
    text,
    apply,
    design,
    fetchFn,
  )

export const sendOpenCodeMessage = (
  apiKey: string,
  model: string,
  history: OpenAICompatMessage[],
  text: string,
  apply: ApplyPatch = applyViaBridge,
  design: Design = currentDesign,
  fetchFn: typeof fetch = fetch,
) =>
  sendOpenAICompatibleMessage(
    { url: OPENCODE_URL, label: 'OpenCode' },
    apiKey,
    model,
    history,
    text,
    apply,
    design,
    fetchFn,
  )

/** Google Gemini v1beta generateContent message format. */
export type GeminiPart =
  | { text: string }
  | { functionCall: { id?: string; name: string; args?: Record<string, unknown> } }
  | { functionResponse: { id?: string; name: string; response: Record<string, unknown> } }

export type GeminiMessage = {
  role: 'user' | 'model'
  parts: GeminiPart[]
}

type GeminiResponse = {
  candidates?: {
    finishReason?: string
    content?: { role?: string; parts?: GeminiPart[] }
  }[]
  error?: { code?: number; message?: string; status?: string }
}

async function geminiError(res: Response) {
  const body = (await res.json().catch(() => null)) as GeminiResponse | null
  const msg = body?.error?.message ?? res.statusText
  if (res.status === 401 || res.status === 403 || /api key/i.test(msg)) return new Error(INVALID_KEY_MSG)
  if (res.status === 429) return new Error(RATE_LIMIT_MSG)
  return new Error(`Gemini error ${res.status}: ${msg}`)
}

const isGeminiFunctionCall = (
  part: GeminiPart,
): part is { functionCall: { id?: string; name: string; args?: Record<string, unknown> } } =>
  'functionCall' in part && !!part.functionCall

const isGeminiText = (part: GeminiPart): part is { text: string } => 'text' in part && typeof part.text === 'string'

/**
 * Gemini: calls the native v1beta generateContent endpoint (which supports browser CORS with x-goog-api-key)
 * and runs the apply_design function-calling loop. `history` is appended to in place.
 */
export async function sendGeminiMessage(
  apiKey: string,
  model: string,
  history: GeminiMessage[],
  text: string,
  apply: ApplyPatch = applyViaBridge,
  design: Design = currentDesign,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  history.push({ role: 'user', parts: [{ text: await userTurn(text, design) }] })

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await fetchFn(`${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: history,
        tools: [
          {
            functionDeclarations: [
              {
                name: TOOL_NAME,
                description: TOOL_DESCRIPTION,
                parametersJsonSchema: inputSchema,
              },
            ],
          },
        ],
      }),
    })
    if (!res.ok) throw await geminiError(res)
    const data = (await res.json()) as GeminiResponse
    const candidate = data.candidates?.[0]
    const parts = candidate?.content?.parts ?? []
    if (!candidate) throw new Error(`Gemini error: ${data.error?.message ?? 'empty response'}`)

    const calls = parts.filter(isGeminiFunctionCall)
    const replyText = parts
      .filter(isGeminiText)
      .map((p) => p.text)
      .join('\n')
      .trim()

    // Never apply function calls truncated by MAX_TOKENS, and omit them from history to keep turns valid.
    if (calls.length === 0 || candidate.finishReason === 'MAX_TOKENS') {
      history.push({ role: 'model', parts: [{ text: replyText }] })
      return replyText || 'Done.'
    }

    history.push({ role: 'model', parts })
    const responses: GeminiPart[] = []
    for (const { functionCall } of calls) {
      const { content, isError } = await runPatch(functionCall.args ?? {}, apply)
      let response: Record<string, unknown>
      if (isError) {
        response = { error: content }
      } else {
        try {
          response = { result: JSON.parse(content) }
        } catch {
          response = { result: content }
        }
      }
      responses.push({
        functionResponse: {
          ...(functionCall.id ? { id: functionCall.id } : {}),
          name: functionCall.name,
          response,
        },
      })
    }
    history.push({ role: 'user', parts: responses })
  }
  return TOO_MANY_ROUNDS
}

/** Dispatches a chat message to the chosen provider and normalizes SDK errors for the UI. */
export async function sendProviderMessage(
  provider: ChatProvider,
  apiKey: string,
  model: string,
  history: unknown[],
  text: string,
): Promise<string> {
  const effectiveModel = model.trim() || PROVIDER_BY_ID[provider].defaultModel
  try {
    switch (provider) {
      case 'anthropic':
        return await sendChatMessage(
          createChatClient(apiKey),
          history as Anthropic.Beta.BetaMessageParam[],
          text,
          applyViaBridge,
          currentDesign,
          effectiveModel,
        )
      case 'openai':
        return await sendOpenAIMessage(apiKey, effectiveModel, history as OpenAICompatMessage[], text)
      case 'gemini':
        return await sendGeminiMessage(apiKey, effectiveModel, history as GeminiMessage[], text)
      case 'opencode':
        return await sendOpenCodeMessage(apiKey, effectiveModel, history as OpenAICompatMessage[], text)
      case 'openrouter':
        return await sendOpenRouterMessage(apiKey, effectiveModel, history as OpenRouterMessage[], text)
    }
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error(INVALID_KEY_MSG)
    if (err instanceof Anthropic.RateLimitError) throw new Error(RATE_LIMIT_MSG)
    throw err
  }
}
