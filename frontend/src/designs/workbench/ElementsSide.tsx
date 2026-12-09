/**
 * The side part "Elemente", laid out like a gallery: the overview shows "Zuletzt verwendet" and every section with one
 * row and "Alle anzeigen"; a section shows its groups, each with a row and "Alle anzeigen"; a group shows all its
 * tiles. A back arrow leads one step up. One search runs over every group of every section, in German and English.
 *
 * Sections come from two places: those that register themselves (``gallery.ts``: shapes, frames, graphics …) and the
 * ones built in here (icons, grids, charts, plans and sketches, QR code). Pictures of the tiles are drawn from the same
 * data the page is drawn from.
 */
import { ChevronLeft, QrCode } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { SearchField } from '../../vendor/nexui'
import { CHART_PRESETS, exampleChart, type ChartPreset } from '../render/chart'
import { drawElement } from '../render/draw'
import { iconParts, type IconNode } from '../render/icons'
import { LOOKS, type Look } from '../shapes/library/looks'
import { LIBRARY_COUNT, loadExtra, onLibrary, packages } from '../shapes/registry'
import { Segment } from './controls'
import { BUILTIN_ORDER, FEATURED, tileMatches, type ShapeChoice } from './elements'
import { fitRow, gallerySections, itemMatches, onGallery, recentKeys, rememberRecent, rowOf } from './gallery'
import './gallery/index'
import { FrameSetPicture } from './gallery/pictures'
import { GRIDS, gridBoxes, type GridLayout } from './grids'
import { ICON_COUNT, iconLabel, iconsNow, loadIcons, onIcons, searchIcons } from './iconData'
import { shapeMatches, ShapePicture, Tile } from './ShapePanels'

/** How many tiles a row shows. */
const ROW = 4
/** How many tiles an open group shows at first, and how many more each "Mehr anzeigen" adds. */
const PAGE = 240

type TileData = { key: string; label: string; choice: ShapeChoice; picture: () => ReactNode; testId: string; swap: boolean; wide?: boolean }
type Group = { id: string; title: string; tiles: TileData[] | null; credit?: string }
type Section = { id: string; title: string; groups: Group[]; featured: string[]; swap: boolean; total: number }
type View = { section: string; group?: string } | null

// ---- Pictures --------------------------------------------------------------------------------------------------------

/** A grid's tile: the sample picture in every cell. */
function GridPicture({ layout }: { layout: GridLayout }) {
  const boxes = gridBoxes(layout.cells, { width: 100, height: 100 }, 5)
  return <FrameSetPicture frameSet={{ view: [100, 100], before: [], after: [], cells: boxes.map((box) => ({ x: box.x, y: box.y, w: box.width, h: box.height, shape: 'rect', round: 0.06 })) }} />
}

export function IconPicture({ nodes }: { nodes: IconNode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {iconParts(nodes).map((part, index) => (
        <path key={index} d={part.d} fill={part.solid ? 'currentColor' : 'none'} />
      ))}
    </svg>
  )
}

/** A chart's tile: drawn by the page's own renderer from its example data, without texts. */
function ChartPicture({ preset }: { preset: ChartPreset }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const chart = { ...exampleChart(preset, { categories: ['', '', '', ''], series: ['', ''], parts: ['', '', '', ''], locale: 'de' }), legend: false, axes: false, grid: false, showValues: false, lineWidth: 3.5 }
    const side = 96
    const width = preset.kind === 'progressBar' ? 88 : 80
    const height = preset.kind === 'progressBar' ? 14 : preset.kind === 'progressRing' || preset.kind === 'pie' || preset.kind === 'donut' ? 72 : 64
    ctx.clearRect(0, 0, side, side)
    drawElement(ctx, { id: 'tile', type: 'chart', name: '', x: (side - width) / 2, y: (side - height) / 2, width, height, rotation: 0, opacity: 1, chart }, { quality: 'thumb', editing: false })
  }, [preset])
  return <canvas ref={ref} width={96} height={96} className="h-full w-full" aria-hidden />
}

function Skeleton({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="aspect-square animate-pulse rounded-[10px] bg-ink-800" aria-hidden />
      ))}
    </div>
  )
}

/** "Elemente": galleries of shapes and frames. */
export function ShapesSide({ onPick, look, onLook, swapping = false, onCancelSwap }: { onPick: (choice: ShapeChoice) => void; look: Look; onLook: (look: Look) => void; swapping?: boolean; onCancelSwap?: () => void }) {
  const { t, i18n } = useTranslation()
  const [query, setQuery] = useState('')
  const [view, setView] = useState<View>(null)
  const [limit, setLimit] = useState(PAGE)
  const [recent, setRecent] = useState<string[]>(() => recentKeys())
  const [, setLoaded] = useState(0)
  const [iconsFailed, setIconsFailed] = useState(false)
  const bump = () => setLoaded((n) => n + 1)
  useEffect(() => onLibrary(bump), [])
  useEffect(() => onIcons(bump), [])
  useEffect(() => onGallery(bump), [])
  useEffect(() => {
    void loadExtra().catch(() => undefined)
    void loadIcons().catch(() => setIconsFailed(true))
    for (const { section } of gallerySections()) void section.load?.().catch(() => undefined)
  }, [])
  useEffect(() => setLimit(PAGE), [query, view])
  // A swap shows only what can be another outline: back to the overview when it starts.
  useEffect(() => setView(null), [swapping])

  const needle = query.trim().toLocaleLowerCase()
  const lang = i18n.language.startsWith('de') ? 'de' : 'en'
  const icons = iconsNow()
  const iconsFound = useMemo(() => (icons ? searchIcons(icons, needle) : []), [icons, needle])

  // ---- All sections with their groups, filtered by the search ----
  const sections: (Section & { order: number })[] = []
  for (const { section, order } of gallerySections()) {
    const groups = section.groups().map((group) => ({
      id: group.id,
      title: group.name[lang],
      credit: group.credit?.[lang],
      tiles: group.items
        ? group.items
            .filter((item) => itemMatches(item, needle))
            .map((item) => ({
              key: item.id,
              label: item.name[lang],
              choice: item.choice ?? ({ kind: 'gallery', id: item.id } as ShapeChoice),
              picture: item.picture,
              testId: item.id.replace(/\//g, '-'),
              swap: !!item.swap,
              wide: !!group.wide,
            }))
        : null,
    }))
    const total = section.groups().reduce((sum, group) => sum + (group.items?.length ?? 0), 0)
    sections.push({ id: section.id, title: section.name[lang], groups, featured: section.featured ?? [], swap: groups.some((group) => group.tiles?.some((tile) => tile.swap)), total, order })
  }
  const one = (id: string, title: string, tiles: TileData[] | null, order: number, featured: string[] = [], total = tiles?.length ?? 0): Section & { order: number } => ({ id, title, groups: [{ id, title, tiles }], featured, swap: false, total, order })
  sections.push(
    one(
      'icons',
      t('elements.sections.icons'),
      icons ? iconsFound.map((icon) => ({ key: `icon/${icon.name}`, label: iconLabel(icon.name), choice: { kind: 'icon', icon: icon.name }, picture: () => <IconPicture nodes={icon.nodes} />, testId: 'icon-tile', swap: false })) : iconsFailed ? [] : null,
      BUILTIN_ORDER.icons,
      (FEATURED.icons ?? []).map((name) => `icon/${name}`),
      ICON_COUNT,
    ),
    one(
      'grids',
      t('elements.sections.grids'),
      GRIDS.filter((layout) => tileMatches(needle, t(`elements.grids.${layout.id}`), layout.words)).map((layout) => ({ key: `grid/${layout.id}`, label: t(`elements.grids.${layout.id}`), choice: { kind: 'grid', layout: layout.id }, picture: () => <GridPicture layout={layout} />, testId: `grid-${layout.id}`, swap: false })),
      BUILTIN_ORDER.grids,
      (FEATURED.grids ?? []).map((id) => `grid/${id}`),
    ),
    one(
      'charts',
      t('elements.sections.charts'),
      CHART_PRESETS.filter((preset) => tileMatches(needle, t(`charts.presets.${preset.id}`), preset.words)).map((preset) => ({ key: `chart/${preset.id}`, label: t(`charts.presets.${preset.id}`), choice: { kind: 'chart', preset: preset.id }, picture: () => <ChartPicture preset={preset} />, testId: `chart-${preset.id}`, swap: false })),
      BUILTIN_ORDER.charts,
      (FEATURED.charts ?? []).map((id) => `chart/${id}`),
    ),
  )
  const library: Section & { order: number } = {
    id: 'library',
    title: t('elements.sections.library'),
    order: BUILTIN_ORDER.library,
    featured: [],
    swap: true,
    total: LIBRARY_COUNT,
    groups: packages().map((pkg) => ({
      id: `library-${pkg.id}`,
      title: pkg.name[lang] ?? pkg.name.en,
      tiles: pkg.shapes
        ? pkg.shapes
            .filter((def) => shapeMatches(def, needle))
            .map((def) => {
              const key = `${pkg.id}/${def.id}`
              return { key: `library/${key}`, label: def.name[lang] ?? def.name.en ?? def.id, choice: { kind: 'library', key, look } as ShapeChoice, picture: () => <ShapePicture def={def} look={look} shapeKey={key} />, testId: 'library-shape', swap: true }
            })
        : null,
    })),
  }
  sections.push(library)
  const qrName = t('workbench.shapes.names.qr')
  sections.push(one('qr', t('elements.sections.qr'), tileMatches(needle, qrName, ['qr-code', 'qr code', 'qr', 'link']) ? [{ key: 'qr', label: qrName, choice: { kind: 'qr' }, picture: () => <QrCode className="h-7 w-7" aria-hidden />, testId: 'basic-qr', swap: false }] : [], BUILTIN_ORDER.qr))
  sections.sort((a, b) => a.order - b.order)

  const shown = swapping
    ? sections.filter((section) => section.swap).map((section) => ({ ...section, groups: section.groups.map((group) => ({ ...group, tiles: group.tiles ? group.tiles.filter((tile) => tile.swap) : null })).filter((group) => group.tiles === null || group.tiles.length) }))
    : sections
  const total = sections.reduce((sum, section) => sum + section.total, 0)
  const number = new Intl.NumberFormat(i18n.language).format(total)

  // Every tile by its key, for "Zuletzt verwendet" (unfiltered by the search: built from the sections as they stand).
  const byKey = new Map<string, TileData>()
  for (const section of sections) for (const group of section.groups) for (const tile of group.tiles ?? []) byKey.set(tile.key, tile)
  const recentTiles = needle || swapping ? [] : recent.map((key) => byKey.get(key)).filter((tile): tile is TileData => !!tile)

  const pick = (tile: TileData) => {
    setRecent(rememberRecent(tile.key))
    onPick(tile.choice)
  }

  const grid = (list: TileData[]) => (
    <div className="grid grid-cols-4 gap-1.5">
      {list.map((tile) => (
        <Tile key={tile.key} label={tile.label} choice={tile.choice} onPick={() => pick(tile)} testId={tile.testId} wide={tile.wide}>
          {tile.picture()}
        </Tile>
      ))}
    </div>
  )

  const header = (title: string, testId: string, open: (() => void) | null, allTestId: string) => (
    <div className="flex items-baseline justify-between gap-2">
      <h3 className="m-0 text-[12.5px] font-semibold text-mist-200" data-testid={testId}>
        {title}
      </h3>
      {open && (
        <button type="button" className="shrink-0 rounded-[6px] px-1 text-[12px] font-semibold text-accent-500 hover:underline" onClick={open} data-testid={allTestId}>
          {t('elements.all')}
        </button>
      )}
    </div>
  )

  const search = (
    <div className="shrink-0">
      <SearchField size="sm" label={t('workbench.shapes.search', { number })} value={query} onValue={setQuery} onKeyDown={(event) => event.stopPropagation()} testId="shapes-search" />
    </div>
  )

  const swapNote = swapping ? (
    <div className="flex flex-col gap-2 rounded-[10px] border border-accent-500 p-2.5" data-testid="swap-note">
      <p className="m-0 text-[12.5px] text-mist-200">{t('shapeEdit.swapNote')}</p>
      <button type="button" className="nn-btn nn-btn-ghost w-full" onClick={onCancelSwap} data-testid="swap-cancel">
        {t('shapeEdit.swapCancel')}
      </button>
    </div>
  ) : null

  const aside = (children: ReactNode) => (
    <aside className="flex w-[272px] shrink-0 flex-col gap-4 overflow-y-auto border-r border-ink-700 bg-ink-900 p-4" data-testid="side-shapes">
      {children}
    </aside>
  )

  const back = (title: string, to: View, label: string) => (
    <div className="flex items-center gap-1.5">
      <button type="button" className="-ml-1.5 inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-mist-300 hover:bg-ink-800" aria-label={label} title={label} onClick={() => setView(to)} data-testid="elements-back">
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </button>
      <h2 className="m-0 text-[15px] font-bold text-mist-100" data-testid="elements-section-title">
        {title}
      </h2>
    </div>
  )

  const lookPicker = <Segment value={look} testPrefix="look" onPick={onLook} options={LOOKS.map((one) => ({ value: one, label: t(`workbench.shapes.looks.${one}`) }))} />
  const none = (
    <p className="m-0 text-[13px] text-mist-400" data-testid="shapes-none">
      {t('workbench.shapes.none')}
    </p>
  )

  const credit = (text: string, id: string) => (
    <p className="m-0 text-[11.5px] text-mist-500" data-testid={`elements-credit-${id}`}>
      {text}
    </p>
  )

  /** All tiles of a list, a page at a time. */
  const paged = (list: TileData[]) => (
    <>
      {grid(list.slice(0, limit))}
      {list.length > limit && (
        <button type="button" className="nn-btn nn-btn-ghost w-full" onClick={() => setLimit((n) => n + PAGE)} data-testid="elements-more">
          {t('elements.more', { count: list.length - limit })}
        </button>
      )}
    </>
  )

  // ---- "Zuletzt verwendet" open ----
  if (view?.section === 'recent' && recentTiles.length) {
    return aside(
      <>
        {back(t('elements.recent'), null, t('elements.back'))}
        {search}
        {grid(recentTiles)}
      </>,
    )
  }

  // ---- A section, or one of its groups, open ----
  const open = view ? shown.find((section) => section.id === view.section) : undefined
  if (open) {
    const single = open.groups.length === 1
    const group = view?.group ? open.groups.find((one) => one.id === view.group) : single ? open.groups[0] : undefined
    if (group) {
      const up: View = single ? null : { section: open.id }
      return aside(
        <>
          {back(single ? open.title : group.title, up, single ? t('elements.back') : t('elements.backTo', { name: open.title }))}
          {swapNote}
          {search}
          {open.id === 'library' && lookPicker}
          {group.tiles === null ? <Skeleton count={16} /> : group.tiles.length ? paged(group.tiles) : none}
          {open.id === 'icons' && <p className="m-0 text-[11.5px] text-mist-500">{t('elements.iconsCredit')}</p>}
          {group.credit && credit(group.credit, group.id)}
        </>,
      )
    }
    const found = open.groups.filter((one) => one.tiles === null || one.tiles.length)
    return aside(
      <>
        {back(open.title, null, t('elements.back'))}
        {swapNote}
        {search}
        {open.id === 'library' && lookPicker}
        {!found.length && none}
        {found.map((one) => (
          <section key={one.id} className="flex flex-col gap-1.5" style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 110px' }} data-testid={`elements-group-${one.id}`}>
            {header(one.title, `elements-group-title-${one.id}`, one.tiles && fitRow(one.tiles, ROW).length < one.tiles.length ? () => setView({ section: open.id, group: one.id }) : null, `elements-group-all-${one.id}`)}
            {one.tiles === null ? <Skeleton count={ROW} /> : grid(fitRow(one.tiles, ROW))}
            {one.credit && credit(one.credit, one.id)}
          </section>
        ))}
      </>,
    )
  }

  // ---- The overview ----
  const rows = shown.map((section) => ({ section, row: rowOf(section.groups, section.featured, ROW), loading: section.groups.some((group) => group.tiles === null) }))
  const visible = rows.filter(({ row, loading }) => row.length || (loading && !needle))
  return aside(
    <>
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{swapping ? t('shapeEdit.swap') : t('workbench.tools.shapes')}</h2>
      {swapNote}
      {search}
      {needle && !visible.length && none}
      {recentTiles.length > 0 && (
        <section className="flex flex-col gap-1.5" data-testid="elements-recent">
          {header(t('elements.recent'), 'elements-recent-title', fitRow(recentTiles, ROW).length < recentTiles.length ? () => setView({ section: 'recent' }) : null, 'elements-all-recent')}
          {grid(fitRow(recentTiles, ROW))}
        </section>
      )}
      {visible.map(({ section, row, loading }) => {
        const count = section.groups.reduce((sum, group) => sum + (group.tiles?.length ?? 0), 0)
        const more = count > ROW || section.groups.length > 1 || loading
        return (
          <section key={section.id} className="flex flex-col gap-1.5" data-testid={`elements-${section.id}`}>
            {header(section.title, `elements-title-${section.id}`, more ? () => setView({ section: section.id }) : null, `elements-all-${section.id}`)}
            {row.length ? grid(row) : <Skeleton count={ROW} />}
          </section>
        )
      })}
    </>,
  )
}

