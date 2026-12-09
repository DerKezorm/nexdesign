/**
 * Whether this window is a phone's: under 768 px wide or 600 px high. There a design is only
 * looked at, downloaded and shared; an iPad upright or across (768 × 1024) gets the workbench and the sidebar.
 */
import { useSyncExternalStore } from 'react'

export function isPhoneSize(width: number, height: number): boolean {
  return width < 768 || height < 600
}

function subscribe(listener: () => void): () => void {
  window.addEventListener('resize', listener)
  return () => window.removeEventListener('resize', listener)
}

const read = () => (typeof window === 'undefined' ? false : isPhoneSize(window.innerWidth, window.innerHeight))

export function usePhone(): boolean {
  return useSyncExternalStore(subscribe, read, () => false)
}

/** Whether the device has no network now. A server that does not answer is not the same. */
export function offlineNow(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}
