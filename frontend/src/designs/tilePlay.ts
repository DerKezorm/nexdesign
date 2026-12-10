/**
 * Moving templates play on their tile, cheaply: one tile in the whole app at a time.
 *
 * - With a mouse, the tile under the pointer (or with the keyboard focus) plays while it stays there.
 * - On a touch screen, the moving tile nearest the middle of the screen plays by itself while at least half of it
 *   shows; holding a finger on another one plays that one.
 * - A tile that leaves the screen stops; where the system asks for less motion, nothing plays and tiles stay still.
 *
 * A tile plays its first page from its start to its end, stands still a moment and begins again (`tileTime`).
 */
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'

import { motionStopped, useMotionStopped } from './stillMotion'

/** How long a tile stands still between two rounds, in ms. */
export const TILE_PAUSE = 900
/** How long a finger rests on a tile before it plays. */
export const LONG_PRESS = 450

// ---- Which tile plays ------------------------------------------------------------------------------------------------

let playing: string | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function playingTile(): string | null {
  return playing
}

/** Tile ``key`` plays (and any other stops); nothing plays where the system asks for less motion. */
export function playTile(key: string): void {
  if (motionStopped() || playing === key) return
  playing = key
  emit()
}

/** Whatever tile plays stops ("Animationen anhalten"). */
export function stopAllTiles(): void {
  if (playing === null) return
  playing = null
  emit()
}

/** Tile ``key`` stops, if it is the one playing. */
export function stopTile(key: string): void {
  if (playing !== key) return
  playing = null
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// ---- Time on a tile --------------------------------------------------------------------------------------------------

/** The page time (ms) to draw ``elapsed`` ms after the tile began, or null while it stands still between rounds. */
export function tileTime(elapsed: number, duration: number, pause = TILE_PAUSE): number | null {
  const length = Math.max(1, duration)
  const at = Math.max(0, elapsed) % (length + pause)
  return at < length ? at : null
}

// ---- Touch screens: the tile nearest the middle ----------------------------------------------------------------------

export type TileBox = { key: string; top: number; bottom: number; left: number; right: number }

/** Of the tiles at least half on the screen (``width`` × ``height``), the one whose middle is nearest the screen's. */
export function nearestMiddle(boxes: TileBox[], width: number, height: number): string | null {
  let best: string | null = null
  let distance = Number.POSITIVE_INFINITY
  for (const box of boxes) {
    const tall = box.bottom - box.top
    const wide = box.right - box.left
    if (tall <= 0 || wide <= 0) continue
    const shownTall = Math.min(box.bottom, height) - Math.max(box.top, 0)
    const shownWide = Math.min(box.right, width) - Math.max(box.left, 0)
    if (shownTall < tall / 2 || shownWide < wide / 2) continue
    const dx = (box.left + box.right) / 2 - width / 2
    const dy = (box.top + box.bottom) / 2 - height / 2
    const away = dx * dx + dy * dy
    if (away < distance) {
      distance = away
      best = box.key
    }
  }
  return best
}

/** Whether the screen has a pointer that hovers (a mouse); without one, tiles play by themselves (touch). */
export function canHover(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover)').matches
}

const watched = new Map<string, HTMLElement>()
let frame = 0
// A finger held on a tile keeps it playing until the screen scrolls.
let held: string | null = null

function choose(): void {
  frame = 0
  if (held) return
  const boxes: TileBox[] = []
  for (const [key, element] of watched) {
    const rect = element.getBoundingClientRect()
    boxes.push({ key, top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right })
  }
  const key = nearestMiddle(boxes, window.innerWidth, window.innerHeight)
  if (key) playTile(key)
  else if (playing && watched.has(playing)) stopTile(playing)
}

function soon(): void {
  if (!frame) frame = requestAnimationFrame(choose)
}

function moved(): void {
  held = null
  soon()
}

function watch(key: string, element: HTMLElement): () => void {
  if (!watched.size) {
    document.addEventListener('scroll', moved, { capture: true, passive: true })
    window.addEventListener('resize', soon)
  }
  watched.set(key, element)
  soon()
  return () => {
    watched.delete(key)
    if (held === key) held = null
    if (!watched.size) {
      document.removeEventListener('scroll', moved, { capture: true })
      window.removeEventListener('resize', soon)
      if (frame) cancelAnimationFrame(frame)
      frame = 0
    }
    stopTile(key)
  }
}

// ---- The hook of a tile ----------------------------------------------------------------------------------------------

export type TilePlay = {
  /** Put on the tile's outer element. */
  ref: (element: HTMLElement | null) => void
  playing: boolean
  handlers: {
    onPointerEnter: (event: React.PointerEvent) => void
    onPointerLeave: (event: React.PointerEvent) => void
    onPointerDown: (event: React.PointerEvent) => void
    onPointerUp: () => void
    onPointerCancel: () => void
    onFocus: () => void
    onBlur: () => void
  }
}

/** Whether this tile plays, and what makes it play. A tile that does not move never plays. */
export function useTilePlay(moving: boolean): TilePlay {
  const key = useId()
  const now = useSyncExternalStore(subscribe, playingTile, () => null)
  const [element, setElement] = useState<HTMLElement | null>(null)
  const press = useRef(0)
  // "Animationen anhalten" or the system's wish for less motion, also when it changes while the tile is shown.
  const still = useMotionStopped()

  // Off the screen: stop. On a touch screen: take part in the choice of the tile nearest the middle.
  useEffect(() => {
    if (!moving || !element || still) return
    const off = !canHover() ? watch(key, element) : () => stopTile(key)
    let seen: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      seen = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) stopTile(key)
      })
      seen.observe(element)
    }
    return () => {
      seen?.disconnect()
      off()
    }
  }, [moving, element, key, still])

  useEffect(() => () => window.clearTimeout(press.current), [])

  const handlers = {
    onPointerEnter: (event: React.PointerEvent) => {
      if (moving && event.pointerType === 'mouse') playTile(key)
    },
    onPointerLeave: (event: React.PointerEvent) => {
      if (event.pointerType === 'mouse') stopTile(key)
    },
    onPointerDown: (event: React.PointerEvent) => {
      if (!moving || event.pointerType === 'mouse') return
      window.clearTimeout(press.current)
      press.current = window.setTimeout(() => {
        held = key
        playTile(key)
      }, LONG_PRESS)
    },
    onPointerUp: () => window.clearTimeout(press.current),
    onPointerCancel: () => window.clearTimeout(press.current),
    onFocus: () => {
      if (moving && canHover()) playTile(key)
    },
    onBlur: () => {
      if (canHover()) stopTile(key)
    },
  }
  return { ref: setElement, playing: moving && !still && now === key, handlers }
}
