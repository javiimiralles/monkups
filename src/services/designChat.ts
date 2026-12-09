/**
 * In-app design chat: the user's own Anthropic or OpenRouter key, called straight from the browser (no backend).
 * Loaded on demand so the SDK and zod stay out of the main bundle.
 */
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { DesignPatchSchema } from '../domain/designPatch'
import { handleBridgeRequest } from '../mcp/bridge'

const MAX_TOOL_ROUNDS = 6
const TOO_MANY_ROUNDS = 'Stopped after too many design changes in one turn. Try a smaller request.'

export const ANTHROPIC_MODEL = 'claude-opus-5-5'
export const OPENROUTER_DEFAULT_MODEL = 'anthropic/claude-opus-5.5'
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'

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
): Promise<string> {
  history.push({ role: 'user', content: await userTurn(text, design) })

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const message = await client.beta.messages
      .stream({
        model: ANTHROPIC_MODEL,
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

/** OpenAI-style chat message, the format of OpenRouter's /chat/completions. */
export type OpenRouterMessage =
  | { role: 'user'; content: string }
  | {
      role: 'assistant'
      content: string | null
      tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]
    }
  | { role: 'tool'; tool_call_id: string; content: string }

type OpenRouterResponse = {
  choices?: { finish_reason: string | null; message: Extract<OpenRouterMessage, { role: 'assistant' }> }[]
  error?: { code?: number; message?: string }
}

async function openRouterError(res: Response) {
  const body = (await res.json().catch(() => null)) as OpenRouterResponse | null
  if (res.status === 401) return new Error('Invalid API key. Use "Change key" to enter another one.')
  if (res.status === 429) return new Error('Rate limited by the provider. Wait a moment and try again.')
  return new Error(`OpenRouter error ${res.status}: ${body?.error?.message ?? res.statusText}`)
}

/**
 * OpenRouter: same loop over its OpenAI-compatible endpoint, so any model with tool calling works.
 * `history` is appended to in place.
 */
export async function sendOpenRouterMessage(
  apiKey: string,
  model: string,
  history: OpenRouterMessage[],
  text: string,
  apply: ApplyPatch = applyViaBridge,
  design: Design = currentDesign,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  history.push({ role: 'user', content: await userTurn(text, design) })

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await fetchFn(OPENROUTER_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'X-Title': 'Monkups' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: SYSTEM }, ...history],
        tools: [{ type: 'function', function: { name: TOOL_NAME, description: TOOL_DESCRIPTION, parameters: inputSchema } }],
      }),
    })
    if (!res.ok) throw await openRouterError(res)
    const data = (await res.json()) as OpenRouterResponse
    const choice = data.choices?.[0]
    if (!choice) throw new Error(`OpenRouter error: ${data.error?.message ?? 'empty response'}`)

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
