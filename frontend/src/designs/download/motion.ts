/**
 * Moving downloads: MP4 (H.264, 30 frames a second, 720p or 1080p) and GIF (15 frames a second, 50, 75 or 100 %,
 * optionally see-through), made in the browser like the other downloads. Every frame is drawn by ``drawMoment``, the
 * function that also plays the design in the editor, so the file shows what the preview showed. Where the browser
 * cannot write H.264 the video comes as WebM (VP9 or VP8); where it has no ``VideoEncoder`` at all (WebCodecs), only the
 * GIF is offered. Less motion asked by the system does not count here: a download always moves.
 */
import { applyPalette, GIFEncoder, quantize, type Format } from 'gifenc'

import { pagePx, type DesignDocument, type Page } from '../model'
import { showOf, type Show } from '../present/animation'
import { drawMoment, type MomentPages, type Scratch } from '../present/frames'
import { fileName, type Made } from './files'
import { canvas, pixelWidth, prepare, visible, type Size } from './render'

export const VIDEO_FPS = 30
export const GIF_FPS = 15
export const MAX_VIDEO_MS = 10 * 60 * 1000
export const MAX_GIF_MS = 60 * 1000
/** The long side of a GIF at 100 %. */
const GIF_LONG = 1080
/** Videos stay below what common decoders take. */
const VIDEO_LONG = 4096

export type VideoQuality = 720 | 1080
export type GifScale = 50 | 75 | 100
export type Progress = (part: number) => void
type Stop = () => boolean

export class Stopped extends Error {}

/** The chosen pages as a show, with the elements a download draws (hidden or beside the page left out). */
export function showFor(doc: DesignDocument, pages: number[]): { show: Show; from: MomentPages } {
  const size = pagePx(doc.format)
  const chosen: Page[] = pages.map((index) => doc.pages[index]).filter(Boolean)
  const lists = chosen.map((page) => visible(page, size))
  return { show: showOf(chosen.map((page, index) => ({ ...page, elements: lists[index] }))), from: { pages: chosen, lists, size } }
}

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2)

/** Video size: the short side is the quality (720 or 1080 pixels), even numbers as H.264 wants them. */
export function videoSize(size: Size, quality: VideoQuality): { width: number; height: number } {
  let k = quality / Math.min(size.width, size.height)
  k = Math.min(k, VIDEO_LONG / Math.max(size.width, size.height))
  return { width: even(size.width * k), height: even(size.height * k) }
}

/** GIF size: the page in its pixels (150 dpi for print formats), the long side at most 1080, times the scale. */
export function gifSize(format: DesignDocument['format'], size: Size, scale: GifScale): { width: number; height: number } {
  const width = pixelWidth(format, size, 1)
  const height = (width * size.height) / size.width
  const k = Math.min(1, GIF_LONG / Math.max(width, height)) * (scale / 100)
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}

export function frameCount(total: number, fps: number): number {
  return Math.max(1, Math.round((total * fps) / 1000))
}

/** GIF delays are hundredths of a second: they alternate so the whole lasts as long as the show (15 fps: 70, 60, 70 …). */
export function gifDelays(count: number, fps: number): number[] {
  return Array.from({ length: count }, (_, index) => (Math.round(((index + 1) * 100) / fps) - Math.round((index * 100) / fps)) * 10)
}

/** Lets the page breathe between two frames without the 4 ms of a timer. */
function breathe(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof MessageChannel === 'undefined') {
      setTimeout(resolve, 0)
      return
    }
    const channel = new MessageChannel()
    channel.port1.onmessage = () => resolve()
    channel.port2.postMessage(0)
  })
}

// ---- What the browser can --------------------------------------------------------------------------------------------

export type VideoPlan = { container: 'mp4' | 'webm'; codec: string; config: VideoEncoderConfig }

/** H.264 levels by the macroblocks of a frame they take (4.0, 5.0, 5.1, 5.2). */
const LEVELS: [number, string][] = [
  [8192, '28'],
  [22080, '32'],
  [36864, '33'],
  [36864, '34'],
]

function avcCodecs(width: number, height: number): string[] {
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16)
  const levels = LEVELS.filter(([most]) => most >= blocks).map(([, level]) => level)
  const out: string[] = []
  for (const profile of ['6400', '4d00', '4200']) for (const level of levels) out.push(`avc1.${profile}${level}`)
  return out
}

/** The best way this browser writes a video of this size: MP4 with H.264, else WebM, else null. */
export async function videoPlan(width: number, height: number): Promise<VideoPlan | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null
  const bitrate = Math.round(width * height * VIDEO_FPS * 0.13)
  const base = { width, height, bitrate, framerate: VIDEO_FPS }
  const tries: { container: 'mp4' | 'webm'; codec: string; config: VideoEncoderConfig }[] = [
    ...avcCodecs(width, height).map((codec) => ({ container: 'mp4' as const, codec, config: { ...base, codec, avc: { format: 'avc' as const } } })),
    { container: 'webm', codec: 'V_VP9', config: { ...base, codec: 'vp09.00.40.08' } },
    { container: 'webm', codec: 'V_VP8', config: { ...base, codec: 'vp8' } },
  ]
  for (const one of tries) {
    try {
      const answer = await VideoEncoder.isConfigSupported(one.config)
      if (answer.supported) return one
    } catch {
      // A codec string the browser does not know: try the next.
    }
  }
  return null
}

// ---- Video ----------------------------------------------------------------------------------------------------------

export async function makeVideo(doc: DesignDocument, name: string, pages: number[], quality: VideoQuality, progress: Progress, stop: Stop): Promise<Made> {
  const { show, from } = showFor(doc, pages)
  const { width, height } = videoSize(from.size, quality)
  const plan = await videoPlan(width, height)
  if (!plan) throw new Error('no video encoder')
  const images = await prepare(from.pages)
  if (stop()) throw new Stopped()
  const picture = canvas(width, height)
  const ctx = picture.getContext('2d', { alpha: false }) as CanvasRenderingContext2D | null
  if (!ctx) throw new Error('canvas')
  const scratch: Scratch = { a: null, b: null }
  let failure: unknown = null
  let finish: () => Blob
  let add: (chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata) => void
  if (plan.container === 'mp4') {
    const { Muxer, ArrayBufferTarget } = await import('mp4-muxer')
    const target = new ArrayBufferTarget()
    const muxer = new Muxer({ target, video: { codec: 'avc', width, height, frameRate: VIDEO_FPS }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' })
    add = (chunk, meta) => muxer.addVideoChunk(chunk, meta)
    finish = () => {
      muxer.finalize()
      return new Blob([target.buffer], { type: 'video/mp4' })
    }
  } else {
    const { Muxer, ArrayBufferTarget } = await import('webm-muxer')
    const target = new ArrayBufferTarget()
    const muxer = new Muxer({ target, video: { codec: plan.codec, width, height, frameRate: VIDEO_FPS }, firstTimestampBehavior: 'offset' })
    add = (chunk, meta) => muxer.addVideoChunk(chunk, meta)
    finish = () => {
      muxer.finalize()
      return new Blob([target.buffer], { type: 'video/webm' })
    }
  }
  const encoder = new VideoEncoder({
    output: (chunk, meta) => add(chunk, meta),
    error: (error) => {
      failure = error
    },
  })
  encoder.configure(plan.config)
  const count = frameCount(show.total, VIDEO_FPS)
  const step = 1_000_000 / VIDEO_FPS
  try {
    for (let index = 0; index < count; index++) {
      if (stop()) throw new Stopped()
      if (failure) throw failure
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, width, height)
      drawMoment(ctx, show, from, (index * 1000) / VIDEO_FPS, width, height, { quality: 'full', editing: false, images }, scratch)
      const frame = new VideoFrame(picture, { timestamp: Math.round(index * step), duration: Math.round(step) })
      encoder.encode(frame, { keyFrame: index % (VIDEO_FPS * 2) === 0 })
      frame.close()
      while (encoder.encodeQueueSize > 4) await breathe()
      progress((index + 1) / count)
      await breathe()
    }
    await encoder.flush()
    if (failure) throw failure
    const blob = finish()
    return { blob, name: `${fileName(name)}.${plan.container}` }
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}

// ---- GIF ------------------------------------------------------------------------------------------------------------

export async function makeGif(doc: DesignDocument, name: string, pages: number[], scale: GifScale, transparent: boolean, progress: Progress, stop: Stop): Promise<Made> {
  const { show, from } = showFor(doc, pages)
  const { width, height } = gifSize(doc.format, from.size, scale)
  const images = await prepare(from.pages)
  if (stop()) throw new Stopped()
  const picture = canvas(width, height)
  const ctx = picture.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | null
  if (!ctx) throw new Error('canvas')
  const scratch: Scratch = { a: null, b: null }
  const count = frameCount(show.total, GIF_FPS)
  const delays = gifDelays(count, GIF_FPS)
  const format: Format = transparent ? 'rgba4444' : 'rgb565'
  const gif = GIFEncoder()
  for (let index = 0; index < count; index++) {
    if (stop()) throw new Stopped()
    drawMoment(ctx, show, from, (index * 1000) / GIF_FPS, width, height, { quality: 'full', editing: false, images, background: !transparent }, scratch)
    const { data } = ctx.getImageData(0, 0, width, height)
    const palette = quantize(data, 256, transparent ? { format, oneBitAlpha: true } : { format })
    const indexed = applyPalette(data, palette, format)
    const clear = transparent ? palette.findIndex((color) => color[3] === 0) : -1
    gif.writeFrame(indexed, width, height, { palette, delay: delays[index], repeat: 0, ...(clear >= 0 ? { transparent: true, transparentIndex: clear, dispose: 2 } : {}) })
    progress((index + 1) / count)
    await breathe()
  }
  gif.finish()
  return { blob: new Blob([gif.bytes() as Uint8Array<ArrayBuffer>], { type: 'image/gif' }), name: `${fileName(name)}.gif` }
}
