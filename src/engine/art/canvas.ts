// Turns a Pix into something the browser can draw. Page-only (needs a canvas).
import type { Pix } from './pix'

export type Canvas = HTMLCanvasElement | OffscreenCanvas

export function makeCanvas(w: number, h: number): Canvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

export function pixToCanvas(p: Pix, into?: Canvas): Canvas {
  const c = into ?? makeCanvas(p.w, p.h)
  const ctx = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
  const img = new ImageData(new Uint8ClampedArray(p.data.buffer as ArrayBuffer, p.data.byteOffset, p.w * p.h * 4), p.w, p.h)
  ctx.putImageData(img, 0, 0)
  return c
}

/** A data URL of a Pix, for <img> tags (portraits, item icons). */
export function pixToDataUrl(p: Pix, scale = 1): string {
  const c = document.createElement('canvas')
  c.width = p.w * scale
  c.height = p.h * scale
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(pixToCanvas(p) as CanvasImageSource, 0, 0, c.width, c.height)
  return c.toDataURL()
}
