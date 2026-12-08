import { describe, expect, it } from 'vitest'
import { buildZipBytes, crc32, createZip } from '../zip'

const utf8 = (text: string) => new TextEncoder().encode(text)
const decodeUtf8 = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

type ParsedZipEntry = {
  name: string
  data: Uint8Array
  crc: number
  method: number
  flags: number
  localOffset: number
}

/** Minimal spec-level ZIP reader used to verify structural integrity of generated archives. */
function parseZip(bytes: Uint8Array): { entries: ParsedZipEntry[]; eocdCount: number; cdOffset: number; cdSize: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

  // Locate EOCD at the end of the archive (no comment -> last 22 bytes).
  const eocdOffset = bytes.byteLength - 22
  expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50) // PK\x05\x06

  const diskEntries = view.getUint16(eocdOffset + 8, true)
  const totalEntries = view.getUint16(eocdOffset + 10, true)
  expect(diskEntries).toBe(totalEntries)

  const cdSize = view.getUint32(eocdOffset + 12, true)
  const cdOffset = view.getUint32(eocdOffset + 16, true)
  expect(cdOffset + cdSize).toBe(eocdOffset)

  const entries: ParsedZipEntry[] = []
  let pos = cdOffset
  for (let i = 0; i < totalEntries; i++) {
    // Central directory file header signature PK\x01\x02
    expect(view.getUint32(pos, true)).toBe(0x02014b50)
    const flags = view.getUint16(pos + 8, true)
    const method = view.getUint16(pos + 10, true)
    const crc = view.getUint32(pos + 16, true)
    const compressedSize = view.getUint32(pos + 20, true)
    const uncompressedSize = view.getUint32(pos + 24, true)
    const nameLen = view.getUint16(pos + 28, true)
    const extraLen = view.getUint16(pos + 30, true)
    const commentLen = view.getUint16(pos + 32, true)
    const localOffset = view.getUint32(pos + 42, true)

    expect(compressedSize).toBe(uncompressedSize)

    const cdName = decodeUtf8(bytes.subarray(pos + 46, pos + 46 + nameLen))
    pos += 46 + nameLen + extraLen + commentLen

    // Cross-check the local file header at localOffset (signature PK\x03\x04)
    expect(view.getUint32(localOffset, true)).toBe(0x04034b50)
    expect(view.getUint16(localOffset + 6, true)).toBe(flags)
    expect(view.getUint16(localOffset + 8, true)).toBe(method)
    expect(view.getUint32(localOffset + 14, true)).toBe(crc)
    expect(view.getUint32(localOffset + 18, true)).toBe(compressedSize)
    expect(view.getUint32(localOffset + 22, true)).toBe(uncompressedSize)

    const localNameLen = view.getUint16(localOffset + 26, true)
    const localExtraLen = view.getUint16(localOffset + 28, true)
    const localName = decodeUtf8(bytes.subarray(localOffset + 30, localOffset + 30 + localNameLen))
    expect(localName).toBe(cdName)

    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    const data = bytes.slice(dataStart, dataStart + uncompressedSize)
    expect(crc32(data)).toBe(crc)

    entries.push({ name: cdName, data, crc, method, flags, localOffset })
  }

  expect(pos).toBe(eocdOffset)
  return { entries, eocdCount: totalEntries, cdOffset, cdSize }
}

describe('crc32', () => {
  it('matches standard IEEE 802.3 CRC-32 test vectors', () => {
    expect(crc32(new Uint8Array(0))).toBe(0x00000000)
    expect(crc32(utf8('123456789'))).toBe(0xcbf43926)
    expect(crc32(utf8('The quick brown fox jumps over the lazy dog'))).toBe(0x414fa339)
  })
})

describe('buildZipBytes & createZip', () => {
  it('writes valid PK signatures, CRC-32, and extracts single-entry payload cleanly', () => {
    const payload = utf8('hello monkups')
    const bytes = buildZipBytes([{ name: 'hello.txt', data: payload }])

    // Local header PK\x03\x04 at offset 0
    expect([...bytes.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04])
    // EOCD PK\x05\x06 at the tail
    expect([...bytes.subarray(bytes.length - 22, bytes.length - 18)]).toEqual([0x50, 0x4b, 0x05, 0x06])

    const parsed = parseZip(bytes)
    expect(parsed.eocdCount).toBe(1)
    expect(parsed.entries[0].name).toBe('hello.txt')
    expect(parsed.entries[0].method).toBe(0)
    expect(parsed.entries[0].flags).toBe(0x0800)
    expect(parsed.entries[0].localOffset).toBe(0)
    expect(parsed.entries[0].crc).toBe(crc32(payload))
    expect(decodeUtf8(parsed.entries[0].data)).toBe('hello monkups')
  })

  it('tracks accurate local header offsets and preserves binary payloads across multiple entries', () => {
    const pngStub = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0x42])
    const jpgStub = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46])
    const empty = new Uint8Array(0)

    const bytes = buildZipBytes([
      { name: 'my-app-og-1200x630.png', data: pngStub },
      { name: 'my-app-x-post-1600x900.jpg', data: jpgStub },
      { name: 'empty.bin', data: empty },
    ])

    const parsed = parseZip(bytes)
    expect(parsed.eocdCount).toBe(3)
    expect(parsed.entries.map((e) => e.name)).toEqual([
      'my-app-og-1200x630.png',
      'my-app-x-post-1600x900.jpg',
      'empty.bin',
    ])

    // Verify exact cumulative offsets: 30 + nameLen + dataLen
    const expectedOffset1 = 30 + utf8('my-app-og-1200x630.png').length + pngStub.length
    const expectedOffset2 = expectedOffset1 + 30 + utf8('my-app-x-post-1600x900.jpg').length + jpgStub.length
    expect(parsed.entries[0].localOffset).toBe(0)
    expect(parsed.entries[1].localOffset).toBe(expectedOffset1)
    expect(parsed.entries[2].localOffset).toBe(expectedOffset2)

    expect([...parsed.entries[0].data]).toEqual([...pngStub])
    expect([...parsed.entries[1].data]).toEqual([...jpgStub])
    expect([...parsed.entries[2].data]).toEqual([])
  })

  it('supports UTF-8 filenames and produces a valid empty archive when given no entries', () => {
    const emptyArchive = buildZipBytes([])
    expect(emptyArchive.byteLength).toBe(22)
    expect(parseZip(emptyArchive).eocdCount).toBe(0)

    const utf8Archive = buildZipBytes([{ name: 'café-1200×630.png', data: utf8('ok') }])
    const parsed = parseZip(utf8Archive)
    expect(parsed.entries[0].name).toBe('café-1200×630.png')
    expect(parsed.entries[0].flags & 0x0800).toBe(0x0800)
  })

  it('returns an application/zip Blob with identical bytes via createZip', async () => {
    const entries = [
      { name: 'a.png', data: utf8('aaa') },
      { name: 'b.png', data: utf8('bbbbbb') },
    ]
    const blob = createZip(entries)
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.type).toBe('application/zip')

    const bytes = new Uint8Array(await blob.arrayBuffer())
    const parsed = parseZip(bytes)
    expect(parsed.eocdCount).toBe(2)
    expect(decodeUtf8(parsed.entries[0].data)).toBe('aaa')
    expect(decodeUtf8(parsed.entries[1].data)).toBe('bbbbbb')
  })
})
