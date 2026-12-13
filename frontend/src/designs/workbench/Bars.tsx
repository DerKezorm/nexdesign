/**
 * The two bars of the workbench around what is chosen:
 *
 * - the context bar over the surface, with the tools that fit what is chosen (a text: font, size with − and +, colour,
 *   bold, italic, underline, strike, capitals, alignment, list, spacing; a shape: fill and border; a line: colour and
 *   width; a photo: cut, flip, filters …), then transparency, animation, position and "Stil kopieren"; with nothing
 *   chosen the page's background, its animation and "Format ändern";
 * - the small bar that floats right over the chosen element: "Gruppieren" / "Gruppierung aufheben", "Kommentar",
 *   "Sperren", "Duplizieren", "Löschen" and "Mehr", which opens the element menu (also on the right mouse button).
 *
 * Everything here calls the same steps as the properties on the right; the bars only bring them closer.
 */
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowLeftRight,
  Blend,
  Bold,
  BringToFront,
  CaseUpper,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Crop,
  Dices,
  Download,
  Eraser,
  EyeOff,
  Files,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  ImagePlus,
  ImageUp,
  Italic,
  Link2,
  List,
  ListOrdered,
  Lock,
  LockOpen,
  MessageSquarePlus,
  Minus,
  MoreHorizontal,
  PaintRoller,
  Plus,
  Replace,
  Scissors,
  SendToBack,
  SlidersHorizontal,
  Sparkles,
  SquareRoundCorner,
  Strikethrough,
  Sun,
  Table2,
  Trash2,
  Underline,
  Ungroup,
  WandSparkles,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { Menu, menuPlace, type MenuAnchor } from '../../components/Menu'
import { Checkbox } from '../../vendor/nexui/Field'
import { parseNumber, shown, type Element } from '../model'
import { fontName } from '../render/assets'
import { cssPaint, type Paint } from '../render/paint'
import { SIZE_MAX, SIZE_MIN, type Align as TextAlign, type ListKind, type TextStyle } from '../render/text'
import { NumberField, PaintField } from './controls'
import type { Align, Arrange } from './ops'

// ---- Small parts ---------------------------------------------------------------------------------------------------

const BUTTON =
  'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[8px] text-[13px] font-medium text-mist-200 not-disabled:hover:bg-ink-800 not-disabled:hover:text-mist-100 disabled:cursor-not-allowed disabled:text-mist-600'

/** A button of a bar: an icon alone (with its name as title) or an icon with a word. */
function BarButton({
  icon: Icon,
  label,
  word,
  onClick,
  pressed,
  disabled = false,
  expanded,
  testId,
  children,
}: {
  icon?: LucideIcon | ((props: React.SVGProps<SVGSVGElement>) => ReactNode)
  label: string
  /** Shown beside the icon; without it the button is square. */
  word?: string
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void
  pressed?: boolean
  disabled?: boolean
  expanded?: boolean
  testId: string
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={word ? undefined : label}
      title={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={BUTTON + (word || children ? ' px-2' : ' w-[30px]') + (pressed ? ' nn-chosen' : '')}
      data-testid={testId}
    >
      {Icon && <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden />}
      {word && <span className="whitespace-nowrap">{word}</span>}
      {children}
    </button>
  )
}

function Divider() {
  return <span className="mx-1 h-6 w-px shrink-0 bg-ink-700" aria-hidden />
}

/**
 * A panel under a button of a bar (a colour, spacing, transparency): over everything, inside the window, closed by a
 * click outside or Escape. Unlike a menu it holds fields, so the arrow keys stay theirs.
 */
export function Popover({ anchor, onClose, label, children, width = 280, testId }: { anchor: HTMLElement; onClose: () => void; label: string; children: ReactNode; width?: number; testId: string }) {
  const panel = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])
  const measure = useCallback(() => {
    const element = panel.current
    if (!element) return
    const box = anchor.getBoundingClientRect()
    setPlace(menuPlace(box, { width: element.offsetWidth, height: element.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }, 'start'))
  }, [anchor])
  useLayoutEffect(measure, [measure])
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Node
      if (panel.current?.contains(target) || anchor.contains(target)) return
      // The colour picker of the system and menus of the panel live outside it.
      if ((target as HTMLElement).closest?.('[role="menu"]')) return
      close.current()
    }
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close.current()
      anchor.focus()
    }
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('keydown', key, true)
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('resize', measure)
    }
  }, [anchor, measure])
  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-label={label}
      className="fixed z-[60] flex max-h-[calc(100dvh-16px)] flex-col gap-3 overflow-y-auto rounded-[12px] border border-ink-700 bg-ink-900 p-3 text-mist-100 shadow-[0_12px_32px_rgba(0,0,0,0.28)]"
      style={{ left: place?.left ?? 0, top: place?.top ?? 0, width, visibility: place ? 'visible' : 'hidden' }}
      data-testid={testId}
    >
      {children}
    </div>,
    document.body,
  )
}

/** A button that opens a popover under it. */
function PopButton({ icon, label, word, testId, children, width, pressed, disabled }: { icon?: LucideIcon | ((props: React.SVGProps<SVGSVGElement>) => ReactNode); label: string; word?: string; testId: string; children: (close: () => void) => ReactNode; width?: number; pressed?: boolean; disabled?: boolean }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return (
    <>
      <BarButton icon={icon} label={label} word={word} pressed={pressed || !!anchor} expanded={!!anchor} disabled={disabled} onClick={(event) => setAnchor(anchor ? null : event.currentTarget)} testId={testId} />
      {anchor && (
        <Popover anchor={anchor} label={label} onClose={() => setAnchor(null)} width={width} testId={`${testId}-panel`}>
          {children(() => setAnchor(null))}
        </Popover>
      )}
    </>
  )
}

/** A colour button: the colour as a bar under a letter or as a swatch, the colour field in a popover. */
function ColorButton({
  label,
  value,
  colors,
  onChange,
  allowNone = false,
  allowGradient = true,
  letter = false,
  testId,
}: {
  label: string
  value: Paint | 'none'
  colors: string[]
  onChange: (paint: Paint | 'none') => void
  allowNone?: boolean
  allowGradient?: boolean
  /** "A" over a bar of the colour (text), else a swatch. */
  letter?: boolean
  testId: string
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const css = value === 'none' ? 'linear-gradient(135deg, transparent 45%, #e11d48 45%, #e11d48 55%, transparent 55%), #ffffff' : cssPaint(value)
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={!!anchor}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
        className={BUTTON + ' w-[30px] flex-col gap-0.5' + (anchor ? ' nn-chosen' : '')}
        data-testid={testId}
      >
        {letter ? (
          <>
            <span className="text-[15px] leading-none font-bold" aria-hidden>
              A
            </span>
            <span className="h-[3px] w-5 rounded-full border border-[#00000022]" style={{ background: css }} aria-hidden />
          </>
        ) : (
          <span className="h-5 w-5 rounded-full border border-[#dcdce4]" style={{ background: css }} aria-hidden />
        )}
      </button>
      {anchor && (
        <Popover anchor={anchor} label={label} onClose={() => setAnchor(null)} width={300} testId={`${testId}-panel`}>
          <PaintField label={label} value={value} colors={colors} allowNone={allowNone} allowGradient={allowGradient} onChange={onChange} testId={`${testId}-field`} />
        </Popover>
      )}
    </>
  )
}

/** The size of a text: − and + around a field; "–" while the chosen texts have different sizes. */
function SizeBox({ value, unit, onCommit, onStep, testId }: { value: number | null; unit: string; onCommit: (value: number) => void; onStep: (direction: 1 | -1) => void; testId: string }) {
  const { t, i18n } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)
  const text = value === null ? '–' : shown(value, i18n.language, 1)
  const done = () => {
    if (draft === null) return
    const parsed = parseNumber(draft)
    setDraft(null)
    if (parsed !== null && parsed !== value) onCommit(Math.min(SIZE_MAX, Math.max(SIZE_MIN, parsed)))
  }
  return (
    <div className="flex h-8 shrink-0 items-center rounded-[8px] border border-ink-700" role="group" aria-label={t('bars.size')} title={`${t('bars.size')} (${unit})`}>
      <button type="button" className={BUTTON + ' h-[30px] w-7 rounded-r-none'} aria-label={t('bars.smaller')} title={t('bars.smaller')} onMouseDown={(event) => event.preventDefault()} onClick={() => onStep(-1)} data-testid={`${testId}-minus`}>
        <Minus className="h-3.5 w-3.5" aria-hidden />
      </button>
      <input
        className="h-full w-11 border-x border-ink-700 bg-transparent text-center text-[13px] text-mist-100 tabular-nums outline-none focus:bg-ink-850"
        inputMode="decimal"
        aria-label={t('bars.size')}
        value={draft ?? text}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => {
          setDraft(value === null ? '' : text)
          event.target.select()
        }}
        onBlur={done}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
          if (event.key === 'Escape') {
            setDraft(null)
            ;(event.target as HTMLInputElement).blur()
          }
        }}
        data-testid={testId}
      />
      <button type="button" className={BUTTON + ' h-[30px] w-7 rounded-l-none'} aria-label={t('bars.larger')} title={t('bars.larger')} onMouseDown={(event) => event.preventDefault()} onClick={() => onStep(1)} data-testid={`${testId}-plus`}>
        <Plus className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  )
}

/** The next size of a text for − and +: whole steps in the small sizes, bigger ones above (like a type scale). */
// eslint-disable-next-line react-refresh/only-export-components
export function stepSize(size: number, direction: 1 | -1): number {
  const step = size < 24 ? 1 : size < 72 ? 2 : size < 200 ? 4 : 10
  const next = direction > 0 ? Math.floor(size / step) * step + step : Math.ceil(size / step) * step - step
  return Math.min(SIZE_MAX, Math.max(SIZE_MIN, next))
}

const ALIGN_ICONS: Record<TextAlign, LucideIcon> = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify }
const ALIGN_ORDER: TextAlign[] = ['left', 'center', 'right', 'justify']

// ---- The context bar -----------------------------------------------------------------------------------------------

/** What the bar knows about the chosen texts: one text, several, the texts in a group, a table's cells. */
export type TextBar = {
  fonts: string[]
  /** In the unit the bar shows (px or pt); ``null`` when the texts differ. */
  size: number | null
  style: TextStyle
  color: Paint | undefined
  caps: boolean
  list: ListKind | null
  align: TextAlign | null
  lineHeight: number | null
  letterSpacing: number | null
  /** A table or one of its cells: no list, capitals, spacing or effects. */
  cell: boolean
}

export type ContextBarProps = {
  chosen: Element[]
  sizeUnit: string
  colors: string[]
  text: TextBar | null
  onFont: () => void
  onStyle: (change: TextStyle) => void
  onSize: (size: number) => void
  onSizeStep: (direction: 1 | -1) => void
  onField: (change: { align?: TextAlign; lineHeight?: number; letterSpacing?: number; caps?: boolean }) => void
  onList: () => void
  /** The main colour of the chosen elements that are not text (a shape's fill, a line's colour). */
  paint: { label: string; value: Paint | 'none'; allowNone: boolean; allowGradient: boolean; onChange: (paint: Paint | 'none') => void } | null
  /** The colours of a graphic, one button each, and a new roll of a generated one ("Neu würfeln"). */
  graphic?: { colors: string[]; onColor: (index: number, color: string) => void; onReroll?: (() => void) | null } | null
  /** A shape's or frame's border. */
  border: { width: number; color: string; onWidth: (width: number) => void; onColor: (color: string) => void } | null
  /** The width of a line or a stroke. */
  lineWidth: { value: number; onChange: (width: number) => void } | null
  /** The rounded corners of a shape or frame with straight edges ("Ecken"). */
  corners?: { value: number; onChange: (radius: number) => void } | null
  /** Another outline for the chosen shape; its colour, text and size stay ("Form tauschen"). */
  onSwapShape?: (() => void) | null
  /** A line's ends change places ("Enden tauschen"). */
  onSwapEnds?: (() => void) | null
  /** The chosen shape has a text: its own tools stand before the text's. */
  shapeText?: boolean
  image: { flipX: boolean; flipY: boolean; onCrop: () => void; onFlip: (axis: 'x' | 'y') => void; onBackground?: () => void } | null
  /** A mockup: which page of the design its surface shows (or none), its light, putting an image on it, the picture. */
  mockup?: {
    pages: { id: string; label: string; here: boolean }[]
    shown: string | null
    filled: boolean
    lighting: boolean
    onPage: (page: string) => void
    onUpload: () => void
    onClear: () => void
    onLighting: (on: boolean) => void
    /** Cutting the image on the surface (``null`` while it shows a page or nothing). */
    onCrop: (() => void) | null
    onDownload: () => void
  } | null
  chart: boolean
  table: boolean
  opacity: number | null
  onOpacity: (opacity: number) => void
  onAnimate?: () => void
  onArrange: (direction: Arrange) => void
  onAlign: (how: Align) => void
  copyStyle?: { active: boolean; onClick: () => void }
  onUnlock: () => void
  /** Brings a group of the properties on the right into view (the effects of a text, a photo's filters). */
  onJump: (testId: string) => void
  /** Nothing chosen: the page. */
  page: { background: Paint; onBackground: (paint: Paint) => void; onReformat: () => void; onAnimate: () => void; onNotes: () => void } | null
  readOnly: boolean
}

/** The bar over the surface (DESIGN Werkzeugleisten): the tools for what is chosen. */
export function ContextBar(props: ContextBarProps) {
  const { t } = useTranslation()
  const { chosen, text, page } = props
  const locked = chosen.length > 0 && chosen.every((element) => element.locked)
  let content: ReactNode
  if (props.readOnly) content = null
  else if (!chosen.length && page) content = <PageTools {...props} page={page} />
  else if (locked)
    content = (
      <>
        <span className="flex items-center gap-1.5 px-2 text-[13px] text-mist-400" data-testid="bar-locked">
          <Lock className="h-4 w-4" aria-hidden />
          {chosen.length === 1 ? t('bars.lockedOne') : t('bars.lockedMany')}
        </span>
        <BarButton icon={LockOpen} label={t('bars.unlock')} word={t('bars.unlock')} onClick={props.onUnlock} testId="bar-unlock" />
      </>
    )
  else
    content = (
      <>
        {(!text || props.shapeText) && <KindTools {...props} />}
        {text && <TextTools {...props} text={text} />}
        <CommonTools {...props} />
      </>
    )
  return (
    <div className="relative flex h-[52px] shrink-0 items-center justify-center border-b border-ink-700 bg-ink-900 px-2" data-testid="context-bar" role="toolbar" aria-label={t('bars.contextLabel')}>
      <Scroller>{content}</Scroller>
    </div>
  )
}

/** The tools in one row; when the surface is too narrow for them, arrows at the ends move the row. */
function Scroller({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const row = useRef<HTMLDivElement>(null)
  const [ends, setEnds] = useState({ left: false, right: false })
  const measure = useCallback(() => {
    const element = row.current
    if (!element) return
    const left = element.scrollLeft > 1
    const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 1
    setEnds((now) => (now.left === left && now.right === right ? now : { left, right }))
  }, [])
  useLayoutEffect(() => {
    measure()
    const element = row.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    watch.observe(element)
    if (element.firstElementChild) watch.observe(element.firstElementChild)
    return () => watch.disconnect()
  }, [measure, children])
  const move = (by: number) => row.current?.scrollBy({ left: by, behavior: 'smooth' })
  const arrow = 'absolute top-1/2 z-[1] inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[8px] border border-ink-700 bg-ink-900 text-mist-100 shadow-sm hover:bg-ink-800'
  return (
    <>
      {ends.left && (
        <button type="button" className={arrow + ' left-1.5'} onClick={() => move(-240)} aria-label={t('bars.back')} data-testid="bar-scroll-left" onMouseDown={(event) => event.preventDefault()}>
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
      )}
      <div ref={row} className="flex min-w-0 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" onScroll={measure}>
        <div className="mx-auto flex w-max items-center gap-0.5">{children}</div>
      </div>
      {ends.right && (
        <button type="button" className={arrow + ' right-1.5'} onClick={() => move(240)} aria-label={t('bars.onward')} data-testid="bar-scroll-right" onMouseDown={(event) => event.preventDefault()}>
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      )}
    </>
  )
}

function TextTools({ text, sizeUnit, colors, onFont, onStyle, onSize, onSizeStep, onField, onList, onJump }: ContextBarProps & { text: TextBar }) {
  const { t } = useTranslation()
  const align = text.align ?? 'left'
  const AlignIcon = ALIGN_ICONS[align]
  const nextAlign = ALIGN_ORDER[(ALIGN_ORDER.indexOf(align) + 1) % ALIGN_ORDER.length]
  const fontLabel = text.fonts.length === 1 ? fontName(text.fonts[0]) : text.fonts.length ? t('bars.fonts') : '—'
  const toggle = (key: 'bold' | 'italic' | 'underline' | 'strike') => onStyle({ [key]: !text.style[key] })
  return (
    <>
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={onFont}
        className={BUTTON + ' w-[120px] justify-between border border-ink-700 px-2.5'}
        title={t('bars.font')}
        data-testid="bar-font"
      >
        <span className="min-w-0 truncate">{fontLabel}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-mist-500" aria-hidden />
      </button>
      <span className="w-1.5 shrink-0" />
      <SizeBox value={text.size} unit={sizeUnit} onCommit={onSize} onStep={onSizeStep} testId="bar-size" />
      <Divider />
      <ColorButton letter label={t('bars.textColor')} value={text.color ?? '#14141a'} colors={colors} onChange={(paint) => paint !== 'none' && onStyle({ color: paint })} testId="bar-text-color" />
      <BarButton icon={Bold} label={t('workbench.text.bold')} pressed={!!text.style.bold} onClick={() => toggle('bold')} testId="bar-bold" />
      <BarButton icon={Italic} label={t('workbench.text.italic')} pressed={!!text.style.italic} onClick={() => toggle('italic')} testId="bar-italic" />
      <BarButton icon={Underline} label={t('workbench.text.underline')} pressed={!!text.style.underline} onClick={() => toggle('underline')} testId="bar-underline" />
      <BarButton icon={Strikethrough} label={t('workbench.text.strike')} pressed={!!text.style.strike} onClick={() => toggle('strike')} testId="bar-strike" />
      {!text.cell && <BarButton icon={CaseUpper} label={t('styling.caps')} pressed={text.caps} onClick={() => onField({ caps: !text.caps })} testId="bar-caps" />}
      <Divider />
      <BarButton icon={AlignIcon} label={t('bars.align', { now: t(`workbench.text.${align}`) })} onClick={() => onField({ align: nextAlign })} testId="bar-align" />
      {!text.cell && <BarButton icon={text.list === 'number' ? ListOrdered : List} label={t('bars.list', { now: t(`bars.lists.${text.list ?? 'none'}`) })} pressed={!!text.list} onClick={onList} testId="bar-list" />}
      {!text.cell && (
        <PopButton icon={AlignVerticalSpaceAround} label={t('bars.spacing')} testId="bar-spacing" width={240}>
          {() => (
            <div className="grid grid-cols-2 gap-2.5">
              <NumberField label={t('workbench.text.lineHeight')} value={text.lineHeight ?? 1.2} suffix="" digits={2} min={0.5} max={5} onCommit={(lineHeight) => onField({ lineHeight })} testId="bar-line-height" />
              <NumberField label={t('workbench.text.letterSpacing')} value={text.letterSpacing ?? 0} suffix="%" digits={1} min={-50} max={200} onCommit={(letterSpacing) => onField({ letterSpacing })} testId="bar-letter-spacing" />
            </div>
          )}
        </PopButton>
      )}
      {!text.cell && <BarButton icon={WandSparkles} label={t('bars.effects')} onClick={() => onJump('text-effect')} testId="bar-effects" />}
    </>
  )
}

function MockupTools({ mockup }: { mockup: NonNullable<ContextBarProps['mockup']> }) {
  const { t } = useTranslation()
  return (
    <>
      <PopButton icon={Files} label={t('mockups.showPage')} word={t('mockups.showPageShort')} testId="bar-mockup-page" width={240} pressed={!!mockup.shown}>
        {(close) => (
          <div className="flex flex-col gap-1" role="group" aria-label={t('mockups.showPage')}>
            {mockup.pages.map((page) => (
              <button
                key={page.id}
                type="button"
                disabled={page.here}
                aria-pressed={mockup.shown === page.id}
                className={'flex h-8 items-center justify-between rounded-[8px] border px-2.5 text-left text-[13px] disabled:opacity-50 ' + (mockup.shown === page.id ? 'border-accent-500 nn-chosen' : 'border-ink-700 text-mist-100 hover:bg-ink-800')}
                onClick={() => {
                  mockup.onPage(page.id)
                  close()
                }}
                data-testid="bar-mockup-page-item"
              >
                <span>{page.label}</span>
                {page.here && <span className="text-[12px] text-mist-400">{t('mockups.thisPage')}</span>}
              </button>
            ))}
          </div>
        )}
      </PopButton>
      <BarButton icon={ImageUp} label={t('mockups.upload')} onClick={mockup.onUpload} testId="bar-mockup-upload" />
      {mockup.onCrop && <BarButton icon={Crop} label={t('bars.crop')} word={t('bars.crop')} onClick={mockup.onCrop} testId="bar-mockup-crop" />}
      {mockup.filled && <BarButton icon={Eraser} label={t('mockups.clear')} onClick={mockup.onClear} testId="bar-mockup-clear" />}
      <PopButton icon={Sun} label={t('mockups.light')} testId="bar-mockup-light" width={260}>
        {() => <Checkbox label={t('mockups.lighting')} checked={mockup.lighting} onChange={mockup.onLighting} testId="bar-mockup-lighting" />}
      </PopButton>
      <BarButton icon={Download} label={t('mockups.download')} word={t('mockups.downloadShort')} onClick={mockup.onDownload} testId="bar-mockup-download" />
      <Divider />
    </>
  )
}

function KindTools({ paint, graphic, border, lineWidth, corners, onSwapShape, onSwapEnds, image, chart, table, colors, onJump, mockup }: ContextBarProps) {
  const { t } = useTranslation()
  if (mockup) return <MockupTools mockup={mockup} />
  return (
    <>
      {paint && <ColorButton label={paint.label} value={paint.value} colors={colors} allowNone={paint.allowNone} allowGradient={paint.allowGradient} onChange={paint.onChange} testId="bar-paint" />}
      {graphic?.colors.slice(0, 8).map((color, index) => (
        <ColorButton key={index} label={t('graphics.color', { n: index + 1 })} value={color} colors={colors} allowGradient={false} onChange={(paint) => typeof paint === 'string' && paint !== 'none' && graphic.onColor(index, paint)} testId="bar-graphic-color" />
      ))}
      {graphic?.onReroll && <BarButton icon={Dices} label={t('graphics.reroll')} onClick={graphic.onReroll} testId="bar-graphic-reroll" />}
      {border && (
        <PopButton icon={SquareBorder} label={t('workbench.shape.border')} testId="bar-border" width={260} pressed={border.width > 0}>
          {() => (
            <div className="flex flex-col gap-2.5">
              <NumberField label={t('workbench.shape.width')} value={border.width} suffix="px" digits={0} min={0} max={200} onCommit={border.onWidth} testId="bar-border-width" />
              <PaintField label={t('workbench.shape.borderColor')} value={border.color} colors={colors} allowGradient={false} onChange={(paint) => typeof paint === 'string' && paint !== 'none' && border.onColor(paint)} testId="bar-border-color" />
            </div>
          )}
        </PopButton>
      )}
      {corners && (
        <PopButton icon={SquareRoundCorner} label={t('workbench.shape.corners')} testId="bar-corners" width={200} pressed={corners.value > 0}>
          {() => <NumberField label={t('workbench.shape.corners')} value={corners.value} suffix="px" digits={0} min={0} max={5000} onCommit={corners.onChange} testId="bar-corners-field" />}
        </PopButton>
      )}
      {onSwapShape && <BarButton icon={Replace} label={t('shapeEdit.swap')} word={t('shapeEdit.swapShort')} onClick={onSwapShape} testId="bar-swap-shape" />}
      {onSwapEnds && <BarButton icon={ArrowLeftRight} label={t('shapeEdit.swapEnds')} onClick={onSwapEnds} testId="bar-swap-ends" />}
      {lineWidth && (
        <PopButton icon={LineWidth} label={t('workbench.line.width')} testId="bar-line-width" width={200}>
          {() => <NumberField label={t('workbench.line.width')} value={lineWidth.value} suffix="px" digits={0} min={1} max={200} onCommit={lineWidth.onChange} testId="bar-line-width-field" />}
        </PopButton>
      )}
      {image && (
        <>
          <BarButton icon={Crop} label={t('bars.crop')} word={t('bars.crop')} onClick={image.onCrop} testId="bar-crop" />
          <BarButton icon={FlipHorizontal2} label={t('workbench.image.flipX')} pressed={image.flipX} onClick={() => image.onFlip('x')} testId="bar-flip-x" />
          <BarButton icon={FlipVertical2} label={t('workbench.image.flipY')} pressed={image.flipY} onClick={() => image.onFlip('y')} testId="bar-flip-y" />
          <BarButton icon={SlidersHorizontal} label={t('bars.photo')} word={t('bars.photo')} onClick={() => onJump('image-filter')} testId="bar-photo" />
          {image.onBackground && <BarButton icon={ImagePlus} label={t('edit.photo.background')} onClick={image.onBackground} testId="bar-background" />}
        </>
      )}
      {chart && <BarButton icon={Table2} label={t('charts.data')} word={t('bars.data')} onClick={() => onJump('chart-data')} testId="bar-chart-data" />}
      {table && <BarButton icon={Table2} label={t('bars.table')} word={t('bars.table')} onClick={() => onJump('properties')} testId="bar-table" />}
      {(paint || graphic || border || lineWidth || corners || onSwapShape || onSwapEnds || image || chart || table) && <Divider />}
    </>
  )
}

function CommonTools({ chosen, opacity, onOpacity, onAnimate, onArrange, onAlign, copyStyle }: ContextBarProps) {
  const { t } = useTranslation()
  const percent = opacity === null ? null : Math.round(opacity * 100)
  return (
    <>
      <PopButton icon={Blend} label={t('bars.opacity')} testId="bar-opacity" width={232}>
        {() => (
          <div className="flex flex-col gap-2.5">
            <NumberField label={t('bars.opacity')} value={percent ?? 100} suffix="%" digits={0} min={0} max={100} onCommit={(value) => onOpacity(value / 100)} testId="bar-opacity-field" />
            <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={t('bars.opacity')}>
              {[100, 75, 50, 25].map((value) => (
                <button key={value} type="button" aria-pressed={percent === value} className={'h-8 rounded-[8px] border text-[12.5px] ' + (percent === value ? 'border-accent-500 nn-chosen' : 'border-ink-700 text-mist-200 hover:bg-ink-800')} onClick={() => onOpacity(value / 100)} data-testid={`bar-opacity-${value}`}>
                  {value} %
                </button>
              ))}
            </div>
          </div>
        )}
      </PopButton>
      {onAnimate && chosen.length === 1 && <BarButton icon={Sparkles} label={t('bars.animate')} onClick={onAnimate} testId="bar-animate" />}
      <PopButton icon={BringToFront} label={t('bars.position')} testId="bar-position" width={256}>
        {(close) => <PositionPanel count={chosen.length} onArrange={(direction) => onArrange(direction)} onAlign={onAlign} onDone={close} />}
      </PopButton>
      {copyStyle && <BarButton icon={PaintRoller} label={copyStyle.active ? t('styling.copy.active') : t('styling.copy.title')} pressed={copyStyle.active} onClick={copyStyle.onClick} testId="bar-copy-style" />}
    </>
  )
}

const ALIGN_BUTTONS: { how: Align; icon: LucideIcon }[] = [
  { how: 'left', icon: AlignStartVertical },
  { how: 'center', icon: AlignCenterVertical },
  { how: 'right', icon: AlignEndVertical },
  { how: 'top', icon: AlignStartHorizontal },
  { how: 'middle', icon: AlignCenterHorizontal },
  { how: 'bottom', icon: AlignEndHorizontal },
]

/** "Position": layers and alignment in one panel (the measures stay on the right). */
function PositionPanel({ count, onArrange, onAlign, onDone }: { count: number; onArrange: (direction: Arrange) => void; onAlign: (how: Align) => void; onDone: () => void }) {
  const { t } = useTranslation()
  const arrange: { direction: Arrange; label: string }[] = [
    { direction: 'front', label: t('edit.arrange.front') },
    { direction: 'forward', label: t('workbench.arrange.forward') },
    { direction: 'backward', label: t('workbench.arrange.backward') },
    { direction: 'back', label: t('edit.arrange.back') },
  ]
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-[11.5px] font-semibold text-mist-500">{t('workbench.arrange.title')}</span>
        <div className="grid grid-cols-2 gap-1.5">
          {arrange.map((one) => (
            <button key={one.direction} type="button" className="h-8 rounded-[8px] border border-ink-700 px-2 text-[12.5px] text-mist-200 hover:bg-ink-800" onClick={() => onArrange(one.direction)} data-testid={`bar-arrange-${one.direction}`}>
              {one.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[11.5px] font-semibold text-mist-500">{count === 1 ? t('bars.alignPage') : t('bars.alignChosen')}</span>
        <div className="grid grid-cols-6 gap-1">
          {ALIGN_BUTTONS.map(({ how, icon: Icon }) => (
            <button key={how} type="button" aria-label={t(`bars.alignTo.${how}`)} title={t(`bars.alignTo.${how}`)} className="flex h-8 items-center justify-center rounded-[8px] border border-ink-700 text-mist-200 hover:bg-ink-800" onClick={() => onAlign(how)} data-testid={`bar-align-${how}`}>
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
      </div>
      <button type="button" className="nn-btn-quiet nn-btn self-start text-[12.5px]" onClick={onDone}>
        {t('bars.done')}
      </button>
    </>
  )
}

function PageTools({ page, colors }: ContextBarProps & { page: NonNullable<ContextBarProps['page']> }) {
  const { t } = useTranslation()
  return (
    <>
      <span className="px-2 text-[13px] font-semibold text-mist-400">{t('bars.page')}</span>
      <ColorButton label={t('bars.background')} value={page.background} colors={colors} onChange={(paint) => paint !== 'none' && page.onBackground(paint)} testId="bar-page-background" />
      <Divider />
      <BarButton icon={Sparkles} label={t('bars.pageAnimate')} word={t('bars.animate')} onClick={page.onAnimate} testId="bar-page-animate" />
      <BarButton icon={SlidersHorizontal} label={t('bars.reformat')} word={t('bars.reformat')} onClick={page.onReformat} testId="bar-reformat" />
      <BarButton icon={MessageSquarePlus} label={t('bars.notes')} word={t('bars.notes')} onClick={page.onNotes} testId="bar-notes" />
    </>
  )
}

/** A square with a thick edge ("Rahmen"). */
function SquareBorder(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...props}>
      <rect x="4" y="4" width="16" height="16" rx="2" strokeWidth={3} />
    </svg>
  )
}

/** Three lines of growing width ("Stärke"). */
function LineWidth(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" {...props}>
      <path d="M4 6h16" strokeWidth={1} />
      <path d="M4 12h16" strokeWidth={2.2} />
      <path d="M4 18h16" strokeWidth={3.6} />
    </svg>
  )
}

// ---- The floating bar ----------------------------------------------------------------------------------------------

type Bounds = { left: number; top: number; right: number; bottom: number }

export type FloatingBarProps = {
  /** The chosen elements' bounds on the surface, in pixels of the surface. */
  box: Bounds
  /** The size of the surface, to stay inside it. */
  room: { width: number; height: number }
  /** The page on the surface: beside it the bar covers nothing of the design. */
  page?: Bounds
  /** What the rulers take along the top and the left, 0 without them. */
  edge?: number
  group: 'group' | 'ungroup' | null
  locked: boolean
  comments: number
  onGroup: () => void
  onComment?: () => void
  onLock: () => void
  onDuplicate: () => void
  onDelete: () => void
  onMore: (anchor: HTMLElement) => void
}

const FLOAT_HEIGHT = 40
// Above the size label of the canvas (26 px over the element), so the two never cover each other.
const FLOAT_GAP = 34

// Between the bar and the element (or the page) when it stands beside them: past the handles at the side.
const FLOAT_SIDE = 16

/**
 * Where the floating bar stands: centred over the chosen bounds. Without room above it moves out to the side of the page
 * (at the height of the element), where it covers nothing of the design; only when the surface has no room there
 * either does it go below the element, and inside at the top when the element fills the whole surface.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function floatPlace(box: Bounds, room: FloatingBarProps['room'], width: number, page?: Bounds, edge = 0): { left: number; top: number; below: boolean; side?: 'left' | 'right' } {
  // ``edge``: the rulers along the top and the left, which the bar leaves free.
  const low = 8 + edge
  const centre = (box.left + box.right) / 2
  const left = Math.max(low, Math.min(centre - width / 2, room.width - width - 8))
  const above = box.top - FLOAT_GAP - FLOAT_HEIGHT
  if (above >= low) return { left, top: above, below: false }
  const top = Math.max(low, Math.min(box.top, room.height - FLOAT_HEIGHT - 8))
  const right = Math.max(box.right, page?.right ?? box.right) + FLOAT_SIDE
  if (right + width <= room.width - 8) return { left: right, top, below: false, side: 'right' }
  const leftSide = Math.min(box.left, page?.left ?? box.left) - FLOAT_SIDE - width
  if (leftSide >= low) return { left: leftSide, top, below: false, side: 'left' }
  // Below there are the rotation handle and the size label: a little more room.
  const below = Math.min(box.bottom + FLOAT_GAP + 28, room.height - FLOAT_HEIGHT - 8)
  // Taller than the surface: inside, at the top.
  return below > box.bottom ? { left, top: below, below: true } : { left, top: low, below: false }
}

/** The small bar right over the chosen element (DESIGN Werkzeugleisten). */
export function FloatingBar({ box, room, page, edge = 0, group, locked, comments, onGroup, onComment, onLock, onDuplicate, onDelete, onMore }: FloatingBarProps) {
  const { t } = useTranslation()
  const self = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(220)
  useLayoutEffect(() => {
    if (self.current && Math.abs(self.current.offsetWidth - width) > 0.5) setWidth(self.current.offsetWidth)
  }, [width, group, locked, comments, onComment])
  const place = floatPlace(box, room, width, page, edge)
  const small = 'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[8px] text-[13px] font-semibold text-mist-100 hover:bg-ink-800'
  return (
    <div
      ref={self}
      className="absolute z-10 flex h-10 items-center gap-0.5 rounded-full border border-ink-700 bg-ink-900 px-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.22)]"
      style={{ left: place.left, top: place.top }}
      role="toolbar"
      aria-label={t('bars.floatLabel')}
      data-testid="floating-bar"
      data-below={place.below || undefined}
      data-side={place.side}
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.preventDefault()}
    >
      {group && !locked && (
        <button type="button" className={small + ' px-2.5'} onClick={onGroup} data-testid="float-group">
          {group === 'group' ? <Group className="h-4 w-4" aria-hidden /> : <Ungroup className="h-4 w-4" aria-hidden />}
          {group === 'group' ? t('workbench.arrange.group') : t('workbench.arrange.ungroup')}
        </button>
      )}
      {onComment && (
        <button type="button" className={small + ' relative w-8'} aria-label={t('bars.comment')} title={t('bars.comment')} onClick={onComment} data-testid="float-comment">
          <MessageSquarePlus className="h-4 w-4" aria-hidden />
          {comments > 0 && <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-bold text-on-accent">{comments}</span>}
        </button>
      )}
      <button type="button" className={small + ' w-8'} aria-label={locked ? t('bars.unlock') : t('bars.lock')} title={locked ? t('bars.unlock') : t('bars.lock')} aria-pressed={locked} onClick={onLock} data-testid="float-lock">
        {locked ? <Lock className="h-4 w-4 text-accent-400" aria-hidden /> : <LockOpen className="h-4 w-4" aria-hidden />}
      </button>
      {!locked && (
        <>
          <button type="button" className={small + ' w-8'} aria-label={t('workbench.duplicate')} title={t('workbench.duplicate')} onClick={onDuplicate} data-testid="float-duplicate">
            <Copy className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" className={small + ' w-8 hover:text-bad-500'} aria-label={t('workbench.delete')} title={t('workbench.delete')} onClick={onDelete} data-testid="float-delete">
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        </>
      )}
      <button type="button" className={small + ' w-8'} aria-label={t('bars.more')} title={t('bars.more')} aria-haspopup="menu" onClick={(event) => onMore(event.currentTarget)} data-testid="float-more">
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>
    </div>
  )
}

// ---- The element menu ----------------------------------------------------------------------------------------------

export type ElementAction =
  | 'copy'
  | 'cut'
  | 'paste'
  | 'copyStyle'
  | 'pasteStyle'
  | 'duplicate'
  | 'delete'
  | Arrange
  | `align-${Align}`
  | 'group'
  | 'ungroup'
  | 'lock'
  | 'unlock'
  | 'hide'
  | 'comment'
  | 'link'
  | 'background'
  | 'download'

export type ElementMenuFacts = {
  count: number
  group: 'group' | 'ungroup' | null
  locked: boolean
  canPasteStyle: boolean
  hasStyle: boolean
  canBackground: boolean
  canComment: boolean
}

function onMac(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
}

/** The menu of the chosen elements: "Mehr" in the floating bar and the right mouse button on the surface. */
export function ElementMenu({ anchor, facts, onAction, onClose }: { anchor: MenuAnchor; facts: ElementMenuFacts; onAction: (action: ElementAction) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const mac = onMac()
  const mod = mac ? '⌘' : t('rest.keys.names.mod')
  const shift = mac ? '⇧' : t('rest.keys.names.shift')
  const alt = mac ? '⌥' : t('rest.keys.names.alt')
  const keys = (...parts: string[]) => parts.join(mac ? '' : '+')
  const pick = (action: ElementAction) => () => {
    onClose()
    onAction(action)
  }
  const item = (action: ElementAction, icon: LucideIcon, label: string, shortcut?: string, options: { disabled?: boolean; danger?: boolean } = {}) => {
    const Icon = icon
    return (
      <button
        key={action}
        type="button"
        role="menuitem"
        disabled={options.disabled}
        aria-disabled={options.disabled || undefined}
        onClick={pick(action)}
        className={'nn-menu-item ' + (options.danger ? 'text-bad-500 not-disabled:hover:text-bad-500' : '')}
        data-testid={`menu-${action}`}
      >
        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {shortcut && <span className="shrink-0 pl-3 text-[11.5px] text-mist-500">{shortcut}</span>}
      </button>
    )
  }
  const line = (key: string) => <div key={key} className="my-1 h-px bg-ink-700" role="separator" />
  const editable = !facts.locked
  return (
    <Menu anchor={anchor} onClose={onClose} label={t('bars.menuLabel')} align="start" width={316} testId="element-menu">
      {item('copy', Copy, t('bars.menu.copy'), keys(mod, 'C'))}
      {editable && item('cut', Scissors, t('bars.menu.cut'), keys(mod, 'X'))}
      {item('paste', ClipboardPaste, t('bars.menu.paste'), keys(mod, 'V'))}
      {facts.hasStyle && item('copyStyle', PaintRoller, t('bars.menu.copyStyle'), keys(mod, alt, 'C'))}
      {facts.canPasteStyle && editable && item('pasteStyle', PaintRoller, t('bars.menu.pasteStyle'), keys(mod, alt, 'V'))}
      {editable && item('duplicate', Copy, t('workbench.duplicate'), keys(mod, 'D'))}
      {editable && item('delete', Trash2, t('workbench.delete'), t('rest.keys.names.del'), { danger: true })}
      {line('a')}
      {editable && item('front', BringToFront, t('edit.arrange.front'), keys(mod, shift, ']'))}
      {editable && item('forward', BringToFront, t('workbench.arrange.forward'), keys(mod, ']'))}
      {editable && item('backward', SendToBack, t('workbench.arrange.backward'), keys(mod, '['))}
      {editable && item('back', SendToBack, t('edit.arrange.back'), keys(mod, shift, '['))}
      {editable && (
        <div className="flex items-center gap-1 px-2 py-1" role="group" aria-label={facts.count === 1 ? t('bars.alignPage') : t('bars.alignChosen')}>
          <span className="mr-auto pl-1 text-[12px] text-mist-400">{facts.count === 1 ? t('bars.alignPage') : t('bars.alignChosen')}</span>
          {ALIGN_BUTTONS.map(({ how, icon: Icon }) => (
            <button key={how} type="button" role="menuitem" aria-label={t(`bars.alignTo.${how}`)} title={t(`bars.alignTo.${how}`)} className="flex h-7 w-7 items-center justify-center rounded-[7px] text-mist-200 hover:bg-ink-800" onClick={pick(`align-${how}`)} data-testid={`menu-align-${how}`}>
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
      )}
      {line('b')}
      {facts.group === 'group' && editable && item('group', Group, t('workbench.arrange.group'), keys(mod, 'G'))}
      {facts.group === 'ungroup' && editable && item('ungroup', Ungroup, t('workbench.arrange.ungroup'), keys(mod, shift, 'G'))}
      {facts.locked ? item('unlock', LockOpen, t('bars.unlock'), keys(alt, shift, 'L')) : item('lock', Lock, t('bars.lock'), keys(alt, shift, 'L'))}
      {editable && item('hide', EyeOff, t('bars.menu.hide'))}
      {facts.canComment && item('comment', MessageSquarePlus, t('bars.comment'), keys(mod, alt, 'N'))}
      {editable && facts.count === 1 && item('link', Link2, t('bars.menu.link'))}
      {editable && facts.canBackground && item('background', ImagePlus, t('edit.photo.background'))}
      {line('c')}
      {item('download', Download, t('bars.menu.download'))}
    </Menu>
  )
}

