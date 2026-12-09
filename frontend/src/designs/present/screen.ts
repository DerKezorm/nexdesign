/** The second window of "Referentenansicht". */
export type Screen = { win: Window; root: HTMLElement }

/** Opens (or takes again) the second window and gives it this page's styles; null when the browser blocks it. */
export function openPresenter(title: string): Screen | null {
  const win = window.open('', 'nexdesign-presenter', 'popup,width=1180,height=760')
  if (!win) return null
  const out = win.document
  out.title = title
  out.documentElement.className = document.documentElement.className
  out.documentElement.lang = document.documentElement.lang
  out.head.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => node.remove())
  document.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
    const copy = node.cloneNode(true) as HTMLElement
    // A link gets its full address: the new window has no address of its own to go from.
    if (node instanceof HTMLLinkElement) (copy as HTMLLinkElement).href = node.href
    out.head.appendChild(copy)
  })
  out.body.innerHTML = ''
  out.body.className = 'm-0 bg-ink-950 text-mist-100'
  const root = out.createElement('div')
  out.body.appendChild(root)
  return { win, root }
}
