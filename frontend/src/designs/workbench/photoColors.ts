/**
 * "Farben aus Fotos" in the colour fields: the main colours of every picture on the page, read once from its small
 * version and kept for the session. The colour fields read them from the workbench through a context.
 */
import { createContext, useEffect, useMemo, useState } from 'react'

import type { Element } from '../model'
import { imageLoaded } from '../render/assets'
import { dominantColors } from './colors'

export type PhotoColors = { id: string; colors: string[] }[]

export const PhotoColorsContext = createContext<PhotoColors>([])

const found = new Map<string, string[]>()
const asked = new Map<string, Promise<string[]>>()
const SIDE = 48

function read(id: string): Promise<string[]> {
  let promise = asked.get(id)
  if (!promise) {
    promise = imageLoaded(id, 'thumb').then((image) => {
      if (!image) return []
      try {
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, SIDE / Math.max(image.naturalWidth || SIDE, image.naturalHeight || SIDE))
        canvas.width = Math.max(1, Math.round((image.naturalWidth || SIDE) * scale))
        canvas.height = Math.max(1, Math.round((image.naturalHeight || SIDE) * scale))
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) return []
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        const colors = dominantColors(ctx.getImageData(0, 0, canvas.width, canvas.height).data, 6)
        found.set(id, colors)
        return colors
      } catch {
        return []
      }
    })
    asked.set(id, promise)
  }
  return promise
}

/** The pictures of a page (in groups too), each once, in the order of the page. */
export function pictureIds(elements: Element[]): string[] {
  const out: string[] = []
  const walk = (list: Element[]) => {
    for (const element of list) {
      if (element.hidden) continue
      if ((element.type === 'image' || element.type === 'frame') && typeof element.image === 'string' && element.image && !out.includes(element.image)) out.push(element.image)
      if (element.type === 'group') walk(element.children ?? [])
    }
  }
  walk(elements)
  return out
}

/** The main colours of the page's pictures, as they become known. */
export function usePhotoColors(elements: Element[]): PhotoColors {
  const ids = pictureIds(elements).slice(0, 8)
  const key = ids.join('|')
  const [, setDone] = useState(0)
  useEffect(() => {
    let alive = true
    for (const id of key ? key.split('|') : []) {
      if (found.has(id)) continue
      void read(id).then(() => alive && setDone((n) => n + 1))
    }
    return () => {
      alive = false
    }
  }, [key])
  const ready = ids.map((id) => found.get(id)).filter(Boolean).length
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => ids.map((id) => ({ id, colors: found.get(id) ?? [] })).filter((one) => one.colors.length), [key, ready])
}
