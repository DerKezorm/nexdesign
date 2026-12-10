/**
 * Shapes on the workbench: the tiles and pictures the side part "Elemente" (``ElementsSide.tsx``) shows;
 * "Zeichnen"; the dialog "QR-Code"; the properties of a shape, a frame (with its letters), a line, a stroke and a QR
 * code.
 */
import { ArrowLeftRight, Replace } from 'lucide-react'
import { useState, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Check } from '../../components/Check'
import { Dialog } from '../../components/Dialog'
import type { Element } from '../model'
import { fontsLoaded } from '../render/assets'
import { canRound, cornersOf, cornersPatch } from '../render/corners'
import { lettersRatio, strokeOf, type Stroke } from '../render/draw'
import { cleanLetters, LETTER_FONTS, LETTERS_MAX, lettersOf, lettersPatch } from '../render/frames'
import { bendOf, elbowOf, endShape, LINE_ENDS, lineEnd, lineGeometry, lineHeight, roundOf, swappedEnds, type LineEnd } from '../render/lines'
import { isGradient, safeColor, type Gradient, type Paint } from '../render/paint'
import { styled, type Look } from '../shapes/library/looks'
import { matrixOf, type ShapeDef, type ShapeElement } from '../shapes/library/types'
import { CHIP, ColorInput, GRADIENTS, Group, NumberField, PaintField, Segment } from './controls'
import type { ShapeChoice } from './elements'
import { layerOf } from './ops'
import { INK, qrLink } from './make'
import { DRAW_TOOLS, HIGHLIGHT_OPACITY, PENS, penOf, type DrawTool } from './pens'
import { isGraphic } from '../graphics/element'
import { GraphicColors } from '../graphics/GraphicPanel'

export const SHAPE_DRAG = 'application/x-nexdesign-shape'

export type { ShapeChoice } from './elements'

/** Whether a shape of the library answers a search, by its German or English name or its words. */
// eslint-disable-next-line react-refresh/only-export-components
export function shapeMatches(def: ShapeDef, needle: string): boolean {
  if (!needle) return true
  const hay = [...Object.values(def.name), ...(def.words ?? [])].join(' ').toLocaleLowerCase()
  return hay.includes(needle)
}

function roleColor(role: unknown, fill: string): string {
  if (typeof role === 'string' && /^#[0-9a-f]{6}$/i.test(role)) return role
  switch (role) {
    case 'fill':
      return fill
    // The ink of a tile follows the tile's text, so the shape shows on the dark look too.
    case 'line':
    case 'ink':
      return 'currentColor'
    case 'soft':
      return 'color-mix(in srgb, currentColor 18%, transparent)'
    case 'paper':
      return '#ffffff'
    default:
      return 'none'
  }
}

/** A tile's picture of a library shape: built from the shape's own list of parts, never from markup. */
export function ShapePicture({ def, look, shapeKey }: { def: ShapeDef; look: Look; shapeKey: string }) {
  const drawn = styled(def, shapeKey, look)
  const fill = drawn.fill ?? '#ffffff'
  const part = (el: ShapeElement, index: number) => {
    const common = {
      fill: el.t === 'line' ? 'none' : roleColor(el.f, fill),
      stroke: roleColor(el.s, fill),
      strokeWidth: (el.w ?? 2) * 0.7,
      vectorEffect: 'non-scaling-stroke' as const,
      strokeDasharray: el.dash ? '4 3' : undefined,
      strokeLinecap: 'round' as const,
      strokeLinejoin: 'round' as const,
    }
    switch (el.t) {
      case 'path': {
        const m = matrixOf(el.m) ?? (el.tx !== undefined || el.ty !== undefined || el.sx !== undefined || el.sy !== undefined ? `matrix(${el.sx ?? 1} 0 0 ${el.sy ?? 1} ${el.tx ?? 0} ${el.ty ?? 0})` : undefined)
        return <path key={index} d={el.d} transform={m} {...common} />
      }
      case 'rect':
        return <rect key={index} x={el.x} y={el.y} width={el.width} height={el.height} rx={el.rx} {...common} />
      case 'circle':
        return <circle key={index} cx={el.cx} cy={el.cy} r={el.r} {...common} />
      case 'ellipse':
        return <ellipse key={index} cx={el.cx} cy={el.cy} rx={el.rx} ry={el.ry} {...common} />
      case 'line':
        return <line key={index} x1={el.x1} y1={el.y1} x2={el.x2} y2={el.y2} {...common} />
    }
  }
  return (
    <svg viewBox={`-2 -2 ${drawn.vw + 4} ${drawn.vh + 4}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
      {drawn.elements.map(part)}
    </svg>
  )
}

export function Tile({ label, choice, onPick, children, testId, wide = false }: { label: string; choice: ShapeChoice; onPick: (choice: ShapeChoice) => void; children: ReactNode; testId: string; wide?: boolean }) {
  return (
    <button
      type="button"
      draggable
      onDragStart={(event: DragEvent) => {
        event.dataTransfer.setData(SHAPE_DRAG, JSON.stringify(choice))
        event.dataTransfer.effectAllowed = 'copy'
      }}
      onClick={() => onPick(choice)}
      title={label}
      aria-label={label}
      className={`flex min-w-0 items-center justify-center rounded-[10px] border border-ink-700 p-2 text-mist-200 hover:bg-ink-800 hover:text-mist-100 ${wide ? 'col-span-2 aspect-[2/1]' : 'aspect-square'}`}
      data-testid={testId}
    >
      {children}
    </button>
  )
}

/** "Zeichnen": the sentence, colour, width and "Fertig". */
export function DrawSide({
  on,
  tool,
  color,
  width,
  colors,
  onTool,
  onColor,
  onWidth,
  onDone,
  onAgain,
}: {
  on: boolean
  tool: DrawTool
  color: string
  width: number
  colors: string[]
  onTool: (tool: DrawTool) => void
  onColor: (color: string) => void
  onWidth: (width: number) => void
  onDone: () => void
  onAgain: () => void
}) {
  const { t } = useTranslation()
  const eraser = tool === 'eraser'
  return (
    <aside className="flex w-[272px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-ink-700 bg-ink-900 p-4" data-testid="side-draw">
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('workbench.tools.draw')}</h2>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={t('present.pens.title')}>
        {DRAW_TOOLS.map((one) => (
          <button key={one} type="button" aria-pressed={tool === one} className={CHIP + ' justify-center ' + (tool === one ? 'nn-chosen font-semibold' : '')} onClick={() => onTool(one)} data-testid={`pen-${one}`}>
            {t(`present.pens.${one}`)}
          </button>
        ))}
      </div>
      <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400">{eraser ? t('present.pens.eraserHint') : t('workbench.draw.hint')}</p>
      {!eraser && <PaintField label={t('workbench.draw.color')} value={color} colors={colors} allowGradient={false} onChange={(paint) => typeof paint === 'string' && paint !== 'none' && onColor(paint)} testId="draw-color" />}
      <label className="flex flex-col gap-1">
        <span className="flex justify-between text-[11.5px] font-semibold text-mist-500">
          {eraser ? t('present.pens.size') : t('workbench.draw.width')}
          <span className="text-mist-300 tabular-nums">{width} px</span>
        </span>
        <input type="range" min={1} max={eraser ? 120 : tool === 'pen' ? 60 : 90} value={width} onChange={(event) => onWidth(Number(event.target.value))} className="accent-accent-500" aria-label={eraser ? t('present.pens.size') : t('workbench.draw.width')} data-testid="draw-width" />
      </label>
      {on ? (
        <button type="button" className="nn-btn nn-btn-accent w-full" onClick={onDone} data-testid="draw-done">
          {t('workbench.draw.done')}
        </button>
      ) : (
        <button type="button" className="nn-btn nn-btn-ghost w-full" onClick={onAgain} data-testid="draw-again">
          {t('workbench.draw.again')}
        </button>
      )}
    </aside>
  )
}

/** The dialog "QR-Code"; with an element it changes that one's link and colour. */
export function QrDialog({ colors, onInsert, onClose }: { colors: string[]; onInsert: (link: string, color: string) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const [input, setInput] = useState('')
  const [color, setColor] = useState(INK)
  const checked = qrLink(input)
  return (
    <Dialog title={t('workbench.qr.title')} onClose={onClose} testId="qr-dialog">
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!checked.ok) return
          onInsert(checked.link, color)
          onClose()
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="text-[12.5px] font-semibold text-mist-300">{t('workbench.qr.link')}</span>
          <input className="nn-field" value={input} placeholder="https://" onChange={(event) => setInput(event.target.value)} autoFocus data-testid="qr-link" />
          {checked.tooLong && (
            <span className="text-[12.5px] text-bad-500" role="alert" data-testid="qr-too-long">
              {t('workbench.qr.tooLong')}
            </span>
          )}
        </label>
        <PaintField label={t('workbench.qr.color')} value={color} colors={colors} allowGradient={false} onChange={(paint) => typeof paint === 'string' && paint !== 'none' && setColor(paint)} testId="qr-color" />
        <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400">{t('workbench.qr.hint')}</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="nn-btn nn-btn-ghost" onClick={onClose}>
            {t('workbench.qr.cancel')}
          </button>
          <button type="submit" className="nn-btn nn-btn-accent" disabled={!checked.ok} data-testid="qr-insert">
            {t('workbench.qr.insert')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function Head({ title, element, elements }: { title: string; element: Element; elements: Element[] }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h2 className="m-0 truncate text-[15px] font-bold text-mist-100">{title}</h2>
      <span className="shrink-0 text-xs text-mist-500" data-testid="layer-of">
        {t('workbench.layer', layerOf(elements, element.id))}
      </span>
    </div>
  )
}

/** The letters and font of a frame of letters; the frame's width follows them, its middle stays. */
export function LettersGroup({ element, onChange }: { element: Element; onChange: (patch: Partial<Element>) => void }) {
  const { t } = useTranslation()
  const current = lettersOf(element)
  const [draft, setDraft] = useState<string | null>(null)
  const apply = (letters: string, font: string) => {
    const clean = cleanLetters(letters) || current.letters
    void fontsLoaded([{ family: font, bold: false, italic: false, text: clean }]).then(() => onChange(lettersPatch(element, clean, font, lettersRatio(clean, font))))
  }
  return (
    <Group title={t('elements.letters.title')} testId="frame-letters">
      <input
        className="h-9 rounded-[8px] border border-ink-700 bg-ink-850 px-2.5 text-[13px] text-mist-100 outline-none focus:border-focus focus:ring-3 focus:ring-focus-halo"
        value={draft ?? current.letters}
        maxLength={LETTERS_MAX * 2}
        aria-label={t('elements.letters.title')}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft !== null && cleanLetters(draft) && cleanLetters(draft) !== current.letters) apply(draft, current.font)
          setDraft(null)
        }}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
          if (event.key === 'Escape') {
            setDraft(null)
            ;(event.target as HTMLInputElement).blur()
          }
        }}
        data-testid="letters-text"
      />
      <span className="text-[11.5px] text-mist-500">{t('elements.letters.hint', { max: LETTERS_MAX })}</span>
      <label className="flex flex-col gap-1">
        <span className="text-[11.5px] font-semibold text-mist-500">{t('elements.letters.font')}</span>
        <select
          className="h-9 rounded-[8px] border border-ink-700 bg-ink-850 px-2 text-[13px] text-mist-100"
          value={current.font}
          onChange={(event) => apply(current.letters, event.target.value)}
          data-testid="letters-font"
        >
          {!(LETTER_FONTS as readonly string[]).includes(current.font) && <option value={current.font}>{current.font}</option>}
          {LETTER_FONTS.map((font) => (
            <option key={font} value={font}>
              {font}
            </option>
          ))}
        </select>
      </label>
    </Group>
  )
}

type Fill = 'color' | 'gradient' | 'none'

/** "Form": "Füllung" as colour, gradient or none, "Rand" with its kind and width, "Ecken", "Deckkraft". */
export function ShapeProps({ element, elements, colors, onChange, onSwap }: { element: Element; elements: Element[]; colors: string[]; onChange: (patch: Partial<Element>) => void; onSwap?: () => void }) {
  const { t } = useTranslation()
  const fill = (element.fill ?? 'none') as Paint | 'none'
  const mode: Fill = fill === 'none' ? 'none' : isGradient(fill) ? 'gradient' : 'color'
  const stroke = strokeOf(element)
  const basic = !element.lib
  const frame = element.type === 'frame'
  const pathGraphic = isGraphic(element) && element.shape === 'path'
  const pickMode = (next: Fill) => {
    if (next === mode) return
    if (next === 'none') onChange({ fill: 'none' })
    else if (next === 'gradient') {
      const base = typeof fill === 'string' && fill !== 'none' ? fill : '#84cc16'
      onChange({ fill: { ...GRADIENTS[0], from: base } satisfies Gradient })
    } else onChange({ fill: isGradient(fill) ? fill.from : '#84cc16' })
  }
  const setStroke = (patch: Partial<Stroke> | null) => {
    if (!patch) return onChange({ stroke: undefined })
    const base: Stroke = stroke ?? { color: INK, width: 2, style: 'solid' }
    onChange({ stroke: { ...base, ...patch } })
  }
  return (
    <div className="flex flex-col gap-[13px]">
      <Head title={frame ? t('workbench.frame.title') : t('workbench.shape.title')} element={element} elements={elements} />
      {frame && element.shape === 'letters' && <LettersGroup element={element} onChange={onChange} />}
      {onSwap && (
        <button type="button" className="nn-btn nn-btn-ghost w-full" onClick={onSwap} data-testid="shape-swap">
          <Replace className="h-4 w-4" aria-hidden />
          {t('shapeEdit.swap')}
        </button>
      )}
      {!frame && <p className="m-0 text-[12px] text-mist-500" data-testid="shape-text-hint">{t('shapeEdit.textHint')}</p>}
      {!frame && isGraphic(element) && <GraphicColors element={element} colors={colors} onChange={onChange} />}
      {!frame && !isGraphic(element) && (
        <Group title={t('workbench.shape.fill')} testId="shape-fill">
          <Segment
            value={mode}
            testPrefix="fill"
            onPick={pickMode}
            options={[
              { value: 'color', label: t('workbench.shape.color') },
              { value: 'gradient', label: t('workbench.shape.gradient') },
              { value: 'none', label: t('workbench.shape.none') },
            ]}
          />
          {mode !== 'none' && <PaintField label="" value={fill} colors={colors} allowGradient={mode === 'gradient'} onChange={(paint) => onChange({ fill: paint })} testId="shape-paint" />}
        </Group>
      )}
      {/* A graphic's border would only go round its first path. */}
      {!pathGraphic && (
        <Group title={t('workbench.shape.border')} testId="shape-border">
          <div className="grid grid-cols-[1fr_96px] items-end gap-2.5">
            <label className="flex min-w-0 flex-col gap-1">
              <select
                className="h-9 rounded-[8px] border border-ink-700 bg-ink-850 px-2 text-[13px] text-mist-100"
                value={stroke ? stroke.style : 'none'}
                aria-label={t('workbench.shape.border')}
                onChange={(event) => {
                  const value = event.target.value
                  if (value === 'none') setStroke(null)
                  else setStroke({ style: value as Stroke['style'], width: stroke?.width || 2 })
                }}
                data-testid="border-style"
              >
                <option value="none">{t('workbench.shape.borderNone')}</option>
                <option value="solid">{t('workbench.shape.solid')}</option>
                <option value="dashed">{t('workbench.shape.dashed')}</option>
                <option value="dotted">{t('workbench.shape.dotted')}</option>
              </select>
            </label>
            <NumberField label={t('workbench.shape.width')} value={stroke?.width ?? 0} suffix="px" digits={0} min={0} max={200} onCommit={(width) => (width > 0 ? setStroke({ width }) : setStroke(null))} testId="border-width" />
          </div>
          {stroke && <ColorInput value={stroke.color} label={t('workbench.shape.borderColor')} onChange={(color) => setStroke({ color })} testId="border-color" />}
        </Group>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        {basic && canRound(element) && (
          <NumberField label={t('workbench.shape.corners')} value={cornersOf(element)} suffix="px" digits={0} min={0} max={5000} onCommit={(radius) => onChange(cornersPatch(element, radius))} testId="shape-corners" />
        )}
        <NumberField label={t('workbench.fields.opacity')} value={Math.round((element.opacity ?? 1) * 100)} suffix="%" digits={0} min={0} max={100} onCommit={(value) => onChange({ opacity: value / 100 })} testId="shape-opacity" />
      </div>
    </div>
  )
}

/** A line with its ends, as the page draws it. */
export function LinePicture({ start, end, style, round, bend = 0, elbow = false, box = [60, 30], width = 3 }: { start: LineEnd; end: LineEnd; style: string; round?: boolean; bend?: number; elbow?: boolean; box?: [number, number]; width?: number }) {
  const shape = lineGeometry({ width: box[0], height: box[1] }, width, start, end, bend, round, elbow)
  const { from, to, control, corner } = shape
  const d = corner
    ? `M${from.x} ${from.y}L${corner.x} ${corner.y}L${to.x} ${to.y}`
    : control
      ? `M${from.x} ${from.y}Q${control.x} ${control.y} ${to.x} ${to.y}`
      : `M${from.x} ${from.y}L${to.x} ${to.y}`
  const dash = style === 'dashed' ? `${width * 3} ${width * 2}` : style === 'dotted' ? `0.01 ${width * 2}` : undefined
  return (
    <svg viewBox={`-2 0 ${box[0] + 4} ${box[1]}`} className="h-full w-full" aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={width} strokeDasharray={dash} strokeLinecap={style === 'dotted' || round ? 'round' : 'butt'} strokeLinejoin={round ? 'round' : 'miter'} />
      {shape.tips.map((tip, index) => (
        <g key={index} transform={`translate(${tip.at.x} ${tip.at.y}) rotate(${(tip.angle * 180) / Math.PI})`}>
          {endShape(tip.kind, width, round).parts.map((part, at) => (
            <path key={at} d={part.d} fill={part.mode === 'fill' ? 'currentColor' : 'none'} stroke={part.mode === 'stroke' ? 'currentColor' : 'none'} strokeWidth={width} strokeLinejoin={round ? 'round' : 'miter'} strokeLinecap={round ? 'round' : 'butt'} />
          ))}
        </g>
      ))}
    </svg>
  )
}

function EndPicker({ which, value, onPick }: { which: 'start' | 'end'; value: LineEnd; onPick: (end: LineEnd) => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11.5px] text-mist-400">{t(`workbench.line.${which}`)}</span>
      <div className="grid grid-cols-9 gap-0.5 rounded-[9px] bg-ink-800 p-[3px]" role="group" aria-label={t(`workbench.line.${which}`)}>
        {LINE_ENDS.map((kind) => {
          const on = kind === value
          return (
            <button
              key={kind}
              type="button"
              title={t(`elements.ends.${kind}`)}
              aria-label={t(`elements.ends.${kind}`)}
              aria-pressed={on}
              onClick={() => onPick(kind)}
              className={'flex h-[28px] min-w-0 items-center justify-center rounded-[6px] px-0.5 hover:bg-ink-900 ' + (on ? 'nn-chosen text-mist-100' : 'text-mist-300')}
              data-testid={`line-${which}-${kind}`}
            >
              <span className="block h-4 w-full" style={which === 'start' ? { transform: 'scaleX(-1)' } : undefined}>
                <LinePicture start="none" end={kind} style="solid" box={[26, 16]} width={2} />
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** "Linie": each end (none, arrows, circles, squares …), rounded caps, "Strichart", "Bogen", "Stärke", "Farbe".
 * The box grows with the ends and the bend and keeps its middle. */
type LineKind = 'straight' | 'bent' | 'elbow'

/** A line with another width: as tall as its ends and bend need, around the same middle (the bars use it too). */
// eslint-disable-next-line react-refresh/only-export-components
export function lineWidthPatch(element: Element, width: number): Partial<Element> {
  const stroke = strokeOf(element) ?? { color: INK, width: 3, style: 'solid' as const }
  const next: Element = { ...element, stroke: { ...stroke, width } }
  const height = elbowOf(next) ? Math.max(next.height, Math.round(next.width * 0.25)) : lineHeight(width, lineEnd(next.start), lineEnd(next.end), bendOf(next), next.width)
  return { stroke: next.stroke, height, y: element.y + (element.height - height) / 2 }
}

export function LineProps({ element, elements, onChange }: { element: Element; elements: Element[]; onChange: (patch: Partial<Element>) => void }) {
  const { t } = useTranslation()
  const stroke = strokeOf(element) ?? { color: INK, width: 3, style: 'solid' as const }
  const start = lineEnd(element.start)
  const end = lineEnd(element.end)
  const bend = bendOf(element)
  const elbow = elbowOf(element)
  const kind: LineKind = elbow ? 'elbow' : bend ? 'bent' : 'straight'
  const shaped = (patch: Partial<Element>) => {
    const next = { ...element, ...patch }
    const width = (strokeOf(next) ?? stroke).width
    // A "Knicklinie" keeps the height it was given (its corner goes down by it); a straight or bent line is as tall as
    // its ends and bend need.
    const height = elbowOf(next) ? Math.max(next.height, Math.round(next.width * 0.25)) : lineHeight(width, lineEnd(next.start), lineEnd(next.end), bendOf(next), next.width)
    onChange({ ...patch, height, y: element.y + (element.height - height) / 2 })
  }
  const pickKind = (next: LineKind) => {
    if (next === kind) return
    if (next === 'elbow') shaped({ elbow: true, bend: undefined, height: Math.max(element.height, Math.round(element.width * 0.5)) })
    else shaped({ elbow: undefined, bend: next === 'bent' ? 0.18 : undefined })
  }
  return (
    <div className="flex flex-col gap-[13px]">
      <Head title={t('workbench.line.title')} element={element} elements={elements} />
      <Group title={t('rest.elbow.kind')} testId="line-kind">
        <Segment
          value={kind}
          testPrefix="line-kind"
          label={t('rest.elbow.kind')}
          onPick={pickKind}
          options={[
            { value: 'straight', label: t('rest.elbow.straight') },
            { value: 'bent', label: t('rest.elbow.bent') },
            { value: 'elbow', label: t('rest.elbow.elbow') },
          ]}
        />
      </Group>
      <Group title={t('workbench.line.ends')} testId="line-ends">
        <EndPicker which="start" value={start} onPick={(value) => shaped({ start: value })} />
        <EndPicker which="end" value={end} onPick={(value) => shaped({ end: value })} />
        <button type="button" className="nn-btn nn-btn-ghost w-full" disabled={start === end} onClick={() => onChange(swappedEnds(element))} data-testid="line-swap-ends">
          <ArrowLeftRight className="h-4 w-4" aria-hidden />
          {t('shapeEdit.swapEnds')}
        </button>
        <label className="flex items-center gap-2 text-[13px] text-mist-200">
          <Check checked={roundOf(element)} onChange={(round) => onChange({ round })} data-testid="line-round" />
          {t('elements.round')}
        </label>
      </Group>
      <Group title={t('workbench.line.style')}>
        <Segment
          value={stroke.style}
          testPrefix="line-style"
          onPick={(style) => onChange({ stroke: { ...stroke, style } })}
          options={[
            { value: 'solid', label: t('workbench.shape.solid') },
            { value: 'dashed', label: t('workbench.shape.dashed') },
            { value: 'dotted', label: t('workbench.shape.dotted') },
          ]}
        />
      </Group>
      <div className="grid grid-cols-2 items-end gap-2.5">
        <NumberField label={t('workbench.line.width')} value={stroke.width} suffix="px" digits={0} min={1} max={200} onCommit={(width) => shaped({ stroke: { ...stroke, width } })} testId="line-width" />
        {!elbow && <NumberField label={t('elements.bend')} value={Math.round(bend * 100)} suffix="%" digits={0} min={-50} max={50} onCommit={(value) => shaped({ bend: value ? value / 100 : undefined })} testId="line-bend" />}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[11.5px] font-semibold text-mist-500">{t('workbench.line.color')}</span>
        <ColorInput value={stroke.color} label={t('workbench.line.color')} onChange={(color) => onChange({ stroke: { ...stroke, color } })} testId="line-color" />
      </div>
    </div>
  )
}

/** A stroke drawn by hand: colour and width. */
export function StrokeProps({ element, elements, colors, onChange }: { element: Element; elements: Element[]; colors: string[]; onChange: (patch: Partial<Element>) => void }) {
  const { t } = useTranslation()
  const stroke = strokeOf(element) ?? { color: INK, width: 5, style: 'solid' as const }
  return (
    <div className="flex flex-col gap-[13px]">
      <Head title={t('workbench.kinds.draw')} element={element} elements={elements} />
      <Segment
        label={t('present.pens.title')}
        value={penOf(element)}
        testPrefix="stroke-pen"
        onPick={(pen) => onChange({ pen, ...(pen === 'highlighter' && (element.opacity ?? 1) >= 1 ? { opacity: HIGHLIGHT_OPACITY } : {}), ...(pen !== 'highlighter' && penOf(element) === 'highlighter' ? { opacity: 1 } : {}) })}
        options={PENS.map((pen) => ({ value: pen, label: t(`present.pens.${pen}`) }))}
      />
      <PaintField label={t('workbench.draw.color')} value={stroke.color} colors={colors} allowGradient={false} onChange={(paint) => typeof paint === 'string' && paint !== 'none' && onChange({ stroke: { ...stroke, color: paint } })} testId="stroke-color" />
      <NumberField label={t('workbench.draw.width')} value={stroke.width} suffix="px" digits={0} min={1} max={200} onCommit={(width) => onChange({ stroke: { ...stroke, width } })} testId="stroke-width" />
    </div>
  )
}

/** A QR code: its link and colour, changed in place. */
export function QrProps({ element, elements, colors, onChange }: { element: Element; elements: Element[]; colors: string[]; onChange: (patch: Partial<Element>) => void }) {
  const { t } = useTranslation()
  const [input, setInput] = useState<string | null>(null)
  const current = typeof element.link === 'string' ? element.link : ''
  const checked = qrLink(input ?? current)
  return (
    <div className="flex flex-col gap-[13px]">
      <Head title={t('workbench.qr.title')} element={element} elements={elements} />
      <label className="flex flex-col gap-1">
        <span className="text-[11.5px] font-semibold text-mist-500">{t('workbench.qr.link')}</span>
        <input
          className="h-9 rounded-[8px] border border-ink-700 bg-ink-850 px-2.5 text-[13px] text-mist-100 outline-none focus:border-focus focus:ring-3 focus:ring-focus-halo"
          value={input ?? current}
          onChange={(event) => setInput(event.target.value)}
          onBlur={() => {
            if (input !== null && checked.ok && checked.link !== current) onChange({ link: checked.link })
            setInput(null)
          }}
          onKeyDown={(event) => {
            event.stopPropagation()
            if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
          }}
          data-testid="qr-prop-link"
        />
        {checked.tooLong && <span className="text-[12.5px] text-bad-500">{t('workbench.qr.tooLong')}</span>}
      </label>
      <PaintField label={t('workbench.qr.color')} value={safeColor(element.color, INK)} colors={colors} allowGradient={false} onChange={(paint) => typeof paint === 'string' && paint !== 'none' && onChange({ color: paint })} testId="qr-prop-color" />
      <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400">{t('workbench.qr.hint')}</p>
    </div>
  )
}
