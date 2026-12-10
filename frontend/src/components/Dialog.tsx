import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** The open dialogs, the one opened last at the end: only it keeps the focus inside. */
const OPEN: symbol[] = []
/** What Tab reaches inside the dialog. */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
/** Whether a control is shown at all: a hidden one (display none, visibility hidden) never takes the focus. */
const shown = (one: HTMLElement) => (typeof one.checkVisibility === 'function' ? one.checkVisibility({ visibilityProperty: true }) : !one.closest('[hidden]'))
const reachable = (panel: HTMLElement) => Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(shown)

/** A dialog over the page: Escape and the scrim close it, focus starts inside, stays inside and comes back afterwards. */
/** `lead` stands before the title, for a symbol; the title alone names the dialog. */
/** `huge` is a large panel of fixed height whose children lay out and scroll themselves (the dialog "Neues Design"). */
export function Dialog({ title, onClose, children, wide = false, medium = false, broad = false, huge = false, lead, testId }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; medium?: boolean; broad?: boolean; huge?: boolean; lead?: ReactNode; testId?: string }) {
  const { t } = useTranslation()
  const panel = useRef<HTMLDivElement>(null)
  // Callers may pass a new function with every keystroke: it is read when needed, and focus moves only on opening.
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])
  useEffect(() => {
    const me = Symbol('dialog')
    OPEN.push(me)
    const before = document.activeElement as HTMLElement | null
    const first = panel.current?.querySelector<HTMLElement>('input, textarea, select, button:not([data-close])')
    first?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close.current()
      }
      // Tab and Shift+Tab go round inside (aria-modal): from the last to the first and back. A dialog opened over this
      // one, the kit's too, keeps the focus for itself.
      if (e.key === 'Tab' && panel.current && OPEN[OPEN.length - 1] === me) {
        const at = document.activeElement
        const owner = at instanceof Element ? at.closest('[aria-modal="true"]') : null
        if (owner && owner !== panel.current) return
        const all = reachable(panel.current)
        if (all.length === 0) return
        const inside = owner === panel.current
        if (e.shiftKey && (!inside || at === all[0])) {
          e.preventDefault()
          all[all.length - 1].focus()
        } else if (!e.shiftKey && (!inside || at === all[all.length - 1])) {
          e.preventDefault()
          all[0].focus()
        }
      }
    }
    // A control the list above cannot tell is hidden (the last one in it never gets the focus): Tab then lands
    // outside and is brought back to the dialog's first or last control. Only a Tab: a menu the dialog opens beside
    // itself takes the focus on its own.
    let tabbing: 'on' | 'back' | null = null
    const direction = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      tabbing = e.shiftKey ? 'back' : 'on'
      window.setTimeout(() => (tabbing = null))
    }
    const caught = (e: FocusEvent) => {
      const at = e.target
      const back = tabbing === 'back'
      if (!tabbing || OPEN[OPEN.length - 1] !== me || !panel.current || !(at instanceof Element) || panel.current.contains(at) || at.closest('[aria-modal="true"]')) return
      const all = reachable(panel.current)
      for (const one of back ? all.reverse() : all) {
        one.focus()
        if (document.activeElement === one) return
      }
    }
    window.addEventListener('keydown', direction, true)
    document.addEventListener('focusin', caught)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('keydown', direction, true)
      document.removeEventListener('focusin', caught)
      OPEN.splice(OPEN.indexOf(me), 1)
      before?.focus?.()
    }
  }, [])
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-scrim p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} className={'flex max-h-[calc(100dvh-2rem)] w-full min-w-0 flex-col rounded-[16px] border border-ink-700 bg-ink-850 shadow-2xl shadow-black/50 ' + (huge ? 'h-[min(860px,calc(100dvh-2rem))] max-w-[1160px]' : broad ? 'max-w-[760px]' : wide ? 'max-w-2xl' : medium ? 'max-w-xl' : 'max-w-md')} data-testid={testId}>
        <div className="flex shrink-0 items-center justify-between border-b border-ink-700/70 px-5 py-3.5">
          <h2 className="flex min-w-0 items-center gap-2 text-base font-semibold text-mist-100">
            {lead}
            <span className="min-w-0">{title}</span>
          </h2>
          <button type="button" data-close onClick={onClose} aria-label={t('common.close')} className="rounded-full p-1.5 text-mist-500 hover:bg-ink-800 hover:text-mist-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        {/* Taller than the screen (the connect assistant of a firm with many accounts, a long form on a phone): the
            inside scrolls, the title stays. */}
        {huge ? <div className="flex min-h-0 flex-1 flex-col">{children}</div> : <div className="nn-scroll min-h-0 overflow-y-auto p-5">{children}</div>}
      </div>
    </div>
  )
}
