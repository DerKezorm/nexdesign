/**
 * "Animationen anhalten": moving stickers on the surface and the tiles that play stand still. Kept in this browser;
 * until it was chosen here, the system's wish for less motion (`prefers-reduced-motion`) decides.
 */
import { useSyncExternalStore } from 'react'

import { reducedMotion } from './present/animation'

const KEY = 'nexdesign.stillMotion'
const listeners = new Set<() => void>()

function stored(): boolean | null {
  try {
    const value = localStorage.getItem(KEY)
    return value === '1' ? true : value === '0' ? false : null
  } catch {
    return null
  }
}

/** Whether moving things stand still now. */
export function motionStopped(): boolean {
  return stored() ?? reducedMotion()
}

export function stopMotion(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    // Then it holds until the page is loaded again.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // Another tab of this browser chose: this one follows.
  const other = (event: StorageEvent) => event.key === KEY && listener()
  window.addEventListener('storage', other)
  // Nothing chosen here: a change of the system's wish counts at once.
  const system = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
  const changed = () => stored() === null && listener()
  system?.addEventListener?.('change', changed)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', other)
    system?.removeEventListener?.('change', changed)
  }
}

export function useMotionStopped(): boolean {
  return useSyncExternalStore(subscribe, motionStopped, () => false)
}
