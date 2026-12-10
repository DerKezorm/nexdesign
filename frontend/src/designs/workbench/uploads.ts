/**
 * Uploading images: every file has its own row with its name and how
 * far it is; a file nexdesign does not take, a lost connection or a broken file leaves its message in the row and
 * nothing in "Meine Bilder". Rows of finished files go; "Meine Bilder" hears about every new image.
 */
import { ApiError } from '../../api/client'
import { imagesApi, type ImageInfo } from '../api'

/** `limits`: the bounds a refused file went past (`max_mb`, `max_megapixels`), for its sentence. */
export type UploadRow = {
  key: number
  name: string
  part: number
  problem: null | 'refused' | 'pixels' | 'offline' | 'broken'
  limits?: Record<string, unknown>
}

const MAX_BYTES = 50 * 1024 * 1024
const TYPES = /\.(jpe?g|png|webp|heic|heif|svg)$/i
const MIMES = /^image\/(jpeg|png|webp|heic|heif|svg\+xml)$/i

let rows: UploadRow[] = []
let counter = 0
let pastedCount = 0
const listeners = new Set<() => void>()
const imageListeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

export function uploadRows(): UploadRow[] {
  return rows
}

export function onUploads(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** "Meine Bilder" changed (a new image, one deleted or back). */
export function onImages(listener: () => void): () => void {
  imageListeners.add(listener)
  return () => imageListeners.delete(listener)
}

export function imagesChanged(): void {
  for (const listener of [...imageListeners]) listener()
}

export function dismiss(key: number): void {
  rows = rows.filter((row) => row.key !== key)
  emit()
}

function update(key: number, change: Partial<UploadRow>): void {
  rows = rows.map((row) => (row.key === key ? { ...row, ...change } : row))
  emit()
}

/** A name for an image from the clipboard without one: "Eingefügtes Bild", then "… 2", "… 3". */
export function pastedName(t: (key: string, values?: Record<string, unknown>) => string): string {
  pastedCount += 1
  return pastedCount === 1 ? t('workbench.images.pasted') : t('workbench.images.pastedN', { n: pastedCount })
}

/** Whether nexdesign takes the file at all: its kind and its size. */
export function accepted(file: Blob, name: string): boolean {
  return file.size <= MAX_BYTES && file.size > 0 && (TYPES.test(name) || MIMES.test(file.type))
}

/** Uploads one file; resolves with the new image, or null when it did not come (its row says why). */
export async function uploadOne(file: Blob, name: string): Promise<ImageInfo | null> {
  counter += 1
  const key = counter
  rows = [...rows, { key, name, part: 0, problem: null }]
  emit()
  if (!accepted(file, name)) {
    update(key, { problem: 'refused', limits: { max_mb: MAX_BYTES / (1024 * 1024) } })
    return null
  }
  // A name without an ending the server can read the kind from: the bytes decide anyway.
  try {
    const info = await imagesApi.upload(file, name, (part) => update(key, { part }))
    dismiss(key)
    imagesChanged()
    return info
  } catch (error) {
    const code = error instanceof ApiError ? error.code : ''
    const status = error instanceof ApiError ? error.status : 0
    const values = error instanceof ApiError ? error.values : {}
    if (code === 'image_refused' && values.max_megapixels != null) update(key, { problem: 'pixels', limits: values })
    // Only the image route's own refusal names the bound for images; the guard in front of every route names its own.
    else if (code === 'image_refused' || status === 413 || status === 415) {
      update(key, { problem: 'refused', limits: { max_mb: MAX_BYTES / (1024 * 1024), ...(code === 'image_refused' ? values : {}) } })
    }
    else update(key, { problem: code === 'image_broken' || status === 422 ? 'broken' : 'offline' })
    return null
  }
}
