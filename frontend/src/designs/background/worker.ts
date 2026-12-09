/// <reference lib="webworker" />
/**
 * The worker that removes a background: @imgly/background-removal with the model isnet_quint8 on the CPU,
 * its parts from this server (`/bgtool/<version>/`). A worker of its own, so "Abbrechen" ends it at once
 * and the page keeps working. The picture never leaves the browser.
 */
import { removeBackground } from '@imgly/background-removal'

export type Ask = { picture: Blob; publicPath: string }
export type Told =
  | { kind: 'progress'; phase: 'load' | 'run'; part: number }
  | { kind: 'done'; picture: Blob }
  | { kind: 'problem'; problem: 'load' | 'unsupported' | 'empty'; detail?: string }

const say = (told: Told) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(told)

/** Whether the cut-out kept anything at all: a hundredth of the picture at least, at a small size. */
async function kept(picture: Blob): Promise<boolean> {
  const bitmap = await createImageBitmap(picture)
  const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) return true
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const { data } = context.getImageData(0, 0, width, height)
  let solid = 0
  for (let index = 3; index < data.length; index += 4) if (data[index] > 127) solid++
  return solid / (width * height) >= 0.01
}

function problemOf(failure: unknown): 'load' | 'unsupported' {
  const text = String((failure as Error)?.message ?? failure)
  return /fetch|resource|network|publicPath|size .* but got/i.test(text) ? 'load' : 'unsupported'
}

self.onmessage = async (event: MessageEvent<Ask>) => {
  const { picture, publicPath } = event.data
  if (typeof WebAssembly !== 'object' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
    say({ kind: 'problem', problem: 'unsupported' })
    return
  }
  try {
    const result = await removeBackground(picture, {
      publicPath,
      model: 'isnet_quint8',
      device: 'cpu',
      output: { format: 'image/png' },
      progress: (key, current, total) => {
        if (total > 0) say({ kind: 'progress', phase: key.startsWith('fetch:') ? 'load' : 'run', part: Math.min(1, current / total) })
      },
    })
    if (!(await kept(result))) say({ kind: 'problem', problem: 'empty' })
    else say({ kind: 'done', picture: result })
  } catch (failure) {
    say({ kind: 'problem', problem: problemOf(failure), detail: String((failure as Error)?.message ?? failure).slice(0, 500) })
  }
}
