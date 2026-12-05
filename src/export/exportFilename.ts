const MAX_SLUG_LENGTH = 64

/**
 * Builds an export filename from a project name and extension.
 * Falls back to `monkups-<timestamp>.<ext>` when the name is empty, `'Untitled'`, or has no ASCII alphanumeric characters.
 */
export function exportFilename(projectName: string | null | undefined, extension: string, now = Date.now()): string {
  const ext = extension.replace(/^\.+/, '')
  const trimmed = projectName?.trim() ?? ''
  if (!trimmed || trimmed.toLowerCase() === 'untitled') return `monkups-${now}.${ext}`
  const slug = trimmed
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, '')
  return slug ? `${slug}.${ext}` : `monkups-${now}.${ext}`
}
