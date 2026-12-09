/**
 * The page for guests: whoever has a link sees the design's name,
 * "von {Name} · {Zahl} Seiten", "Präsentieren" (not in phone width) and "Herunterladen" (the same
 * dialog as for accounts), every page under each other (swiped through at the phone), and "Erstellt mit nexdesign".
 * Nothing else of the server: fonts and images come through the link (`setGuestAssets`). A link that does not hold, for
 * whatever reason, shows the one page "Dieses Design gibt es hier nicht mehr". Search engines stay out (the
 * page's `noindex` in index.html, the server's `X-Robots-Tag`).
 */
import { Download, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'

import { LogoMark } from '../../components/Logo'
import { useTitle } from '../../lib/title'
import { DownloadDialog } from '../download/DownloadDialog'
import { visible } from '../download/render'
import { boundsOf, pagePx, type Page } from '../model'
import { shownPages } from '../hidden'
import { Present } from '../Present'
import { PagePreview } from '../Preview'
import { setGuestAssets } from '../render/assets'
import { linkOf, linkTarget } from '../workbench/links'
import { sharedApi, type GuestDesign } from './api'

/** Narrower than a tablet: no presenting, pages swiped side by side. */
const PHONE = 768

function useWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth)
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  return width
}

/** One page, drawn once it comes near the screen (many pages load one after another). */
function GuestPageView({ page, pages, index, width, height, label }: { page: Page; pages: Page[]; index: number; width: number; height: number; label: string }) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const element = box.current
    if (!element || near) return
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true)
      return
    }
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setNear(true)
    }, { rootMargin: '600px' })
    watch.observe(element)
    return () => watch.disconnect()
  }, [near])
  return (
    <div ref={box} className="relative w-full overflow-hidden rounded-[6px] bg-ink-800 shadow-lg" style={{ aspectRatio: `${width} / ${height}` }} data-page={index} data-testid="guest-page">
      {near && <PagePreview width={width} height={height} background={page.background} fill={page.fill} elements={page.elements} className="h-full w-full" label={label} />}
      {/* Links of elements: a place to click over each one's box. */}
      {visible(page, { width, height }).map((element) => {
        const target = linkTarget(linkOf(element), pages)
        if (!target) return null
        const bounds = boundsOf(element)
        const style = { left: `${(bounds.x / width) * 100}%`, top: `${(bounds.y / height) * 100}%`, width: `${(bounds.width / width) * 100}%`, height: `${(bounds.height / height) * 100}%` }
        const name = target.kind === 'page' ? t('present.link.page', { n: target.index + 1 }) : target.url.replace(/^mailto:/i, '')
        if (target.kind === 'page') {
          return (
            <button
              key={element.id}
              type="button"
              className="absolute cursor-pointer rounded-[4px] outline-offset-2 hover:bg-white/10"
              style={style}
              title={name}
              aria-label={name}
              onClick={() => document.querySelector(`[data-page="${target.index}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'center' })}
              data-testid="guest-link"
            />
          )
        }
        return <a key={element.id} href={target.url} target="_blank" rel="noopener noreferrer nofollow" className="absolute rounded-[4px] hover:bg-white/10" style={style} title={name} aria-label={name} data-testid="guest-link" />
      })}
    </div>
  )
}

export function GuestGone() {
  const { t } = useTranslation()
  useTitle(t('guest.goneTitle'))
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-ink-950 px-6 text-center text-mist-100" data-testid="guest-gone">
      <LogoMark size={40} />
      <h1 className="m-0 mt-2 text-xl font-bold">{t('guest.goneTitle')}</h1>
      <p className="m-0 max-w-md text-sm text-mist-400">{t('guest.goneText')}</p>
    </div>
  )
}

export function GuestPage() {
  const { t } = useTranslation()
  const { token = '' } = useParams()
  const width = useWidth()
  const [design, setDesign] = useState<GuestDesign | null>(null)
  const [gone, setGone] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [at, setAt] = useState(0)
  const strip = useRef<HTMLDivElement>(null)
  useTitle(gone ? t('guest.goneTitle') : design?.name)

  useEffect(() => {
    setGuestAssets(token)
    let alive = true
    sharedApi.guest(token).then(
      (found) => alive && setDesign(found),
      () => alive && setGone(true),
    )
    return () => {
      alive = false
      setGuestAssets(null)
    }
  }, [token])

  if (gone) return <GuestGone />
  if (!design) return <div className="min-h-dvh bg-ink-950" aria-busy data-testid="guest-loading" />

  const phone = width < PHONE
  // Hidden pages ("Seite ausblenden") are not for guests.
  const doc = shownPages(design.document).doc
  const size = pagePx(doc.format)
  const count = doc.pages.length
  const pageLabel = (index: number) => t('guest.page', { n: index + 1, m: count })

  return (
    <div className="min-h-dvh bg-ink-950 text-mist-100" data-testid="guest-view">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-ink-700 bg-ink-900/95 px-4 py-3 backdrop-blur">
        <div className="min-w-0 flex-1">
          <h1 className="m-0 truncate text-[17px] font-bold" title={design.name} data-testid="guest-name">
            {design.name}
          </h1>
          <p className="m-0 truncate text-[13px] text-mist-400" data-testid="guest-by">
            {t('guest.byLine', { name: design.owner, count })}
          </p>
        </div>
        {!phone && (
          <button type="button" className="nn-btn nn-btn-ghost h-9 shrink-0" onClick={() => setPresenting(true)} data-testid="guest-present">
            <Play className="h-4 w-4" strokeWidth={1.8} aria-hidden />
            {t('guest.present')}
          </button>
        )}
        <button type="button" className="nn-btn nn-btn-accent h-9 shrink-0" onClick={() => setDownloading(true)} data-testid="guest-download">
          <Download className="h-4 w-4" strokeWidth={1.8} aria-hidden />
          {t('guest.download')}
        </button>
      </header>

      {phone ? (
        <main className="flex flex-col py-4">
          <div
            ref={strip}
            className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 [scrollbar-width:none]"
            onScroll={(event) => {
              const element = event.currentTarget
              setAt(Math.round(element.scrollLeft / Math.max(1, element.clientWidth)))
            }}
            data-testid="guest-strip"
          >
            {doc.pages.map((page, index) => (
              <div key={page.id} className="w-full shrink-0 snap-center">
                <GuestPageView page={page} pages={doc.pages} index={index} width={size.width} height={size.height} label={pageLabel(index)} />
              </div>
            ))}
          </div>
          {count > 1 && (
            <p className="m-0 pt-3 text-center text-[12.5px] text-mist-400" data-testid="guest-page-count">
              {pageLabel(Math.min(at, count - 1))}
            </p>
          )}
        </main>
      ) : (
        <main className="mx-auto flex max-w-[900px] flex-col gap-6 px-6 py-8">
          {doc.pages.map((page, index) => (
            <GuestPageView key={page.id} page={page} pages={doc.pages} index={index} width={size.width} height={size.height} label={pageLabel(index)} />
          ))}
        </main>
      )}

      <footer className="flex items-center justify-center gap-2 pb-8 pt-2 text-[12.5px] text-mist-500" data-testid="guest-made-with">
        <LogoMark size={16} />
        {t('guest.madeWith')}
      </footer>

      {presenting && <Present doc={doc} start={0} onEnd={() => setPresenting(false)} />}
      {downloading && (
        <DownloadDialog
          design={{ id: `guest-${token.slice(0, 12)}`, name: design.name, format_key: design.format_key, width: design.width, height: design.height, unit: design.unit }}
          doc={doc}
          onClose={() => setDownloading(false)}
        />
      )}
    </div>
  )
}
