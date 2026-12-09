/**
 * The short message at the bottom: dark, one line, with "Rückgängig" where the step can be
 * taken back; it goes after 10 seconds. One at a time: a new one takes the place of the old.
 */
import { useEffect, useSyncExternalStore } from 'react'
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
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => {
      if (current?.id === toast.id) emit(null)
    }, TOAST_MS)
    return () => window.clearTimeout(timer)
  }, [toast])
  if (!toast) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[70] flex justify-center px-4">
      <div
        role="status"
        data-testid="toast"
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
