import type Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import {
  sendChatMessage,
  sendOpenRouterMessage,
  type ChatClient,
  type OpenRouterMessage,
} from '../designChat'

type Reply = Pick<Anthropic.Beta.BetaMessage, 'content' | 'stop_reason'>

function fakeClient(replies: Reply[]) {
  const stream = vi.fn(() => ({ finalMessage: async () => replies.shift()! }))
  return { client: { beta: { messages: { stream } } } as unknown as ChatClient, stream }
}

const text = (t: string) => ({ type: 'text', text: t, citations: null }) as Anthropic.Beta.BetaTextBlock
const toolUse = (input: unknown) =>
  ({ type: 'tool_use', id: 'tu_1', name: 'apply_design', input }) as Anthropic.Beta.BetaToolUseBlock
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

  it('sends Anthropic keys to Claude Opus 5.5 with server-side fallbacks', async () => {
    const { client, stream } = fakeClient([{ content: [text('ok')], stop_reason: 'end_turn' }])
    await sendChatMessage(client, [], 'x', vi.fn(), design)
    expect(stream.mock.calls[0]).toMatchObject([
      { model: 'claude-opus-5-5', fallbacks: 'default', betas: ['server-side-fallback-2026-07-01'] },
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
    expect(body.tools).toMatchObject([{ type: 'function', function: { name: 'apply_design' } }])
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
})
