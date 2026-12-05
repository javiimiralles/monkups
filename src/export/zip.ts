/**
 * Zero-dependency ZIP archive builder using the standard Store (method 0) format.
 * Produces valid PKWARE ZIP archives with IEEE 802.3 CRC-32 checksums and UTF-8 filenames.
 */

export type ZipEntry = {
  name: string
  data: Uint8Array
  modifiedAt?: Date
}

const LOCAL_FILE_HEADER_SIG = 0x04034b50
const CENTRAL_DIR_HEADER_SIG = 0x02014b50
const END_OF_CENTRAL_DIR_SIG = 0x06054b50

const VERSION_NEEDED = 20
const UTF8_FLAG = 0x0800
const METHOD_STORE = 0

const LOCAL_HEADER_SIZE = 30
const CENTRAL_HEADER_SIZE = 46
const EOCD_SIZE = 22

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

/** Computes the standard IEEE 802.3 CRC-32 checksum of `data`. */
export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function dosDateTime(date: Date): { time: number; date: number } {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()))
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hours = date.getHours()
  const minutes = date.getMinutes()
  const seconds = date.getSeconds()

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | ((seconds >> 1) & 0x1f)
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f)
  return { time: dosTime, date: dosDate }
}

const encoder = new TextEncoder()

/** Serializes `entries` into a standard uncompressed (Store) ZIP archive byte array. */
export function buildZipBytes(entries: readonly ZipEntry[]): Uint8Array<ArrayBuffer> {
  const now = new Date()
  const prepared = entries.map((entry) => {
    const nameBytes = encoder.encode(entry.name)
    const { time, date } = dosDateTime(entry.modifiedAt ?? now)
    return {
      nameBytes,
      data: entry.data,
      crc: crc32(entry.data),
      time,
      date,
      localOffset: 0,
    }
  })

  let localSectionSize = 0
  let centralDirSize = 0
  for (const item of prepared) {
    item.localOffset = localSectionSize
    localSectionSize += LOCAL_HEADER_SIZE + item.nameBytes.byteLength + item.data.byteLength
    centralDirSize += CENTRAL_HEADER_SIZE + item.nameBytes.byteLength
  }

  const totalSize = localSectionSize + centralDirSize + EOCD_SIZE
  const buffer = new ArrayBuffer(totalSize)
  const out = new Uint8Array(buffer)
  const view = new DataView(buffer)

  let offset = 0

  // Local file headers + file data
  for (const item of prepared) {
    view.setUint32(offset, LOCAL_FILE_HEADER_SIG, true)
    view.setUint16(offset + 4, VERSION_NEEDED, true)
    view.setUint16(offset + 6, UTF8_FLAG, true)
    view.setUint16(offset + 8, METHOD_STORE, true)
    view.setUint16(offset + 10, item.time, true)
    view.setUint16(offset + 12, item.date, true)
    view.setUint32(offset + 14, item.crc, true)
    view.setUint32(offset + 18, item.data.byteLength, true)
    view.setUint32(offset + 22, item.data.byteLength, true)
    view.setUint16(offset + 26, item.nameBytes.byteLength, true)
    view.setUint16(offset + 28, 0, true)
    offset += LOCAL_HEADER_SIZE

    out.set(item.nameBytes, offset)
    offset += item.nameBytes.byteLength

    out.set(item.data, offset)
    offset += item.data.byteLength
  }

  const centralDirOffset = offset

  // Central directory headers
  for (const item of prepared) {
    view.setUint32(offset, CENTRAL_DIR_HEADER_SIG, true)
    view.setUint16(offset + 4, VERSION_NEEDED, true)
    view.setUint16(offset + 6, VERSION_NEEDED, true)
    view.setUint16(offset + 8, UTF8_FLAG, true)
    view.setUint16(offset + 10, METHOD_STORE, true)
    view.setUint16(offset + 12, item.time, true)
    view.setUint16(offset + 14, item.date, true)
    view.setUint32(offset + 16, item.crc, true)
    view.setUint32(offset + 20, item.data.byteLength, true)
    view.setUint32(offset + 24, item.data.byteLength, true)
    view.setUint16(offset + 28, item.nameBytes.byteLength, true)
    view.setUint16(offset + 30, 0, true) // extra field length
    view.setUint16(offset + 32, 0, true) // file comment length
    view.setUint16(offset + 34, 0, true) // disk number start
    view.setUint16(offset + 36, 0, true) // internal file attributes
    view.setUint32(offset + 38, 0, true) // external file attributes
    view.setUint32(offset + 42, item.localOffset, true)
    offset += CENTRAL_HEADER_SIZE

    out.set(item.nameBytes, offset)
    offset += item.nameBytes.byteLength
  }

  // End of central directory record
  view.setUint32(offset, END_OF_CENTRAL_DIR_SIG, true)
  view.setUint16(offset + 4, 0, true)
  view.setUint16(offset + 6, 0, true)
  view.setUint16(offset + 8, prepared.length, true)
  view.setUint16(offset + 10, prepared.length, true)
  view.setUint32(offset + 12, centralDirSize, true)
  view.setUint32(offset + 16, centralDirOffset, true)
  view.setUint16(offset + 20, 0, true)

  return out
}

/** Packs `entries` into a downloadable `application/zip` Blob. */
export function createZip(entries: readonly ZipEntry[]): Blob {
  return new Blob([buildZipBytes(entries)], { type: 'application/zip' })
}
