import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BrandKitRecord, CustomTemplateRecord } from '../../domain/brandKit'
import { newOverlay } from '../../domain/overlays'
import { DEFAULT_SETTINGS, TEMPLATES, newScreen, type ProjectRecord } from '../../domain/project'
import { useEditor } from '../../state/editorStore'
import {
  handleBridgeRequest,
  type BrandKitSummary,
  type BridgeDeps,
  type ExportImageResult,
  type ProjectSummary,
  type TemplateSummary,
} from '../bridge'

function makeCustomTemplate(overrides: Partial<CustomTemplateRecord> = {}): CustomTemplateRecord {
  return {
    id: 'custom-tpl-1',
    name: 'Brand Hero',
    updatedAt: 1700000000000,
    settings: {
      ...DEFAULT_SETTINGS,
      ratio: '16:9',
      screens: [newScreen('macbook-pro-14', 'tpl-screen-1'), newScreen('iphone-17-pro', 'tpl-screen-2')],
    },
    ...overrides,
  }
}

function makeProjectRecord(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: 'proj-1',
    name: 'Launch Deck',
    updatedAt: 1700000001000,
    settings: {
      ...DEFAULT_SETTINGS,
      ratio: '16:9',
      screens: [newScreen('iphone-17-pro', 'saved-s1')],
    },
    ...overrides,
  }
}

function makeBrandKit(overrides: Partial<BrandKitRecord> = {}): BrandKitRecord {
  return {
    id: 'kit-1',
    name: 'Acme Brand',
    updatedAt: 1700000002000,
    colors: { primary: '#112233', secondary: '#445566' },
    font: 'space-grotesk',
    watermark: { text: '@acme', position: 'bottom-right', opacity: 60 },
    ...overrides,
  }
}

function baseDeps(overrides: Partial<BridgeDeps> = {}): Partial<BridgeDeps> {
  return {
    listCustomTemplates: vi.fn(async () => []),
    listBrandKits: vi.fn(async () => []),
    listProjects: vi.fn(async () => []),
    getProject: vi.fn(async () => undefined),
    putProject: vi.fn(async (record) => record),
    queryStage: vi.fn(() => null),
    previewPng: vi.fn(async () => 'cHJldmlldw=='),
    renderImageBase64: vi.fn(async () => ({
      base64: 'aW1hZ2U=',
      mimeType: 'image/png' as const,
      width: 1200,
      height: 900,
      bytes: 5,
      blob: new Blob(['image'], { type: 'image/png' }),
    })),
    thumbnailBlob: vi.fn(async () => new Blob(['thumb'], { type: 'image/jpeg' })),
    saveBlob: vi.fn(),
    createObjectURL: vi.fn(() => 'blob:mock-url'),
    revokeObjectURL: vi.fn(),
    randomUUID: vi.fn(() => 'generated-uuid-1'),
    now: vi.fn(() => 1700000005000),
    ...overrides,
  }
}

describe('handleBridgeRequest', () => {
  beforeEach(() => {
    useEditor.getState().newProject()
  })

  describe('list_templates', () => {
    it('returns built-in and custom templates with metadata', async () => {
      const custom = makeCustomTemplate()
      const result = (await handleBridgeRequest(
        { id: '1', tool: 'list_templates' },
        baseDeps({ listCustomTemplates: vi.fn(async () => [custom]) }),
      )) as TemplateSummary[]

      expect(result.length).toBe(TEMPLATES.length + 1)
      const builtin = result.find((t) => t.id === 'app-trio')
      expect(builtin).toEqual({
        id: 'app-trio',
        name: 'App Trio',
        source: 'builtin',
        ratio: '16:9',
        screenCount: 3,
        deviceIds: ['iphone-17-pro', 'iphone-17-pro', 'iphone-17-pro'],
      })
      const listedCustom = result.find((t) => t.id === custom.id)
      expect(listedCustom).toEqual({
        id: 'custom-tpl-1',
        name: 'Brand Hero',
        source: 'custom',
        ratio: '16:9',
        screenCount: 2,
        deviceIds: ['macbook-pro-14', 'iphone-17-pro'],
      })
    })

    it('falls back to built-in templates when custom template storage fails', async () => {
      const result = (await handleBridgeRequest(
        { id: '2', tool: 'list_templates' },
        baseDeps({ listCustomTemplates: vi.fn(async () => Promise.reject(new Error('IndexedDB unavailable'))) }),
      )) as TemplateSummary[]

      expect(result).toHaveLength(TEMPLATES.length)
      expect(result.every((t) => t.source === 'builtin')).toBe(true)
    })
  })

  describe('apply_template', () => {
    it('applies a built-in template while preserving existing screen media and undo history', async () => {
      const initialScreenId = useEditor.getState().screens[0].id
      useEditor.getState().set({
        media: {
          [initialScreenId]: { url: 'blob:existing-screen', size: { width: 1170, height: 2532 }, kind: 'image' },
        },
      })
      const overlayId = useEditor.getState().addOverlay('text')
      useEditor.getState().startEditing(overlayId)

      const result = (await handleBridgeRequest(
        { id: '3', tool: 'apply_template', args: { id: 'cta-left' } },
        baseDeps(),
      )) as { template: { id: string; name: string; source: string }; design: { ratio: string; screens: { id: string; image: string | null }[] } }

      expect(result.template).toEqual({ id: 'cta-left', name: 'CTA Left', source: 'builtin' })
      expect(result.design.ratio).toBe('16:9')
      expect(result.design.screens[0].id).toBe(initialScreenId)
      expect(result.design.screens[0].image).toBe('1170x2532')
      expect(useEditor.getState().canUndo).toBe(true)
      expect(useEditor.getState().editing).toBeNull()
      expect(useEditor.getState().selection).toBeNull()
    })

    it('applies a custom template and resolves saved background and logo blobs', async () => {
      const logo = newOverlay('logo', { src: 'blob:stale-logo', size: { width: 200, height: 80 } })
      const bgBlob = new Blob(['bg'], { type: 'image/png' })
      const logoBlob = new Blob(['logo'], { type: 'image/png' })
      const custom = makeCustomTemplate({
        settings: {
          ...DEFAULT_SETTINGS,
          ratio: '1:1',
          background: { kind: 'image', url: 'blob:stale-bg', blur: 4 },
          screens: [newScreen('ipad-pro-13', 'tpl-s1')],
          overlays: [logo],
        },
        backgroundImage: bgBlob,
        overlayImages: { [logo.id]: logoBlob },
      })
      let counter = 0
      const createObjectURL = vi.fn(() => `blob:fresh-${++counter}`)

      const result = (await handleBridgeRequest(
        { id: '4', tool: 'apply_template', args: { id: custom.id } },
        baseDeps({
          listCustomTemplates: vi.fn(async () => [custom]),
          createObjectURL,
        }),
      )) as { template: { id: string; name: string; source: string }; design: { ratio: string; screens: { deviceId: string }[] } }

      expect(result.template).toEqual({ id: custom.id, name: custom.name, source: 'custom' })
      expect(result.design.ratio).toBe('1:1')
      expect(result.design.screens[0].deviceId).toBe('ipad-pro-13')
      expect(createObjectURL).toHaveBeenCalledTimes(2)
      expect(useEditor.getState().background).toEqual({ kind: 'image', url: 'blob:fresh-1', blur: 4 })
      const appliedLogo = useEditor.getState().overlays[0]
      expect(appliedLogo.kind === 'logo' && appliedLogo.src).toBe('blob:fresh-2')
    })

    it('throws a clear error when template id is missing or unknown', async () => {
      await expect(
        handleBridgeRequest({ id: '5', tool: 'apply_template', args: { id: 'does-not-exist' } }, baseDeps()),
      ).rejects.toThrow('Template not found: does-not-exist')

      await expect(
        handleBridgeRequest({ id: '6', tool: 'apply_template', args: { id: '' } }, baseDeps()),
      ).rejects.toThrow()
    })
  })

  describe('list_brand_kits & apply_brand_kit', () => {
    it('lists saved brand kits without leaking blobs', async () => {
      const kit = makeBrandKit({ logo: { blob: new Blob(['logo']), size: { width: 100, height: 40 } } })
      const result = (await handleBridgeRequest(
        { id: 'bk-1', tool: 'list_brand_kits' },
        baseDeps({ listBrandKits: vi.fn(async () => [kit]) }),
      )) as BrandKitSummary[]

      expect(result).toEqual([
        {
          id: 'kit-1',
          name: 'Acme Brand',
          updatedAt: 1700000002000,
          colors: { primary: '#112233', secondary: '#445566' },
          font: 'space-grotesk',
          hasLogo: true,
        },
      ])
    })

    it('applies a brand kit by id and attaches its logo when present', async () => {
      const kit = makeBrandKit({ logo: { blob: new Blob(['logo']), size: { width: 120, height: 60 } } })
      const createObjectURL = vi.fn(() => 'blob:kit-logo')
      const result = (await handleBridgeRequest(
        { id: 'bk-2', tool: 'apply_brand_kit', args: { id: 'kit-1' } },
        baseDeps({ listBrandKits: vi.fn(async () => [kit]), createObjectURL }),
      )) as { brandKit: { id: string; name: string }; design: { background: { kind: string; from?: string } } }

      expect(result.brandKit).toEqual({ id: 'kit-1', name: 'Acme Brand' })
      expect(result.design.background).toMatchObject({ kind: 'gradient', from: '#112233', to: '#445566' })
      expect(createObjectURL).toHaveBeenCalledTimes(1)
      expect(useEditor.getState().watermark.text).toBe('@acme')
    })

    it('throws when brand kit id is unknown', async () => {
      await expect(
        handleBridgeRequest({ id: 'bk-3', tool: 'apply_brand_kit', args: { id: 'missing' } }, baseDeps()),
      ).rejects.toThrow('Brand kit not found: missing')
    })
  })

  describe('list_projects', () => {
    it('sorts projects newest-first and returns sanitized metadata without blobs', async () => {
      const older = makeProjectRecord({
        id: 'old',
        name: 'Older',
        updatedAt: 1000,
        thumbnail: new Blob(['thumb']),
        backgroundImage: new Blob(['bg']),
        overlayImages: { o1: new Blob(['logo']) },
        screens: [{ id: 's1', media: new Blob(['img']), mediaSize: { width: 100, height: 100 } }],
      })
      const newer = makeProjectRecord({
        id: 'new',
        name: 'Newer',
        updatedAt: 2000,
        settings: {
          ...DEFAULT_SETTINGS,
          ratio: '9:16',
          screens: [newScreen('iphone-17-pro', 's1'), newScreen('iphone-17-pro', 's2')],
        },
      })

      const result = (await handleBridgeRequest(
        { id: '7', tool: 'list_projects' },
        baseDeps({ listProjects: vi.fn(async () => [older, newer]) }),
      )) as ProjectSummary[]

      expect(result).toEqual([
        { id: 'new', name: 'Newer', updatedAt: 2000, ratio: '9:16', screenCount: 2 },
        { id: 'old', name: 'Older', updatedAt: 1000, ratio: '16:9', screenCount: 1 },
      ])
      for (const item of result) {
        expect(Object.keys(item).sort()).toEqual(['id', 'name', 'ratio', 'screenCount', 'updatedAt'])
      }
    })
  })

  describe('load_project', () => {
    it('loads a saved project into the editor store and returns project + design', async () => {
      const record = makeProjectRecord({ id: 'proj-42', name: 'Product Launch' })
      const result = (await handleBridgeRequest(
        { id: '8', tool: 'load_project', args: { id: 'proj-42' } },
        baseDeps({ getProject: vi.fn(async (id) => (id === 'proj-42' ? record : undefined)) }),
      )) as { project: { id: string; name: string }; design: { ratio: string; screens: { deviceId: string }[] } }

      expect(result.project).toEqual({ id: 'proj-42', name: 'Product Launch' })
      expect(result.design.ratio).toBe('16:9')
      expect(result.design.screens[0].deviceId).toBe('iphone-17-pro')
      expect(useEditor.getState().project).toEqual({ id: 'proj-42', name: 'Product Launch' })
    })

    it('throws a clear error when project is not found', async () => {
      await expect(
        handleBridgeRequest({ id: '9', tool: 'load_project', args: { id: 'missing-id' } }, baseDeps()),
      ).rejects.toThrow('Project not found: missing-id')
    })
  })

  describe('save_project', () => {
    it('creates a new project with default Untitled name and best-effort thumbnail', async () => {
      const fakeStage = {} as HTMLElement
      const putProject = vi.fn(async (record: ProjectRecord) => record)
      const toRecord = vi.fn(async (id: string, name: string) => makeProjectRecord({ id, name, updatedAt: 1700000099000 }))
      const thumb = new Blob(['thumb-bytes'], { type: 'image/jpeg' })

      const result = (await handleBridgeRequest(
        { id: '10', tool: 'save_project', args: {} },
        baseDeps({
          queryStage: () => fakeStage,
          putProject,
          toRecord,
          thumbnailBlob: vi.fn(async () => thumb),
          randomUUID: () => 'new-proj-uuid',
        }),
      )) as { id: string; name: string; updatedAt: number }

      expect(result).toEqual({ id: 'new-proj-uuid', name: 'Untitled', updatedAt: 1700000099000 })
      expect(putProject).toHaveBeenCalledTimes(1)
      expect(putProject.mock.calls[0][0].thumbnail).toBe(thumb)
      expect(useEditor.getState().project).toEqual({ id: 'new-proj-uuid', name: 'Untitled' })
    })

    it('updates the currently open project by default, or creates a new one when saveAsNew is true', async () => {
      useEditor.getState().set({ project: { id: 'existing-id', name: 'Existing Name' } })
      const putProject = vi.fn(async (record: ProjectRecord) => record)
      const toRecord = vi.fn(async (id: string, name: string) => makeProjectRecord({ id, name, updatedAt: 1700000100000 }))

      const updated = (await handleBridgeRequest(
        { id: '11', tool: 'save_project', args: { name: '  Renamed Project  ' } },
        baseDeps({ putProject, toRecord }),
      )) as { id: string; name: string; updatedAt: number }

      expect(updated).toEqual({ id: 'existing-id', name: 'Renamed Project', updatedAt: 1700000100000 })
      expect(useEditor.getState().project).toEqual({ id: 'existing-id', name: 'Renamed Project' })

      const forked = (await handleBridgeRequest(
        { id: '12', tool: 'save_project', args: { saveAsNew: true } },
        baseDeps({ putProject, toRecord, randomUUID: () => 'forked-id' }),
      )) as { id: string; name: string; updatedAt: number }

      expect(forked).toEqual({ id: 'forked-id', name: 'Renamed Project', updatedAt: 1700000100000 })
      expect(useEditor.getState().project).toEqual({ id: 'forked-id', name: 'Renamed Project' })
    })

    it('still saves when thumbnail capture fails', async () => {
      const fakeStage = {} as HTMLElement
      const putProject = vi.fn(async (record: ProjectRecord) => record)
      const toRecord = vi.fn(async (id: string, name: string) => makeProjectRecord({ id, name, updatedAt: 1700000200000 }))

      const result = (await handleBridgeRequest(
        { id: '13', tool: 'save_project', args: { name: 'Resilient' } },
        baseDeps({
          queryStage: () => fakeStage,
          thumbnailBlob: vi.fn(async () => Promise.reject(new Error('canvas tainted'))),
          putProject,
          toRecord,
        }),
      )) as { id: string; name: string; updatedAt: number }

      expect(result.name).toBe('Resilient')
      expect(putProject).toHaveBeenCalledTimes(1)
      expect(putProject.mock.calls[0][0].thumbnail).toBeUndefined()
    })
  })

  describe('export_image', () => {
    it('renders the stage with defaults without triggering download when download is false', async () => {
      useEditor.getState().set({ project: { id: 'p1', name: 'Hero Banner' } })
      const fakeStage = {} as HTMLElement
      const saveBlob = vi.fn()
      const renderImageBase64 = vi.fn(async () => ({
        base64: 'cG5nLWRhdGE=',
        mimeType: 'image/png' as const,
        width: 1600,
        height: 1200,
        bytes: 8,
        blob: new Blob(['png-data'], { type: 'image/png' }),
      }))

      const result = (await handleBridgeRequest(
        { id: '14', tool: 'export_image' },
        baseDeps({ queryStage: () => fakeStage, renderImageBase64, saveBlob }),
      )) as ExportImageResult

      expect(renderImageBase64).toHaveBeenCalledWith(fakeStage, 'png', 1)
      expect(saveBlob).not.toHaveBeenCalled()
      expect(result).toEqual({
        base64: 'cG5nLWRhdGE=',
        mimeType: 'image/png',
        filename: 'hero-banner.png',
        width: 1600,
        height: 1200,
        bytes: 8,
      })
      expect('blob' in result).toBe(false)
    })

    it('renders jpeg at 2x scale and triggers browser download when download is true', async () => {
      const fakeStage = {} as HTMLElement
      const blob = new Blob(['jpeg-data'], { type: 'image/jpeg' })
      const saveBlob = vi.fn()
      const renderImageBase64 = vi.fn(async () => ({
        base64: 'anBlZy1kYXRh',
        mimeType: 'image/jpeg' as const,
        width: 2400,
        height: 1800,
        bytes: 9,
        blob,
      }))

      const result = (await handleBridgeRequest(
        { id: '15', tool: 'export_image', args: { format: 'jpeg', scale: 2, download: true } },
        baseDeps({ queryStage: () => fakeStage, renderImageBase64, saveBlob, now: () => 1700000005000 }),
      )) as ExportImageResult

      expect(renderImageBase64).toHaveBeenCalledWith(fakeStage, 'jpeg', 2)
      expect(saveBlob).toHaveBeenCalledWith(blob, 'jpg', undefined)
      expect(result.filename).toBe('monkups-1700000005000.jpg')
      expect(result.mimeType).toBe('image/jpeg')
      expect(result.width).toBe(2400)
      expect(result.height).toBe(1800)
    })

    it('throws when stage is not rendered or args are invalid', async () => {
      await expect(handleBridgeRequest({ id: '16', tool: 'export_image' }, baseDeps())).rejects.toThrow(
        'The stage is not rendered',
      )

      await expect(
        handleBridgeRequest(
          { id: '17', tool: 'export_image', args: { format: 'gif' } },
          baseDeps({ queryStage: () => ({}) as HTMLElement }),
        ),
      ).rejects.toThrow()
    })
  })

  it('rejects unknown tools', async () => {
    await expect(
      handleBridgeRequest({ id: '18', tool: 'nope' as unknown as 'get_design' }, baseDeps()),
    ).rejects.toThrow('Unknown tool nope')
  })
})
