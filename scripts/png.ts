// Writes a Pix to a PNG file (no canvas needed): the artboard and tests use it.
import { deflateSync } from 'node:zlib'
import type { Pix } from '../src/engine/art/pix'

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff
  for (const b of buf) c = CRC[(c ^ b) & 255]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

/** PNG bytes of `p`, each art pixel `scale` x `scale` image pixels. */
export function encodePng(p: Pix, scale = 1): Uint8Array {
  const w = p.w * scale
  const h = p.h * scale
  const raw = new Uint8Array((w * 4 + 1) * h)
  const bytes = new Uint8Array(p.data.buffer)
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1)
    raw[row] = 0
    const sy = Math.floor(y / scale)
    for (let x = 0; x < w; x++) {
      const si = (sy * p.w + Math.floor(x / scale)) * 4
      raw.set(bytes.subarray(si, si + 4), row + 1 + x * 4)
    }
  }
  const ihdr = new Uint8Array(13)
  const v = new DataView(ihdr.buffer)
  v.setUint32(0, w)
  v.setUint32(4, h)
  ihdr.set([8, 6, 0, 0, 0], 8)
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array())]
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0))
  let o = 0
  for (const part of parts) {
    out.set(part, o)
    o += part.length
  }
  return out
}
