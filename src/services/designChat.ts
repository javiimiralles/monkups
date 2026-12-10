/**
 * In-app design chat: calls the user's own API key (Anthropic, OpenAI, Gemini, OpenCode, or OpenRouter)
 * straight from the browser (no backend). Loaded on demand so the SDK and zod stay out of the main bundle.
 */
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { DesignPatchSchema } from '../domain/designPatch'
import { handleBridgeRequest, type BridgeTool, type ExportImageResult } from '../mcp/bridge'
import {
  ApplyBrandKitSchema,
  ApplyTemplateSchema,
  ExportImageSchema,
  LoadProjectSchema,
  SaveProjectSchema,
} from '../mcp/schemas'
import { PROVIDER_BY_ID, type ChatProvider } from './chatProviders'

const MAX_TOOL_ROUNDS = 10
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

const SYSTEM = `You are a senior visual designer editing mockups in Monkups, an editor for App Store, SaaS, and marketing screenshot designs.
Each user message ends with the current design as JSON inside <current_design>.

Tools available:
- apply_design: apply a partial patch (omitted keys keep their value). Use the full power of the editor when creating or upgrading a design: ratio, panoramic panels, device frames (including realistic *-3d models with angle/color/camera), layout, frameStyle, shadow, mesh/gradient/solid backgrounds, pattern, grain, scene lighting, watermark, animation, overlays (text, button, arrow, callout, step, highlight, redact), and locales/translations.
- get_preview: render the current canvas as a PNG so you can visually inspect composition, legibility, contrast, and overlap. Call get_preview after major layout, multi-panel, or overlay changes and refine if anything looks cramped, clipped, or misaligned.
- list_templates / apply_template: inspect and apply built-in or saved custom templates while preserving the user's screenshots.
- list_brand_kits / apply_brand_kit: inspect and apply the user's saved Brand Kits (palette, font, watermark, logo).
- list_projects / load_project / save_project: browse, open, or save projects in local storage.
- export_image: render and download the current stage as PNG, JPEG, or WebP.

Important rules:
- "screens" and "overlays" are complete lists in apply_design: screen i keeps the image of current screen i; overlays listed by id are updated, unlisted ones are removed, and new ones need no id.
- Multi-panel panoramic designs (e.g. 3 App Store panels): set "panels" (1-10) and an appropriate "ratio" (such as "app-store-iphone" or "app-store-ipad"). All coordinates (overlay x, width, size) are percentages of the FULL panoramic canvas width: for N panels, panel i (0-based) occupies x from (i/N)*100 to ((i+1)/N)*100, so size text and width proportionally (e.g. for 3 panels, headline width ~26-28 and size ~2.0-2.8). Position each screen cleanly within its panel using layout + dx/dy/scale.
- User screenshots, image backgrounds, and logos belong to the user and cannot be replaced; say so if asked.
- If a request is genuinely ambiguous, ask one short question instead of guessing.
- After applying changes, reply in the user's language with one or two short sentences summarizing what changed.`

const EmptyArgsSchema = z.strictObject({})
const ChatExportImageSchema = ExportImageSchema.omit({ outputPath: true }).extend({
  download: z.boolean().default(true).describe('Trigger a browser download of the exported image (default true)'),
})

type ToolDef = {
  name: BridgeTool
  description: string
  schema: z.ZodType
  jsonSchema: Record<string, unknown>
}

const toJsonSchema = (schema: z.ZodType): Record<string, unknown> => {
  const { $schema: _, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>
  return rest
}

const defineTool = (name: BridgeTool, description: string, schema: z.ZodType): ToolDef => ({
  name,
  description,
  schema,
  jsonSchema: toJsonSchema(schema),
})

export const CHAT_TOOLS: readonly ToolDef[] = [
  defineTool(
    'apply_design',
    'Apply a partial change to the current design (screens, layout, ratio, panels, frame style, 3D angles, background, pattern, grain, scene, watermark, animation, overlays, locales). Returns the updated design.',
    DesignPatchSchema,
  ),
  defineTool(
    'get_design',
    'Read the current Monkups design JSON (screens, layout, ratio, panels, background, overlays, locales).',
    EmptyArgsSchema,
  ),
  defineTool(
    'get_preview',
    'Capture a PNG preview of the current canvas to visually inspect layout, text readability, overlap, and panel balance.',
    EmptyArgsSchema,
  ),
  defineTool(
    'list_templates',
    'List built-in and saved custom templates with their id, name, source, ratio, screenCount, and deviceIds.',
    EmptyArgsSchema,
  ),
  defineTool(
    'apply_template',
    'Apply a built-in or saved custom template by id while preserving the user screenshots.',
    ApplyTemplateSchema,
  ),
  defineTool(
    'list_brand_kits',
    'List saved Brand Kits (palette, font, watermark, optional logo).',
    EmptyArgsSchema,
  ),
  defineTool(
    'apply_brand_kit',
    'Apply a saved Brand Kit by id (gradient palette, font, watermark, and optional logo).',
    ApplyBrandKitSchema,
  ),
  defineTool(
    'list_projects',
    'List locally saved projects with id, name, updatedAt, ratio, and screenCount.',
    EmptyArgsSchema,
  ),
  defineTool('load_project', 'Load a locally saved project by id into the editor.', LoadProjectSchema),
  defineTool(
    'save_project',
    'Save the current design to local browser storage (overwrites open project by default, or creates a new one with saveAsNew).',
    SaveProjectSchema,
  ),
  defineTool(
    'export_image',
    'Render and download the current stage as PNG, JPEG, or WebP at 1x, 2x, or 3x scale.',
    ChatExportImageSchema,
  ),
]

const TOOL_BY_NAME = new Map<string, ToolDef>(CHAT_TOOLS.map((t) => [t.name, t]))

const ANTHROPIC_TOOLS: Anthropic.Beta.BetaTool[] = CHAT_TOOLS.map((t) => ({
  name: t.name,
  description: t.description,
  input_schema: t.jsonSchema as Anthropic.Beta.BetaTool.InputSchema,
  ...(t.name === 'apply_design' ? { eager_input_streaming: true } : {}),
}))

const OPENAI_TOOLS = CHAT_TOOLS.map((t) => ({
  type: 'function' as const,
  function: { name: t.name, description: t.description, parameters: t.jsonSchema },
}))

const GEMINI_TOOLS = [
  {
    functionDeclarations: CHAT_TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
      parametersJsonSchema: t.jsonSchema,
    })),
  },
]

export type ChatClient = { beta: { messages: Pick<Anthropic['beta']['messages'], 'stream'> } }
export type ApplyPatch = (patch: unknown) => Promise<unknown>
export type BridgeCall = (tool: BridgeTool, args?: unknown) => Promise<unknown>
type Design = () => Promise<unknown>

// The key is the user's own, typed into this page; see the CSP in vite.config.ts for what limits its reach.
export const createChatClient = (apiKey: string): ChatClient => new Anthropic({ apiKey, dangerouslyAllowBrowser: true })

const defaultBridgeCall: BridgeCall = (tool, args) => handleBridgeRequest({ id: 'chat', tool, args })
const applyViaBridge: ApplyPatch = (patch) => defaultBridgeCall('apply_design', patch)
const currentDesign: Design = () => defaultBridgeCall('get_design')

const userTurn = async (text: string, design: Design) =>
  `${text}\n\n<current_design>${JSON.stringify(await design())}</current_design>`

type ToolOutcome =
  | { kind: 'text'; content: string; isError: boolean }
  | { kind: 'image'; base64: string; mimeType: 'image/png' }

/** Validates and executes one tool call; the result goes back to the model either way. */
async function runTool(
  name: string,
  input: unknown,
  apply: ApplyPatch,
  design: Design,
  bridge: BridgeCall,
): Promise<ToolOutcome> {
  const tool = TOOL_BY_NAME.get(name)
  if (!tool) return { kind: 'text', content: `Unknown tool: ${name}`, isError: true }

  const parsed = tool.schema.safeParse(input ?? {})
  if (!parsed.success) return { kind: 'text', content: z.prettifyError(parsed.error), isError: true }

  try {
    if (tool.name === 'apply_design') {
      return { kind: 'text', content: JSON.stringify(await apply(parsed.data)), isError: false }
    }
    if (tool.name === 'get_design') {
      return { kind: 'text', content: JSON.stringify(await design()), isError: false }
    }
    if (tool.name === 'get_preview') {
      const base64 = (await bridge('get_preview')) as string
      return { kind: 'image', base64, mimeType: 'image/png' }
    }
    if (tool.name === 'export_image') {
      const args = parsed.data as z.infer<typeof ChatExportImageSchema>
      const result = (await bridge('export_image', args)) as ExportImageResult
      return {
        kind: 'text',
        content: JSON.stringify({
          filename: result.filename,
          mimeType: result.mimeType,
          width: result.width,
          height: result.height,
          bytes: result.bytes,
          downloaded: args.download,
        }),
        isError: false,
      }
    }
    return { kind: 'text', content: JSON.stringify(await bridge(tool.name, parsed.data)), isError: false }
  } catch (err) {
    return { kind: 'text', content: (err as Error).message, isError: true }
  }
}

const textOf = (content: Anthropic.Beta.BetaContentBlock[]) =>
  content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim()

/**
 * Anthropic: sends one user message, runs the tool loop, and returns the assistant's reply.
 * `history` is appended to in place (append-only, as preserved thinking requires).
 */
export async function sendChatMessage(
  client: ChatClient,
  history: Anthropic.Beta.BetaMessageParam[],
  text: string,
  apply: ApplyPatch = applyViaBridge,
  design: Design = currentDesign,
  model: string = ANTHROPIC_MODEL,
  bridge: BridgeCall = defaultBridgeCall,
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
        tools: ANTHROPIC_TOOLS,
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
      const outcome = await runTool(block.name, block.input, apply, design, bridge)
      if (outcome.kind === 'image') {
        results.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: [
            { type: 'image', source: { type: 'base64', media_type: outcome.mimeType, data: outcome.base64 } },
            { type: 'text', text: 'Current stage preview PNG.' },
          ],
        })
      } else {
        results.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: outcome.content,
          ...(outcome.isError && { is_error: true }),
        })
      }
    }
    history.push({ role: 'user', content: results })
  }
  return TOO_MANY_ROUNDS
}

export type OpenAICompatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

/** OpenAI-style chat message, shared by OpenAI, OpenCode Zen, and OpenRouter /chat/completions. */
export type OpenAICompatMessage =
  | { role: 'user'; content: string | OpenAICompatContentPart[] }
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
  bridge: BridgeCall = defaultBridgeCall,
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
        tools: OPENAI_TOOLS,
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
    const previewImages: string[] = []
    for (const call of calls) {
      let input: unknown
      try {
        input = JSON.parse(call.function.arguments || '{}')
      } catch {
        history.push({ role: 'tool', tool_call_id: call.id, content: 'Error: arguments were not valid JSON' })
        continue
      }
      const outcome = await runTool(call.function.name, input, apply, design, bridge)
      if (outcome.kind === 'image') {
        previewImages.push(outcome.base64)
        history.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify({ ok: true, note: 'Preview captured and attached in the following user image message.' }),
        })
      } else {
        history.push({
          role: 'tool',
          tool_call_id: call.id,
          content: outcome.isError ? `Error: ${outcome.content}` : outcome.content,
        })
      }
    }
    if (previewImages.length > 0) {
      history.push({
        role: 'user',
        content: [
          { type: 'text', text: 'Current canvas preview:' },
          ...previewImages.map((base64) => ({
            type: 'image_url' as const,
            image_url: { url: `data:image/png;base64,${base64}` },
          })),
        ],
      })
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
  bridge: BridgeCall = defaultBridgeCall,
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
    bridge,
  )

export const sendOpenAIMessage = (
  apiKey: string,
  model: string,
  history: OpenAICompatMessage[],
  text: string,
  apply: ApplyPatch = applyViaBridge,
  design: Design = currentDesign,
  fetchFn: typeof fetch = fetch,
  bridge: BridgeCall = defaultBridgeCall,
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
    bridge,
  )

export const sendOpenCodeMessage = (
  apiKey: string,
  model: string,
  history: OpenAICompatMessage[],
  text: string,
  apply: ApplyPatch = applyViaBridge,
  design: Design = currentDesign,
  fetchFn: typeof fetch = fetch,
  bridge: BridgeCall = defaultBridgeCall,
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
    bridge,
  )

/** Google Gemini v1beta generateContent message format. */
export type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } }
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
 * and runs the function-calling loop. `history` is appended to in place.
 */
export async function sendGeminiMessage(
  apiKey: string,
  model: string,
  history: GeminiMessage[],
  text: string,
  apply: ApplyPatch = applyViaBridge,
  design: Design = currentDesign,
  fetchFn: typeof fetch = fetch,
  bridge: BridgeCall = defaultBridgeCall,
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
        tools: GEMINI_TOOLS,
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
    const previewParts: GeminiPart[] = []
    for (const { functionCall } of calls) {
      const outcome = await runTool(functionCall.name, functionCall.args ?? {}, apply, design, bridge)
      let response: Record<string, unknown>
      if (outcome.kind === 'image') {
        response = { result: 'Preview captured and attached as an image.' }
        previewParts.push({ inlineData: { mimeType: outcome.mimeType, data: outcome.base64 } })
      } else if (outcome.isError) {
        response = { error: outcome.content }
      } else {
        try {
          response = { result: JSON.parse(outcome.content) }
        } catch {
          response = { result: outcome.content }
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
    history.push({ role: 'user', parts: [...responses, ...previewParts] })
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
