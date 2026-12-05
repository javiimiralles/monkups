declare module 'node:path' {
  export const sep: string
  export function resolve(...paths: string[]): string
  export function relative(from: string, to: string): string
  export function dirname(p: string): string
  export function isAbsolute(p: string): boolean
  export const win32: {
    isAbsolute(p: string): boolean
  }
  export const posix: {
    isAbsolute(p: string): boolean
  }
  const path: {
    sep: string
    resolve: typeof resolve
    relative: typeof relative
    dirname: typeof dirname
    isAbsolute: typeof isAbsolute
    win32: typeof win32
    posix: typeof posix
  }
  export default path
}

declare module 'node:fs/promises' {
  export function mkdir(path: string, options?: { recursive?: boolean }): Promise<string | undefined>
  export function writeFile(path: string, data: Uint8Array | string): Promise<void>
}
