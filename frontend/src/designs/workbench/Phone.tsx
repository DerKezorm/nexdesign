/**
 * "Ansehen": on a phone a design is only looked
 * at, a page at a time. Swiping turns the pages, two fingers enlarge (one finger then moves the enlarged page, a double
 * tap goes back). Below, "Teilen …" (the dialog of the module teilen) and "Herunterladen" (the export dialog,
 * whose file goes to the system's share menu where the browser can). "Mehr" holds "Bearbeiten", which says that
 * editing needs a tablet, and "Link für Gäste kopieren" when the design has such a link. Without a network the page
 * stays and sharing, downloading and copying say so.
 */
import { ChevronLeft, ChevronRight, Download, Link2, MoreHorizontal, PenLine, Share2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'

import { Dialog } from '../../components/Dialog'
import { Menu } from '../../components/Menu'
import { offlineNow } from '../../lib/phone'
import { useTitle } from '../../lib/title'
import { makeShareApi } from '../../vendor/nexteilen'
import { mayShare, type DesignFull } from '../api'
import { DownloadDialog } from '../download/DownloadDialog'
import { pagePx, type DesignDocument } from '../model'
import { PagePreview } from '../Preview'
import { shareRequest } from '../sharing/api'
import { ShareFor } from '../sharing/Share'
import { showToast } from '../toastStore'

const shareApi = makeShareApi(shareRequest)

type Zoom = { scale: number; x: number; y: number }
const NONE: Zoom = { scale: 1, x: 0, y: 0 }

/** Two fingers enlarge, one finger moves what is enlarged or turns the page. */
function useGestures(turn: (by: number) => void) {
  const [zoom, setZoom] = useState<Zoom>(NONE)
  const points = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ distance: number; scale: number } | null>(null)
  const move = useRef<{ x: number; y: number; zoom: Zoom; startX: number } | null>(null)
  const lastTap = useRef(0)
  const distance = () => {
    const [a, b] = [...points.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  return {
    zoom,
    reset: () => setZoom(NONE),
    handlers: {
      onPointerDown: (event: React.PointerEvent) => {
        points.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
        if (points.current.size === 2) {
          pinch.current = { distance: distance(), scale: zoom.scale }
          move.current = null
        } else if (points.current.size === 1) {
          move.current = { x: event.clientX, y: event.clientY, zoom, startX: event.clientX }
        }
      },
      onPointerMove: (event: React.PointerEvent) => {
        if (!points.current.has(event.pointerId)) return
        points.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
        if (pinch.current && points.current.size === 2) {
          const scale = Math.min(4, Math.max(1, (pinch.current.scale * distance()) / Math.max(1, pinch.current.distance)))
          setZoom((old) => (scale === 1 ? NONE : { ...old, scale }))
        } else if (move.current && zoom.scale > 1) {
          const from = move.current
          setZoom({ scale: from.zoom.scale, x: from.zoom.x + event.clientX - from.x, y: from.zoom.y + event.clientY - from.y })
        }
      },
      onPointerUp: (event: React.PointerEvent) => {
        points.current.delete(event.pointerId)
        if (points.current.size < 2) pinch.current = null
        const from = move.current
        move.current = null
        if (!from || points.current.size) return
        const moved = event.clientX - from.startX
        if (zoom.scale === 1 && Math.abs(moved) > 50) {
          turn(moved < 0 ? 1 : -1)
          return
        }
        if (Math.abs(moved) < 8) {
          const now = Date.now()
          if (now - lastTap.current < 300) setZoom(NONE)
          lastTap.current = now
        }
      },
      onPointerCancel: (event: React.PointerEvent) => {
        points.current.delete(event.pointerId)
        pinch.current = null
        move.current = null
      },
    },
  }
}

export function Phone({ design, doc }: { design: DesignFull; doc: DesignDocument }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  // The tab says which design it is, as the workbench does.
  useTitle(design.name)
  const [index, setIndex] = useState(0)
  const [more, setMore] = useState<HTMLElement | null>(null)
  const [dialog, setDialog] = useState<ReactNode>(null)
  const size = pagePx(doc.format)
  const at = Math.min(index, doc.pages.length - 1)
  const page = doc.pages[at]
  const gestures = useGestures((by) => setIndex((old) => Math.max(0, Math.min(doc.pages.length - 1, old + by))))
  const turn = (by: number) => {
    gestures.reset()
    setIndex((old) => Math.max(0, Math.min(doc.pages.length - 1, old + by)))
  }
  const close = () => setDialog(null)
  const online = (run: () => void) => () => {
    setMore(null)
    if (offlineNow()) showToast(t('phone.offline'))
    else run()
  }
  const share = online(() => setDialog(<ShareFor kind="design" id={design.id} name={design.name} onClose={close} onLeave={() => navigate('/shared')} />))
  const download = online(() => setDialog(<DownloadDialog design={design} doc={doc} page={at} share onClose={close} />))
  const edit = () => {
    setMore(null)
    setDialog(<EditHint onClose={close} />)
  }
  const copyLink = online(() => {
    void shareApi.sharing('design', design.id).then(
      async (found) => {
        const url = found.guest.link?.url
        if (!url) return
        await navigator.clipboard.writeText(new URL(url, window.location.origin).href)
        showToast(t('phone.copied'))
      },
      () => showToast(t('phone.offline')),
    )
  })
  const { scale, x, y } = gestures.zoom
  return (
    <div className="flex h-dvh flex-col bg-ink-950 text-mist-100" data-testid="phone-view">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-ink-700 bg-ink-900 px-2">
        <Link to="/" className="flex min-h-11 shrink-0 items-center gap-1 rounded-[8px] px-2 text-sm text-mist-300 hover:text-mist-100" data-testid="phone-back">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {t('workbench.view.back')}
        </Link>
        <h1 className="m-0 min-w-0 flex-1 truncate text-center text-[15px] font-semibold" title={design.name} data-testid="phone-name">
          {design.name}
        </h1>
        <button
          type="button"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-mist-300 hover:bg-ink-800"
          aria-label={t('workbench.view.more')}
          title={t('workbench.view.more')}
          aria-haspopup="menu"
          onClick={(event) => setMore(more ? null : event.currentTarget)}
          data-testid="phone-more"
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden />
        </button>
      </header>
      <main
        className="flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden p-4 select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
        {...gestures.handlers}
        tabIndex={0}
        aria-label={doc.pages.length > 1 ? t('workbench.view.page', { n: at + 1, m: doc.pages.length }) : design.name}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'PageDown') turn(1)
          if (event.key === 'ArrowLeft' || event.key === 'PageUp') turn(-1)
        }}
        data-testid="phone-page-area"
      >
        <div className="flex h-full w-full items-center justify-center" style={{ transform: `translate(${x}px, ${y}px) scale(${scale})`, transformOrigin: 'center' }}>
          <PagePreview width={size.width} height={size.height} background={page.background} fill={page.fill} elements={page.elements} className="h-full max-h-full w-full max-w-full drop-shadow-lg" />
        </div>
      </main>
      {doc.pages.length > 1 && (
        <div className="flex shrink-0 items-center justify-center gap-3 py-1">
          <button
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-[8px] text-mist-300 hover:bg-ink-800 disabled:opacity-40"
            aria-label={t('phone.previousPage')}
            title={t('phone.previousPage')}
            disabled={at === 0}
            onClick={() => turn(-1)}
            data-testid="phone-previous"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <p className="m-0 min-w-24 text-center text-[12.5px] text-mist-400" aria-live="polite" data-testid="phone-page">
            {t('workbench.view.page', { n: at + 1, m: doc.pages.length })}
          </p>
          <button
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-[8px] text-mist-300 hover:bg-ink-800 disabled:opacity-40"
            aria-label={t('phone.nextPage')}
            title={t('phone.nextPage')}
            disabled={at === doc.pages.length - 1}
            onClick={() => turn(1)}
            data-testid="phone-next"
          >
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        </div>
      )}
      <footer className="flex shrink-0 gap-2 px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {mayShare(design.level) && (
          <button type="button" className="nn-btn nn-btn-ghost min-h-11 flex-1" onClick={share} data-testid="phone-share">
            <Share2 className="h-4 w-4" strokeWidth={1.8} aria-hidden />
            {t('workbench.share')}
          </button>
        )}
        <button type="button" className="nn-btn nn-btn-accent min-h-11 flex-1" onClick={download} data-testid="phone-download">
          <Download className="h-4 w-4" strokeWidth={1.8} aria-hidden />
          {t('workbench.download')}
        </button>
      </footer>
      {more && (
        <Menu anchor={more} onClose={() => setMore(null)} label={t('workbench.view.more')} width={240} testId="phone-menu">
          <button type="button" role="menuitem" className="nn-menu-item min-h-11" onClick={edit} data-testid="phone-edit">
            <PenLine className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
            {t('phone.edit')}
          </button>
          {design.guest_link && mayShare(design.level) && (
            <button type="button" role="menuitem" className="nn-menu-item min-h-11" onClick={copyLink} data-testid="phone-copy-link">
              <Link2 className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
              {t('phone.copyLink')}
            </button>
          )}
        </Menu>
      )}
      {dialog}
    </div>
  )
}

/** "Bearbeiten geht ab Tablet-Größe": "Verstanden" leads back to "Ansehen". */
function EditHint({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog title={t('phone.editTitle')} onClose={onClose} testId="phone-edit-hint">
      <p className="m-0 text-sm leading-normal text-mist-300">{t('phone.editText')}</p>
      <div className="mt-4 flex justify-end">
        <button type="button" className="nn-btn nn-btn-accent min-h-11" onClick={onClose} data-testid="phone-understood">
          {t('phone.understood')}
        </button>
      </div>
    </Dialog>
  )
}

/** Grey placeholders in the shape of "Ansehen" while it loads, no spinner. */
export function PhoneSkeleton() {
  return (
    <div className="flex h-dvh flex-col bg-ink-950" data-testid="phone-skeleton">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-ink-700 bg-ink-900 px-3">
        <div className="h-4 w-16 animate-pulse rounded bg-ink-800" />
        <div className="mx-auto h-4 w-32 animate-pulse rounded bg-ink-800" />
        <div className="h-8 w-8 animate-pulse rounded-[8px] bg-ink-800" />
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <div className="aspect-[3/4] max-h-full w-full max-w-[420px] animate-pulse rounded-[6px] bg-ink-800" />
      </div>
      <div className="flex gap-2 px-4 pb-4">
        <div className="h-11 flex-1 animate-pulse rounded-[10px] bg-ink-800" />
        <div className="h-11 flex-1 animate-pulse rounded-[10px] bg-ink-800" />
      </div>
    </div>
  )
}

/** A design not loaded yet without a network: a message and "Erneut versuchen", never an empty page. */
export function PhoneOffline({ retry }: { retry: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex h-dvh flex-col bg-ink-950 text-mist-100" data-testid="phone-view-offline">
      <header className="flex h-14 shrink-0 items-center border-b border-ink-700 bg-ink-900 px-2">
        <Link to="/" className="flex min-h-11 items-center gap-1 rounded-[8px] px-2 text-sm text-mist-300 hover:text-mist-100">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {t('workbench.view.back')}
        </Link>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center" role="status">
        <p className="m-0 text-[15px] text-mist-200" data-testid="phone-offline">
          {t('phone.offline')}
        </p>
        <button type="button" className="nn-btn nn-btn-ghost min-h-11" onClick={retry}>
          {t('phone.retry')}
        </button>
      </div>
    </div>
  )
}
