/**
 * The bars beside the surface:
 * the tools on the left with the side part of the chosen one, the properties of the chosen elements on the right, and
 * there "Seiten" while nothing is chosen. Tools without a side part of their own open one with only their name.
 */
import {
  Aperture,
  Brush,
  ChevronDown,
  Eye,
  EyeOff,
  Image,
  Layers,
  LayoutTemplate,
  Lock,
  PaintRoller,
  Plus,
  Shapes,
  Sparkles,
  Star,
  Table,
  Type,
  Unlock,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent, type MouseEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Check } from '../../components/Check'
import type { Unit } from '../api'
import { fromUnit, MAX_PAGES, normalizeRotation, toUnit, type Element, type Page } from '../model'
import { plainText, textOf } from '../render/text'
import { CHIP, GROUP_LABEL, NumberField, Segment } from './controls'
import { kindKey, layerOf, overlapping, type Align, type Arrange } from './ops'
import { LinkGroup } from './LinkGroup'
import { SHADOW_KINDS, ShadowGroup } from './ShadowGroup'
import { TOOLS, type Tool } from './tools'

const TOOL_ICONS: Record<Tool, LucideIcon> = {
  templates: LayoutTemplate,
  text: Type,
  shapes: Shapes,
  images: Image,
  photos: Aperture,
  brand: Star,
  table: Table,
  draw: Brush,
  layers: Layers,
}


export function Toolbar({ tool, open, onTool, disabled = false }: { tool: Tool; open: boolean; onTool: (tool: Tool) => void; disabled?: boolean }) {
  const { t } = useTranslation()
  return (
    <nav className="flex w-20 shrink-0 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto border-r border-ink-700 bg-ink-900 p-2" data-testid="toolbar">
      {TOOLS.map((one) => {
        const Icon = TOOL_ICONS[one]
        const active = tool === one && open
        return (
          <button
            key={one}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onTool(one)}
            className={
              'flex min-h-14 w-full shrink-0 flex-col items-center justify-center gap-1 rounded-[10px] px-1 py-1.5 text-[11px] leading-tight break-words hyphens-auto disabled:opacity-40 ' +
              (active ? 'nn-chosen font-semibold' : 'text-mist-300 not-disabled:hover:bg-ink-800 not-disabled:hover:text-mist-100')
            }
            data-testid={`tool-${one}`}
          >
            <Icon className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden />
            <span className="max-w-full text-center">{t(`workbench.tools.${one}`)}</span>
          </button>
        )
      })}
    </nav>
  )
}

function Side({ title, children, testId }: { title: string; children?: ReactNode; testId?: string }) {
  return (
    <aside className="flex w-[272px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-ink-700 bg-ink-900 p-4" data-testid={testId ?? 'side'}>
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{title}</h2>
      {children}
    </aside>
  )
}

/** "Notizen": what the speaker wants to say on this page; kept with the page, taken when the field is left. */
function NotesField({ value, onCommit }: { value: string; onCommit: (notes: string) => void }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)
  const done = () => {
    if (draft === null) return
    const next = draft.slice(0, 5000)
    setDraft(null)
    if (next !== value) onCommit(next)
  }
  return (
    <label className="flex flex-col gap-1.5">
      <span className={GROUP_LABEL}>{t('edit.notes.title')}</span>
      <textarea
        className="min-h-[96px] resize-y rounded-[8px] border border-ink-700 bg-ink-850 px-2.5 py-2 text-[13px] leading-[1.45] text-mist-100 outline-none placeholder:text-mist-600 focus:border-focus focus:ring-3 focus:ring-focus-halo"
        placeholder={t('edit.notes.hint')}
        value={draft ?? value}
        maxLength={5000}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={done}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setDraft(null)
            ;(event.target as HTMLTextAreaElement).blur()
          }
          event.stopPropagation()
        }}
        data-testid="page-notes"
      />
    </label>
  )
}

/** The side part of the chosen tool: "Ebenen", and the name alone for tools without a side part of their own. */
export function ToolSide({
  tool,
  elements,
  selection,
  onSelect,
  onRemove,
  onToggle,
  onMoveLayer,
  onBackground,
}: {
  tool: Tool
  elements: Element[]
  selection: string[]
  onSelect: (ids: string[]) => void
  /** Entf on a layer in the list: that element goes (a locked one stays). */
  onRemove: (id: string) => void
  onToggle: (id: string, what: 'hidden' | 'locked') => void
  onMoveLayer: (id: string, index: number) => void
  onBackground: () => void
}) {
  const { t } = useTranslation()
  if (tool === 'layers') return <LayersSide elements={elements} selection={selection} onSelect={onSelect} onRemove={onRemove} onToggle={onToggle} onMoveLayer={onMoveLayer} onBackground={onBackground} />
  return <Side title={t(`workbench.tools.${tool}`)} testId={`side-${tool}`} />
}

/** "Ebenen": front on top, "Hintergrund" at the bottom, dragging changes the order. */
function LayersSide({
  elements,
  selection,
  onSelect,
  onRemove,
  onToggle,
  onMoveLayer,
  onBackground,
}: {
  elements: Element[]
  selection: string[]
  onSelect: (ids: string[]) => void
  onRemove: (id: string) => void
  onToggle: (id: string, what: 'hidden' | 'locked') => void
  onMoveLayer: (id: string, index: number) => void
  onBackground: () => void
}) {
  const { t } = useTranslation()
  const [over, setOver] = useState<number | null>(null)
  // "Alle" or "Überlappend": only what lies over or under the chosen elements.
  const [only, setOnly] = useState<'all' | 'overlapping'>('all')
  const near = only === 'overlapping' && selection.length ? overlapping(elements, selection) : null
  const rows = [...elements].reverse().filter((element) => !near || near.has(element.id))
  // After Entf the focus goes to the layer that took the removed one's place, so one can go on with the keys.
  const list = useRef<HTMLUListElement>(null)
  const refocus = useRef<number | null>(null)
  useEffect(() => {
    if (refocus.current === null) return
    const names = list.current?.querySelectorAll<HTMLElement>('[data-layer-name]') ?? []
    const at = refocus.current
    refocus.current = null
    ;(names[Math.min(at, names.length - 1)] ?? list.current?.querySelector<HTMLElement>('[data-testid="layer-background"]'))?.focus()
  }, [rows.length])
  const drop = (event: DragEvent, row: number) => {
    event.preventDefault()
    setOver(null)
    const id = event.dataTransfer.getData('application/x-nexdesign-layer')
    if (id && rows[row]) onMoveLayer(id, elements.indexOf(rows[row]))
  }
  return (
    <Side title={t('workbench.tools.layers')} testId="side-layers">
      <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400">{t('workbench.layers.hint')}</p>
      <Segment
        options={[
          { value: 'all', label: t('bars.layers.all') },
          { value: 'overlapping', label: t('bars.layers.overlapping') },
        ]}
        value={only}
        onPick={setOnly}
        testPrefix="layers-only"
        label={t('bars.layers.label')}
      />
      {only === 'overlapping' && !selection.length && (
        <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400" data-testid="layers-pick">
          {t('bars.layers.pick')}
        </p>
      )}
      <ul ref={list} className="m-0 flex list-none flex-col gap-0.5 p-0" data-testid="layers">
        {rows.map((element, row) => {
          const chosen = selection.includes(element.id)
          const name = element.type === 'text' ? plainText(textOf(element).paragraphs).replace(/\s+/g, ' ').trim().slice(0, 80) : element.name?.trim()
          const text = name ? `${t(kindKey(element.type))} · ${name}` : t(kindKey(element.type))
          return (
            <li
              key={element.id}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData('application/x-nexdesign-layer', element.id)
                event.dataTransfer.effectAllowed = 'move'
              }}
              onDragOver={(event) => {
                event.preventDefault()
                setOver(row)
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(event) => drop(event, row)}
              className={'flex items-center gap-1 rounded-[9px] pr-1 ' + (chosen ? 'nn-chosen' : 'hover:bg-ink-800') + (over === row ? ' ring-2 ring-accent-500' : '')}
              data-testid="layer-row"
            >
              <button
                type="button"
                className={'min-w-0 flex-1 truncate py-2 pl-2.5 text-left text-[13px] ' + (element.hidden ? 'text-mist-600' : chosen ? '' : 'text-mist-200')}
                title={text}
                aria-pressed={chosen}
                data-layer-name
                onClick={(event) => onSelect(event.shiftKey ? (chosen ? selection.filter((id) => id !== element.id) : [...selection, element.id]) : [element.id])}
                onKeyDown={(event) => {
                  // The focused layer: Entf removes it, Esc lets go of what is chosen.
                  if ((event.key === 'Delete' || event.key === 'Backspace') && !element.locked) {
                    event.preventDefault()
                    refocus.current = row
                    onRemove(element.id)
                  } else if (event.key === 'Escape') {
                    event.preventDefault()
                    onSelect([])
                  }
                }}
              >
                {text}
              </button>
              <IconButton
                icon={element.hidden ? EyeOff : Eye}
                label={element.hidden ? t('workbench.layers.show') : t('workbench.layers.hide')}
                onClick={() => onToggle(element.id, 'hidden')}
                testId="layer-hide"
              />
              <IconButton
                icon={element.locked ? Lock : Unlock}
                label={element.locked ? t('workbench.layers.unlock') : t('workbench.layers.lock')}
                onClick={() => onToggle(element.id, 'locked')}
                testId="layer-lock"
              />
            </li>
          )
        })}
        <li className="flex items-center rounded-[9px] hover:bg-ink-800">
          <button type="button" className="flex-1 py-2 pl-2.5 text-left text-[13px] text-mist-400" onClick={onBackground} data-testid="layer-background">
            {t('workbench.layers.background')}
          </button>
        </li>
      </ul>
    </Side>
  )
}

export function IconButton({ icon: Icon, label, onClick, disabled = false, pressed, testId, size = 'sm' }: { icon: LucideIcon; label: string; onClick?: (event: MouseEvent<HTMLButtonElement>) => void; disabled?: boolean; pressed?: boolean; testId?: string; size?: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
      className={
        'inline-flex shrink-0 items-center justify-center rounded-[8px] text-mist-300 not-disabled:hover:bg-ink-800 not-disabled:hover:text-mist-100 disabled:cursor-not-allowed disabled:text-mist-600 ' +
        (size === 'md' ? 'h-9 w-9' : 'h-7 w-7') +
        (pressed ? ' nn-chosen' : '')
      }
    >
      <Icon className={size === 'md' ? 'h-[18px] w-[18px]' : 'h-4 w-4'} strokeWidth={1.8} aria-hidden />
    </button>
  )
}

/** The properties of the chosen element or elements. */
export function Properties({
  elements,
  selection,
  unit,
  onChange,
  onArrange,
  onAlign,
  onDistribute,
  onTidy,
  onGroup,
  onLock,
  onDuplicate,
  onDelete,
  head,
  hideOpacity = false,
  copyStyle,
  pages,
  onAnimate,
  extra,
}: {
  /** More for what is chosen, over "Anordnen" (editing a whole grid). */
  extra?: ReactNode
  /** The pages of the design, for a link to one of them. */
  pages?: Pick<Page, 'id'>[]
  /** "Animieren …": opens the animation of the chosen element. */
  onAnimate?: () => void
  /** "Stil kopieren" for an element with a look: pressed while the next click takes it. */
  copyStyle?: { active: boolean; onClick: () => void }
  /** The kind's own properties (text, shape, image), in place of the plain head. */
  head?: ReactNode
  hideOpacity?: boolean
  elements: Element[]
  selection: string[]
  unit: Unit
  onChange: (id: string, change: Partial<Element>, keep?: { ratio: boolean; edge: 'width' | 'height' }) => void
  onArrange: (direction: Arrange) => void
  onAlign: (how: Align) => void
  /** "Gleichmäßig verteilen" (3 and more) and "Aufräumen" (2 and more). */
  onDistribute: (axis: 'x' | 'y') => void
  onTidy: () => void
  onGroup: () => void
  onLock: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const chosen = elements.filter((element) => selection.includes(element.id))
  const one = chosen.length === 1 ? chosen[0] : null
  const isGroup = !!one && one.type === 'group'
  const allLocked = chosen.length > 0 && chosen.every((element) => element.locked)
  const digits = unit === 'px' ? 0 : unit === 'mm' ? 1 : 2
  const ratio = !!one?.keepRatio
  return (
    <aside className="flex w-[292px] shrink-0 flex-col gap-[13px] overflow-y-auto border-l [&>*]:shrink-0 border-ink-700 bg-ink-900 p-4" data-testid="properties">
      {one && head}
      {one && (
        <>
          {!head && <div className="flex items-baseline justify-between gap-2">
            <h2 className="m-0 truncate text-[15px] font-bold text-mist-100">{t(kindKey(one.type))}</h2>
            <span className="shrink-0 text-xs text-mist-500" data-testid="layer-of">
              {t('workbench.layer', layerOf(elements, one.id))}
            </span>
          </div>}
          <div className="grid grid-cols-2 gap-2.5">
            <NumberField label={t('workbench.fields.x')} value={toUnit(one.x, unit)} suffix={unit} digits={digits} onCommit={(value) => onChange(one.id, { x: fromUnit(value, unit) })} testId="field-x" />
            <NumberField label={t('workbench.fields.y')} value={toUnit(one.y, unit)} suffix={unit} digits={digits} onCommit={(value) => onChange(one.id, { y: fromUnit(value, unit) })} testId="field-y" />
            <NumberField
              label={t('workbench.fields.width')}
              value={toUnit(one.width, unit)}
              suffix={unit}
              digits={digits}
              onCommit={(value) => onChange(one.id, { width: fromUnit(Math.max(value, minimum(unit)), unit) }, { ratio, edge: 'width' })}
              testId="field-width"
            />
            <NumberField
              label={t('workbench.fields.height')}
              value={toUnit(one.height, unit)}
              suffix={unit}
              digits={digits}
              onCommit={(value) => onChange(one.id, { height: fromUnit(Math.max(value, minimum(unit)), unit) }, { ratio, edge: 'height' })}
              testId="field-height"
            />
            <NumberField label={t('workbench.fields.rotation')} value={Math.round((one.rotation || 0) * 100) / 100} suffix="°" digits={2} onCommit={(value) => onChange(one.id, { rotation: normalizeRotation(value) })} testId="field-rotation" />
            {!hideOpacity && <NumberField
              label={t('workbench.fields.opacity')}
              value={Math.round((one.opacity ?? 1) * 100)}
              suffix="%"
              digits={0}
              onCommit={(value) => onChange(one.id, { opacity: Math.min(100, Math.max(0, value)) / 100 })}
              testId="field-opacity"
            />}
          </div>
          <label className="flex items-center gap-2 text-[13px] text-mist-200">
            <Check checked={ratio} onChange={(value) => onChange(one.id, { keepRatio: value })} data-testid="keep-ratio" />
            {t('workbench.fields.ratio')}
          </label>
        </>
      )}
      {one && SHADOW_KINDS.has(one.type) && <ShadowGroup element={one} onChange={(change) => onChange(one.id, change)} />}
      {one && pages && <LinkGroup key={one.id} element={one} pages={pages} onChange={(href) => onChange(one.id, { href })} />}
      {one && onAnimate && (
        <button type="button" className="nn-btn nn-btn-ghost w-full shrink-0" onClick={onAnimate} data-testid="animate-open">
          <Sparkles className="h-4 w-4" aria-hidden />
          {t('motion.open')}
        </button>
      )}
      {extra}
      <div className="flex flex-col gap-1.5">
        <h3 className={GROUP_LABEL}>{t('workbench.arrange.title')}</h3>
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" className={CHIP + ' justify-center px-1.5 text-[12.5px] whitespace-nowrap'} title={t('edit.arrange.frontKey')} onClick={() => onArrange('front')} data-testid="arrange-front">
            {t('edit.arrange.front')}
          </button>
          <button type="button" className={CHIP + ' justify-center px-1.5 text-[12.5px] whitespace-nowrap'} title={t('edit.arrange.forwardKey')} onClick={() => onArrange('forward')} data-testid="arrange-forward">
            {t('workbench.arrange.forward')}
          </button>
          <button type="button" className={CHIP + ' justify-center px-1.5 text-[12.5px] whitespace-nowrap'} title={t('edit.arrange.backKey')} onClick={() => onArrange('back')} data-testid="arrange-back">
            {t('edit.arrange.back')}
          </button>
          <button type="button" className={CHIP + ' justify-center px-1.5 text-[12.5px] whitespace-nowrap'} title={t('edit.arrange.backwardKey')} onClick={() => onArrange('backward')} data-testid="arrange-backward">
            {t('workbench.arrange.backward')}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={CHIP} disabled={!isGroup && chosen.length < 2} onClick={onGroup} data-testid="arrange-group">
            {isGroup ? t('workbench.arrange.ungroup') : t('workbench.arrange.group')}
          </button>
          <button type="button" className={CHIP} onClick={onLock} data-testid="arrange-lock">
            {allLocked ? t('workbench.arrange.unlock') : t('workbench.arrange.lock')}
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className={GROUP_LABEL}>{t('workbench.align.title')}</h3>
          <span className="truncate text-[11.5px] text-mist-500" data-testid="align-target">
            {chosen.length === 1 ? t('edit.align.toPage') : t('edit.align.toSelection')}
          </span>
        </div>
        <Segment
          disabled={allLocked}
          onPick={onAlign}
          options={[
            { value: 'left', label: t('workbench.align.left') },
            { value: 'center', label: t('workbench.align.center') },
            { value: 'right', label: t('workbench.align.right') },
          ]}
        />
        <Segment
          disabled={allLocked}
          onPick={onAlign}
          options={[
            { value: 'top', label: t('workbench.align.top') },
            { value: 'middle', label: t('workbench.align.middle') },
            { value: 'bottom', label: t('workbench.align.bottom') },
          ]}
        />
        {chosen.length >= 2 && (
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={CHIP} disabled={allLocked || chosen.length < 3} title={t('edit.align.spreadHint')} onClick={() => onDistribute('x')} data-testid="distribute-x">
              {t('edit.align.spreadX')}
            </button>
            <button type="button" className={CHIP} disabled={allLocked || chosen.length < 3} title={t('edit.align.spreadHint')} onClick={() => onDistribute('y')} data-testid="distribute-y">
              {t('edit.align.spreadY')}
            </button>
            <button type="button" className={CHIP} disabled={allLocked} title={t('edit.align.tidyHint')} onClick={onTidy} data-testid="tidy">
              {t('edit.align.tidy')}
            </button>
          </div>
        )}
      </div>
      {one && copyStyle && (
        <button
          type="button"
          aria-pressed={copyStyle.active}
          className={'nn-btn nn-btn-ghost w-full shrink-0 ' + (copyStyle.active ? 'nn-chosen' : '')}
          onClick={copyStyle.onClick}
          title={t('styling.copy.title')}
          data-testid="copy-style"
        >
          <PaintRoller className="h-4 w-4" aria-hidden />
          {copyStyle.active ? t('styling.copy.active') : t('styling.copy.button')}
        </button>
      )}
      <div className="mt-auto grid grid-cols-2 gap-2 pt-2">
        <button type="button" className="nn-btn nn-btn-ghost" onClick={onDuplicate} data-testid="duplicate">
          {t('workbench.duplicate')}
        </button>
        <button
          type="button"
          className="nn-btn border border-bad-500 text-bad-500 not-disabled:hover:bg-ink-800"
          disabled={allLocked}
          onClick={onDelete}
          data-testid="delete"
        >
          {t('workbench.delete')}
        </button>
      </div>
    </aside>
  )
}

function minimum(unit: Unit): number {
  return unit === 'in' ? 0.01 : 1
}

const SWATCHES = ['#fff4e6', '#ffffff', '#14141a', '#fde68a']

/** "Seiten": the number, the format, "Format ändern …", the background. */
export function PagesSide({
  pages,
  page,
  formatText,
  onReformat,
  onBackground,
  onNotes,
  onAnimate,
  children,
}: {
  pages: Page[]
  page: Page
  formatText: string
  onReformat: () => void
  onBackground: (color: string) => void
  /** "Notizen" of the page (speaker notes): one step when the field is left. */
  onNotes?: (notes: string) => void
  /** "Animieren …": how the page and its elements come in when presenting. */
  onAnimate?: () => void
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const [own, setOwn] = useState(page.background)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => setOwn(page.background), [page.background])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (
    <aside className="flex w-[292px] shrink-0 flex-col gap-[13px] overflow-y-auto border-l [&>*]:shrink-0 border-ink-700 bg-ink-900 p-4" data-testid="pages-side">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('workbench.pages.title')}</h2>
        <span className="text-xs text-mist-500" data-testid="page-count">
          {t('workbench.pages.count', { count: pages.length })}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[11.5px] font-semibold text-mist-500">{t('workbench.pages.format')}</span>
        <button
          type="button"
          onClick={onReformat}
          className="flex min-h-10 items-center gap-2 rounded-[8px] border border-ink-700 bg-ink-850 px-3 py-1.5 text-left text-[13px] leading-snug text-mist-100"
          title={formatText}
          data-testid="format-field"
        >
          <span className="min-w-0 flex-1 break-words">{formatText}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-mist-500" aria-hidden />
        </button>
      </div>
      <button type="button" className="nn-btn nn-btn-ghost w-full" onClick={onReformat} data-testid="reformat">
        {t('workbench.pages.reformat')}
      </button>
      <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400">{t('workbench.pages.reformatHint')}</p>
      {pages.length >= MAX_PAGES && <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400">{t('workbench.pages.most')}</p>}
      <div className="flex flex-col gap-2">
        <h3 className={GROUP_LABEL}>{t('workbench.pages.background')}</h3>
        <div className="flex flex-wrap gap-2">
          {SWATCHES.map((color) => {
            const active = page.background.toLowerCase() === color
            return (
              <button
                key={color}
                type="button"
                aria-label={color}
                aria-pressed={active}
                title={color}
                onClick={() => onBackground(color)}
                className={'h-7 w-7 rounded-[8px] border border-[#dcdce4] ' + (active ? 'ring-2 ring-accent-500 ring-offset-2 ring-offset-ink-900' : '')}
                style={{ background: color }}
                data-testid="swatch"
              />
            )
          })}
          <label
            className={'relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-dashed border-mist-500 text-mist-400 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus ' + (!SWATCHES.includes(page.background.toLowerCase()) ? 'ring-2 ring-accent-500 ring-offset-2 ring-offset-ink-900' : '')}
            title={t('workbench.pages.ownColor')}
            style={!SWATCHES.includes(page.background.toLowerCase()) ? { background: page.background } : undefined}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            <input
              type="color"
              aria-label={t('workbench.pages.ownColor')}
              className="absolute inset-0 cursor-pointer opacity-0"
              value={/^#[0-9a-f]{6}$/i.test(own) ? own : '#ffffff'}
              onChange={(event) => {
                const color = event.target.value
                setOwn(color)
                // The picker sends every colour it passes; the page takes the one it stops at.
                window.clearTimeout(timer.current)
                timer.current = window.setTimeout(() => onBackground(color), 250)
              }}
              data-testid="own-color"
            />
          </label>
        </div>
      </div>
      {onNotes && <NotesField key={page.id} value={page.notes ?? ''} onCommit={onNotes} />}
      {onAnimate && (
        <button type="button" className="nn-btn nn-btn-ghost w-full shrink-0" onClick={onAnimate} data-testid="animate-open">
          <Sparkles className="h-4 w-4" aria-hidden />
          {t('motion.open')}
        </button>
      )}
      {children}
    </aside>
  )
}
