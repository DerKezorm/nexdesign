/**
 * Phones. Two questions with two answers:
 *
 * - `usePhone`: whether this window is phone-sized (under 768 px wide or 600 px high). The lists and the head of
 *   the app lay themselves out for it; an iPad upright or across (768 × 1024) gets the sidebar.
 * - `phoneDevice`: whether the device is a phone. Only there a design is just looked at, downloaded and shared
 *   ("Ansehen"); everywhere else it opens in the workbench, also in a small window or at a large zoom. A phone is a
 *   device whose only pointer is a finger (no mouse, pen or trackpad) and whose screen is under 600 px on its short
 *   side, upright and across alike. Neither changes when a window is resized or zoomed, so a window never loses its
 *   workbench that way; an iPad (744 px and more) and a laptop with a touch screen (its trackpad) get the workbench.
 */
import { useSyncExternalStore } from 'react'

export function isPhoneSize(width: number, height: number): boolean {
  return width < 768 || height < 600
}

/** What makes a phone: a coarse pointer only, and a short side of the screen under 600 px. */
export type Device = { coarse: boolean; fine: boolean; shortSide: number }

export const PHONE_SHORT_SIDE = 600

export function isPhoneDevice(device: Device): boolean {
  return device.coarse && !device.fine && device.shortSide > 0 && device.shortSide < PHONE_SHORT_SIDE
}

function matches(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches
}

/** The device this window runs on, as the browser describes it. */
export function deviceNow(): Device {
  const screen = typeof window !== 'undefined' ? window.screen : undefined
  return {
    coarse: matches('(pointer: coarse)'),
    fine: matches('(any-pointer: fine)'),
    shortSide: screen ? Math.min(screen.width, screen.height) : 0,
  }
}

/** Whether this is a phone (see above); asked once when a design opens. */
export function phoneDevice(): boolean {
  return isPhoneDevice(deviceNow())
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
