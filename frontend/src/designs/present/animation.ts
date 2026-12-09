/**
 * Motion of a design ("Bewegung"), without the screen: what a page and its elements store, and how a page looks at a
 * time t. The editor's preview, "Abspielen", presenting, the MP4 and the GIF all draw through ``lookAt``, so a video
 * shows exactly what the preview showed.
 *
 * A page has a "Seitenanimation" (``page.animation``: how its elements come and go), a "Übergang" (``page.transition``:
 * how it follows the page before it) and a "Seitendauer" (``page.duration`` in seconds; without one the page lasts as
 * long as its animations plus 2 s, at least 3 s). An element may have its own animation (``element.animation``) that
 * overrides the page's, a "Dauerbewegung" (``loop``) that runs while it is there, a time "ab … s / bis … s" (``from``,
 * ``until``) and "Erst bei Klick": it waits for the next click (presenting) or comes after a short pause (playing,
 * videos). Click steps go in the order of their number ("Reihenfolge"; the same number comes together) and else in the
 * order of the layers. A group moves as one, or with "Teile nacheinander" (``parts``) part by part: each of its members
 * takes the group's animation a little after the one below it, and goes out the other way round.
 *
 * Stored values of older designs (``{kind, speed}``, ``{kind, speed, click, order}``) are read as they are: every new
 * field has a default, nothing is rewritten. Where the system asks for less motion (``prefers-reduced-motion``),
 * everything only fades in and out quickly in the app; downloads always move.
 */
import type { Element, Page } from '../model'
import { pieceCount, type Unit } from './pieces'
import { glidingPages } from './glide'
import { pathLook, pathOf, type MotionPath } from './motionPath'

export const BASIC_MOTIONS = ['fade', 'rise', 'slide', 'zoom', 'pop', 'wipe', 'float', 'blur', 'stamp', 'quake', 'tumble', 'neon', 'collage', 'bar'] as const
/** Text motions go letter by letter, word by word or line by line. */
export const TEXT_MOTIONS = ['typewriter', 'ascend', 'jump', 'focus', 'block', 'shift', 'merge', 'burst', 'roll', 'skate', 'scatter'] as const
export const PAGE_MOTIONS = ['none', ...BASIC_MOTIONS, 'sequence'] as const
/** ``path``: "Eigene Bewegungsbahn" (``motionPath.ts``), along a way drawn by hand. */
export const ELEMENT_MOTIONS = ['page', 'none', ...BASIC_MOTIONS, ...TEXT_MOTIONS, 'path'] as const
export const TRANSITIONS = ['none', 'fade', 'push', 'zoom', 'circle', 'line', 'glide', 'colorWipe', 'flow', 'stack', 'overlay'] as const
export const SPEEDS = ['slow', 'normal', 'fast', 'custom'] as const
export const DIRECTIONS = ['left', 'right', 'up', 'down'] as const
export const MODES = ['in', 'out', 'both'] as const
export const UNITS = ['letter', 'word', 'line'] as const
export const LOOPS = ['none', 'pulse', 'wiggle', 'spin', 'blink', 'zoomIn', 'pan'] as const
export const STRENGTHS = ['weak', 'medium', 'strong'] as const

export type BasicMotion = (typeof BASIC_MOTIONS)[number]
export type TextMotion = (typeof TEXT_MOTIONS)[number]
export type PageMotion = (typeof PAGE_MOTIONS)[number]
export type ElementMotion = (typeof ELEMENT_MOTIONS)[number]
export type TransitionKind = (typeof TRANSITIONS)[number]
export type Speed = (typeof SPEEDS)[number]
export type Direction = (typeof DIRECTIONS)[number]
export type Mode = (typeof MODES)[number]
export type LoopKind = (typeof LOOPS)[number]
export type Strength = (typeof STRENGTHS)[number]
export type { Unit }
/** What an element does once it is planned. */
export type Motion = 'none' | BasicMotion | TextMotion | 'path'

/** How something moves: style, tempo (``seconds`` for "Eigene"), direction (null: the style's own), in, out or both,
 * "am Ende umkehren", and for texts the piece. */
type Moving = { speed: Speed; seconds: number; direction: Direction | null; mode: Mode; reverse: boolean; unit: Unit }
export type PageAnimation = Moving & { kind: PageMotion }
export type ElementAnimation = Moving & {
  kind: ElementMotion
  click: boolean
  order: number | null
  loop: LoopKind
  strength: Strength
  loopDirection: Direction | null
  /** Seconds after the page (or its click) began; null: with the page. */
  from: number | null
  /** Seconds after the page began when it is gone; null: until the page ends. */
  until: number | null
  /** Groups: "Teile nacheinander", each member on its own, one after the other. */
  parts: boolean
  /** "Eigene Bewegungsbahn" (``kind: 'path'``): the way; its time is ``seconds``. */
  path: MotionPath | null
}
export type Transition = { kind: TransitionKind; speed: Speed; seconds: number; direction: Direction | null }

export const SPEED_MS: Record<Exclude<Speed, 'custom'>, number> = { slow: 900, normal: 600, fast: 350 }
const LETTER_MS: Record<Exclude<Speed, 'custom'>, number> = { slow: 70, normal: 45, fast: 25 }
const SPEED_FACTOR: Record<Exclude<Speed, 'custom'>, number> = { slow: 1.5, normal: 1, fast: 0.6 }
/** Between two pieces of a text (ms, at "Normal"). */
const STAGGER_MS: Record<Unit, number> = { letter: 30, word: 110, line: 280 }
const TYPE_MS: Record<Unit, number> = { letter: 1, word: 3, line: 8 }
export const REDUCED_MS = 200
/** Playing and videos wait this long between two click steps. */
export const CLICK_PAUSE = 650
/** A page without its own duration lasts as long as its animations plus this, at least ``MIN_PAGE_MS``. */
export const HOLD_MS = 2000
export const MIN_PAGE_MS = 3000
export const MAX_PAGE_S = 600
export const MIN_PAGE_S = 0.5
export const MAX_CUSTOM_S = 20
const TEXT_MAX_MS = 8000
/** The members of a group going part by part all begin within this time. */
const PARTS_MAX_MS = 4000

const DEFAULT_DIRECTION: Partial<Record<Motion | TransitionKind | 'pan', Direction>> = {
  rise: 'up',
  slide: 'right',
  wipe: 'right',
  float: 'up',
  push: 'left',
  line: 'right',
  pan: 'right',
  quake: 'down',
  tumble: 'right',
  collage: 'up',
  bar: 'right',
  colorWipe: 'right',
  flow: 'left',
  stack: 'left',
  overlay: 'up',
}

/** Styles and transitions that go a way: they offer "Richtung". */
export function hasDirection(kind: string): boolean {
  return kind in DEFAULT_DIRECTION
}
export function directionOf(kind: string, chosen: Direction | null): Direction {
  return chosen ?? DEFAULT_DIRECTION[kind as Motion] ?? 'right'
}
export function isTextMotion(kind: string): kind is TextMotion {
  return (TEXT_MOTIONS as readonly string[]).includes(kind)
}

const pick = <T extends string>(list: readonly T[], value: unknown, fallback: T): T => (list.includes(value as T) ? (value as T) : fallback)
const seconds = (value: unknown, low: number, high: number): number | null => (typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : null)

function movingOf(raw: Record<string, unknown>): Moving {
  return {
    speed: pick(SPEEDS, raw.speed, 'normal'),
    seconds: seconds(raw.seconds, 0.1, MAX_CUSTOM_S) ?? 1,
    direction: (DIRECTIONS as readonly unknown[]).includes(raw.direction) ? (raw.direction as Direction) : null,
    mode: pick(MODES, raw.mode, 'in'),
    reverse: raw.reverse === true,
    unit: pick(UNITS, raw.unit, 'letter'),
  }
}

export function pageAnimationOf(page: Pick<Page, 'animation'>): PageAnimation {
  const raw = (page.animation ?? {}) as Record<string, unknown>
  return { kind: pick(PAGE_MOTIONS, raw.kind, 'none'), ...movingOf(raw) }
}

export function transitionOf(page: Pick<Page, 'transition'>): Transition {
  const raw = (page.transition ?? {}) as Record<string, unknown>
  const moving = movingOf(raw)
  return { kind: pick(TRANSITIONS, raw.kind, 'none'), speed: moving.speed, seconds: moving.seconds, direction: moving.direction }
}

/** Only what differs from the defaults is stored. */
export function storedAnimation(animation: ElementAnimation): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(animation)) if (value !== (NO_ANIMATION as Record<string, unknown>)[key]) out[key] = value
  out.kind = animation.kind
  return out
}

/** The element's own animation, or null when it has none (it follows the page and does not loop). */
export function elementAnimationOf(element: Element): ElementAnimation | null {
  const raw = element.animation as Record<string, unknown> | undefined
  if (!raw || typeof raw !== 'object') return null
  const order = typeof raw.order === 'number' && Number.isFinite(raw.order) && raw.order >= 1 ? Math.min(999, Math.round(raw.order)) : null
  const loopRaw = raw.loopDirection
  const path = pathOf(raw.path)
  const kind = pick(ELEMENT_MOTIONS, raw.kind, 'page')
  return {
    // A way that is no way (broken, too short) follows the page.
    kind: kind === 'path' && !path ? 'page' : kind,
    ...movingOf(raw),
    click: raw.click === true,
    order,
    loop: pick(LOOPS, raw.loop, 'none'),
    strength: pick(STRENGTHS, raw.strength, 'medium'),
    loopDirection: (DIRECTIONS as readonly unknown[]).includes(loopRaw) ? (loopRaw as Direction) : null,
    from: seconds(raw.from, 0, MAX_PAGE_S),
    until: seconds(raw.until, 0, MAX_PAGE_S),
    parts: raw.parts === true,
    path,
  }
}

export const NO_ANIMATION: ElementAnimation = {
  kind: 'page',
  speed: 'normal',
  seconds: 1,
  direction: null,
  mode: 'in',
  reverse: false,
  unit: 'letter',
  click: false,
  order: null,
  loop: 'none',
  strength: 'medium',
  loopDirection: null,
  from: null,
  until: null,
  parts: false,
  path: null,
}

/** The page's own duration in seconds, or null when it follows its animations. */
export function pageSeconds(page: { duration?: unknown }): number | null {
  return seconds(page.duration, MIN_PAGE_S, MAX_PAGE_S)
}

// ---- The plan of a page ---------------------------------------------------------------------------------------------

export type Item = {
  id: string
  motion: Motion
  direction: Direction
  /** The click step it comes with (0: with the page). */
  step: number
  /** Whether it comes in (``inLength`` ms after ``delay`` ms of its step) and goes out (``outLength`` ms). */
  enters: boolean
  exits: boolean
  delay: number
  inLength: number
  outLength: number
  reverse: boolean
  unit: Unit
  /** Text pieces: how many, the time between two and the time one takes. */
  pieces: number
  stagger: number
  pieceLength: number
  loop: LoopKind
  strength: Strength
  loopDirection: Direction
  /** Page ms when it is gone, or null. */
  until: number | null
  /** Whether "langsam zoomen" and "langsam schwenken" move the picture inside the element (photos, filled frames). */
  picture: boolean
  /** A member of a group going part by part is gone this many ms before the group (it leaves earlier). */
  outEarly: number
  /** A group going part by part: the ids of its members, each with an item of its own; the group itself only shows. */
  parts: string[] | null
  /** "Eigene Bewegungsbahn": the way it goes during ``inLength`` (in: to its place; during the page: away from it). */
  path: MotionPath | null
}

/** ``steps`` is the number of clicks a page waits for; ``lengths[k]`` how long step k plays (step 0 comes with the
 * page); ``duration`` the page's time in ms (its own or ``auto``); ``exits`` the longest way out. */
export type Timeline = {
  items: Map<string, Item>
  steps: number
  lengths: number[]
  auto: number
  duration: number
  exits: number
  /** When each click step begins when playing (page ms). */
  starts: number[]
  /** Something loops: the page never stands still. */
  moving: boolean
  /** After this (page ms) nothing changes any more unless it loops. */
  settle: number
}

/** Between two members of a group going part by part (ms): 40 % of the motion's time, all of them within 4 s. */
export function partGap(speed: Speed, custom: number, count: number): number {
  if (count < 2) return 0
  const base = speed === 'custom' ? custom * 1000 : SPEED_MS[speed]
  return Math.min(Math.round(base * 0.4), PARTS_MAX_MS / (count - 1))
}

/** Styles that take longer than the others at the same tempo (they do more on their way). */
const SLOWER: Partial<Record<Motion, number>> = { float: 1.4, quake: 1.5, tumble: 1.3, neon: 1.8, collage: 1.2, bar: 1.4 }

function speedMs(kind: Motion, speed: Speed, custom: number): number {
  // A way of one's own always takes its own time.
  if (speed === 'custom' || kind === 'path') return Math.round(custom * 1000)
  return Math.round(SPEED_MS[speed] * (SLOWER[kind] ?? 1))
}

function textTiming(kind: TextMotion, unit: Unit, count: number, speed: Speed, custom: number): { length: number; stagger: number; piece: number } {
  const n = Math.max(1, count)
  if (speed === 'custom') {
    const length = Math.round(custom * 1000)
    if (kind === 'typewriter') return { length, stagger: length / n, piece: 0 }
    const piece = Math.min(600, length * 0.5)
    return { length, stagger: n > 1 ? (length - piece) / (n - 1) : 0, piece }
  }
  if (kind === 'typewriter') {
    const stagger = LETTER_MS[speed] * TYPE_MS[unit]
    const length = Math.min(TEXT_MAX_MS, Math.max(300, n * stagger))
    return { length, stagger: length / n, piece: 0 }
  }
  const piece = SPEED_MS[speed] * 0.8
  let stagger = STAGGER_MS[unit] * SPEED_FACTOR[speed]
  if ((n - 1) * stagger + piece > TEXT_MAX_MS) stagger = (TEXT_MAX_MS - piece) / (n - 1)
  return { length: Math.round((n - 1) * stagger + piece), stagger, piece }
}

function isPicture(element: Element): boolean {
  return element.type === 'image' || (element.type === 'frame' && typeof element.image === 'string' && !!element.image)
}

/** How each element of a page comes, moves and goes. ``reduced``: only short fades, no loops, no pieces. */
export function timeline(page: Pick<Page, 'animation' | 'elements'> & { duration?: unknown }, reduced = false): Timeline {
  const own = pageAnimationOf(page)
  const shown = page.elements.filter((element) => !element.hidden)
  const made = shown.map((element, layer) => {
    const mine = elementAnimationOf(element)
    const follows = !mine || mine.kind === 'page'
    const source: Moving = follows ? own : mine
    let motion: Motion = follows ? (own.kind === 'sequence' ? 'rise' : own.kind) : (mine.kind as Motion)
    // The members of a group going part by part take the motion as it was chosen: a text among them goes piece by piece.
    const asked = motion
    if (isTextMotion(motion) && element.type !== 'text') motion = 'fade'
    let unit = source.unit
    let pieces = 0
    let stagger = 0
    let pieceLength = 0
    let length = motion === 'none' ? 0 : speedMs(motion, source.speed, source.seconds)
    if (isTextMotion(motion)) {
      pieces = pieceCount(element, unit)
      const timing = textTiming(motion, unit, pieces, source.speed, source.seconds)
      length = timing.length
      stagger = timing.stagger
      pieceLength = timing.piece
    }
    let enters = motion !== 'none' && source.mode !== 'out'
    let exits = motion !== 'none' && source.mode !== 'in'
    let loop = mine?.loop ?? 'none'
    const path = motion === 'path' && mine?.path ? mine.path : null
    if (path) {
      // A way comes in to the place or moves during the page; it has no way out.
      enters = path.use === 'enter'
      exits = false
    }
    if (reduced) {
      // Less motion: a way in only fades in, a way during the page stays where it is.
      if (path && path.use === 'move') motion = 'none'
      else if (motion !== 'none') motion = 'fade'
      length = REDUCED_MS
      pieces = 0
      loop = 'none'
      unit = 'letter'
    }
    if (motion === 'none') {
      enters = false
      exits = false
    }
    const way = motion === 'path' ? path : null
    const from = mine?.from ?? null
    const until = mine?.until ?? null
    return {
      element,
      layer,
      motion,
      direction: directionOf(motion, source.direction),
      length,
      enters,
      exits,
      reverse: source.reverse,
      unit,
      pieces,
      stagger,
      pieceLength,
      loop,
      strength: mine?.strength ?? 'medium',
      loopDirection: directionOf('pan', mine?.loopDirection ?? null),
      from,
      until,
      click: !!mine?.click,
      order: mine?.order ?? null,
      asked,
      speed: source.speed,
      seconds: source.seconds,
      parts: !reduced && !!mine?.parts && motion !== 'none' && motion !== 'path' && element.type === 'group' ? (element.children ?? []).filter((child) => !child.hidden) : [],
      way,
    }
  })
  /** The members of a group going part by part: each the group's motion, ``partGap`` after the one below it, and going
   * out the other way round (the top one first), so that the last is gone when the group is. */
  const partItems = (item: (typeof made)[number], step: number, delay: number) => {
    const count = item.parts.length
    const gap = partGap(item.speed, item.seconds, count)
    const list = item.parts.map((child, index) => {
      let motion: Motion = item.asked
      if (isTextMotion(motion) && child.type !== 'text') motion = 'fade'
      let length = speedMs(motion, item.speed, item.seconds)
      let pieces = 0
      let stagger = 0
      let pieceLength = 0
      if (isTextMotion(motion)) {
        pieces = pieceCount(child, item.unit)
        const timing = textTiming(motion, item.unit, pieces, item.speed, item.seconds)
        length = timing.length
        stagger = timing.stagger
        pieceLength = timing.piece
      }
      return { child, index, motion, length, pieces, stagger, pieceLength }
    })
    const inLength = Math.max(...list.map((one) => one.index * gap + one.length))
    const outLength = Math.max(...list.map((one) => (count - 1 - one.index) * gap + one.length))
    const members = list.map(
      (one): Item => ({
        id: one.child.id,
        motion: one.motion,
        direction: directionOf(one.motion, item.direction),
        step,
        enters: item.enters,
        exits: item.exits,
        // Only going out ("Hinaus"): all are there from the start.
        delay: delay + (item.enters ? one.index * gap : 0),
        inLength: item.enters ? one.length : 0,
        outLength: item.exits ? one.length : 0,
        reverse: item.reverse,
        unit: item.unit,
        pieces: one.pieces,
        stagger: one.stagger,
        pieceLength: one.pieceLength,
        loop: 'none',
        strength: item.strength,
        loopDirection: item.loopDirection,
        until: item.until !== null ? item.until * 1000 : null,
        picture: false,
        outEarly: item.exits ? outLength - ((count - 1 - one.index) * gap + one.length) : 0,
        parts: null,
        path: null,
      }),
    )
    return { list: members, inLength, outLength }
  }
  // Click steps: by their number (the same number comes together), else one after another in the order of the layers.
  const keyOf = (item: (typeof made)[number]) => (item.order !== null ? item.order : 1000 + item.layer)
  const keys = [...new Set(made.filter((item) => item.click).map(keyOf))].sort((a, b) => a - b)
  const items = new Map<string, Item>()
  const lengths = Array.from({ length: keys.length + 1 }, () => 0)
  const sequenceStagger = own.kind === 'sequence' && !reduced ? speedMs('rise', own.speed, own.seconds) * 0.45 : 0
  const moving = Array.from({ length: keys.length + 1 }, () => 0)
  const parts: Item[] = []
  let exitsLongest = 0
  for (const item of made) {
    const step = item.click ? keys.indexOf(keyOf(item)) + 1 : 0
    let delay = item.from !== null ? item.from * 1000 : 0
    if (item.from === null && item.enters) delay = moving[step]++ * sequenceStagger
    const members = item.parts.length > 1 ? partItems(item, step, delay) : null
    const entry: Item = {
      id: item.element.id,
      motion: item.motion,
      direction: item.direction,
      step,
      enters: item.enters,
      exits: item.exits,
      delay,
      // A way during the page moves for its time without coming in.
      inLength: item.enters || item.way ? item.length : 0,
      outLength: item.exits ? item.length : 0,
      reverse: item.reverse,
      unit: item.unit,
      pieces: item.pieces,
      stagger: item.stagger,
      pieceLength: item.pieceLength,
      loop: item.loop,
      strength: item.strength,
      loopDirection: item.loopDirection,
      until: item.until !== null ? item.until * 1000 : null,
      picture: isPicture(item.element),
      outEarly: 0,
      parts: null,
      path: item.way,
    }
    if (members) {
      // The group only shows while its members come and go; its times are those of all of them.
      entry.parts = members.list.map((member) => member.id)
      entry.inLength = item.enters ? members.inLength : 0
      entry.outLength = item.exits ? members.outLength : 0
      for (const member of members.list) parts.push(member)
    }
    items.set(entry.id, entry)
    lengths[step] = Math.max(lengths[step], delay + entry.inLength)
    if (entry.exits && entry.until === null) exitsLongest = Math.max(exitsLongest, entry.outLength)
  }
  for (const member of parts) items.set(member.id, member)
  const starts = [0]
  for (let step = 1; step <= keys.length; step++) starts.push(starts[step - 1] + lengths[step - 1] + CLICK_PAUSE)
  const played = starts[keys.length] + lengths[keys.length]
  const auto = Math.max(MIN_PAGE_MS, Math.ceil((played + HOLD_MS + exitsLongest) / 100) * 100)
  const set = pageSeconds(page)
  const duration = set !== null ? Math.round(set * 1000) : auto
  const list = [...items.values()]
  const settle = Math.max(duration, ...list.map((item) => (item.until ?? 0) + item.delay), ...list.map((item) => item.delay + item.inLength)) + 500
  return { items, steps: keys.length, lengths, auto, duration, exits: exitsLongest, starts, moving: list.some((item) => item.loop !== 'none') || (!reduced && hasSticker(shown)), settle }
}

// ---- A look at a time -----------------------------------------------------------------------------------------------

/** When the steps of a page began (page ms; Infinity: not yet), when it leaves (its elements are gone out at
 * ``end``) and the time "langsam zoomen" and "langsam schwenken" spread over. */
export type Clock = { starts: number[]; end: number; span: number }

/** Playing and videos: every step after the one before, the page ends at its duration. */
export function autoClock(line: Timeline): Clock {
  return { starts: line.starts, end: line.duration, span: line.duration }
}

/** "Ab … s": wiped from ``from``; ``part`` of the element shown, from its start side or (going on out) its end. */
export type Wipe = { direction: Direction; part: number; fromEnd: boolean }
/** The pieces of a text: ``part(i)`` from 0 (not there) to 1 (there). */
export type Pieces = { unit: Unit; motion: TextMotion; leaving: boolean; part: (index: number) => number }
/** The picture inside a photo zoomed and moved (-1 to 1 of its room). */
export type CropLook = { zoom: number; x: number; y: number }
/** ``dx``, ``dy`` and ``blur`` are design pixels, ``rotate`` degrees. */
export type Look = {
  alpha: number
  dx: number
  dy: number
  scale: number
  rotate: number
  blur: number
  wipe: Wipe | null
  pieces: Pieces | null
  crop: CropLook | null
  /** A group going part by part: each member is drawn in a look of its own (by its id). */
  parts?: boolean
  /** "Balken": a bar in the element's colour covering ``from`` to ``to`` of it along ``direction``; ``hide`` while the
   * element is not there yet under it. */
  bar?: { direction: Direction; from: number; to: number; hide: boolean }
  /** "Leuchten": a soft glow around it (design px), as a neon tube while it flickers on. */
  glow?: number
}
export const SHOWN: Look = { alpha: 1, dx: 0, dy: 0, scale: 1, rotate: 0, blur: 0, wipe: null, pieces: null, crop: null }
export const GONE: Look = { ...SHOWN, alpha: 0 }

export const ease = (p: number) => 1 - (1 - p) ** 3
const clamp = (p: number) => Math.min(1, Math.max(0, p))
/** Comes in a little too far and settles. */
export function backOut(p: number): number {
  const c = 1.70158
  const x = p - 1
  return 1 + (c + 1) * x ** 3 + c * x ** 2
}

function unitOf(direction: Direction): [number, number] {
  return direction === 'left' ? [-1, 0] : direction === 'right' ? [1, 0] : direction === 'up' ? [0, -1] : [0, 1]
}

type Size = { width: number; height: number }

/** "Leuchten": on and off like a neon tube that starts, then on for good (0 to 1 of the way in). */
export function neonFlicker(v: number): number {
  const steps: [number, number][] = [
    [0.08, 0],
    [0.14, 0.85],
    [0.2, 0.1],
    [0.3, 1],
    [0.36, 0.2],
    [0.44, 0.9],
    [0.5, 0.45],
    [0.62, 1],
  ]
  for (const [until, value] of steps) if (v < until) return value
  return 1
}

/** A number from 0 to 1 for piece ``index`` that stays the same for it (where it comes from when it scatters). */
export function seeded(index: number, salt: number): number {
  const x = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453
  return x - Math.floor(x)
}

/** A basic style at ``shown`` (0: not there, 1: there). Coming in it moves along its direction; going out it goes
 * on that way, or back where it came from with "am Ende umkehren". */
export function basicLook(motion: BasicMotion | 'none', direction: Direction, shown: number, leaving: boolean, reverse: boolean, size: Size): Look {
  if (motion === 'none') return shown > 0 ? SHOWN : GONE
  const v = clamp(shown)
  if (v >= 1) return SHOWN
  const e = ease(v)
  const k = 1 - e
  const [ux, uy] = unitOf(direction)
  const sign = leaving && !reverse ? 1 : -1
  const away = (part: number) => ({ dx: sign * ux * k * part * size.width, dy: sign * uy * k * part * size.height })
  switch (motion) {
    case 'fade':
      return { ...SHOWN, alpha: e }
    case 'rise':
      return { ...SHOWN, alpha: e, ...away(0.06) }
    case 'slide':
      return { ...SHOWN, alpha: Math.min(1, e * 1.6), ...away(0.15) }
    case 'zoom':
      return { ...SHOWN, alpha: e, scale: leaving && !reverse ? 1 + 0.4 * k : 0.6 + 0.4 * e }
    case 'pop':
      return { ...SHOWN, alpha: Math.min(1, v * 3), scale: Math.max(0, backOut(v)) }
    case 'wipe':
      return { ...SHOWN, wipe: { direction, part: e, fromEnd: leaving && !reverse } }
    case 'float':
      return { ...SHOWN, alpha: e, scale: 0.97 + 0.03 * e, ...away(0.03) }
    case 'blur':
      return { ...SHOWN, alpha: e, blur: k * 0.02 * size.width }
    case 'stamp':
      return { ...SHOWN, alpha: Math.min(1, v * 3), scale: 1 + 0.7 * (1 - v * v) }
    case 'quake': {
      // Drops in fast along its direction, lands with a jolt and shakes out.
      const fall = ease(clamp(v / 0.42))
      const shake = v > 0.42 ? Math.sin((v - 0.42) * Math.PI * 9) * (1 - v) * 1.6 : 0
      const along = (1 - fall) * 0.22 - shake * 0.03
      return { ...SHOWN, alpha: Math.min(1, v * 5), dx: sign * ux * along * size.width, dy: sign * uy * along * size.height, rotate: shake * 2.5 }
    }
    case 'tumble': {
      // Rolls in from the side, turning over and growing.
      const turn = ux !== 0 ? ux : uy
      return { ...SHOWN, alpha: Math.min(1, v * 2.5), ...away(0.35), rotate: sign * turn * 140 * k, scale: 0.35 + 0.65 * e }
    }
    case 'neon': {
      const on = neonFlicker(v)
      return { ...SHOWN, alpha: on, glow: (1 - v) * 0.04 * Math.min(size.width, size.height) + 0.01 * Math.min(size.width, size.height) * on * (1 - v) }
    }
    case 'collage': {
      // Laid on the page like a cut-out: comes a little turned and large, settles flat.
      const settle = backOut(v)
      const turn = (ux !== 0 ? -ux : uy) * 9
      return { ...SHOWN, alpha: Math.min(1, e * 2), ...away(0.2), rotate: turn * (1 - settle), scale: 1.12 - 0.12 * Math.min(1.05, settle) }
    }
    case 'bar': {
      // The bar runs over the place, the element shows under it, the bar runs on and away.
      if (v < 0.5) return { ...SHOWN, bar: { direction, from: 0, to: ease(v * 2), hide: true } }
      return { ...SHOWN, bar: { direction, from: ease(v * 2 - 1), to: 1, hide: false } }
    }
  }
}

const LOOP_STRENGTH: Record<Exclude<LoopKind, 'none'>, Record<Strength, number>> = {
  pulse: { weak: 0.03, medium: 0.06, strong: 0.1 },
  wiggle: { weak: 3, medium: 6, strong: 10 },
  spin: { weak: 8000, medium: 4000, strong: 2000 },
  blink: { weak: 0.35, medium: 0.65, strong: 0.9 },
  zoomIn: { weak: 0.06, medium: 0.12, strong: 0.2 },
  pan: { weak: 0.03, medium: 0.06, strong: 0.1 },
}

/** "Dauerbewegung" ``time`` ms after the element began to come, spread over ``span`` ms where it goes slowly. */
export function loopLook(item: Pick<Item, 'loop' | 'strength' | 'loopDirection' | 'picture'>, time: number, span: number, size: Size, look: Look): Look {
  if (item.loop === 'none') return look
  const a = LOOP_STRENGTH[item.loop][item.strength]
  const wave = (period: number) => Math.sin((2 * Math.PI * time) / period)
  const u = clamp(span > 0 ? time / span : 1)
  switch (item.loop) {
    case 'pulse':
      return { ...look, scale: look.scale * (1 + a * wave(1600)) }
    case 'wiggle':
      return { ...look, rotate: look.rotate + a * wave(900) }
    case 'spin':
      return { ...look, rotate: look.rotate + ((360 * time) / a) % 360 }
    case 'blink':
      return { ...look, alpha: look.alpha * (1 - a * (0.5 - 0.5 * Math.cos((2 * Math.PI * time) / 1200))) }
    case 'zoomIn':
      return item.picture ? { ...look, crop: { zoom: 1 + a * u, x: 0, y: 0 } } : { ...look, scale: look.scale * (1 + a * u) }
    case 'pan': {
      const [ux, uy] = unitOf(item.loopDirection)
      const along = 2 * u - 1
      if (item.picture) return { ...look, crop: { zoom: 1 + 2 * a, x: ux * along, y: uy * along } }
      return { ...look, dx: look.dx + ux * a * along * size.width, dy: look.dy + uy * a * along * size.height }
    }
  }
}

/** How element ``id`` looks at page time ``t`` (ms). */
export function lookAt(line: Timeline, id: string, t: number, clock: Clock, size: Size): Look {
  const item = line.items.get(id)
  if (!item) return SHOWN
  const begin = clock.starts[item.step] ?? Number.POSITIVE_INFINITY
  // A way during the page: in its place until it begins (its click or "ab … s").
  const waits = !Number.isFinite(begin) || t < begin + item.delay
  if (waits && item.path && item.path.use === 'move' && item.motion === 'path') return item.until !== null && t >= item.until ? GONE : SHOWN
  if (waits) return GONE
  const local = t - begin - item.delay
  const end = item.until ?? (item.exits ? clock.end : Number.POSITIVE_INFINITY)
  const goneAt = item.exits ? end - item.outEarly : end
  if (t >= goneAt) return GONE
  if (item.parts) {
    // The members come and go on their own; the group only keeps its "Dauerbewegung".
    const span = Math.max(1, (Number.isFinite(goneAt) ? goneAt : clock.span) - begin - item.delay)
    return loopLook(item, local, span, size, { ...SHOWN, parts: true })
  }
  const leaveStart = goneAt - item.outLength
  const leaving = item.exits && t > leaveStart
  const entering = item.enters && local < item.inLength
  let look: Look
  if (item.path && item.motion === 'path') {
    const u = item.inLength > 0 ? clamp(local / item.inLength) : 1
    const way = pathLook(item.path, u)
    look = { ...SHOWN, dx: way.dx, dy: way.dy, rotate: way.rotate }
  } else if (isTextMotion(item.motion) && item.pieces > 0 && (leaving || entering)) {
    const order = (index: number) => (leaving && item.reverse ? item.pieces - 1 - index : index)
    const elapsed = leaving ? item.outLength - (goneAt - t) : local
    const partOf = (index: number) => {
      const begun = elapsed - order(index) * item.stagger
      const p = item.pieceLength > 0 ? clamp(begun / item.pieceLength) : begun >= 0 ? 1 : 0
      return leaving ? 1 - p : p
    }
    look = { ...SHOWN, pieces: { unit: item.unit, motion: item.motion as TextMotion, leaving, part: partOf } }
  } else if (leaving) {
    const shown = item.outLength > 0 ? (goneAt - t) / item.outLength : 0
    look = basicLook(isTextMotion(item.motion) ? 'fade' : (item.motion as BasicMotion | 'none'), item.direction, shown, true, item.reverse, size)
  } else if (entering) {
    look = basicLook(isTextMotion(item.motion) ? 'fade' : (item.motion as BasicMotion | 'none'), item.direction, item.inLength > 0 ? local / item.inLength : 1, false, item.reverse, size)
  } else look = SHOWN
  const span = Math.max(1, (Number.isFinite(goneAt) ? goneAt : clock.span) - begin - item.delay)
  return loopLook(item, local, span, size, look)
}

// ---- Clicks when presenting -----------------------------------------------------------------------------------------

export type Place = { page: number; step: number }

/** "Weiter": the next click step of the page, else the next page; the last step of the last page stays. */
export function forward(at: Place, steps: number[]): Place {
  if (at.step < (steps[at.page] ?? 0)) return { page: at.page, step: at.step + 1 }
  if (at.page < steps.length - 1) return { page: at.page + 1, step: 0 }
  return at
}

/** "Zurück": one click step back, else the page before with everything on it. */
export function backward(at: Place, steps: number[]): Place {
  if (at.step > 0) return { page: at.page, step: at.step - 1 }
  if (at.page > 0) return { page: at.page - 1, step: steps[at.page - 1] ?? 0 }
  return at
}

/** The clock of a page shown at ``step`` with everything of it played (going back): step k began as when playing. */
export function settledClock(line: Timeline, step: number): { clock: Clock; t: number } {
  const starts = line.starts.map((start, index) => (index <= step ? start : Number.POSITIVE_INFINITY))
  return { clock: { starts, end: Number.POSITIVE_INFINITY, span: line.duration }, t: line.starts[step] + line.lengths[step] }
}

// ---- Transitions ----------------------------------------------------------------------------------------------------

/** A page during a transition: see-through, moved by a part of the width and height, zoomed, cut to a circle (a part
 * of the way to the corners) or a line wiping along. */
export type LayerClip = { kind: 'circle'; part: number } | { kind: 'line'; direction: Direction; part: number }
export type Layer = { alpha: number; dx: number; dy: number; scale: number; clip: LayerClip | null }
const PLAIN: Layer = { alpha: 1, dx: 0, dy: 0, scale: 1, clip: null }

/** "Farbwischer": a band of colour over the pages, from ``from`` to ``to`` (parts of the way along ``direction``). */
export type Band = { direction: Direction; from: number; to: number }

/** The page before and the new page during a transition, ``p`` from 0 to 1; a colour wipe adds its band on top. */
export function transitionAt(kind: TransitionKind, p: number, reduced = false, direction: Direction | null = null): { from: Layer; to: Layer; band?: Band } {
  const e = ease(clamp(p))
  const how = reduced && kind !== 'none' ? 'fade' : kind
  const [ux, uy] = unitOf(directionOf(how, direction))
  switch (how) {
    // "Gleiten" draws its own frames (``frames.ts › drawGlide``); as two pictures it dissolves.
    case 'glide':
    case 'fade':
      return { from: PLAIN, to: { ...PLAIN, alpha: e } }
    case 'push':
      return { from: { ...PLAIN, dx: ux * e, dy: uy * e }, to: { ...PLAIN, dx: -ux * (1 - e), dy: -uy * (1 - e) } }
    case 'zoom':
      return { from: { ...PLAIN, alpha: 1 - e, scale: 1 + 0.08 * e }, to: { ...PLAIN, alpha: e, scale: 0.85 + 0.15 * e } }
    case 'circle':
      return { from: PLAIN, to: { ...PLAIN, clip: { kind: 'circle', part: e } } }
    case 'line':
      return { from: PLAIN, to: { ...PLAIN, clip: { kind: 'line', direction: directionOf('line', direction), part: e } } }
    case 'colorWipe': {
      // A band of colour runs over the old page and covers it, the new page is there under it as it runs on.
      const way = directionOf('colorWipe', direction)
      const q = clamp(p)
      if (q < 0.5) return { from: PLAIN, to: { ...PLAIN, alpha: 0 }, band: { direction: way, from: 0, to: ease(q * 2) } }
      return { from: { ...PLAIN, alpha: 0 }, to: PLAIN, band: { direction: way, from: ease(q * 2 - 1), to: 1 } }
    }
    case 'flow':
      // Both move along, the old page more slowly and smaller, as if the new one pushed it softly aside.
      return { from: { ...PLAIN, dx: ux * e * 0.35, dy: uy * e * 0.35, scale: 1 - 0.12 * e, alpha: 1 - 0.6 * e }, to: { ...PLAIN, dx: -ux * (1 - e), dy: -uy * (1 - e) } }
    case 'stack':
      // The new page is laid over the old one like a card on a pile; the old one sinks back a little.
      return { from: { ...PLAIN, scale: 1 - 0.08 * e, alpha: 1 - 0.45 * e }, to: { ...PLAIN, dx: -ux * (1 - e), dy: -uy * (1 - e) } }
    case 'overlay':
      // The new page comes over the old one from a little way off, see-through at first.
      return { from: { ...PLAIN, scale: 1 + 0.04 * e }, to: { ...PLAIN, alpha: e, dx: -ux * 0.14 * (1 - e), dy: -uy * 0.14 * (1 - e), scale: 1.04 - 0.04 * e } }
    default:
      return { from: { ...PLAIN, alpha: 0 }, to: PLAIN }
  }
}

export function transitionMs(transition: Transition, reduced = false): number {
  if (transition.kind === 'none') return 0
  if (reduced) return REDUCED_MS
  return transition.speed === 'custom' ? Math.round(transition.seconds * 1000) : SPEED_MS[transition.speed]
}

// ---- A whole design in time -----------------------------------------------------------------------------------------

/** Pages one after another: where each begins (ms) and how long all take. A page's time runs from the start of its
 * transition, the page before stays at its end under it. */
export type Show = { lines: Timeline[]; transitions: Transition[]; starts: number[]; total: number; reduced: boolean }

export function showOf(pages: (Pick<Page, 'animation' | 'elements' | 'transition'> & { duration?: unknown })[], reduced = false): Show {
  const transitions = pages.map((page) => transitionOf(page))
  const lines = glidingPages(pages, reduced ? [] : transitions.map((one) => one.kind)).map((page) => timeline(page, reduced))
  const starts: number[] = []
  let at = 0
  for (const line of lines) {
    starts.push(at)
    at += line.duration
  }
  return { lines, transitions, starts, total: at, reduced }
}

/** The page at ``t`` ms of a show and its own time; during its transition also the page before (at its end). */
export type Moment = { index: number; t: number; before: { index: number; p: number; transition: Transition } | null }

export function momentAt(show: Show, t: number): Moment {
  const time = Math.min(Math.max(0, t), Math.max(0, show.total - 0.001))
  let index = 0
  while (index + 1 < show.starts.length && show.starts[index + 1] <= time) index++
  const local = time - (show.starts[index] ?? 0)
  if (index > 0) {
    const transition = show.transitions[index]
    const length = Math.min(transitionMs(transition, show.reduced), show.lines[index].duration)
    if (length > 0 && local < length) return { index, t: local, before: { index: index - 1, p: local / length, transition } }
  }
  return { index, t: local, before: null }
}

/** Whether elements hold a moving sticker ("Bewegt" in Elemente), in groups too. */
export function hasSticker(elements: readonly Element[]): boolean {
  return elements.some((element) => (element.type === 'sticker' && !element.hidden) || (element.type === 'group' && hasSticker(element.children ?? [])))
}

/** Whether a design moves at all: an animation, a transition, a loop, an own page duration or a moving sticker
 * anywhere. */
export function moves(pages: Page[]): boolean {
  return pages.some(
    (page) =>
      pageAnimationOf(page).kind !== 'none' ||
      transitionOf(page).kind !== 'none' ||
      pageSeconds(page) !== null ||
      hasSticker(page.elements) ||
      page.elements.some((element) => {
        const own = elementAnimationOf(element)
        return !!own && ((own.kind !== 'page' && own.kind !== 'none') || own.loop !== 'none' || own.click || own.from !== null || own.until !== null)
      }),
  )
}

/** "0:07", "1:05" */
export function clockText(ms: number): string {
  const whole = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
