import type Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import {
  CHAT_TOOLS,
  sendChatMessage,
  sendGeminiMessage,
  sendOpenAIMessage,
  sendOpenCodeMessage,
  sendOpenRouterMessage,
  type ChatClient,
  type GeminiMessage,
  type OpenRouterMessage,
} from '../designChat'

type Reply = Pick<Anthropic.Beta.BetaMessage, 'content' | 'stop_reason'>

function fakeClient(replies: Reply[]) {
  const stream = vi.fn((_params?: unknown) => ({ finalMessage: async () => replies.shift()! }))
  return { client: { beta: { messages: { stream } } } as unknown as ChatClient, stream }
}

const text = (t: string) => ({ type: 'text', text: t, citations: null }) as Anthropic.Beta.BetaTextBlock
const toolUse = (input: unknown, name = 'apply_design', id = 'tu_1') =>
  ({ type: 'tool_use', id, name, input }) as Anthropic.Beta.BetaToolUseBlock
const design = async () => ({ ratio: '9:16' })

describe('sendChatMessage', () => {
  it('sends the current design with the user text and returns the reply', async () => {
    const { client, stream } = fakeClient([{ content: [text('Hi')], stop_reason: 'end_turn' }])
    const history: Anthropic.Beta.BetaMessageParam[] = []

    expect(await sendChatMessage(client, history, 'hello', vi.fn(), design)).toBe('Hi')
    expect(history[0].content).toBe('hello\n\n<current_design>{"ratio":"9:16"}</current_design>')
    expect(stream).toHaveBeenCalledTimes(1)
    expect(history).toHaveLength(2)
  })

  it('applies a valid patch and loops until the model answers', async () => {
    const { client, stream } = fakeClient([
      { content: [toolUse({ ratio: '1:1' })], stop_reason: 'tool_use' },
      { content: [text('Made it square.')], stop_reason: 'end_turn' },
    ])
    const apply = vi.fn(async () => ({ ratio: '1:1' }))
    const history: Anthropic.Beta.BetaMessageParam[] = []

    expect(await sendChatMessage(client, history, 'square', apply, design)).toBe('Made it square.')
    expect(apply).toHaveBeenCalledWith({ ratio: '1:1' })
    expect(stream).toHaveBeenCalledTimes(2)
    expect(history[2].content).toEqual([{ type: 'tool_result', tool_use_id: 'tu_1', content: '{"ratio":"1:1"}' }])
  })

  it('rejects an invalid patch as a tool error without applying it', async () => {
    const { client } = fakeClient([
      { content: [toolUse({ ratio: 'nope' })], stop_reason: 'tool_use' },
      { content: [text('Sorry.')], stop_reason: 'end_turn' },
    ])
    const apply = vi.fn()
    const history: Anthropic.Beta.BetaMessageParam[] = []

    await sendChatMessage(client, history, 'x', apply, design)
    expect(apply).not.toHaveBeenCalled()
    expect(history[2].content).toMatchObject([{ type: 'tool_result', tool_use_id: 'tu_1', is_error: true }])
  })

  it('never applies a tool call cut off by max_tokens', async () => {
    const { client } = fakeClient([{ content: [toolUse({ ratio: '1:1' })], stop_reason: 'max_tokens' }])
    const apply = vi.fn()
    const history: Anthropic.Beta.BetaMessageParam[] = []

    await sendChatMessage(client, history, 'x', apply, design)
    expect(apply).not.toHaveBeenCalled()
    // No dangling tool_use, or the next request would be rejected.
    expect(history.map((m) => m.role)).toEqual(['user'])
  })

  it('reports a refusal', async () => {
    const { client } = fakeClient([{ content: [], stop_reason: 'refusal' }])
    expect(await sendChatMessage(client, [], 'x', vi.fn(), design)).toBe('Claude declined this request.')
  })

  it('sends Anthropic keys to Claude Opus 5.5 with server-side fallbacks and all chat tools', async () => {
    const { client, stream } = fakeClient([{ content: [text('ok')], stop_reason: 'end_turn' }])
    await sendChatMessage(client, [], 'x', vi.fn(), design)
    expect(stream.mock.calls[0]).toMatchObject([
      { model: 'claude-opus-5-5', fallbacks: 'default', betas: ['server-side-fallback-2026-07-01'] },
    ])
    const sentTools = (stream.mock.calls[0][0] as { tools: { name: string }[] }).tools.map((t) => t.name)
    expect(sentTools).toEqual(CHAT_TOOLS.map((t) => t.name))
    expect(sentTools).toContain('get_preview')
    expect(sentTools).toContain('apply_template')
    expect(sentTools).toContain('apply_brand_kit')
  })

  it('dispatches bridge tools and returns get_preview as an Anthropic image tool_result', async () => {
    const { client } = fakeClient([
      { content: [toolUse({}, 'list_templates', 'tu_tpl'), toolUse({}, 'get_preview', 'tu_img')], stop_reason: 'tool_use' },
      { content: [text('Looks balanced.')], stop_reason: 'end_turn' },
    ])
    const bridge = vi.fn(async (tool: string) => {
      if (tool === 'list_templates') return [{ id: 'app-trio', name: 'App Trio' }]
      if (tool === 'get_preview') return 'iVBORw0KGgo='
      return {}
    })
    const history: Anthropic.Beta.BetaMessageParam[] = []

    expect(await sendChatMessage(client, history, 'check preview', vi.fn(), design, undefined, bridge)).toBe('Looks balanced.')
    expect(bridge).toHaveBeenCalledWith('list_templates', {})
    expect(bridge).toHaveBeenCalledWith('get_preview')
    expect(history[2].content).toEqual([
      { type: 'tool_result', tool_use_id: 'tu_tpl', content: '[{"id":"app-trio","name":"App Trio"}]' },
      {
        type: 'tool_result',
        tool_use_id: 'tu_img',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } },
          { type: 'text', text: 'Current stage preview PNG.' },
        ],
      },
    ])
  })

})

describe('sendOpenRouterMessage', () => {
  type Choice = { finish_reason: string; message: { role: 'assistant'; content: string | null; tool_calls?: unknown[] } }
  const reply = (choice: Choice, status = 200) =>
    new Response(JSON.stringify(status === 200 ? { choices: [choice] } : { error: { message: 'No endpoints' } }), {
      status,
    })
  const call = (args: string) => ({ id: 'c1', type: 'function', function: { name: 'apply_design', arguments: args } })
  const fakeFetch = (...responses: Response[]) => vi.fn(async () => responses.shift()!) as unknown as typeof fetch
  const bodyOf = (f: typeof fetch, i = 0) =>
    JSON.parse((vi.mocked(f).mock.calls[i][1] as RequestInit).body as string) as Record<string, unknown>

  it('sends the chosen model, the key and the tool, and returns the reply', async () => {
    const f = fakeFetch(reply({ finish_reason: 'stop', message: { role: 'assistant', content: 'Hi' } }))
    const history: OpenRouterMessage[] = []

    expect(await sendOpenRouterMessage('sk-or-k', 'openai/gpt-5', history, 'hello', vi.fn(), design, f)).toBe('Hi')
    const [url, init] = vi.mocked(f).mock.calls[0]
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer sk-or-k' })
    const body = bodyOf(f)
    expect(body.model).toBe('openai/gpt-5')
    expect((body.tools as { function: { name: string } }[]).map((t) => t.function.name)).toEqual(CHAT_TOOLS.map((t) => t.name))
    expect(body.messages).toMatchObject([{ role: 'system' }, { role: 'user', content: expect.stringContaining('hello') }])
    expect(history.map((m) => m.role)).toEqual(['user', 'assistant'])
  })

  it('applies a valid tool call and loops until the model answers', async () => {
    const f = fakeFetch(
      reply({ finish_reason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [call('{"ratio":"1:1"}')] } }),
      reply({ finish_reason: 'stop', message: { role: 'assistant', content: 'Square now.' } }),
    )
    const apply = vi.fn(async () => ({ ratio: '1:1' }))
    const history: OpenRouterMessage[] = []

    expect(await sendOpenRouterMessage('k', 'm', history, 'x', apply, design, f)).toBe('Square now.')
    expect(apply).toHaveBeenCalledWith({ ratio: '1:1' })
    expect(history[2]).toEqual({ role: 'tool', tool_call_id: 'c1', content: '{"ratio":"1:1"}' })
  })

  it('returns invalid arguments to the model as errors without applying them', async () => {
    const f = fakeFetch(
      reply({
        finish_reason: 'tool_calls',
        message: { role: 'assistant', content: null, tool_calls: [call('{"ratio":"nope"}'), { ...call('{bad'), id: 'c2' }] },
      }),
      reply({ finish_reason: 'stop', message: { role: 'assistant', content: 'Sorry.' } }),
    )
    const apply = vi.fn()
    const history: OpenRouterMessage[] = []

    await sendOpenRouterMessage('k', 'm', history, 'x', apply, design, f)
    expect(apply).not.toHaveBeenCalled()
    expect(history.slice(2, 4)).toMatchObject([
      { role: 'tool', tool_call_id: 'c1', content: expect.stringMatching(/^Error:/) },
      { role: 'tool', tool_call_id: 'c2', content: expect.stringMatching(/^Error:/) },
    ])
  })

  it('never applies a tool call cut off by length', async () => {
    const f = fakeFetch(
      reply({ finish_reason: 'length', message: { role: 'assistant', content: '', tool_calls: [call('{"ratio":"1:1"}')] } }),
    )
    const apply = vi.fn()
    const history: OpenRouterMessage[] = []

    await sendOpenRouterMessage('k', 'm', history, 'x', apply, design, f)
    expect(apply).not.toHaveBeenCalled()
    expect(history[1]).not.toHaveProperty('tool_calls')
  })

  it('surfaces provider errors', async () => {
    const f = fakeFetch(reply({} as Choice, 404))
    await expect(sendOpenRouterMessage('k', 'm', [], 'x', vi.fn(), design, f)).rejects.toThrow(
      'OpenRouter error 404: No endpoints',
    )
    await expect(
      sendOpenRouterMessage('k', 'm', [], 'x', vi.fn(), design, fakeFetch(reply({} as Choice, 401))),
    ).rejects.toThrow('Invalid API key')
  })

  it('attaches get_preview as a follow-up user image message and strips base64 from export_image', async () => {
    const f = fakeFetch(
      reply({
        finish_reason: 'tool_calls',
        message: {
          role: 'assistant',
          content: null,
          tool_calls: [
            { id: 'c_prev', type: 'function', function: { name: 'get_preview', arguments: '{}' } },
            { id: 'c_exp', type: 'function', function: { name: 'export_image', arguments: '{"format":"png","scale":2}' } },
          ],
        },
      }),
      reply({ finish_reason: 'stop', message: { role: 'assistant', content: 'Exported.' } }),
    )
    const bridge = vi.fn(async (tool: string) => {
      if (tool === 'get_preview') return 'cHJldmlldw=='
      if (tool === 'export_image')
        return { base64: 'HUGE_BASE64', mimeType: 'image/png', filename: 'deck.png', width: 2580, height: 5592, bytes: 999 }
      return {}
    })
    const history: OpenRouterMessage[] = []

    expect(await sendOpenRouterMessage('k', 'm', history, 'export', vi.fn(), design, f, bridge)).toBe('Exported.')
    expect(history[3]).toEqual({
      role: 'tool',
      tool_call_id: 'c_exp',
      content: '{"filename":"deck.png","mimeType":"image/png","width":2580,"height":5592,"bytes":999,"downloaded":true}',
    })
    expect(history[4]).toEqual({
      role: 'user',
      content: [
        { type: 'text', text: 'Current canvas preview:' },
        { type: 'image_url', image_url: { url: 'data:image/png;base64,cHJldmlldw==' } },
      ],
    })
  })
})

describe('sendOpenAIMessage & sendOpenCodeMessage', () => {
  const okReply = (content: string) =>
    new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content } }] }), {
      status: 200,
    })

  it('sends OpenAI requests to api.openai.com with Bearer auth', async () => {
    const f = vi.fn(async () => okReply('Done.')) as unknown as typeof fetch
    const history: OpenRouterMessage[] = []
    expect(await sendOpenAIMessage('sk-openai', 'gpt-5', history, 'make dark', vi.fn(), design, f)).toBe('Done.')
    const [url, init] = vi.mocked(f).mock.calls[0]
    expect(url).toBe('https://api.openai.com/v1/chat/completions')
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer sk-openai' })
  })

  it('sends OpenCode requests to opencode.ai/zen/v1/chat/completions with Bearer auth', async () => {
    const f = vi.fn(async () => okReply('Updated.')) as unknown as typeof fetch
    const history: OpenRouterMessage[] = []
    expect(await sendOpenCodeMessage('sk-oc', 'gpt-5', history, 'square', vi.fn(), design, f)).toBe('Updated.')
    const [url, init] = vi.mocked(f).mock.calls[0]
    expect(url).toBe('https://opencode.ai/zen/v1/chat/completions')
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer sk-oc' })
  })
})

describe('sendGeminiMessage', () => {
  const geminiReply = (
    parts: Record<string, unknown>[],
    finishReason = 'STOP',
    status = 200,
    errorMessage?: string,
  ) =>
    new Response(
      JSON.stringify(
        status === 200
          ? { candidates: [{ finishReason, content: { role: 'model', parts } }] }
          : { error: { message: errorMessage ?? 'Bad request' } },
      ),
      { status },
    )
  const fakeFetch = (...responses: Response[]) => vi.fn(async () => responses.shift()!) as unknown as typeof fetch

  it('sends the key via x-goog-api-key, passes parametersJsonSchema, and returns the reply', async () => {
    const f = fakeFetch(geminiReply([{ text: 'Hello from Gemini' }]))
    const history: GeminiMessage[] = []

    expect(await sendGeminiMessage('AIza-test', 'gemini-2.5-flash', history, 'hi', vi.fn(), design, f)).toBe(
      'Hello from Gemini',
    )
    const [url, init] = vi.mocked(f).mock.calls[0]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent')
    expect((init as RequestInit).headers).toMatchObject({ 'x-goog-api-key': 'AIza-test' })
    const body = JSON.parse((init as RequestInit).body as string) as Record<string, unknown>
    const decls = (body.tools as { functionDeclarations: { name: string }[] }[])[0].functionDeclarations
    expect(decls.map((d) => d.name)).toEqual(CHAT_TOOLS.map((t) => t.name))
    expect(history.map((m) => m.role)).toEqual(['user', 'model'])
  })

  it('applies a valid functionCall and loops until Gemini answers', async () => {
    const f = fakeFetch(
      geminiReply([{ functionCall: { name: 'apply_design', args: { ratio: '1:1' } } }]),
      geminiReply([{ text: 'Made it square.' }]),
    )
    const apply = vi.fn(async () => ({ ratio: '1:1' }))
    const history: GeminiMessage[] = []

    expect(await sendGeminiMessage('AIza-test', 'gemini-2.5-flash', history, 'square', apply, design, f)).toBe(
      'Made it square.',
    )
    expect(apply).toHaveBeenCalledWith({ ratio: '1:1' })
    expect(history[2]).toEqual({
      role: 'user',
      parts: [{ functionResponse: { name: 'apply_design', response: { result: { ratio: '1:1' } } } }],
    })
  })

  it('rejects invalid functionCall args without applying them', async () => {
    const f = fakeFetch(
      geminiReply([{ functionCall: { name: 'apply_design', args: { ratio: 'nope' } } }]),
      geminiReply([{ text: 'Sorry.' }]),
    )
    const apply = vi.fn()
    const history: GeminiMessage[] = []

    await sendGeminiMessage('AIza-test', 'gemini-2.5-flash', history, 'x', apply, design, f)
    expect(apply).not.toHaveBeenCalled()
    expect(history[2].parts[0]).toMatchObject({
      functionResponse: { name: 'apply_design', response: { error: expect.any(String) } },
    })
  })

  it('never applies a functionCall cut off by MAX_TOKENS', async () => {
    const f = fakeFetch(
      geminiReply([{ functionCall: { name: 'apply_design', args: { ratio: '1:1' } } }], 'MAX_TOKENS'),
    )
    const apply = vi.fn()
    const history: GeminiMessage[] = []

    await sendGeminiMessage('AIza-test', 'gemini-2.5-flash', history, 'x', apply, design, f)
    expect(apply).not.toHaveBeenCalled()
    expect(history[1]).toEqual({ role: 'model', parts: [{ text: '' }] })
  })

  it('surfaces Gemini authentication errors clearly', async () => {
    const f = fakeFetch(geminiReply([], 'STOP', 400, 'API key not valid. Please pass a valid API key.'))
    await expect(sendGeminiMessage('bad', 'gemini-2.5-flash', [], 'x', vi.fn(), design, f)).rejects.toThrow(
      'Invalid API key',
    )
  })

  it('attaches get_preview inlineData alongside functionResponse for Gemini', async () => {
    const f = fakeFetch(
      geminiReply([{ functionCall: { name: 'get_preview', args: {} } }]),
      geminiReply([{ text: 'Looks good.' }]),
    )
    const bridge = vi.fn(async () => 'cHJldmlldw==')
    const history: GeminiMessage[] = []

    expect(await sendGeminiMessage('AIza-test', 'gemini-2.5-flash', history, 'inspect', vi.fn(), design, f, bridge)).toBe(
      'Looks good.',
    )
    expect(history[2]).toEqual({
      role: 'user',
      parts: [
        { functionResponse: { name: 'get_preview', response: { result: 'Preview captured and attached as an image.' } } },
        { inlineData: { mimeType: 'image/png', data: 'cHJldmlldw==' } },
      ],
    })
  })
})
