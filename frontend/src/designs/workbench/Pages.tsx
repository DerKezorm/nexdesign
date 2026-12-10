/**
 * The pages of a design in the workbench: the strip under the
 * surface with "Seite hinzufügen", the format, "Raster" and the zoom, "Übersicht aller Seiten" with
 * every page large, and the menu of a page.
 */
import { ArrowLeft, ArrowRight, Copy, Eye, EyeOff, Grid3x3, MoreHorizontal, PenLine, Play, Plus, Ruler, Trash2, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Menu, type MenuAnchor } from '../../components/Menu'
import { isHiddenPage } from '../hidden'
import { MAX_PAGES, type Page } from '../model'
import { PagePreview } from '../Preview'
import { pageLabel } from './ops'
import { IconButton } from './Panels'

export type PageAction = 'copy' | 'right' | 'left' | 'rename' | 'guides' | 'hide' | 'delete'

function Item({ icon: Icon, label, onClick, danger = false, disabled = false, title, testId }: { icon: LucideIcon; label: string; onClick: () => void; danger?: boolean; disabled?: boolean; title?: string; testId?: string }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      aria-disabled={disabled || undefined}
      title={title}
      onClick={onClick}
      data-testid={testId}
      className={'nn-menu-item ' + (danger ? 'text-bad-500 not-disabled:hover:text-bad-500' : '')}
    >
      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
      {label}
    </button>
  )
}

/** The menu of a page: no copy past 100 pages, the last page stays. */
export function PageMenu({ anchor, index, count, guides = false, hidden = false, onAction, onClose }: { anchor: MenuAnchor; index: number; count: number; guides?: boolean; hidden?: boolean; onAction: (action: PageAction) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const full = count >= MAX_PAGES
  const pick = (action: PageAction) => () => {
    onClose()
    onAction(action)
  }
  return (
    <Menu anchor={anchor} onClose={onClose} label={t('designs.menu.label', { name: String(index + 1) })} width={220} testId="page-menu">
      <Item icon={Copy} label={t('workbench.pages.copy')} disabled={full} title={full ? t('workbench.pages.most') : undefined} onClick={pick('copy')} testId="page-copy" />
      <Item icon={ArrowRight} label={t('workbench.pages.right')} disabled={index >= count - 1} onClick={pick('right')} testId="page-right" />
      <Item icon={ArrowLeft} label={t('workbench.pages.left')} disabled={index === 0} onClick={pick('left')} testId="page-left" />
      <Item icon={PenLine} label={t('workbench.pages.rename')} onClick={pick('rename')} testId="page-rename" />
      <Item icon={hidden ? Eye : EyeOff} label={hidden ? t('rest.hide.show') : t('rest.hide.hide')} onClick={pick('hide')} testId="page-hide" />
      {guides && <Item icon={Ruler} label={t('present.guides.remove')} onClick={pick('guides')} testId="page-guides" />}
      <Item icon={Trash2} label={t('workbench.pages.delete')} danger disabled={count <= 1} onClick={pick('delete')} testId="page-delete" />
    </Menu>
  )
}

/** The sign of a hidden page on its picture. */
function HiddenMark({ small = false }: { small?: boolean }) {
  const { t } = useTranslation()
  return (
    <span className={'absolute flex items-center justify-center rounded-full bg-ink-900/85 text-mist-100 ' + (small ? 'top-1 right-1 h-4 w-4' : 'top-1.5 left-1.5 h-6 w-6')} title={t('rest.hide.hidden')} data-testid="page-hidden-mark">
      <EyeOff className={small ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'} strokeWidth={2} aria-hidden />
    </span>
  )
}

function percent(scale: number, lang: string): string {
  return new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 0 }).format(scale)
}

/** The strip under the surface. */
export function PageStrip({
  pages,
  index,
  size,
  overview,
  grid,
  scale,
  formatText,
  onPage,
  onAdd,
  onMenu,
  onOverview,
  onGrid,
  onFit,
  viewOptions,
  play,
}: {
  /** The view options beside "Raster" (margins and bleed). */
  viewOptions?: ReactNode
  /** A design that moves: "Abspielen" with its whole time, and each page's duration (ms) on its tile. */
  play?: { total: string; durations: number[]; onPlay: () => void }
  pages: Page[]
  index: number
  size: { width: number; height: number }
  overview: boolean
  grid: boolean
  scale: number | null
  formatText: string
  onPage: (index: number) => void
  onAdd: () => void
  onMenu: (index: number, anchor: MenuAnchor) => void
  onOverview: () => void
  onGrid: () => void
  onFit: () => void
}) {
  const { t, i18n } = useTranslation()
  const full = pages.length >= MAX_PAGES
  return (
    <div className="flex h-[68px] shrink-0 items-center gap-2 border-t border-ink-700 bg-ink-900 px-3.5" data-testid="page-strip">
      {play && (
        <button type="button" onClick={play.onPlay} className="flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] border border-ink-700 px-2.5 text-[12.5px] font-semibold text-mist-100 tabular-nums hover:bg-ink-800" title={t('motion.play.button')} data-testid="play">
          <Play className="h-4 w-4 text-accent-400" aria-hidden />
          <span className="sr-only">{t('motion.play.button')}</span>
          {play.total}
        </button>
      )}
      <div className="-mx-1 flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1 py-1">
        {pages.map((page, at) => (
          <button
            key={page.id}
            type="button"
            onClick={() => onPage(at)}
            onContextMenu={(event) => {
              event.preventDefault()
              // From the keyboard (the menu key) the event has no place of its own: the menu hangs at the tile.
              onMenu(at, event.clientX === 0 && event.clientY === 0 ? event.currentTarget : { x: event.clientX, y: event.clientY })
            }}
            onKeyDown={(event) => {
              if ((event.key === 'F10' && event.shiftKey) || event.key === 'ContextMenu') {
                event.preventDefault()
                onMenu(at, event.currentTarget)
              }
            }}
            aria-keyshortcuts="Shift+F10"
            aria-label={isHiddenPage(page) ? t('rest.hide.label', { page: pageLabel(page, at) }) : pageLabel(page, at)}
            aria-current={at === index && !overview ? 'page' : undefined}
            title={isHiddenPage(page) ? t('rest.hide.label', { page: pageLabel(page, at) }) : pageLabel(page, at)}
            className={
              'relative h-[52px] w-[38px] shrink-0 overflow-hidden rounded-[6px] bg-ink-800 ' +
              (at === index ? 'ring-2 ring-accent-500' : 'ring-1 ring-ink-700 hover:ring-mist-500')
            }
            data-testid="page-tile"
          >
            <PagePreview width={size.width} height={size.height} background={page.background} fill={page.fill} elements={page.elements} className={'h-full w-full ' + (isHiddenPage(page) ? 'opacity-35 grayscale' : '')} />
            {isHiddenPage(page) && <HiddenMark small />}
            {play && play.durations[at] !== undefined && (
              <span className="absolute top-0.5 right-0.5 rounded-[4px] bg-ink-900/80 px-[3px] text-[9.5px] leading-[13px] font-semibold text-mist-100 tabular-nums" data-testid="page-duration">
                {t('motion.play.seconds', { s: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(play.durations[at] / 1000) })}
              </span>
            )}
            <span className="absolute inset-x-0 bottom-0 bg-ink-900/70 text-center text-[11px] leading-4 font-semibold text-mist-100">{at + 1}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={onAdd}
          disabled={full}
          aria-label={t('workbench.pages.add')}
          title={full ? t('workbench.pages.most') : t('workbench.pages.add')}
          className="flex h-[52px] w-[38px] shrink-0 items-center justify-center rounded-[6px] border-[1.5px] border-dashed border-mist-500 text-mist-400 not-disabled:hover:text-mist-100 disabled:cursor-not-allowed disabled:opacity-50"
          data-testid="page-add"
        >
          <Plus className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <button
        type="button"
        onClick={onOverview}
        aria-pressed={overview}
        className={'shrink-0 rounded-[8px] px-2 py-1.5 text-[12.5px] ' + (overview ? 'nn-chosen font-semibold' : 'text-mist-400 hover:bg-ink-800 hover:text-mist-100')}
        data-testid="overview"
      >
        {t('workbench.pages.overview')}
      </button>
      <span className="hidden max-w-[220px] shrink truncate text-[12.5px] text-mist-400 lg:inline" title={formatText} data-testid="format-line">
        {formatText}
      </span>
      <span className="rounded-[8px] border border-ink-700">
        <IconButton icon={Grid3x3} label={t('workbench.grid')} pressed={grid} onClick={onGrid} size="md" testId="grid" />
      </span>
      {viewOptions}
      <button type="button" onClick={onFit} className="h-9 min-w-[52px] shrink-0 rounded-[8px] px-1.5 text-[12.5px] text-mist-300 tabular-nums hover:bg-ink-800" data-testid="zoom">
        {scale === null ? '' : percent(scale, i18n.language)}
      </button>
    </div>
  )
}

/** "Übersicht aller Seiten": every page large side by side, with the same menu. */
export function Overview({ pages, index, size, onOpen, onAdd, onMenu }: { pages: Page[]; index: number; size: { width: number; height: number }; onOpen: (index: number) => void; onAdd: () => void; onMenu: (index: number, anchor: MenuAnchor) => void }) {
  const { t } = useTranslation()
  const full = pages.length >= MAX_PAGES
  const width = 150
  const height = Math.min(260, Math.max(60, (width * size.height) / size.width))
  const [hover, setHover] = useState<number | null>(null)
  return (
    <div className="absolute inset-0 overflow-auto p-8" data-testid="pages-overview">
      <ul className="m-0 flex list-none flex-wrap justify-center gap-7 p-0">
        {pages.map((page, at) => (
          <li
            key={page.id}
            className="flex flex-col items-center gap-2 [content-visibility:auto]"
            onMouseEnter={() => setHover(at)}
            onMouseLeave={() => setHover(null)}
            onContextMenu={(event) => {
              event.preventDefault()
              onMenu(at, { x: event.clientX, y: event.clientY })
            }}
          >
            <div className="relative">
              <button
                type="button"
                onClick={() => onOpen(at)}
                aria-label={pageLabel(page, at)}
                className={'relative block overflow-hidden rounded-[6px] ' + (at === index ? 'ring-2 ring-accent-500' : 'ring-1 ring-ink-700')}
                style={{ width, height }}
                data-testid="overview-page"
              >
                <PagePreview width={size.width} height={size.height} background={page.background} fill={page.fill} elements={page.elements} className={'h-full w-full ' + (isHiddenPage(page) ? 'opacity-35 grayscale' : '')} />
                {isHiddenPage(page) && <HiddenMark />}
              </button>
              <span className={'absolute top-1.5 right-1.5 rounded-[8px] bg-ink-900/90 ' + (hover === at ? '' : 'opacity-0 focus-within:opacity-100')}>
                <IconButton icon={MoreHorizontal} label={t('designs.menu.label', { name: pageLabel(page, at) })} onClick={(event) => onMenu(at, event.currentTarget)} testId="overview-menu" />
              </span>
            </div>
            <span className="max-w-[150px] truncate text-[12.5px] text-mist-300" title={pageLabel(page, at)} data-testid="overview-label">
              {pageLabel(page, at)}
            </span>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={onAdd}
            disabled={full}
            aria-label={t('workbench.pages.add')}
            title={full ? t('workbench.pages.most') : t('workbench.pages.add')}
            className="flex items-center justify-center rounded-[6px] border-[1.5px] border-dashed border-mist-500 text-mist-400 not-disabled:hover:text-mist-100 disabled:cursor-not-allowed disabled:opacity-50"
            style={{ width, height }}
          >
            <Plus className="h-[22px] w-[22px]" aria-hidden />
          </button>
        </li>
      </ul>
    </div>
  )
}
