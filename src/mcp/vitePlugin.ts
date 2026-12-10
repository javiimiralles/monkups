/**
 * MCP server on the dev server at /mcp (Streamable HTTP, stateless). Each tool call is forwarded to the open
 * Monkups tab over Vite's HMR socket and answered by src/mcp/bridge.ts, where the design state lives.
 * Vite's own host check and localhost-only CORS keep other web pages from calling it.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node'
import { McpServer } from '@modelcontextprotocol/server'
import type { Plugin, ViteDevServer } from 'vite'
import { DesignPatchSchema } from '../domain/designPatch.ts'
import type { BridgeRequest, BridgeResponse, BridgeTool, ExportImageResult } from './bridge.ts'
import { resolveSafeOutputPath } from './nodePaths.ts'
import {
  ApplyBrandKitSchema,
  ApplyTemplateSchema,
  ExportImageSchema,
  LoadProjectSchema,
  SaveProjectSchema,
} from './schemas.ts'

const DEFAULT_TIMEOUT_MS = 10_000
const EXPORT_TIMEOUT_MS = 30_000

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function createBrowserLink(server: ViteDevServer) {
  const pending = new Map<string, (r: BridgeResponse) => void>()
  // With several tabs open every one answers; the first answer wins and the rest are ignored.
  server.ws.on('monkups:response', (response: BridgeResponse) => {
    pending.get(response.id)?.(response)
    pending.delete(response.id)
  })
  return (tool: BridgeTool, args?: unknown, timeoutMs = DEFAULT_TIMEOUT_MS) =>
    new Promise<unknown>((resolve, reject) => {
      const id = crypto.randomUUID()
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new Error(`Monkups did not answer. Open ${server.resolvedUrls?.local[0] ?? 'the dev server'} in a browser.`))
      }, timeoutMs)
      pending.set(id, (r) => {
        clearTimeout(timer)
        if (r.ok) resolve(r.result)
        else reject(new Error(r.error))
      })
      server.ws.send('monkups:request', { id, tool, args } satisfies BridgeRequest)
    })
}

function createMcpServer(ask: ReturnType<typeof createBrowserLink>, rootDir: string) {
  const mcp = new McpServer({ name: 'monkups', version: '0.1.0' })
  const json = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] })

  mcp.registerTool(
    'get_design',
    {
      description:
        'Current Monkups design: screens (device, offset, scale, which hold an image), layout, ratio, frame, background, scene, watermark, animation and overlays. Call before apply_design.',
    },
    async () => json(await ask('get_design')),
  )
  mcp.registerTool(
    'apply_design',
    {
      description:
        'Change the open Monkups design. Send only the keys to change; nested objects (layout, shadow, background...) are replaced whole. Screens are listed in full and keep their images by position. Overlays are listed in full: pass an existing id to edit one. Returns the resulting design; check it with get_preview.',
      inputSchema: DesignPatchSchema,
    },
    async (patch) => json(await ask('apply_design', patch)),
  )
  mcp.registerTool(
    'get_preview',
    { description: 'PNG render of the current design, to check how it looks.' },
    async () => ({ content: [{ type: 'image' as const, data: (await ask('get_preview')) as string, mimeType: 'image/png' }] }),
  )
  mcp.registerTool(
    'list_templates',
    {
      description:
        'List built-in and saved custom templates with their id, name, source, aspect ratio, screen count, and device ids. Call before apply_template.',
    },
    async () => json(await ask('list_templates')),
  )
  mcp.registerTool(
    'apply_template',
    {
      description:
        'Apply a built-in or saved custom template by id to the open design while preserving current screen media and undo history. Returns template metadata and the resulting design.',
      inputSchema: ApplyTemplateSchema,
    },
    async (args) => json(await ask('apply_template', args)),
  )
  mcp.registerTool(
    'list_brand_kits',
    {
      description:
        'List saved Brand Kits (palette, font, watermark, optional logo). Call before apply_brand_kit.',
    },
    async () => json(await ask('list_brand_kits')),
  )
  mcp.registerTool(
    'apply_brand_kit',
    {
      description:
        'Apply a saved Brand Kit by id to the current design (updates background gradient, text/button fonts, watermark, and optional logo without disturbing screens). Returns brand kit metadata and the resulting design.',
      inputSchema: ApplyBrandKitSchema,
    },
    async (args) => json(await ask('apply_brand_kit', args)),
  )
  mcp.registerTool(
    'list_projects',
    {
      description:
        'List locally saved Monkups projects from browser storage, sorted newest-first, returning metadata (id, name, updatedAt, ratio, screenCount).',
    },
    async () => json(await ask('list_projects')),
  )
  mcp.registerTool(
    'load_project',
    {
      description:
        'Load a locally saved Monkups project by id into the open editor, replacing the current design and media. Returns project metadata and the loaded design.',
      inputSchema: LoadProjectSchema,
    },
    async (args) => json(await ask('load_project', args)),
  )
  mcp.registerTool(
    'save_project',
    {
      description:
        'Save the current Monkups design to local browser storage. Overwrites the open project by default, or creates a new project when saveAsNew is true or no project is open.',
      inputSchema: SaveProjectSchema,
    },
    async (args) => json(await ask('save_project', args)),
  )
  mcp.registerTool(
    'export_image',
    {
      description:
        'Render and export the current Monkups stage as PNG, JPEG, or WebP at 1x or 2x scale. Optionally triggers a browser download or writes the image to a workspace-relative outputPath. Returns both image metadata and the rendered image.',
      inputSchema: ExportImageSchema,
    },
    async (args) => {
      const savedPath = args.outputPath ? resolveSafeOutputPath(rootDir, args.outputPath) : undefined
      const result = (await ask('export_image', args, EXPORT_TIMEOUT_MS)) as ExportImageResult
      if (savedPath) {
        await mkdir(dirname(savedPath), { recursive: true })
        await writeFile(savedPath, base64ToBytes(result.base64))
      }
      const metadata = {
        filename: result.filename,
        mimeType: result.mimeType,
        width: result.width,
        height: result.height,
        bytes: result.bytes,
        ...(savedPath ? { savedPath } : {}),
      }
      return {
        content: [
          { type: 'text' as const, text: JSON.stringify(metadata, null, 2) },
          { type: 'image' as const, data: result.base64, mimeType: result.mimeType },
        ],
      }
    },
  )
  return mcp
}

export function monkupsMcp(): Plugin {
  return {
    name: 'monkups-mcp',
    apply: 'serve',
    configureServer(server) {
      const ask = createBrowserLink(server)
      // MCP clients probe these to discover OAuth; Vite's SPA fallback would answer 200 with index.html,
      // which makes them attempt a login that does not exist. A 404 says the server needs no auth.
      for (const path of ['oauth-protected-resource', 'oauth-authorization-server', 'openid-configuration'])
        server.middlewares.use(`/.well-known/${path}`, (_req, res) => void res.writeHead(404).end())
      server.middlewares.use('/mcp', async (req, res) => {
        // Stateless: a server and transport per request, as the SDK recommends without sessions.
        const mcp = createMcpServer(ask, server.config.root)
        const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined })
        res.on('close', () => void mcp.close())
        try {
          await mcp.connect(transport)
          await transport.handleRequest(req, res)
        } catch (err) {
          server.config.logger.error(`[monkups-mcp] ${(err as Error).message}`)
          if (!res.headersSent) res.writeHead(500).end()
        }
      })
    },
  }
}
