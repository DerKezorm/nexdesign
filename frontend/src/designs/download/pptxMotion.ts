/**
 * Motion in the PowerPoint download: each slide gets its page's "Übergang" with its time and, where the page has an
 * own "Seitendauer", the time after which it goes on by itself; elements get their way in (and out, where PowerPoint
 * has the same thing) as PowerPoint animations. The slides are written by pptxgenjs, which knows neither, so this adds
 * ``<p:transition>`` and ``<p:timing>`` to its slide XML afterwards.
 *
 * What PowerPoint has no match for becomes "Verblassen" (fade), never a broken file:
 * - transitions: fade, push (with its side), zoom, circle, wipe ("Linie"); "Gleiten" becomes Morph where PowerPoint
 *   knows it (2019 / 365) and fade elsewhere (``mc:AlternateContent``); the time goes in ``p14:dur``.
 * - ways in: fade; fly in (slide, and rise/float to the left or right); float in (rise and float up or down); zoom
 *   (zoom, pop, stamp); wipe; blur and the text styles fade. Texts by letter and by word go piece by piece
 *   (``p:iterate``); by line they go as a whole.
 * - ways out: fade, fly out, zoom, wipe, the same mapping going out. "bis … s" only on pages without clicks; a way out
 *   at the end of the page comes with the page's time when it has one and no clicks, else with one more click before
 *   the next slide, as when presenting in nexdesign.
 * - "Dauerbewegung" stays out.
 *
 * PowerPoint starts a slide's animations after its transition, nexdesign with it: the times here are taken from the end
 * of the transition.
 */
import type { Element } from '../model'
import { directionOf, isTextMotion, pageSeconds, transitionMs, type Direction, type Item, type Motion, type Show, type Timeline, type Transition } from '../present/animation'
import { glidePairs } from '../present/glide'
import { pptxPath } from '../present/motionPath'

const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006'
const P14 = 'http://schemas.microsoft.com/office/powerpoint/2010/main'
const P159 = 'http://schemas.microsoft.com/office/powerpoint/2015/09/main'

/** The kind of a shape on a slide: a text (``p:sp``), a picture (``p:pic``) or a table (``p:graphicFrame``). */
export type ShapeKind = 'sp' | 'pic' | 'frame'
export type Shape = { id: number; kind: ShapeKind }

const SIDE: Record<Direction, string> = { left: 'l', right: 'r', up: 'u', down: 'd' }
const OPPOSITE: Record<Direction, Direction> = { left: 'right', right: 'left', up: 'down', down: 'up' }

// ---- Names: how an element finds its shape again ----------------------------------------------------------------------

/** The name of each element's shape, by slide (``lists[k]``: what slide k shows). Elements that glide into the next
 * slide share a name beginning with "!!" with their partner there: that is how Morph pairs them. */
export function shapeNames(lists: Element[][], kinds: string[]): Map<string, string>[] {
  const names = lists.map((list) => new Map(list.map((element) => [element.id, `nd:${element.id}`])))
  let chain = 0
  for (let k = 1; k < lists.length; k++) {
    if (kinds[k] !== 'glide') continue
    for (const [after, before] of glidePairs(lists[k - 1], lists[k])) {
      const was = names[k - 1].get(before.id)
      if (!was) continue
      const name = was.startsWith('!!') ? was : `!!nd-${++chain}`
      names[k - 1].set(before.id, name)
      names[k].set(after, name)
    }
  }
  return names
}

/** The shapes of a slide by name, with their ids; a table whose id another shape has already gets a free one (pptxgenjs
 * numbers tables on their own). Gives the slide back with those ids changed. */
export function shapesOf(xml: string): { xml: string; shapes: Map<string, Shape> } {
  const shapes = new Map<string, Shape>()
  const used = new Set<number>()
  const found: { at: number; length: number; kind: ShapeKind; id: number; name: string; tag: string }[] = []
  const pattern = /<p:(nvSpPr|nvPicPr|nvGraphicFramePr)>\s*<p:cNvPr id="(\d+)" name="([^"]*)"/g
  for (let match = pattern.exec(xml); match; match = pattern.exec(xml)) {
    const kind: ShapeKind = match[1] === 'nvSpPr' ? 'sp' : match[1] === 'nvPicPr' ? 'pic' : 'frame'
    found.push({ at: match.index, length: match[0].length, kind, id: Number(match[2]), name: decode(match[3]), tag: match[0] })
  }
  for (const one of found) if (one.kind !== 'frame') used.add(one.id)
  used.add(1)
  let next = Math.max(1, ...used) + 1
  let out = xml
  // From the back, so earlier places stay where they are.
  for (const one of [...found].reverse()) {
    if (one.kind === 'frame' && used.has(one.id)) {
      const fresh = next++
      out = out.slice(0, one.at) + one.tag.replace(`id="${one.id}"`, `id="${fresh}"`) + out.slice(one.at + one.length)
      one.id = fresh
    }
    if (one.kind === 'frame') used.add(one.id)
  }
  for (const one of found) shapes.set(one.name, { id: one.id, kind: one.kind })
  return { xml: out, shapes }
}

function decode(text: string): string {
  return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
}

// ---- Transitions --------------------------------------------------------------------------------------------------------

/** ``<p:transition>`` of a slide, or '' when it has none and does not go on by itself. ``advance``: ms on the slide
 * before it goes on by itself (null: on click only). */
export function transitionXml(transition: Transition, advance: number | null): string {
  const kind = transition.kind
  const ms = transitionMs(transition)
  const adv = advance !== null ? ` advTm="${Math.max(0, Math.round(advance))}"` : ''
  // A cut looks like no transition; LibreOffice only takes the time along with an effect.
  if (kind === 'none') return advance !== null ? `<p:transition${adv}><p:cut/></p:transition>` : ''
  const spd = ms <= 400 ? 'fast' : ms <= 750 ? 'med' : 'slow'
  const effect =
    kind === 'push'
      ? `<p:push dir="${SIDE[directionOf('push', transition.direction)]}"/>`
      : kind === 'zoom'
        ? '<p:zoom dir="in"/>'
        : kind === 'circle'
          ? '<p:circle/>'
          : kind === 'line' || kind === 'colorWipe'
            ? `<p:wipe dir="${SIDE[directionOf(kind, transition.direction)]}"/>`
            : kind === 'flow'
              ? `<p:push dir="${SIDE[directionOf('flow', transition.direction)]}"/>`
              : kind === 'stack'
                ? `<p:cover dir="${SIDE[directionOf('stack', transition.direction)]}"/>`
                : '<p:fade/>'
  const fallback = `<p:transition spd="${spd}"${adv}>${effect}</p:transition>`
  if (kind === 'glide') {
    return (
      `<mc:AlternateContent xmlns:mc="${MC}"><mc:Choice xmlns:p14="${P14}" xmlns:p159="${P159}" Requires="p159">` +
      `<p:transition spd="${spd}" p14:dur="${ms}"${adv}><p159:morph option="byObject"/></p:transition></mc:Choice>` +
      `<mc:Fallback>${fallback}</mc:Fallback></mc:AlternateContent>`
    )
  }
  return (
    `<mc:AlternateContent xmlns:mc="${MC}"><mc:Choice xmlns:p14="${P14}" Requires="p14">` +
    `<p:transition spd="${spd}" p14:dur="${ms}"${adv}>${effect}</p:transition></mc:Choice>` +
    `<mc:Fallback>${fallback}</mc:Fallback></mc:AlternateContent>`
  )
}

// ---- Animations ---------------------------------------------------------------------------------------------------------

/** One PowerPoint effect: a way in or out of one shape, ``delay`` ms after its click (or the slide) began. */
export type Effect = {
  shape: Shape
  out: boolean
  /** PowerPoint's own number and variant of the effect (what its animation pane shows). */
  preset: number
  subtype: number
  /** What it does: fade, fly, float, zoom, wipe, only appear, or along a way ("Eigene Bewegungsbahn"). */
  how: 'fade' | 'fly' | 'float' | 'zoom' | 'wipe' | 'appear' | 'path'
  /** ``how: 'path'``: the way as PowerPoint writes it (``motionPath.ts › pptxPath``). */
  path?: string
  direction: Direction
  /** Zoom: the size it comes from or goes to (1: its own). */
  scale: number
  delay: number
  length: number
  /** Texts piece by piece: by letter or word, the time between two pieces in % of one piece's time. */
  iterate: { type: 'lt' | 'wd'; percent: number } | null
  /** 0: with the slide; 1, 2 …: the clicks. */
  click: number
}

const FLY_SUBTYPE: Record<Direction, number> = { up: 1, right: 2, down: 4, left: 8 }

/** How a motion of ours goes in PowerPoint; ``side`` is where it comes from (in) or goes to (out). */
function mapped(motion: Motion, direction: Direction, out: boolean, reverse: boolean): Pick<Effect, 'preset' | 'subtype' | 'how' | 'direction' | 'scale'> {
  // Coming in it moves along its direction, so it comes from the other side; going out it goes on that way (or back
  // where it came from with "am Ende umkehren").
  const along = out && reverse ? OPPOSITE[direction] : direction
  const side = out ? along : OPPOSITE[direction]
  const fade = { preset: 10, subtype: 0, how: 'fade' as const, direction: side, scale: 1 }
  const fly = { preset: 2, subtype: FLY_SUBTYPE[side], how: 'fly' as const, direction: side, scale: 1 }
  switch (motion) {
    case 'fade':
    case 'blur':
    case 'typewriter':
    case 'jump':
    case 'focus':
      return fade
    case 'slide':
    case 'quake':
    case 'collage':
    case 'skate':
    case 'shift':
      return fly
    case 'rise':
    case 'float':
    case 'ascend': {
      const vertical = side === 'up' || side === 'down'
      if (!vertical) return fly
      // PowerPoint's "Hineinschweben" (Float In): up 10, down 11.
      return { preset: 42, subtype: 0, how: 'float', direction: side, scale: 1 }
    }
    case 'zoom':
      return { preset: 53, subtype: 16, how: 'zoom', direction: side, scale: out && !reverse ? 1.4 : 0.6 }
    case 'pop':
      return { preset: 53, subtype: 16, how: 'zoom', direction: side, scale: 0.05 }
    case 'stamp':
      return { preset: 53, subtype: 16, how: 'zoom', direction: side, scale: 1.7 }
    case 'tumble':
    case 'burst':
      return { preset: 53, subtype: 16, how: 'zoom', direction: side, scale: 0.3 }
    case 'merge':
      return { preset: 53, subtype: 16, how: 'zoom', direction: side, scale: 1.5 }
    case 'wipe':
    case 'block':
    case 'bar': {
      // A wipe shows first the side it starts from; going on out the side it goes to stays last.
      const from = out ? (reverse ? direction : OPPOSITE[direction]) : OPPOSITE[direction]
      return { preset: 22, subtype: FLY_SUBTYPE[from], how: 'wipe', direction: from, scale: 1 }
    }
    default:
      return fade
  }
}

/** The effects of one slide. ``shapes``: element id → its shape; ``shift``: the slide's transition in ms (its
 * animations begin after it in PowerPoint). Clicks stay clicks; ways out at the end of a page without an own time or
 * with clicks come on one more click. */
export function slideEffects(line: Timeline, page: { duration?: unknown }, shapes: Map<string, Shape>, shift: number, size: { width: number; height: number } = { width: 1, height: 1 }): Effect[] {
  const effects: Effect[] = []
  const own = pageSeconds(page)
  const lastClick = line.steps + 1
  const at = (ms: number) => Math.max(0, Math.round(ms))
  for (const [id, item] of line.items) {
    const shape = shapes.get(id)
    if (!shape || item.parts) continue
    const start = (step: number, delay: number) => (step === 0 ? at(delay - shift) : at(delay))
    if (item.motion === 'path' && item.path) {
      // "Eigene Bewegungsbahn": a motion path (no turning with it: PowerPoint knows none); "Hinein zum Platz" appears
      // where the way begins first.
      const when = start(item.step, item.delay)
      if (item.path.use === 'enter') effects.push(appear(shape, item.step, when))
      effects.push({ shape, out: false, preset: 0, subtype: 0, how: 'path', direction: 'up', scale: 1, delay: when, length: Math.max(1, Math.round(item.inLength)), iterate: null, click: item.step, path: pptxPath(item.path, size) })
      if (item.until !== null && line.steps === 0) effects.push({ ...appear(shape, 0, at(item.until - shift)), out: true })
      continue
    }
    if (item.enters && item.motion !== 'none') effects.push(effectOf(item, shape, false, item.step, start(item.step, item.delay)))
    else if (!item.enters && (item.step > 0 || item.delay > 0)) effects.push(appear(shape, item.step, start(item.step, item.delay)))
    if (!item.exits || item.motion === 'none') {
      // "bis … s" without a way out: it vanishes at once.
      if (item.until !== null && line.steps === 0) effects.push({ ...appear(shape, 0, at(item.until - shift)), out: true })
      continue
    }
    if (item.until !== null) {
      // "bis … s" counts from the page's start: exact only while no click holds the page.
      if (line.steps === 0) effects.push(effectOf(item, shape, true, 0, at(item.until - item.outEarly - item.outLength - shift)))
    } else if (own !== null && line.steps === 0) {
      effects.push(effectOf(item, shape, true, 0, at(line.duration - item.outEarly - item.outLength - shift)))
    } else {
      // One more click before the next slide, as when presenting: the members of a group going part by part keep
      // their order.
      const longest = Math.max(...[...line.items.values()].filter((one) => one.exits && one.until === null).map((one) => one.outLength + one.outEarly))
      effects.push(effectOf(item, shape, true, lastClick, at(longest - item.outEarly - item.outLength)))
    }
  }
  return effects
}

function appear(shape: Shape, click: number, delay: number): Effect {
  return { shape, out: false, preset: 1, subtype: 0, how: 'appear', direction: 'up', scale: 1, delay, length: 1, iterate: null, click }
}

function effectOf(item: Item, shape: Shape, out: boolean, click: number, delay: number): Effect {
  const pieces = isTextMotion(item.motion) && item.pieces > 1 && item.unit !== 'line' && shape.kind === 'sp'
  // "Aufstieg" always rises; the other text styles have no way.
  const way = mapped(item.motion, item.motion === 'ascend' ? 'up' : directionOf(item.motion, item.direction), out, item.reverse)
  const length = out ? item.outLength : item.inLength
  if (!pieces) return { shape, out, ...way, delay, length: Math.max(1, Math.round(length)), iterate: null, click }
  // Piece by piece: each piece takes ``pieceLength`` (typewriter: as long as the time between two), the next begins
  // ``stagger`` later.
  const piece = item.pieceLength > 0 ? item.pieceLength : Math.max(20, item.stagger)
  const percent = Math.max(0, Math.round((item.stagger / piece) * 100000))
  return { shape, out, ...way, delay, length: Math.max(1, Math.round(piece)), iterate: { type: item.unit === 'letter' ? 'lt' : 'wd', percent }, click }
}

/** ``<p:timing>`` for the effects of a slide, or '' without any. */
export function timingXml(effects: Effect[]): string {
  if (!effects.length) return ''
  let next = 3
  const id = () => next++
  const clicks = [...new Set(effects.map((effect) => effect.click))].sort((a, b) => a - b)
  const groups = clicks.map((click) => {
    const list = effects.filter((effect) => effect.click === click).sort((a, b) => a.delay - b.delay)
    const outer = id()
    const inner = id()
    const start = click === 0 ? '<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>' : '<p:cond delay="indefinite"/>'
    const body = list.map((effect, index) => effectXml(effect, click > 0 && index === 0 ? 'clickEffect' : 'withEffect', id)).join('')
    return (
      `<p:par><p:cTn id="${outer}" fill="hold"><p:stCondLst>${start}</p:stCondLst><p:childTnLst>` +
      `<p:par><p:cTn id="${inner}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${body}</p:childTnLst></p:cTn></p:par>` +
      `</p:childTnLst></p:cTn></p:par>`
    )
  })
  const builds = new Map<string, string>()
  for (const effect of effects) {
    const group = effect.out ? 1 : 0
    const key = `${effect.shape.id}:${group}`
    if (effect.shape.kind === 'sp') builds.set(key, `<p:bldP spid="${effect.shape.id}" grpId="${group}" animBg="1"/>`)
    else if (effect.shape.kind === 'frame') builds.set(key, `<p:bldGraphic spid="${effect.shape.id}" grpId="${group}"><p:bldAsOne/></p:bldGraphic>`)
  }
  return (
    '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>' +
    '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>' +
    groups.join('') +
    '</p:childTnLst></p:cTn>' +
    '<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>' +
    '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>' +
    '</p:childTnLst></p:cTn></p:par></p:tnLst>' +
    (builds.size ? `<p:bldLst>${[...builds.values()].join('')}</p:bldLst>` : '') +
    '</p:timing>'
  )
}

function target(spid: number): string {
  return `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl>`
}

function visibility(spid: number, value: 'visible' | 'hidden', delay: number, id: () => number): string {
  return (
    `<p:set><p:cBhvr><p:cTn id="${id()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst></p:cTn>${target(spid)}` +
    `<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="${value}"/></p:to></p:set>`
  )
}

function filter(spid: number, out: boolean, name: string, length: number, id: () => number): string {
  return `<p:animEffect transition="${out ? 'out' : 'in'}" filter="${name}"><p:cBhvr><p:cTn id="${id()}" dur="${length}"/>${target(spid)}</p:cBhvr></p:animEffect>`
}

function move(spid: number, attribute: string, from: string, to: string, length: number, id: () => number): string {
  return (
    `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="${id()}" dur="${length}" fill="hold"/>${target(spid)}` +
    `<p:attrNameLst><p:attrName>${attribute}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst>` +
    `<p:tav tm="0"><p:val><p:strVal val="${from}"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="${to}"/></p:val></p:tav>` +
    '</p:tavLst></p:anim>'
  )
}

/** Where a shape is off the slide on a side (fly), or a little beside its place (float). */
function away(direction: Direction, far: boolean): { x: string; y: string } {
  if (far) {
    if (direction === 'left') return { x: '0-#ppt_w/2', y: '#ppt_y' }
    if (direction === 'right') return { x: '1+#ppt_w/2', y: '#ppt_y' }
    if (direction === 'up') return { x: '#ppt_x', y: '0-#ppt_h/2' }
    return { x: '#ppt_x', y: '1+#ppt_h/2' }
  }
  if (direction === 'up') return { x: '#ppt_x', y: '#ppt_y-0.1' }
  return { x: '#ppt_x', y: '#ppt_y+0.1' }
}

const WIPE: Record<Direction, string> = { left: 'wipe(left)', right: 'wipe(right)', up: 'wipe(up)', down: 'wipe(down)' }

function effectXml(effect: Effect, node: 'clickEffect' | 'withEffect', id: () => number): string {
  const spid = effect.shape.id
  const length = effect.length
  const parts: string[] = []
  const here = { x: '#ppt_x', y: '#ppt_y' }
  if (!effect.out && effect.how !== 'path') parts.push(visibility(spid, 'visible', 0, id))
  if (effect.how === 'path')
    parts.push(
      `<p:animMotion origin="layout" path="${effect.path ?? 'M 0 0 E'}" pathEditMode="relative" ptsTypes=""><p:cBhvr><p:cTn id="${id()}" dur="${length}" fill="hold"/>${target(spid)}` +
        '<p:attrNameLst><p:attrName>ppt_x</p:attrName><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr></p:animMotion>',
    )
  else if (effect.how === 'fade') parts.push(filter(spid, effect.out, 'fade', length, id))
  else if (effect.how === 'wipe') parts.push(filter(spid, effect.out, WIPE[effect.direction], length, id))
  else if (effect.how === 'fly' || effect.how === 'float') {
    const off = away(effect.direction, effect.how === 'fly')
    const [from, to] = effect.out ? [here, off] : [off, here]
    if (effect.how === 'float') parts.push(filter(spid, effect.out, 'fade', length, id))
    parts.push(move(spid, 'ppt_x', from.x, to.x, length, id), move(spid, 'ppt_y', from.y, to.y, length, id))
  } else if (effect.how === 'zoom') {
    const small = { w: `#ppt_w*${effect.scale}`, h: `#ppt_h*${effect.scale}` }
    const full = { w: '#ppt_w', h: '#ppt_h' }
    const [from, to] = effect.out ? [full, small] : [small, full]
    parts.push(move(spid, 'ppt_w', from.w, to.w, length, id), move(spid, 'ppt_h', from.h, to.h, length, id), filter(spid, effect.out, 'fade', length, id))
  }
  if (effect.out) parts.push(visibility(spid, 'hidden', Math.max(0, length - 1), id))
  const iterate = effect.iterate ? `<p:iterate type="${effect.iterate.type}"><p:tmPct val="${effect.iterate.percent}"/></p:iterate>` : ''
  const subtype = effect.how === 'float' ? (effect.direction === 'down' ? 11 : 10) : effect.subtype
  const preset = effect.how === 'float' ? 42 : effect.preset
  return (
    `<p:par><p:cTn id="${id()}" presetID="${preset}" presetClass="${effect.how === 'path' ? 'path' : effect.out ? 'exit' : 'entr'}" presetSubtype="${subtype}" fill="hold" ` +
    `grpId="${effect.out ? 1 : 0}" nodeType="${node}"><p:stCondLst><p:cond delay="${effect.delay}"/></p:stCondLst>${iterate}` +
    `<p:childTnLst>${parts.join('')}</p:childTnLst></p:cTn></p:par>`
  )
}

// ---- The whole file -----------------------------------------------------------------------------------------------------

/** Adds transition and timing to the XML of one slide (after ``p:clrMapOvr``, where PowerPoint expects them). */
export function withMotion(xml: string, transition: string, timing: string): string {
  if (!transition && !timing) return xml
  const end = xml.lastIndexOf('</p:clrMapOvr>')
  const at = end >= 0 ? end + '</p:clrMapOvr>'.length : xml.lastIndexOf('</p:sld>')
  return xml.slice(0, at) + transition + timing + xml.slice(at)
}

/** The slide files of a PowerPoint made by pptxgenjs with the motion of ``show`` (its pages in the file's order) added.
 * ``names[k]``: the shape name of each element on slide k (``shapeNames``). */
export function addMotion(files: Record<string, Uint8Array>, show: Show, pages: { duration?: unknown }[], names: Map<string, string>[], size: { width: number; height: number } = { width: 1, height: 1 }): Record<string, Uint8Array> {
  const out = { ...files }
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  show.lines.forEach((line, k) => {
    const path = `ppt/slides/slide${k + 1}.xml`
    const raw = files[path]
    if (!raw) return
    const { xml, shapes: byName } = shapesOf(decoder.decode(raw))
    const shapes = new Map<string, Shape>()
    for (const [id, name] of names[k] ?? []) {
      const shape = byName.get(name)
      if (shape) shapes.set(id, shape)
    }
    // The first slide comes without its transition, as when presenting; a page with its own time goes on by itself.
    const transition = k === 0 ? { ...show.transitions[k], kind: 'none' as const } : show.transitions[k]
    const shift = transition.kind === 'none' ? 0 : transitionMs(transition)
    const own = pageSeconds(pages[k] ?? {})
    const advance = own !== null ? Math.max(0, line.duration - shift) : null
    const motion = withMotion(xml, transitionXml(transition, advance), timingXml(slideEffects(line, pages[k] ?? {}, shapes, shift, size)))
    out[path] = encoder.encode(motion)
  })
  return out
}
