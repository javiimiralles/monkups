/**
 * Answers the MCP tools of the dev server (src/mcp/vitePlugin.ts) from this tab, over Vite's HMR socket.
 * The HMR listener is dev only (`import.meta.hot` is undefined in builds); the in-app design chat
 * (src/services/designChat.ts) also calls handleBridgeRequest, in dev and production.
 */
import { applyBrandKit, applyCustomTemplate, type BrandKitRecord, type CustomTemplateRecord } from '../domain/brandKit'
import { DesignPatchSchema, applyDesignPatch, describeDesign } from '../domain/designPatch'
import {
  TEMPLATES,
  applyTemplate,
  pickSettings,
  restoreSettings,
  sortProjects,
  type ProjectRecord,
  type Settings,
} from '../domain/project'
import type { RatioId } from '../domain/scene'
import { exportFilename } from '../export/exportFilename'
import { previewPng, renderImageBase64, saveBlob, thumbnailBlob } from '../export/exportImage'
import { listBrandKits, listCustomTemplates } from '../services/libraryDb'
import { getProject, listProjects, saveProject as putProject } from '../services/projectDb'
import { toRecord, useEditor } from '../state/editorStore'
import {
  ApplyBrandKitSchema,
  ApplyTemplateSchema,
  ExportImageSchema,
  LoadProjectSchema,
  SaveProjectSchema,
} from './schemas'

export type BridgeTool =
  | 'get_design'
  | 'apply_design'
  | 'get_preview'
  | 'list_templates'
  | 'apply_template'
  | 'list_brand_kits'
  | 'apply_brand_kit'
  | 'list_projects'
  | 'load_project'
  | 'save_project'
  | 'export_image'

export type BridgeRequest = { id: string; tool: BridgeTool; args?: unknown }
export type BridgeResponse = { id: string; ok: true; result: unknown } | { id: string; ok: false; error: string }

export type TemplateSummary = {
  id: string
  name: string
  source: 'builtin' | 'custom'
  ratio: RatioId
  screenCount: number
  deviceIds: string[]
}

export type BrandKitSummary = {
  id: string
  name: string
  updatedAt: number
  colors: { primary: string; secondary: string }
  font: string
  hasLogo: boolean
}

export type ProjectSummary = {
  id: string
  name: string
  updatedAt: number
  ratio: RatioId
  screenCount: number
}

export type ExportImageResult = {
  base64: string
  mimeType: string
  filename: string
  width: number
  height: number
  bytes: number
}

export type BridgeDeps = {
  getEditorState: () => ReturnType<typeof useEditor.getState>
  toRecord: typeof toRecord
  listCustomTemplates: typeof listCustomTemplates
  listBrandKits: typeof listBrandKits
  listProjects: typeof listProjects
  getProject: typeof getProject
  putProject: typeof putProject
  queryStage: () => HTMLElement | null
  previewPng: typeof previewPng
  renderImageBase64: typeof renderImageBase64
  thumbnailBlob: typeof thumbnailBlob
  saveBlob: typeof saveBlob
  createObjectURL: (blob: Blob) => string
  revokeObjectURL: (url: string) => void
  randomUUID: () => string
  now: () => number
}

const defaultDeps: BridgeDeps = {
  getEditorState: () => useEditor.getState(),
  toRecord,
  listCustomTemplates,
  listBrandKits,
  listProjects,
  getProject,
  putProject,
  queryStage: () => (typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('.stage')),
  previewPng,
  renderImageBase64,
  thumbnailBlob,
  saveBlob,
  createObjectURL: (blob) => URL.createObjectURL(blob),
  revokeObjectURL: (url) => URL.revokeObjectURL(url),
  randomUUID: () => crypto.randomUUID(),
  now: () => Date.now(),
}

const design = (deps: BridgeDeps) => {
  const state = deps.getEditorState()
  return describeDesign(pickSettings(state), state.media)
}

function sanitizeUiState(state: ReturnType<typeof useEditor.getState>, next: Settings) {
  const screenIds = new Set(next.screens.map((s) => s.id))
  const overlayIds = new Set(next.overlays.map((o) => o.id))
  const { selection, editing } = state
  const selected = selection && (selection.kind === 'screen' ? screenIds : overlayIds).has(selection.id)
  return {
    selection: selected ? selection : null,
    editing: editing && overlayIds.has(editing) ? editing : null,
  }
}

async function safeListCustomTemplates(deps: BridgeDeps): Promise<CustomTemplateRecord[]> {
  try {
    return await deps.listCustomTemplates()
  } catch {
    // IndexedDB may be unavailable in restricted or headless test environments; built-in templates still work.
    return []
  }
}

async function safeListBrandKits(deps: BridgeDeps): Promise<BrandKitRecord[]> {
  try {
    return await deps.listBrandKits()
  } catch {
    return []
  }
}

function applyDesign(args: unknown, deps: BridgeDeps) {
  // The plugin validated already; validate again because this is what writes the store.
  const patch = DesignPatchSchema.parse(args)
  const state = deps.getEditorState()
  const next = applyDesignPatch(pickSettings(state), patch)
  const screenIds = new Set(next.screens.map((s) => s.id))
  // Release images of removed screens; replaced backgrounds stay alive while referenced in undo history.
  const media = Object.fromEntries(
    Object.entries(state.media).filter(([id, m]) => screenIds.has(id) || (deps.revokeObjectURL(m.url), false)),
  )
  state.set({
    ...next,
    media,
    ...sanitizeUiState(state, next),
  })
  return design(deps)
}

async function preview(deps: BridgeDeps) {
  const stage = deps.queryStage()
  if (!stage) throw new Error('The stage is not rendered')
  return deps.previewPng(stage)
}

async function listTemplatesHandler(deps: BridgeDeps): Promise<TemplateSummary[]> {
  const builtin: TemplateSummary[] = TEMPLATES.map((t) => {
    const resolved = applyTemplate(t)
    return {
      id: t.id,
      name: t.name,
      source: 'builtin',
      ratio: resolved.ratio,
      screenCount: resolved.screens.length,
      deviceIds: resolved.screens.map((s) => s.deviceId),
    }
  })
  const customRecords = await safeListCustomTemplates(deps)
  const custom: TemplateSummary[] = customRecords.map((record) => {
    const resolved = restoreSettings(record.settings)
    return {
      id: record.id,
      name: record.name,
      source: 'custom',
      ratio: resolved.ratio,
      screenCount: resolved.screens.length,
      deviceIds: resolved.screens.map((s) => s.deviceId),
    }
  })
  return [...builtin, ...custom]
}

async function applyTemplateHandler(args: unknown, deps: BridgeDeps) {
  const { id } = ApplyTemplateSchema.parse(args)
  const state = deps.getEditorState()

  const builtin = TEMPLATES.find((t) => t.id === id)
  if (builtin) {
    const next = applyTemplate(builtin, state.screens, state.overlays)
    state.set({
      ...next,
      ...sanitizeUiState(state, next),
    })
    return {
      template: { id: builtin.id, name: builtin.name, source: 'builtin' as const },
      design: design(deps),
    }
  }

  const customRecords = await safeListCustomTemplates(deps)
  const custom = customRecords.find((t) => t.id === id)
  if (!custom) throw new Error(`Template not found: ${id}`)

  const backgroundUrl = custom.backgroundImage ? deps.createObjectURL(custom.backgroundImage) : undefined
  const overlayUrls = custom.overlayImages
    ? Object.fromEntries(
        Object.entries(custom.overlayImages).map(([overlayId, blob]) => [overlayId, deps.createObjectURL(blob)]),
      )
    : undefined
  const next = applyCustomTemplate(custom, state.screens, state.overlays, { backgroundUrl, overlayUrls })
  state.set({
    ...next,
    ...sanitizeUiState(state, next),
  })
  return {
    template: { id: custom.id, name: custom.name, source: 'custom' as const },
    design: design(deps),
  }
}

async function listBrandKitsHandler(deps: BridgeDeps): Promise<BrandKitSummary[]> {
  const kits = await safeListBrandKits(deps)
  return kits.map((kit) => ({
    id: kit.id,
    name: kit.name,
    updatedAt: kit.updatedAt,
    colors: kit.colors,
    font: kit.font,
    hasLogo: Boolean(kit.logo),
  }))
}

async function applyBrandKitHandler(args: unknown, deps: BridgeDeps) {
  const { id } = ApplyBrandKitSchema.parse(args)
  const kits = await safeListBrandKits(deps)
  const kit = kits.find((k) => k.id === id)
  if (!kit) throw new Error(`Brand kit not found: ${id}`)
  const state = deps.getEditorState()
  const logoUrl = kit.logo ? deps.createObjectURL(kit.logo.blob) : undefined
  const next = applyBrandKit(pickSettings(state), kit, logoUrl)
  state.set({
    ...next,
    ...sanitizeUiState(state, next),
  })
  return {
    brandKit: { id: kit.id, name: kit.name },
    design: design(deps),
  }
}

async function listProjectsHandler(deps: BridgeDeps): Promise<ProjectSummary[]> {
  const records = sortProjects(await deps.listProjects())
  return records.map((record) => {
    const settings = restoreSettings(record.settings)
    return {
      id: record.id,
      name: record.name,
      updatedAt: record.updatedAt,
      ratio: settings.ratio,
      screenCount: settings.screens.length,
    }
  })
}

async function loadProjectHandler(args: unknown, deps: BridgeDeps) {
  const { id } = LoadProjectSchema.parse(args)
  const record = await deps.getProject(id)
  if (!record) throw new Error(`Project not found: ${id}`)
  const state = deps.getEditorState()
  state.openProject(record)
  return {
    project: { id: record.id, name: record.name },
    design: design(deps),
  }
}

async function saveProjectHandler(args: unknown, deps: BridgeDeps) {
  const input = SaveProjectSchema.parse(args ?? {})
  const state = deps.getEditorState()
  const id = input.saveAsNew || !state.project ? deps.randomUUID() : state.project.id
  const name = input.name ?? state.project?.name ?? 'Untitled'
  const record = await deps.toRecord(id, name)
  const stage = deps.queryStage()
  if (stage) {
    try {
      record.thumbnail = await deps.thumbnailBlob(stage)
    } catch {
      // Thumbnail capture is best-effort so saving still succeeds without a rendered preview.
    }
  }
  await deps.putProject(record)
  state.set({ project: { id, name } })
  return { id, name, updatedAt: record.updatedAt }
}

async function exportImageHandler(args: unknown, deps: BridgeDeps): Promise<ExportImageResult> {
  const { format, scale, download } = ExportImageSchema.parse(args ?? {})
  const stage = deps.queryStage()
  if (!stage) throw new Error('The stage is not rendered')
  const rendered = await deps.renderImageBase64(stage, format, scale)
  const state = deps.getEditorState()
  const ext = format === 'jpeg' ? 'jpg' : format
  const filename = exportFilename(state.project?.name, ext, deps.now())
  if (download) {
    deps.saveBlob(rendered.blob, ext, state.project?.name)
  }
  return {
    base64: rendered.base64,
    mimeType: rendered.mimeType,
    filename,
    width: rendered.width,
    height: rendered.height,
    bytes: rendered.bytes,
  }
}

export async function handleBridgeRequest(
  request: BridgeRequest,
  overrides?: Partial<BridgeDeps>,
): Promise<unknown> {
  const deps: BridgeDeps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps
  switch (request.tool) {
    case 'get_design':
      return design(deps)
    case 'apply_design':
      return applyDesign(request.args, deps)
    case 'get_preview':
      return preview(deps)
    case 'list_templates':
      return listTemplatesHandler(deps)
    case 'apply_template':
      return applyTemplateHandler(request.args, deps)
    case 'list_brand_kits':
      return listBrandKitsHandler(deps)
    case 'apply_brand_kit':
      return applyBrandKitHandler(request.args, deps)
    case 'list_projects':
      return listProjectsHandler(deps)
    case 'load_project':
      return loadProjectHandler(request.args, deps)
    case 'save_project':
      return saveProjectHandler(request.args, deps)
    case 'export_image':
      return exportImageHandler(request.args, deps)
    default:
      throw new Error(`Unknown tool ${String(request.tool)}`)
  }
}

if (import.meta.hot) {
  const hot = import.meta.hot
  hot.on('monkups:request', async (request: BridgeRequest) => {
    let response: BridgeResponse
    try {
      response = { id: request.id, ok: true, result: await handleBridgeRequest(request) }
    } catch (err) {
      response = { id: request.id, ok: false, error: (err as Error).message }
    }
    hot.send('monkups:response', response)
  })
}
