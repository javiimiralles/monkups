import { z } from 'zod'

export const ApplyTemplateSchema = z.strictObject({
  id: z.string().min(1).describe('Template id from list_templates'),
})

export const ApplyBrandKitSchema = z.strictObject({
  id: z.string().min(1).describe('Brand kit id from list_brand_kits'),
})

export const LoadProjectSchema = z.strictObject({
  id: z.string().min(1).describe('Project id from list_projects'),
})

export const SaveProjectSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .describe('Project name; defaults to the currently open project name or Untitled'),
  saveAsNew: z
    .boolean()
    .optional()
    .describe('When true, saves as a new project entry instead of overwriting the currently open project'),
})

export const ExportImageSchema = z.strictObject({
  format: z.enum(['png', 'jpeg', 'webp']).default('png').describe('Output image format'),
  scale: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1).describe('Pixel scale multiplier (1, 2, or 3)'),
  download: z.boolean().default(false).describe('Also trigger a browser download in the open tab'),
  outputPath: z
    .string()
    .min(1)
    .max(260)
    .optional()
    .describe('Optional workspace-relative file path where the Vite dev server writes the exported image'),
})

export type ApplyTemplateInput = z.infer<typeof ApplyTemplateSchema>
export type ApplyBrandKitInput = z.infer<typeof ApplyBrandKitSchema>
export type LoadProjectInput = z.infer<typeof LoadProjectSchema>
export type SaveProjectInput = z.infer<typeof SaveProjectSchema>
export type ExportImageInput = z.infer<typeof ExportImageSchema>
export type ExportImageFormat = ExportImageInput['format']
export type ExportImageScale = ExportImageInput['scale']
