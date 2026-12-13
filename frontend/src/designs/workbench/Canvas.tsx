/**
 * The surface of the workbench: the page in its format with its elements,
 * drawn with Konva. A tap or click chooses, Shift adds, a frame drawn on free space chooses what it touches; the chosen
 * ones move together and snap to edges and centres of the others and of the page (and to the grid when it shows), with
 * lines where they snap. Handles change size and turn; a locked element is chosen without handles. The wheel moves the
 * view, with Ctrl (or a pinch on the trackpad) it zooms; two fingers zoom and move the view and never an element; held
 * space or the middle button moves the view too. Nothing here changes the design but through `onCommit`.
 */
import Konva from 'konva'
import { Link2 } from 'lucide-react'
import { memo, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Circle, Group, Layer, Line, Rect, Shape, Stage, Transformer } from 'react-konva'

import type { Unit } from '../api'
import { boundsOf, GRID_STEP, PX_PER, shown, snap, snapResize, toUnit, unionOf, type Box, type Element, type Page } from '../model'
import { drawLocal, shadowOf, type DrawOptions } from '../render/draw'
import { hasSticker } from '../present/animation'
import { useMotionStopped } from '../stillMotion'
import { onAssets } from '../render/assets'
import { backgroundOf } from '../render/draw'
import { canvasPaint } from '../render/paint'
import { onLibrary } from '../shapes/registry'
import { kindKey, moveBy, patch, resized } from './ops'
import { linkOf } from './links'
import { guideAt, RULER, withGuide, type GuideAxis, type Guides } from './guides'
import { erasedBy, eraserPath, HIGHLIGHT_OPACITY, penLook, type DrawTool } from './pens'
import { equalSpacing, gapsAround, gapsBetween, type Gap } from './marks'
import { ACCENT, zoomedAt, type View } from './view'

Konva.hitOnDragEnabled = true

const HEX = /^#[0-9a-f]{3,8}$/i
/** The colour of the page's guides; the lines where something snaps stay magenta. */
const GUIDE = '#06b6d4'
/** The safe margin, the bleed and the distances of "Abstände anzeigen". */
const MARGIN = '#8b5cf6'
const BLEED = '#ef4444'
const SPACING = '#ec4899'
/** The ground of the distance labels: white text on it reads at 6:1. */
const SPACING_LABEL = '#be185d'
/** The dark edge under every lime frame and handle: on a light photo the lime alone is 2:1, the edge 17:1; on a dark one
 * the lime carries. Some part of the frame reads at 3:1 on any ground. */
const RIM = '#14141a'

const DRAW: DrawOptions = { quality: 'display', editing: true }

/** The clock of the moving stickers on the surface (ms since they began to play); undefined while they stand still
 * (less motion wished, or no sticker on the page). One for the whole surface: every sticker shows the same moment. */
const stickerClock: { now: number | undefined } = { now: undefined }
const STICKER_FRAME_MS = 1000 / 30

/** One element as Konva draws it; turned around its centre, a group with its children relative to its box. The
 * drawing itself is the same as in previews and exports (``render/draw.ts``); the text being typed into is left out,
 * the editor over it shows it. */
const ALL_ANCHORS = ['top-left', 'top-center', 'top-right', 'middle-right', 'middle-left', 'bottom-left', 'bottom-center', 'bottom-right']

const Node = memo(function Node({ element, top, draggable, typing, cell, faded = false }: { element: Element; top: boolean; draggable: boolean; typing: string | null; cell?: { r: number; c: number } | null; faded?: boolean }) {
  const common = {
    id: top ? element.id : undefined,
    name: top ? 'element' : undefined,
    x: element.x + element.width / 2,
    y: element.y + element.height / 2,
    offsetX: element.width / 2,
    offsetY: element.height / 2,
    rotation: element.rotation || 0,
    // A stroke the eraser touched shows faint until the eraser is let go.
    opacity: (typeof element.opacity === 'number' ? element.opacity : 1) * (faded ? 0.2 : 1),
    visible: !element.hidden,
    draggable: top && draggable && !element.locked,
    perfectDrawEnabled: false,
  }
  // A group with a shadow is drawn as one piece, so its shadow falls from all of it.
  if (element.type === 'group' && !shadowOf(element)) {
    return (
      <Group {...common}>
        {(element.children ?? []).map((child) => (
          <Node key={child.id} element={child} top={false} draggable={false} typing={typing} />
        ))}
      </Group>
    )
  }
  const width = Math.max(element.width, 0)
  const height = Math.max(element.height, 0)
  const draw = DRAW
  const moving = element.type === 'sticker' || (element.type === 'group' && hasSticker(element.children ?? []))
  return (
    <Shape
      {...common}
      width={width}
      height={height}
      sceneFunc={(context) => {
        if (typing === element.id) {
          // A table being typed into still shows, all but the text of the cell.
          if (element.type === 'table' && cell) drawLocal(context._context, element, { ...draw, skipCell: { id: element.id, ...cell } })
          // A shape being typed into still shows, without its text (the editor shows it).
          if (element.type === 'shape') drawLocal(context._context, element, { ...draw, skipText: element.id })
          // A mockup whose image is being cut stays: the flat frame of the cut lies over its surface.
          if (element.type === 'mockup') drawLocal(context._context, element, draw)
          return
        }
        drawLocal(context._context, element, moving && stickerClock.now !== undefined ? { ...draw, time: stickerClock.now } : draw)
      }}
      hitFunc={(context, shape) => {
        context.beginPath()
        context.rect(0, 0, width, height)
        context.closePath()
        context.fillStrokeShape(shape)
      }}
    />
  )
})

type Drag = { ids: string[]; start: Map<string, { x: number; y: number }>; box: Box; others: Box[]; lead: string }
type Marquee = { x0: number; y0: number; x1: number; y1: number; add: boolean }

export function Canvas({
  page,
  size,
  unit,
  selection,
  onSelect,
  onCommit,
  picking = false,
  grid,
  view,
  onView,
  onBox,
  panKey,
  coarse,
  typing,
  onEndTyping,
  onDouble,
  onPickAgain,
  typingCell = null,
  hideLabel = false,
  overlay,
  drawing,
  onStroke,
  onErase,
  onDropAt,
  onDragAt,
  onMoveOver,
  onMoveInto,
  readOnly = false,
  guides: pageGuides = null,
  onGuides,
  linkLabel,
  margin = null,
  bleed = null,
  floating,
  onMenu,
  marks,
  onMark,
}: {
  /** Open comment threads per element (Werkzeugleisten): a small bubble at its top right corner. */
  marks?: ReadonlyMap<string, number>
  onMark?: (id: string) => void
  /** The small bar over the chosen elements (Werkzeugleisten): given their bounds and the size of the surface in its
   * pixels; it hides while something moves, a frame is drawn or a text is typed. */
  floating?: (box: { left: number; top: number; right: number; bottom: number }, room: { width: number; height: number }, page: { left: number; top: number; right: number; bottom: number }, edge: number) => ReactNode
  /** The right mouse button: on an element (chosen first, if it was not) or on the empty page (``null``). */
  onMenu?: (at: { x: number; y: number }, target: string | null) => void
  /** "Ränder anzeigen": the safe margin inside the page edges, in design pixels (an overlay, never exported). */
  margin?: number | null
  /** "Beschnitt anzeigen": the bleed beyond the page edges of a print format, in design pixels. */
  bleed?: number | null
  page: Page
  size: { width: number; height: number }
  unit: Unit
  selection: string[]
  onSelect: (ids: string[]) => void
  onCommit: (elements: Element[]) => void
  /** "Stil kopieren" waits for a click: the pointer shows it. */
  picking?: boolean
  grid: boolean
  view: View | null
  onView: (view: View) => void
  onBox: (box: { width: number; height: number }) => void
  panKey: boolean
  coarse: boolean
  /** The text field being typed into: the editor over it shows it. */
  typing: string | null
  onEndTyping: () => void
  /** A double click or tap on an element: typing into a text, cutting an image. */
  onDouble: (id: string, at: { x: number; y: number }) => void
  /** A click or tap without moving on an element that was chosen already (a cell of a table). */
  onPickAgain?: (id: string, at: { x: number; y: number }) => void
  /** The cell of the table being typed into. */
  typingCell?: { r: number; c: number } | null
  /** No size label (the tabs of a table's columns lie there). */
  hideLabel?: boolean
  /** What lies over the surface in its coordinates (the text editor, the cutting of an image). */
  overlay?: (view: View) => ReactNode
  /** While "Zeichnen" is on: every move of one finger, the mouse or a pen draws a stroke; with the
   * eraser it takes away the strokes it touches; the eraser's width is in pixels of the screen. */
  drawing: { color: string; width: number; tool: DrawTool } | null
  onStroke: (points: number[]) => void
  onErase?: (ids: string[]) => void
  /** Something dragged in from a side part (a shape, an image) let go over the surface. */
  onDropAt: (data: DataTransfer, at: { x: number; y: number }) => void
  /** Where something dragged in hangs over the page, ``null`` when it leaves or lands (a frame shows the image). */
  onDragAt?: (at: { x: number; y: number } | null) => void
  /** One image moved on the page: where the pointer hangs while it moves (``null`` once it is let go), so a frame or a
   * mockup under it can show it inside. */
  onMoveOver?: (id: string, at: { x: number; y: number } | null) => boolean
  /** One image let go: ``true`` when it went into the frame or mockup under the pointer (the move is not kept then). */
  onMoveInto?: (id: string, at: { x: number; y: number }) => boolean
  /** "Nur ansehen" and an older version: looking, zooming and panning only. */
  readOnly?: boolean
  /** The page's "Hilfslinien" while the rulers show; pulled from the rulers, moved and taken away
   * through ``onGuides``. */
  guides?: Guides | null
  onGuides?: (guides: Guides) => void
  /** How the link of the chosen element reads in its badge ("Seite 2", an address). */
  linkLabel?: (href: string) => string
}) {
  const { t, i18n } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<Konva.Stage>(null)
  const transformer = useRef<Konva.Transformer>(null)
  /** A second frame under the transformer's, wider and dark: the selection's double frame. */
  const rim = useRef<Konva.Transformer>(null)
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null)
  const [guides, setGuides] = useState<{ vertical: number[]; horizontal: number[] }>({ vertical: [], horizontal: [] })
  const [marquee, setMarquee] = useState<Marquee | null>(null)
  const [moving, setMoving] = useState(false)
  const [live, setLive] = useState<{ width: number; height: number } | null>(null)
  const drag = useRef<Drag | null>(null)
  const resizeStart = useRef<{ box: Box; others: Box[] } | null>(null)
  const pan = useRef<{ x: number; y: number; view: View } | null>(null)
  const pinch = useRef<{ distance: number; centre: { x: number; y: number } } | null>(null)
  const viewRef = useRef(view)
  viewRef.current = view
  const layer = useRef<Konva.Layer>(null)
  const stroke = useRef<number[] | null>(null)
  const pressed = useRef<{ id: string; again: boolean; x: number; y: number } | null>(null)
  const [liveStroke, setLiveStroke] = useState<number[] | null>(null)
  const eraser = useRef<{ last: { x: number; y: number }; ids: Set<string> } | null>(null)
  const [erased, setErased] = useState<Set<string> | null>(null)
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const [pulling, setPulling] = useState<{ axis: GuideAxis; index: number | null; at: number; away: boolean } | null>(null)
  // "Abstände anzeigen": distances to the neighbours while moving, or to the element under the pointer with Alt.
  const [gaps, setGaps] = useState<Gap[] | null>(null)

  useEffect(() => {
    // Fonts, images and shapes of the library arrive later: the surface draws again once they are there.
    const redraw = () => layer.current?.batchDraw()
    const offAssets = onAssets(redraw)
    const offLibrary = onLibrary(redraw)
    return () => {
      offAssets()
      offLibrary()
    }
  }, [])

  // Moving stickers loop on the surface (about 30 frames a second), never where less motion is wished or while
  // "Animationen anhalten" is ticked.
  const stickersHere = hasSticker(page.elements)
  const still = useMotionStopped()
  useEffect(() => {
    if (!stickersHere || still) {
      stickerClock.now = undefined
      return
    }
    const surface = layer.current
    const began = performance.now()
    let frame = 0
    let last = 0
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      if (now - last < STICKER_FRAME_MS - 2) return
      last = now
      stickerClock.now = now - began
      surface?.batchDraw()
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      stickerClock.now = undefined
      surface?.batchDraw()
    }
  }, [stickersHere, still])

  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      const next = { width: element.clientWidth, height: element.clientHeight }
      setMeasured(next)
      onBox(next)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [onBox])

  const elements = page.elements
  const byId = new Map(elements.map((element) => [element.id, element]))
  const chosen = selection.map((id) => byId.get(id)).filter((element): element is Element => !!element)
  // A mockup whose image is being cut keeps no handles: the cut's own frame is what changes.
  const handled = chosen.filter((element) => !element.locked && !element.hidden && !(typing === element.id && element.type === 'mockup'))
  const handledKey = handled.map((element) => element.id).join(',')

  useEffect(() => {
    const tr = transformer.current
    const st = stage.current
    if (!tr || !st) return
    const nodes = handledKey ? handledKey.split(',').map((id) => st.findOne('#' + id)).filter((node): node is Konva.Node => !!node) : []
    rim.current?.nodes(nodes)
    tr.nodes(nodes)
    tr.getLayer()?.batchDraw()
  }, [handledKey, elements])

  // Pressed or reached with Tab, the surface has the focus: the workbench's keys act from here. Keys go to the
  // workbench (application), not to a reading cursor. The same element before and after it is measured.
  const surfaceProps = {
    tabIndex: 0,
    role: 'application',
    'aria-label': t('workbench.surface'),
    'data-surface': true,
    'data-testid': 'canvas',
  }
  if (!measured || !view) {
    return <div ref={box} className="absolute inset-0 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-focus" {...surfaceProps} />
  }
  const scale = view.scale

  /** A point of the box in page coordinates. */
  const toPage = (point: { x: number; y: number }) => ({ x: (point.x - view.x) / scale, y: (point.y - view.y) / scale })
  const gridPx = grid ? GRID_STEP[unit] * PX_PER[unit] : null

  const elementOf = (target: Konva.Node): Konva.Node | null => {
    if (target.hasName('element')) return target
    return target.findAncestor('.element') ?? null
  }

  const onDown = (event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const st = stage.current
    if (!st) return
    const native = event.evt
    if ('touches' in native && native.touches.length > 1) return
    const pointer = st.getPointerPosition()
    if (!pointer) return
    const button = 'button' in native ? native.button : 0
    if (panKey || button === 1) {
      native.preventDefault()
      pan.current = { x: pointer.x, y: pointer.y, view }
      return
    }
    if (button !== 0) return
    if (typing) onEndTyping()
    if (drawing?.tool === 'eraser') {
      const at = toPage(pointer)
      const ids = new Set(erasedBy(elements, [at], drawing.width / 2 / scale))
      eraser.current = { last: at, ids }
      setErased(ids)
      return
    }
    if (drawing) {
      const at = toPage(pointer)
      stroke.current = [at.x, at.y]
      setLiveStroke([at.x, at.y, at.x, at.y])
      return
    }
    if (event.target.getParent() instanceof Konva.Transformer) return
    const node = elementOf(event.target)
    const additive = 'shiftKey' in native && native.shiftKey
    pressed.current = node ? { id: node.id(), again: !additive && selection.length === 1 && selection[0] === node.id(), x: pointer.x, y: pointer.y } : null
    if (node) {
      const id = node.id()
      if (additive) onSelect(selection.includes(id) ? selection.filter((other) => other !== id) : [...selection, id])
      else if (!selection.includes(id)) onSelect([id])
      return
    }
    const at = toPage(pointer)
    setMarquee({ x0: at.x, y0: at.y, x1: at.x, y1: at.y, add: additive })
  }

  const onMoveMouse = (event?: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const st = stage.current
    const pointer = st?.getPointerPosition()
    if (!pointer) return
    // Alt held over another element: the distances between it and what is chosen.
    const native = event?.evt
    if (native && 'altKey' in native && !drag.current && !drawing && !marquee && !pan.current) {
      const node = native.altKey && chosen.length ? (() => {
        const hit = st?.getIntersection(pointer)
        return hit ? elementOf(hit) : null
      })() : null
      const other = node ? byId.get(node.id()) : null
      if (other && !selection.includes(other.id) && !other.hidden) setGaps(gapsBetween(unionOf(chosen.map(boundsOf)), boundsOf(other)))
      else if (gaps) setGaps(null)
    }
    if (pan.current) {
      const from = pan.current
      onView({ ...from.view, x: from.view.x + pointer.x - from.x, y: from.view.y + pointer.y - from.y })
      return
    }
    if (drawing?.tool === 'eraser') setHover(toPage(pointer))
    if (eraser.current && drawing) {
      const at = toPage(pointer)
      const now = eraser.current
      const found = erasedBy(elements, eraserPath(now.last, at, drawing.width / 2 / scale), drawing.width / 2 / scale)
      now.last = at
      if (found.some((id) => !now.ids.has(id))) {
        for (const id of found) now.ids.add(id)
        setErased(new Set(now.ids))
      }
      return
    }
    if (stroke.current) {
      const at = toPage(pointer)
      const points = stroke.current
      const lx = points[points.length - 2]
      const ly = points[points.length - 1]
      if (Math.hypot(at.x - lx, at.y - ly) * scale >= 1.5) {
        points.push(at.x, at.y)
        setLiveStroke([...points])
      }
      return
    }
    if (marquee) {
      const at = toPage(pointer)
      setMarquee({ ...marquee, x1: at.x, y1: at.y })
    }
  }

  const onUp = () => {
    pan.current = null
    if (eraser.current) {
      const ids = [...eraser.current.ids]
      eraser.current = null
      setErased(null)
      if (ids.length) onErase?.(ids)
      return
    }
    if (stroke.current) {
      const points = stroke.current
      stroke.current = null
      setLiveStroke(null)
      onStroke(points)
      return
    }
    if (!marquee) return
    const area: Box = {
      x: Math.min(marquee.x0, marquee.x1),
      y: Math.min(marquee.y0, marquee.y1),
      width: Math.abs(marquee.x1 - marquee.x0),
      height: Math.abs(marquee.y1 - marquee.y0),
    }
    setMarquee(null)
    if (area.width * scale < 4 && area.height * scale < 4) {
      if (!marquee.add) onSelect([])
      return
    }
    const touched = elements
      .filter((element) => !element.hidden)
      .filter((element) => {
        const b = boundsOf(element)
        return b.x < area.x + area.width && b.x + b.width > area.x && b.y < area.y + area.height && b.y + b.height > area.y
      })
      .map((element) => element.id)
    onSelect(marquee.add ? [...new Set([...selection, ...touched])] : touched)
  }

  /** The second click on a chosen element, when it did not move (Konva sends no click after a drag). */
  const again = () => {
    const was = pressed.current
    pressed.current = null
    const pointer = stage.current?.getPointerPosition()
    if (!was || !was.again || !pointer || !onPickAgain || drawing || readOnly) return
    if (Math.hypot(pointer.x - was.x, pointer.y - was.y) > 4) return
    onPickAgain(was.id, toPage(pointer))
  }

  const onWheel = (event: Konva.KonvaEventObject<WheelEvent>) => {
    event.evt.preventDefault()
    const native = event.evt
    const pointer = stage.current?.getPointerPosition() ?? { x: measured.width / 2, y: measured.height / 2 }
    if (native.ctrlKey || native.metaKey) {
      onView(zoomedAt(view, Math.exp(-native.deltaY * 0.01), pointer))
      return
    }
    const dx = native.shiftKey && !native.deltaX ? native.deltaY : native.deltaX
    const dy = native.shiftKey && !native.deltaX ? 0 : native.deltaY
    onView({ ...view, x: view.x - dx, y: view.y - dy })
  }

  const onTouchMove = (event: Konva.KonvaEventObject<TouchEvent>) => {
    const touches = event.evt.touches
    if (touches.length !== 2) {
      onMoveMouse(event)
      return
    }
    event.evt.preventDefault()
    // Two fingers move the view, never draw.
    stroke.current = null
    setLiveStroke(null)
    eraser.current = null
    setErased(null)
    // Two fingers move the view, never an element.
    stage.current?.find('.element').forEach((node) => {
      if (node.isDragging()) node.stopDrag()
    })
    drag.current = null
    setGuides({ vertical: [], horizontal: [] })
    setMarquee(null)
    const rect = box.current!.getBoundingClientRect()
    const a = { x: touches[0].clientX - rect.left, y: touches[0].clientY - rect.top }
    const b = { x: touches[1].clientX - rect.left, y: touches[1].clientY - rect.top }
    const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const distance = Math.hypot(a.x - b.x, a.y - b.y)
    const last = pinch.current
    pinch.current = { distance, centre }
    if (!last) return
    const current = viewRef.current ?? view
    const zoomed = zoomedAt(current, distance / last.distance, centre)
    onView({ ...zoomed, x: zoomed.x + centre.x - last.centre.x, y: zoomed.y + centre.y - last.centre.y })
  }

  const onTouchEnd = (event: Konva.KonvaEventObject<TouchEvent>) => {
    if (event.evt.touches.length < 2) pinch.current = null
    if (event.evt.touches.length === 0) onUp()
  }

  const onDragStart = (event: Konva.KonvaEventObject<DragEvent>) => {
    const node = event.target
    if (!node.hasName('element')) return
    const id = node.id()
    const ids = (selection.includes(id) ? selection : [id]).filter((one) => {
      const element = byId.get(one)
      return element && !element.locked
    })
    const st = stage.current!
    const start = new Map<string, { x: number; y: number }>()
    for (const one of ids) {
      const found = st.findOne('#' + one)
      if (found) start.set(one, { x: found.x(), y: found.y() })
    }
    const movingElements = ids.map((one) => byId.get(one)!).filter(Boolean)
    drag.current = {
      ids,
      start,
      box: unionOf(movingElements.map(boundsOf)),
      others: elements.filter((element) => !ids.includes(element.id) && !element.hidden).map(boundsOf),
      lead: id,
    }
    setMoving(true)
  }

  const onDragMove = (event: Konva.KonvaEventObject<DragEvent>) => {
    const current = drag.current
    const node = event.target
    if (!current || node.id() !== current.lead) return
    const origin = current.start.get(current.lead)!
    let dx = node.x() - origin.x
    let dy = node.y() - origin.y
    const moved = { ...current.box, x: current.box.x + dx, y: current.box.y + dy }
    const snapped = snap(moved, current.others, size, 6 / scale, gridPx, pageGuides)
    // Without an edge to snap to, equal spacing between three elements catches it.
    const evenX = snapped.vertical.length ? null : equalSpacing(moved, current.others, 'x', 6 / scale)
    const evenY = snapped.horizontal.length ? null : equalSpacing(moved, current.others, 'y', 6 / scale)
    dx += evenX ?? snapped.dx
    dy += evenY ?? snapped.dy
    const st = stage.current!
    for (const [one, from] of current.start) st.findOne('#' + one)?.position({ x: from.x + dx, y: from.y + dy })
    setGuides({ vertical: snapped.vertical, horizontal: snapped.horizontal })
    setGaps(gapsAround({ ...current.box, x: current.box.x + dx, y: current.box.y + dy }, current.others, size))
    const pointer = st.getPointerPosition()
    if (onMoveOver && current.ids.length === 1 && pointer) {
      // Over a frame or a mockup the image turns faint, so that it shows inside before it is let go.
      const over = onMoveOver(current.lead, toPage(pointer))
      node.opacity((byId.get(current.lead)?.opacity ?? 1) * (over ? 0.3 : 1))
    }
  }

  const onDragEnd = (event: Konva.KonvaEventObject<DragEvent>) => {
    const current = drag.current
    drag.current = null
    setGuides({ vertical: [], horizontal: [] })
    setGaps(null)
    setMoving(false)
    if (!current || event.target.id() !== current.lead) return
    const origin = current.start.get(current.lead)!
    const dx = event.target.x() - origin.x
    const dy = event.target.y() - origin.y
    if (current.ids.length === 1 && onMoveOver) {
      onMoveOver(current.lead, null)
      event.target.opacity(byId.get(current.lead)?.opacity ?? 1)
    }
    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return
    const pointer = stage.current?.getPointerPosition()
    if (onMoveInto && current.ids.length === 1 && pointer && onMoveInto(current.lead, toPage(pointer))) return
    onCommit(moveBy(elements, current.ids, dx, dy))
  }

  // While a handle changes size, the moving edges snap like a move does; turned boxes stay free.
  const onTransformStart = () => {
    const tr = transformer.current
    if (!tr) return
    const ids = new Set(tr.nodes().map((node) => node.id()))
    resizeStart.current = {
      box: unionOf(elements.filter((element) => ids.has(element.id)).map(boundsOf)),
      others: elements.filter((element) => !ids.has(element.id) && !element.hidden).map(boundsOf),
    }
  }
  const boundBox = (old: { x: number; y: number; width: number; height: number; rotation: number }, next: typeof old) => {
    if (Math.abs(next.width) < 1 || Math.abs(next.height) < 1) return old
    const tr = transformer.current
    const anchor = tr?.getActiveAnchor() ?? ''
    const start = resizeStart.current
    if (!tr || !start || !anchor || anchor === 'rotater' || Math.abs(next.rotation) > 1e-6 || tr.centeredScaling()) {
      if (anchor !== 'rotater') setGuides({ vertical: [], horizontal: [] })
      return next
    }
    const inPage = { x: (next.x - view.x) / scale, y: (next.y - view.y) / scale, width: next.width / scale, height: next.height / scale }
    const found = snapResize(start.box, inPage, anchor, start.others, size, 6 / scale, gridPx, pageGuides)
    setGuides({ vertical: found.vertical, horizontal: found.horizontal })
    return { ...next, x: view.x + found.box.x * scale, y: view.y + found.box.y * scale, width: found.box.width * scale, height: found.box.height * scale }
  }

  const onTransform = () => {
    const tr = transformer.current
    if (!tr || tr.nodes().length !== 1) return
    const node = tr.nodes()[0]
    const element = byId.get(node.id())
    if (element) setLive({ width: element.width * Math.abs(node.scaleX()), height: element.height * Math.abs(node.scaleY()) })
  }

  const onTransformEnd = () => {
    resizeStart.current = null
    setGuides({ vertical: [], horizontal: [] })
    const tr = transformer.current
    if (!tr) return
    const changes = new Map<string, Element>()
    for (const node of tr.nodes()) {
      const element = byId.get(node.id())
      if (!element) continue
      const width = Math.max(1, element.width * Math.abs(node.scaleX()))
      const height = Math.max(1, element.height * Math.abs(node.scaleY()))
      const cx = node.x()
      const cy = node.y()
      node.scale({ x: 1, y: 1 })
      const next = resized(element, width, height)
      changes.set(element.id, { ...next, x: cx - width / 2, y: cy - height / 2, rotation: ((node.rotation() % 360) + 360) % 360 })
    }
    setLive(null)
    onCommit(patch(elements, [...changes.keys()], (element) => changes.get(element.id)!))
  }

  // The label "{Art} · {Breite} × {Höhe}" over the top left of one chosen element.
  let label: ReactNode = null
  if (chosen.length === 1 && !moving && !chosen[0].hidden) {
    const element = chosen[0]
    const bounds = boundsOf(element)
    const width = live?.width ?? element.width
    const height = live?.height ?? element.height
    const text = `${t(kindKey(element.type))} · ${shown(toUnit(width, unit), i18n.language)} × ${shown(toUnit(height, unit), i18n.language)}`
    label = (
      <div
        className="pointer-events-none absolute max-w-[280px] truncate rounded-md bg-[#84cc16] px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#1a2600]"
        style={{ left: view.x + bounds.x * scale, top: Math.max(2, view.y + bounds.y * scale - 26) }}
        data-testid="size-label"
      >
        {text}
      </div>
    )
  }

  /** Pulling a guide out of a ruler (``index`` null) or an existing one: the pointer is caught by what was pressed. */
  const pullStart = (axis: GuideAxis, index: number | null) => (event: PointerEvent<HTMLElement>) => {
    if (readOnly || !onGuides || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    setPulling({ axis, index, ...pullPlace(axis, event) })
  }
  const pullPlace = (axis: GuideAxis, event: PointerEvent<HTMLElement>) => {
    const rect = box.current!.getBoundingClientRect()
    return guideAt(axis, { x: event.clientX - rect.left, y: event.clientY - rect.top }, view, size)
  }
  const pullMove = (event: PointerEvent<HTMLElement>) => {
    if (pulling) setPulling({ ...pulling, ...pullPlace(pulling.axis, event) })
  }
  const pullEnd = (event: PointerEvent<HTMLElement>) => {
    if (!pulling || !pageGuides || !onGuides) return
    const place = pullPlace(pulling.axis, event)
    setPulling(null)
    if (place.away && pulling.index === null) return
    onGuides(withGuide(pageGuides, pulling.axis, pulling.index, place.away ? null : place.at))
  }
  const pullHandlers = { onPointerMove: pullMove, onPointerUp: pullEnd, onPointerCancel: () => setPulling(null) }

  // A small badge under the one chosen element that carries a link.
  let badge: ReactNode = null
  const linked = chosen.length === 1 && !moving && !chosen[0].hidden ? linkOf(chosen[0]) : null
  if (linked) {
    const bounds = boundsOf(chosen[0])
    badge = (
      <div
        className="pointer-events-none absolute flex max-w-[240px] items-center gap-1 rounded-md bg-[#14141a] px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-white shadow"
        style={{ left: view.x + bounds.x * scale, top: view.y + (bounds.y + bounds.height) * scale + 6 }}
        data-testid="link-badge"
      >
        <Link2 className="h-3 w-3 shrink-0 text-[#84cc16]" aria-hidden />
        <span className="truncate">{linkLabel ? linkLabel(linked) : linked}</span>
      </div>
    )
  }

  const outlined = chosen.filter((element) => element.locked || chosen.length > 1)
  const shownChosen = chosen.filter((element) => !element.hidden)
  const union = shownChosen.length && !moving && !live && !marquee && !typing && !drawing && !pulling ? unionOf(shownChosen.map(boundsOf)) : null
  const floatBox = union
    ? { left: view.x + union.x * scale, top: view.y + union.y * scale, right: view.x + (union.x + union.width) * scale, bottom: view.y + (union.y + union.height) * scale }
    : null
  const anchor = coarse ? 18 : 10

  return (
    <div
      ref={box}
      className="absolute inset-0 touch-none outline-none select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-focus"
      {...surfaceProps}
      onPointerDownCapture={() => {
        if (document.activeElement !== box.current && !box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true })
      }}
      style={{ cursor: panKey ? 'grab' : drawing?.tool === 'eraser' ? 'none' : drawing ? 'crosshair' : picking ? 'copy' : undefined }}
      onDragOver={(event) => {
        if (readOnly || !event.dataTransfer.types.some((type) => type.startsWith('application/x-nexdesign') || type === 'Files')) return
        event.preventDefault()
        const rect = box.current!.getBoundingClientRect()
        onDragAt?.(toPage({ x: event.clientX - rect.left, y: event.clientY - rect.top }))
      }}
      onDragLeave={(event) => {
        const to = event.relatedTarget
        if (!(to instanceof window.Node) || !box.current?.contains(to)) onDragAt?.(null)
      }}
      onDrop={(event) => {
        event.preventDefault()
        onDragAt?.(null)
        if (readOnly) return
        const rect = box.current!.getBoundingClientRect()
        onDropAt(event.dataTransfer, toPage({ x: event.clientX - rect.left, y: event.clientY - rect.top }))
      }}
    >
      <Stage
        ref={stage}
        width={measured.width}
        height={measured.height}
        onMouseDown={onDown}
        onTouchStart={onDown}
        onMouseMove={onMoveMouse}
        onTouchMove={onTouchMove}
        onMouseUp={onUp}
        onTouchEnd={onTouchEnd}
        onMouseLeave={() => {
          pan.current = null
          setHover(null)
          if (!drag.current) setGaps(null)
        }}
        onWheel={onWheel}
        onDblClick={(event) => {
          const node = elementOf(event.target)
          const pointer = stage.current?.getPointerPosition()
          if (node && pointer && !drawing) onDouble(node.id(), toPage(pointer))
        }}
        onDblTap={(event) => {
          const node = elementOf(event.target)
          const pointer = stage.current?.getPointerPosition()
          if (node && pointer && !drawing) onDouble(node.id(), toPage(pointer))
        }}
        onClick={() => again()}
        onTap={() => again()}
        onContextMenu={(event) => {
          event.evt.preventDefault()
          if (!onMenu || drawing || typing) return
          if (event.target.getParent() instanceof Konva.Transformer) return onMenu({ x: event.evt.clientX, y: event.evt.clientY }, selection[0] ?? null)
          const node = elementOf(event.target)
          if (node && !selection.includes(node.id())) onSelect([node.id()])
          if (!node && selection.length) onSelect([])
          onMenu({ x: event.evt.clientX, y: event.evt.clientY }, node ? node.id() : null)
        }}
        onDragStart={onDragStart}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
      >
        <Layer ref={layer}>
          <Group x={view.x} y={view.y} scaleX={scale} scaleY={scale}>
            <Rect name="page" x={0} y={0} width={size.width} height={size.height} fill={HEX.test(page.background) ? page.background : '#ffffff'} shadowColor="#000" shadowOpacity={0.18} shadowBlur={12 / scale} shadowOffsetY={2 / scale} />
            {typeof backgroundOf(page) === 'object' && (
              <Shape
                listening={false}
                sceneFunc={(context) => {
                  const ctx = context._context
                  const paint = canvasPaint(ctx, backgroundOf(page), { x: 0, y: 0, width: size.width, height: size.height })
                  if (!paint) return
                  ctx.fillStyle = paint
                  ctx.fillRect(0, 0, size.width, size.height)
                }}
              />
            )}
            <Group clipX={0} clipY={0} clipWidth={size.width} clipHeight={size.height}>
              {elements.map((element) => (
                <Node key={element.id} element={element} top draggable={!panKey && !drawing && !readOnly} typing={typing} cell={typing === element.id ? typingCell : null} faded={!!erased?.has(element.id)} />
              ))}
              {gridPx && (
                <Shape
                  listening={false}
                  sceneFunc={(context) => {
                    const ctx = context._context
                    ctx.beginPath()
                    for (let x = gridPx; x < size.width; x += gridPx) {
                      ctx.moveTo(x, 0)
                      ctx.lineTo(x, size.height)
                    }
                    for (let y = gridPx; y < size.height; y += gridPx) {
                      ctx.moveTo(0, y)
                      ctx.lineTo(size.width, y)
                    }
                    ctx.strokeStyle = 'rgba(70, 90, 140, 0.22)'
                    ctx.lineWidth = 1 / scale
                    ctx.stroke()
                  }}
                />
              )}
            </Group>
            {margin !== null && margin > 0 && (
              <Rect listening={false} x={margin} y={margin} width={Math.max(0, size.width - margin * 2)} height={Math.max(0, size.height - margin * 2)} stroke={MARGIN} strokeWidth={1 / scale} dash={[6 / scale, 4 / scale]} />
            )}
            {bleed !== null && bleed > 0 && (
              <Shape
                listening={false}
                sceneFunc={(context) => {
                  const ctx = context._context
                  ctx.beginPath()
                  ctx.rect(-bleed, -bleed, size.width + bleed * 2, size.height + bleed * 2)
                  ctx.rect(0, 0, size.width, size.height)
                  ctx.fillStyle = 'rgba(239, 68, 68, 0.16)'
                  ctx.fill('evenodd')
                  ctx.beginPath()
                  ctx.rect(-bleed, -bleed, size.width + bleed * 2, size.height + bleed * 2)
                  ctx.setLineDash([6 / scale, 4 / scale])
                  ctx.strokeStyle = BLEED
                  ctx.lineWidth = 1 / scale
                  ctx.stroke()
                  ctx.setLineDash([])
                }}
              />
            )}
            {gaps?.map((gap, index) => (
              <Line key={`gap${index}`} listening={false} points={[gap.x1, gap.y1, gap.x2, gap.y2]} stroke={SPACING} strokeWidth={1 / scale} dash={[4 / scale, 3 / scale]} />
            ))}
            {outlined.map((element) => (
              <Rect
                key={`rim${element.id}`}
                listening={false}
                x={element.x + element.width / 2}
                y={element.y + element.height / 2}
                offsetX={element.width / 2}
                offsetY={element.height / 2}
                width={element.width}
                height={element.height}
                rotation={element.rotation || 0}
                stroke={RIM}
                strokeWidth={3.5 / scale}
                // Locked: dashed like the lime line on it, the gaps stay open ("gestrichelt = gesperrt").
                dash={element.locked ? [4 / scale, 3 / scale] : undefined}
              />
            ))}
            {outlined.map((element) => (
              <Rect
                key={element.id}
                listening={false}
                x={element.x + element.width / 2}
                y={element.y + element.height / 2}
                offsetX={element.width / 2}
                offsetY={element.height / 2}
                width={element.width}
                height={element.height}
                rotation={element.rotation || 0}
                stroke={ACCENT}
                strokeWidth={1.5 / scale}
                dash={element.locked ? [4 / scale, 3 / scale] : undefined}
              />
            ))}
            {guides.vertical.map((x) => (
              <Line key={`v${x}`} listening={false} points={[x, -size.height, x, size.height * 2]} stroke="#d946ef" strokeWidth={1 / scale} />
            ))}
            {guides.horizontal.map((y) => (
              <Line key={`h${y}`} listening={false} points={[-size.width, y, size.width * 2, y]} stroke="#d946ef" strokeWidth={1 / scale} />
            ))}
            {liveStroke && drawing && drawing.tool !== 'eraser' && (
              <Line
                listening={false}
                points={liveStroke}
                stroke={drawing.color}
                strokeWidth={drawing.width}
                lineCap={penLook(drawing.tool).cap}
                lineJoin="round"
                tension={0.4}
                opacity={drawing.tool === 'highlighter' ? HIGHLIGHT_OPACITY : 1}
                globalCompositeOperation={drawing.tool === 'highlighter' ? 'multiply' : 'source-over'}
              />
            )}
            {drawing?.tool === 'eraser' && hover && (
              <Circle listening={false} x={hover.x} y={hover.y} radius={drawing.width / 2 / scale} stroke="#14141a" strokeWidth={1.5 / scale} fill="rgba(255, 255, 255, 0.35)" dash={[3 / scale, 3 / scale]} />
            )}
            {marquee && (
              <Rect
                listening={false}
                x={Math.min(marquee.x0, marquee.x1)}
                y={Math.min(marquee.y0, marquee.y1)}
                width={Math.abs(marquee.x1 - marquee.x0)}
                height={Math.abs(marquee.y1 - marquee.y0)}
                fill="rgba(132, 204, 22, 0.12)"
                stroke={ACCENT}
                strokeWidth={1 / scale}
              />
            )}
          </Group>
          <Transformer ref={rim} listening={false} borderStroke={RIM} borderStrokeWidth={3.5} enabledAnchors={[]} resizeEnabled={false} rotateEnabled={false} ignoreStroke flipEnabled={false} />
          <Transformer
            ref={transformer}
            borderStroke={ACCENT}
            borderStrokeWidth={1.5}
            anchorStroke={RIM}
            anchorStrokeWidth={1.5}
            anchorFill={ACCENT}
            anchorSize={anchor}
            anchorCornerRadius={3}
            rotateAnchorOffset={coarse ? 48 : 40}
            rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
            rotationSnapTolerance={4}
            ignoreStroke
            flipEnabled={false}
            resizeEnabled={!readOnly}
            rotateEnabled={!readOnly}
            enabledAnchors={handled.length === 1 && handled[0].type === 'text' ? ['middle-left', 'middle-right'] : handled.length === 1 && handled[0].type === 'line' && handled[0].elbow !== true ? ['middle-left', 'middle-right'] : ALL_ANCHORS}
            boundBoxFunc={boundBox}
            onTransformStart={onTransformStart}
            onTransform={onTransform}
            onTransformEnd={onTransformEnd}
          />
        </Layer>
      </Stage>
      {!typing && !hideLabel && label}
      {gaps?.map((gap, index) => (
        <div
          key={`gap${index}`}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white tabular-nums"
          style={{ left: view.x + ((gap.x1 + gap.x2) / 2) * scale, top: view.y + ((gap.y1 + gap.y2) / 2) * scale, background: SPACING_LABEL }}
          data-testid="spacing-label"
        >
          {shown(toUnit(gap.length, unit), i18n.language)}
        </div>
      ))}
      {!typing && badge}
      {floating && floatBox && floating(floatBox, measured, { left: view.x, top: view.y, right: view.x + size.width * scale, bottom: view.y + size.height * scale }, grid ? RULER : 0)}
      {marks &&
        !moving &&
        !live &&
        page.elements
          .filter((element) => !element.hidden && marks.get(element.id))
          .map((element) => {
            const at = boundsOf(element)
            return (
              <button
                key={`mark-${element.id}`}
                type="button"
                className="absolute z-[5] inline-flex h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-0.5 rounded-full rounded-bl-[4px] border-2 border-white bg-[#84cc16] px-1 text-[11px] font-bold text-[#1a2600] shadow-[0_2px_6px_rgba(0,0,0,0.25)]"
                style={{ left: view.x + (at.x + at.width) * scale, top: view.y + at.y * scale }}
                title={t('comments.title')}
                aria-label={t('comments.title')}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => onMark?.(element.id)}
                data-testid="comment-mark"
              >
                {marks.get(element.id)}
              </button>
            )
          })}
      {pageGuides &&
        (['x', 'y'] as const).flatMap((axis) =>
          pageGuides[axis].map((at, index) => {
            const moving = pulling && pulling.axis === axis && pulling.index === index
            return (
              <GuideLine
                key={`${axis}${index}`}
                axis={axis}
                at={(axis === 'x' ? view.x : view.y) + at * scale}
                faint={!!moving}
                grab={!readOnly && !drawing && !!onGuides}
                title={t('present.guides.drag')}
                onPointerDown={pullStart(axis, index)}
                {...pullHandlers}
              />
            )
          }),
        )}
      {pulling && <GuideLine axis={pulling.axis} at={(pulling.axis === 'x' ? view.x : view.y) + pulling.at * scale} away={pulling.away} grab={false} />}
      {grid && <Rulers view={view} box={measured} unit={unit} onPull={onGuides && !readOnly ? (axis) => ({ onPointerDown: pullStart(axis, null), ...pullHandlers }) : undefined} />}
      {overlay?.(view)}
    </div>
  )
}

type PullHandlers = { onPointerDown: (event: PointerEvent<HTMLElement>) => void; onPointerMove: (event: PointerEvent<HTMLElement>) => void; onPointerUp: (event: PointerEvent<HTMLElement>) => void; onPointerCancel: () => void }

/** A guide across the whole surface: a thin line with a wider strip to take hold of. */
function GuideLine({
  axis,
  at,
  grab,
  faint = false,
  away = false,
  title,
  ...handlers
}: { axis: GuideAxis; at: number; grab: boolean; faint?: boolean; away?: boolean; title?: string } & Partial<PullHandlers>) {
  const vertical = axis === 'x'
  return (
    <div
      className={'absolute ' + (grab ? (vertical ? 'cursor-col-resize' : 'cursor-row-resize') : 'pointer-events-none')}
      style={vertical ? { left: at - 3, top: 0, bottom: 0, width: 7 } : { top: at - 3, left: 0, right: 0, height: 7 }}
      title={title}
      data-testid={`guide-${axis}`}
      {...(grab ? handlers : {})}
    >
      <div
        className="absolute"
        style={{
          ...(vertical ? { left: 3, top: 0, bottom: 0, width: 1 } : { top: 3, left: 0, right: 0, height: 1 }),
          background: away ? 'rgba(239, 68, 68, 0.8)' : GUIDE,
          opacity: faint ? 0.25 : 1,
        }}
      />
    </div>
  )
}

/** The rulers along the top and the left, counting in the unit of the format from the page's corner. Pressed
 * and pulled onto the page, they give a guide. */
function Rulers({ view, box, unit, onPull }: { view: View; box: { width: number; height: number }; unit: Unit; onPull?: (axis: GuideAxis) => PullHandlers }) {
  const { t } = useTranslation()
  const top = useRef<HTMLCanvasElement>(null)
  const left = useRef<HTMLCanvasElement>(null)
  const { i18n } = useTranslation()
  const pull = onPull ? 'cursor-row-resize' : 'pointer-events-none'
  const pullSide = onPull ? 'cursor-col-resize' : 'pointer-events-none'
  useEffect(() => {
    const ratio = window.devicePixelRatio || 1
    const perUnit = PX_PER[unit] * view.scale
    // The step between numbers: 1, 2 or 5 times a power of ten, at least 60 screen pixels apart.
    let step = 1
    for (let power = -2; power < 7; power++) {
      const found = [1, 2, 5].map((n) => n * 10 ** power).find((candidate) => candidate * perUnit >= 60)
      if (found) {
        step = found
        break
      }
    }
    const minor = step / 5
    const draw = (canvas: HTMLCanvasElement | null, horizontal: boolean) => {
      if (!canvas) return
      const length = horizontal ? box.width : box.height
      canvas.width = (horizontal ? box.width : 20) * ratio
      canvas.height = (horizontal ? 20 : box.height) * ratio
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.scale(ratio, ratio)
      const color = getComputedStyle(canvas).color
      ctx.clearRect(0, 0, horizontal ? length : 20, horizontal ? 20 : length)
      ctx.strokeStyle = color
      ctx.fillStyle = color
      ctx.lineWidth = 1
      ctx.font = '10px Inter, system-ui, sans-serif'
      const origin = horizontal ? view.x : view.y
      const first = Math.floor(-origin / perUnit / minor) * minor
      const last = (length - origin) / perUnit
      ctx.beginPath()
      for (let value = first; value <= last; value += minor) {
        const at = Math.round(origin + value * perUnit) + 0.5
        const major = Math.abs(value / step - Math.round(value / step)) < 1e-6
        const tick = major ? 9 : 4
        if (horizontal) {
          ctx.moveTo(at, 20)
          ctx.lineTo(at, 20 - tick)
          if (major) ctx.fillText(shown(Math.round(value * 100) / 100, i18n.language), at + 2, 9)
        } else {
          ctx.moveTo(20, at)
          ctx.lineTo(20 - tick, at)
          if (major) {
            ctx.save()
            ctx.translate(9, at - 2)
            ctx.rotate(-Math.PI / 2)
            ctx.fillText(shown(Math.round(value * 100) / 100, i18n.language), 0, 0)
            ctx.restore()
          }
        }
      }
      ctx.stroke()
    }
    draw(top.current, true)
    draw(left.current, false)
  }, [view, box, unit, i18n.language])
  return (
    <>
      <canvas ref={top} className={pull + ' absolute top-0 left-0 h-5 touch-none border-b border-ink-700 bg-ink-900/95 text-mist-500'} style={{ width: box.width }} title={onPull ? t('present.guides.pull') : undefined} data-testid="ruler" {...onPull?.('y')} />
      <canvas ref={left} className={pullSide + ' absolute top-0 left-0 w-5 touch-none border-r border-ink-700 bg-ink-900/95 text-mist-500'} style={{ height: box.height }} title={onPull ? t('present.guides.pull') : undefined} data-testid="ruler-left" {...onPull?.('x')} />
    </>
  )
}
