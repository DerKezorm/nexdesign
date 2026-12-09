/** The short messages at the bottom: one at a time, a new one takes the place of the old. */

export type Toast = { id: number; text: string; undo?: () => void }

export let current: Toast | null = null
let counter = 0
export const listeners = new Set<() => void>()

export function emit(next: Toast | null): void {
  current = next
  for (const listener of [...listeners]) listener()
}

/** How long a message stays (10 seconds). */
export const TOAST_MS = 10_000

export function showToast(text: string, undo?: () => void): void {
  counter += 1
  emit({ id: counter, text, undo })
}

export function hideToast(): void {
  emit(null)
}

