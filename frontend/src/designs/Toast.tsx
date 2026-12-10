/**
 * The short message at the bottom: dark, one line, with "Rückgängig" where the step can be
 * taken back; it goes after 10 seconds. One at a time: a new one takes the place of the old. While the pointer or the
 * focus is on it, it stays; the 10 seconds begin again when they leave. Its button is a plain one in the Tab order.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { current, emit, listeners, TOAST_MS } from './toastStore'

export function ToastHost() {
  const { t } = useTranslation()
  const toast = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )
  // Which message the pointer and the focus are on (by its id: a message that went cannot hold the next one).
  const [pointer, setPointer] = useState<number | null>(null)
  const [focus, setFocus] = useState<number | null>(null)
  const held = !!toast && (pointer === toast.id || focus === toast.id)
  useEffect(() => {
    if (!toast || held) return
    const timer = window.setTimeout(() => {
      if (current?.id === toast.id) emit(null)
    }, TOAST_MS)
    return () => window.clearTimeout(timer)
  }, [toast, held])
  if (!toast) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[70] flex justify-center px-4">
      <div
        role="status"
        data-testid="toast"
        onPointerEnter={() => setPointer(toast.id)}
        onPointerLeave={() => setPointer(null)}
        onFocus={() => setFocus(toast.id)}
        onBlur={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setFocus(null)}
        className="pointer-events-auto flex max-w-[560px] items-center gap-4 rounded-[12px] bg-[#26262f] px-4 py-3 text-sm text-white shadow-2xl"
      >
        <span className="min-w-0 truncate" title={toast.text}>
          {toast.text}
        </span>
        {toast.undo && (
          <button
            type="button"
            className="shrink-0 font-semibold text-[#d9f99d] hover:underline"
            onClick={() => {
              const undo = toast.undo
              emit(null)
              undo?.()
            }}
          >
            {t('designs.undo')}
          </button>
        )}
      </div>
    </div>
  )
}
