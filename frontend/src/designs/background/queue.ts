/**
 * Removing backgrounds one picture after the other: each element its own line with its progress, one
 * worker at a time. "Abbrechen" ends the worker at once and leaves the picture as it was. What comes out is kept
 * as a picture of its own on the server, hidden from "Meine Bilder"; the workbench swaps it in and keeps the
 * original beside it ("Original zeigen").
 */
import { imagesApi, type ImageInfo } from '../api'
import type { Ask, Told } from './worker'

export const TOOL_VERSION = '1.7.0'
export const TOOL_PATH = `/bgtool/${TOOL_VERSION}/`

export type CutProblem = 'load' | 'unsupported' | 'empty' | 'failed'
export type Cut = {
  design: string
  element: string
  image: string
  name: string
  /** 0 to 1, loading the tool and working together. */
  part: number
  state: 'waiting' | 'working' | 'problem'
  problem?: CutProblem
}
export type CutDone = { design: string; element: string; original: string; info: ImageInfo }

let cuts: Cut[] = []
let worker: Worker | null = null
let running: Cut | null = null
const listeners = new Set<() => void>()
const finished = new Set<(done: CutDone) => void>()

function publish(next: Cut[]): void {
  cuts = next
  for (const listener of listeners) listener()
}

function update(element: string, change: Partial<Cut>): void {
  publish(cuts.map((cut) => (cut.element === element ? { ...cut, ...change } : cut)))
}

export function onCuts(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function cutRows(): Cut[] {
  return cuts
}

/** The workbench hears what is done (only while it is open: a closed design takes nothing). */
export function onCutDone(listener: (done: CutDone) => void): () => void {
  finished.add(listener)
  return () => finished.delete(listener)
}

/** Made in a test without a real worker. */
export let makeWorker = (): Worker => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
export function useWorkerMaker(maker: () => Worker): void {
  makeWorker = maker
}

/** Loading weighs as much as working: the bar moves through both once. */
function partOf(told: Extract<Told, { kind: 'progress' }>): number {
  return told.phase === 'load' ? told.part * 0.5 : 0.5 + told.part * 0.5
}

function stopWorker(): void {
  worker?.terminate()
  worker = null
  running = null
}

function next(): void {
  if (running) return
  const cut = cuts.find((one) => one.state === 'waiting')
  if (!cut) return
  running = cut
  update(cut.element, { state: 'working', part: 0, problem: undefined })
  void work(cut)
}

function settle(cut: Cut, problem?: CutProblem): void {
  if (running?.element !== cut.element) return
  running = null
  if (problem) update(cut.element, { state: 'problem', problem })
  else publish(cuts.filter((one) => one.element !== cut.element))
  next()
}

async function work(cut: Cut): Promise<void> {
  let picture: Blob
  try {
    const answer = await fetch(`/api/images/${encodeURIComponent(cut.image)}/full`, { credentials: 'same-origin' })
    if (!answer.ok) throw new Error(String(answer.status))
    picture = await answer.blob()
  } catch {
    return settle(cut, 'failed')
  }
  if (running?.element !== cut.element) return
  let made: Worker
  try {
    made = worker ?? makeWorker()
  } catch {
    return settle(cut, 'unsupported')
  }
  worker = made
  let best = 0
  made.onmessage = async (event: MessageEvent<Told>) => {
    if (running?.element !== cut.element) return
    const told = event.data
    if (told.kind === 'progress') {
      // Several parts load one after the other; the bar only moves on.
      best = Math.max(best, partOf(told))
      update(cut.element, { part: best })
      return
    }
    if (told.kind === 'problem') {
      // What the library said, for whoever looks into the console; the card speaks the app's words.
      if (told.detail) console.warn('nexdesign: removing the background failed:', told.detail)
      return settle(cut, told.problem)
    }
    try {
      const info = await imagesApi.uploadHidden(told.picture, `${cut.name || 'Bild'} (freigestellt).png`)
      if (running?.element !== cut.element) return
      for (const listener of finished) listener({ design: cut.design, element: cut.element, original: cut.image, info })
      settle(cut)
    } catch {
      settle(cut, 'failed')
    }
  }
  made.onerror = () => {
    if (running?.element !== cut.element) return
    stopWorker()
    publish(cuts.map((one) => (one.element === cut.element ? { ...one, state: 'problem', problem: 'unsupported' } : one)))
    next()
  }
  const ask: Ask = { picture, publicPath: new URL(TOOL_PATH, window.location.origin).toString() }
  made.postMessage(ask)
}

/** "Hintergrund entfernen" for one element; a second press while it waits or works changes nothing. */
export function startCut(design: string, element: string, image: string, name: string): void {
  const have = cuts.find((one) => one.element === element)
  if (have && have.state !== 'problem') return
  const cut: Cut = { design, element, image, name, part: 0, state: 'waiting' }
  publish(have ? cuts.map((one) => (one.element === element ? cut : one)) : [...cuts, cut])
  next()
}

/** "Abbrechen" or the element gone: nothing changes in the design. */
export function cancelCut(element: string): void {
  const cut = cuts.find((one) => one.element === element)
  if (!cut) return
  if (running?.element === element) stopWorker()
  publish(cuts.filter((one) => one.element !== element))
  next()
}

/** The design closes: its lines go, a running one ends. */
export function cancelDesign(design: string): void {
  if (running?.design === design) stopWorker()
  publish(cuts.filter((one) => one.design !== design))
  next()
}

export function cutOf(element: string): Cut | undefined {
  return cuts.find((one) => one.element === element)
}
