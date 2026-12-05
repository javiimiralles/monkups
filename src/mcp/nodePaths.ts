import path from 'node:path'

const DRIVE_LETTER_RE = /^[a-zA-Z]:/

/**
 * Resolves a workspace-relative output path strictly inside `rootDir`.
 * Rejects absolute paths, drive-letter paths, UNC paths, null bytes, and directory traversal outside `rootDir`.
 */
export function resolveSafeOutputPath(rootDir: string, outputPath: string): string {
  if (!rootDir || !rootDir.trim()) {
    throw new Error('Workspace root directory is required')
  }
  if (typeof outputPath !== 'string' || !outputPath.trim()) {
    throw new Error('Output path must be a non-empty relative path')
  }
  if (outputPath.includes('\0')) {
    throw new Error('Output path must not contain null bytes')
  }
  if (DRIVE_LETTER_RE.test(outputPath)) {
    throw new Error('Output path must be relative (drive-letter paths are not allowed)')
  }
  if (
    outputPath.startsWith('/') ||
    outputPath.startsWith('\\') ||
    path.isAbsolute(outputPath) ||
    path.win32.isAbsolute(outputPath) ||
    path.posix.isAbsolute(outputPath)
  ) {
    throw new Error('Output path must be relative to the workspace root')
  }

  // Normalize Windows separators so backslash traversal (e.g. ..\outside.png) is rejected on POSIX too.
  const normalized = outputPath.replaceAll('\\', '/')
  const resolvedRoot = path.resolve(rootDir)
  const resolvedTarget = path.resolve(resolvedRoot, normalized)
  const rel = path.relative(resolvedRoot, resolvedTarget)

  if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || rel.startsWith('../') || rel.startsWith('..\\') || path.isAbsolute(rel)) {
    throw new Error('Output path must stay within the workspace root')
  }

  return resolvedTarget
}
