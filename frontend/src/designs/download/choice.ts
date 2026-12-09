/** The remembered choice of the dialog per design and handing a file to the browser. */
import type { DesignDocument } from '../model'
import { canWriteWebp, type Choice, type Kind } from './files'

const KINDS: Kind[] = ['png', 'jpg', 'webp', 'pdf', 'pptx', 'mp4', 'gif']

function stored(id: string): Partial<Choice> | null {
  try {
    const raw = localStorage.getItem(`nexdesign.download.${id}`)
    return raw ? (JSON.parse(raw) as Partial<Choice>) : null
  } catch {
    return null
  }
}

export function remember(id: string, choice: Choice): void {
  try {
    localStorage.setItem(`nexdesign.download.${id}`, JSON.stringify(choice))
  } catch {
    // A full or closed storage only loses the memory of the choice.
  }
}

/** The first choice of a design, or its last one; WebP from another browser becomes PNG where this one cannot
 * write it. */
export function startChoice(id: string, unit: DesignDocument['format']['unit'], webp: boolean = canWriteWebp()): Choice {
  const first: Choice = { kind: unit === 'px' ? 'png' : 'pdf', scale: 1, transparent: false, bleed: true, marks: false }
  const last = stored(id)
  if (!last) return first
  const remembered: Choice = {
    kind: last.kind === 'webp' && !webp ? 'png' : KINDS.includes(last.kind as Kind) ? (last.kind as Kind) : first.kind,
    scale: last.scale === 2 ? 2 : 1,
    transparent: last.transparent === true,
    bleed: last.bleed !== false,
    marks: last.marks === true,
  }
  // The moving downloads keep their own choices only when one was made (the older choices stay as they were).
  if (last.quality === 720 || last.quality === 1080) remembered.quality = last.quality
  if (last.gifScale === 50 || last.gifScale === 75 || last.gifScale === 100) remembered.gifScale = last.gifScale
  if (last.gifTransparent === true) remembered.gifTransparent = true
  return remembered
}

export function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}


/** On a phone the file goes to the system's share menu where the browser can do that (photos, messengers,
 * mail), else it is downloaded as everywhere (Firefox on a computer, say). A share the person
 * cancels is not a download; a browser that refuses (the tap too long ago) downloads instead. */
export async function deliver(blob: Blob, name: string, share: boolean): Promise<void> {
  if (share && typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
    const file = new File([blob], name, { type: blob.type || 'application/octet-stream' })
    if (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
  }
  save(blob, name)
}
