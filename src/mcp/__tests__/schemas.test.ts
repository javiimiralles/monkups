import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveSafeOutputPath } from '../nodePaths'
import { ApplyTemplateSchema, ExportImageSchema, LoadProjectSchema, SaveProjectSchema } from '../schemas'

describe('MCP input schemas', () => {
  describe('ApplyTemplateSchema', () => {
    it('accepts a non-empty template id', () => {
      expect(ApplyTemplateSchema.parse({ id: 'glass-ocean' })).toEqual({ id: 'glass-ocean' })
    })

    it('rejects empty, missing, or unknown fields', () => {
      expect(() => ApplyTemplateSchema.parse({ id: '' })).toThrow()
      expect(() => ApplyTemplateSchema.parse({})).toThrow()
      expect(() => ApplyTemplateSchema.parse({ id: 'glass-ocean', extra: true })).toThrow()
    })
  })

  describe('LoadProjectSchema', () => {
    it('accepts a non-empty project id', () => {
      expect(LoadProjectSchema.parse({ id: 'proj-1' })).toEqual({ id: 'proj-1' })
    })

    it('rejects empty, missing, or unknown fields', () => {
      expect(() => LoadProjectSchema.parse({ id: '' })).toThrow()
      expect(() => LoadProjectSchema.parse({})).toThrow()
      expect(() => LoadProjectSchema.parse({ id: 'proj-1', foo: 'bar' })).toThrow()
    })
  })

  describe('SaveProjectSchema', () => {
    it('accepts an empty object and trims name', () => {
      expect(SaveProjectSchema.parse({})).toEqual({})
      expect(SaveProjectSchema.parse({ name: '  Launch Hero  ', saveAsNew: true })).toEqual({
        name: 'Launch Hero',
        saveAsNew: true,
      })
    })

    it('enforces name length bounds and rejects whitespace-only names or extra keys', () => {
      expect(() => SaveProjectSchema.parse({ name: '   ' })).toThrow()
      expect(() => SaveProjectSchema.parse({ name: '' })).toThrow()
      expect(() => SaveProjectSchema.parse({ name: 'a'.repeat(121) })).toThrow()
      expect(SaveProjectSchema.parse({ name: 'a'.repeat(120) }).name).toHaveLength(120)
      expect(() => SaveProjectSchema.parse({ saveAsNew: 'yes' })).toThrow()
      expect(() => SaveProjectSchema.parse({ name: 'Valid', extra: 1 })).toThrow()
    })
  })

  describe('ExportImageSchema', () => {
    it('applies defaults for omitted fields', () => {
      expect(ExportImageSchema.parse({})).toEqual({
        format: 'png',
        scale: 1,
        download: false,
      })
    })

    it('accepts valid format, scale, download, and outputPath values', () => {
      expect(
        ExportImageSchema.parse({
          format: 'webp',
          scale: 2,
          download: true,
          outputPath: 'exports/hero.webp',
        }),
      ).toEqual({
        format: 'webp',
        scale: 2,
        download: true,
        outputPath: 'exports/hero.webp',
      })
      expect(ExportImageSchema.parse({ format: 'jpeg', scale: 1 }).format).toBe('jpeg')
      expect(ExportImageSchema.parse({ format: 'png', scale: 3 }).scale).toBe(3)
    })

    it('rejects unsupported formats, scales, outputPath bounds, and extra keys', () => {
      expect(() => ExportImageSchema.parse({ format: 'gif' })).toThrow()
      expect(() => ExportImageSchema.parse({ format: 'mp4' })).toThrow()
      expect(() => ExportImageSchema.parse({ scale: 4 })).toThrow()
      expect(() => ExportImageSchema.parse({ scale: 0 })).toThrow()
      expect(() => ExportImageSchema.parse({ scale: 1.5 })).toThrow()
      expect(() => ExportImageSchema.parse({ outputPath: '' })).toThrow()
      expect(() => ExportImageSchema.parse({ outputPath: 'a'.repeat(261) })).toThrow()
      expect(() => ExportImageSchema.parse({ format: 'png', unknown: true })).toThrow()
    })
  })
})

describe('resolveSafeOutputPath', () => {
  const rootDir = path.resolve('workspace-root')

  it('resolves valid workspace-relative paths inside rootDir', () => {
    expect(resolveSafeOutputPath(rootDir, 'mockup.png')).toBe(path.resolve(rootDir, 'mockup.png'))
    expect(resolveSafeOutputPath(rootDir, 'exports/hero/shot.webp')).toBe(path.resolve(rootDir, 'exports/hero/shot.webp'))
    expect(resolveSafeOutputPath(rootDir, 'exports/sub/../final.png')).toBe(path.resolve(rootDir, 'exports/final.png'))
  })

  it('rejects empty paths, whitespace, and null bytes', () => {
    expect(() => resolveSafeOutputPath('', 'mockup.png')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, '')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, '   ')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, 'exports/shot\0.png')).toThrow()
  })

  it('rejects POSIX absolute, Windows drive-letter, and UNC paths', () => {
    expect(() => resolveSafeOutputPath(rootDir, '/etc/passwd')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, '/tmp/out.png')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, 'C:\\temp\\out.png')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, 'C:/temp/out.png')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, 'd:relative-drive.png')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, '\\\\server\\share\\out.png')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, '\\out.png')).toThrow()
  })

  it('rejects parent directory traversal and root directory targets', () => {
    expect(() => resolveSafeOutputPath(rootDir, '..')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, '../outside.png')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, '..\\outside.png')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, 'exports/../../outside.png')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, 'exports\\..\\..\\outside.png')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, '../workspace-root-evil/out.png')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, '.')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, './')).toThrow()
    expect(() => resolveSafeOutputPath(rootDir, 'sub/..')).toThrow()
  })
})
