/**
 * "Animieren": the side part that sets how the chosen element and the page come and go, how long the page lasts, how
 * it follows the one before, and "Ein Stil für alles". "Vorschau" plays the page in a small picture through the same
 * time function as playing, presenting and the videos (``present/animation.ts``). No sliders: segments, number fields
 * and checkboxes.
 */
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronLeft, Play, Route, Square } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Check } from '../../components/Check'
import type { DesignDocument, Element, Page } from '../model'
import {
  autoClock,
  BASIC_MOTIONS,
  DIRECTIONS,
  directionOf,
  elementAnimationOf,
  hasDirection,
  isTextMotion,
  lookAt,
  LOOPS,
  MAX_CUSTOM_S,
  MAX_PAGE_S,
  MIN_PAGE_S,
  MODES,
  NO_ANIMATION,
  PAGE_MOTIONS,
  pageAnimationOf,
  pageSeconds,
  reducedMotion,
  SHOWN,
  SPEEDS,
  STRENGTHS,
  storedAnimation,
  TEXT_MOTIONS,
  timeline,
  transitionOf,
  TRANSITIONS,
  UNITS,
  type Direction,
  type ElementAnimation,
  type Mode,
  type Speed,
  type Unit,
} from '../present/animation'
import { drawAnimated } from '../present/frames'
import { ONE_STYLES, withOneStyle } from '../present/oneStyle'
import { MAX_PATH_S, MIN_PATH_S, PATH_USES } from '../present/motionPath'
import { onAssets } from '../render/assets'
import { CHIP, Group, NumberField, Segment } from './controls'
import { kindKey } from './ops'
import { TimeBar } from './TimeBar'
import { useMotionStopped } from '../stillMotion'

function Preview({ page, size, playing, onDone }: { page: Page; size: { width: number; height: number }; playing: number; onDone: () => void }) {
  const picture = useRef<HTMLCanvasElement>(null)
  const line = useMemo(() => timeline(page), [page])
  const [stamp, setStamp] = useState(0)
  useEffect(() => onAssets(() => setStamp((n) => n + 1)), [])
  // "Animationen anhalten" (or the system's wish for less motion): the preview shows the elements in place.
  const still = useMotionStopped()
  const width = 258
  const height = Math.max(1, Math.round((width * size.height) / size.width))
  useLayoutEffect(() => {
    const out = picture.current
    if (!out) return
    const ratio = window.devicePixelRatio || 1
    out.width = Math.round(width * ratio)
    out.height = Math.round(height * ratio)
    const ctx = out.getContext('2d')
    if (!ctx) return
    const shown = page.elements.filter((element) => !element.hidden)
    const draw = (look: Parameters<typeof drawAnimated>[4], time?: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, out.width, out.height)
      ctx.scale(out.width / size.width, out.height / size.height)
      drawAnimated(ctx, page, size, { quality: 'display', editing: false, ...(time !== undefined && !still ? { time } : {}) }, look, shown)
    }
    if (!playing) {
      draw(() => SHOWN)
      return
    }
    const clock = autoClock(line)
    const began = performance.now()
    let frame = 0
    const tick = () => {
      const t = performance.now() - began
      if (t >= line.duration) {
        draw(() => SHOWN)
        onDone()
        return
      }
      draw((id) => lookAt(line, id, t, clock, size), t)
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [page, line, size, playing, width, height, onDone, stamp, still])
  // As wide as the panel lets it be: the drawing keeps its pixels, the page only scales it (no sideways scrolling).
  return <canvas ref={picture} className="block h-auto w-full rounded-[6px] border border-ink-700" style={{ maxWidth: width, aspectRatio: `${width} / ${height}` }} role="img" data-testid="animate-preview" data-playing={playing ? 'yes' : 'no'} />
}

function Chips<T extends string>({ options, value, onPick, label, testPrefix }: { options: readonly T[]; value: T; onPick: (value: T) => void; label: (value: T) => string; testPrefix: string }) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={value === option} className={CHIP + ' h-auto min-h-8 justify-center px-1.5 py-1 text-center text-[12.5px] leading-tight ' + (value === option ? 'nn-chosen font-semibold' : '')} onClick={() => onPick(option)} data-testid={`${testPrefix}-${option}`}>
          {label(option)}
        </button>
      ))}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11.5px] font-semibold text-mist-500">{label}</span>
      {children}
    </div>
  )
}

const ARROWS: Record<Direction, typeof ArrowLeft> = { left: ArrowLeft, right: ArrowRight, up: ArrowUp, down: ArrowDown }

type Moving = { kind: string; speed: Speed; seconds: number; direction: Direction | null; mode: Mode; reverse: boolean; unit: Unit }

/** Tempo, direction, in/out, "am Ende umkehren" and the text piece of a style. */
function HowRows<T extends Moving>({ value, onChange, testPrefix, text, inOut = true }: { value: T; onChange: (next: T) => void; testPrefix: string; text: boolean; inOut?: boolean }) {
  const { t } = useTranslation()
  return (
    <>
      {inOut && (
        <Row label={t('motion.mode')}>
          <Segment value={value.mode} testPrefix={`${testPrefix}-mode`} onPick={(mode) => onChange({ ...value, mode })} options={MODES.map((mode) => ({ value: mode, label: t(`motion.modes.${mode}`) }))} />
        </Row>
      )}
      {inOut && value.mode === 'both' && (
        <label className="flex items-center gap-2 text-[13px] text-mist-200">
          <Check checked={value.reverse} onChange={(reverse) => onChange({ ...value, reverse })} data-testid={`${testPrefix}-reverse`} />
          {t('motion.reverse')}
        </label>
      )}
      {hasDirection(value.kind) && (
        <Row label={t('motion.direction')}>
          <Segment
            value={directionOf(value.kind, value.direction)}
            testPrefix={`${testPrefix}-direction`}
            onPick={(direction) => onChange({ ...value, direction })}
            options={DIRECTIONS.map((direction) => {
              const Icon = ARROWS[direction]
              return { value: direction, title: t(`motion.directions.${direction}`), label: <Icon className="mx-auto h-4 w-4" aria-label={t(`motion.directions.${direction}`)} /> }
            })}
          />
        </Row>
      )}
      {text && (
        <Row label={t('motion.unit')}>
          <Segment value={value.unit} testPrefix={`${testPrefix}-unit`} onPick={(unit) => onChange({ ...value, unit })} options={UNITS.map((unit) => ({ value: unit, label: t(`motion.units.${unit}`) }))} />
        </Row>
      )}
      <Row label={t('motion.speed')}>
        <Segment value={value.speed} testPrefix={`${testPrefix}-speed`} onPick={(speed) => onChange({ ...value, speed })} options={SPEEDS.map((speed) => ({ value: speed, label: t(`motion.speeds.${speed}`) }))} />
      </Row>
      {value.speed === 'custom' && (
        <NumberField label={t('motion.seconds')} value={value.seconds} suffix="s" digits={1} min={0.1} max={MAX_CUSTOM_S} onCommit={(seconds) => onChange({ ...value, seconds })} testId={`${testPrefix}-seconds`} />
      )}
    </>
  )
}

/** "Eigene Bewegungsbahn": record a way, then how it is used. */
function PathRows({ mine, recording, onRecord, onChange }: { mine: ElementAnimation; recording: boolean; onRecord: (on: boolean) => void; onChange: (next: ElementAnimation) => void }) {
  const { t } = useTranslation()
  const path = mine.kind === 'path' ? mine.path : null
  return (
    <Row label={t('motion.path.title')}>
      <div className="flex flex-col gap-2" data-testid="anim-path">
        <button
          type="button"
          className={'nn-btn w-full ' + (recording ? 'nn-btn-accent' : 'nn-btn-ghost')}
          aria-pressed={recording}
          onClick={() => onRecord(!recording)}
          data-testid="anim-path-record"
        >
          <Route className="h-4 w-4" aria-hidden />
          {recording ? t('motion.path.cancel') : path ? t('motion.path.again') : t('motion.path.record')}
        </button>
        {!path && <p className="m-0 text-[12px] leading-[1.4] text-mist-500">{t('motion.path.hint')}</p>}
        {path && (
          <>
            <Segment
              value={path.use}
              testPrefix="anim-path-use"
              onPick={(use) => onChange({ ...mine, path: { ...path, use } })}
              options={PATH_USES.map((use) => ({ value: use, label: t(`motion.path.uses.${use}`) }))}
            />
            <NumberField
              label={t('motion.path.seconds')}
              value={mine.seconds}
              suffix="s"
              digits={1}
              min={MIN_PATH_S}
              max={MAX_PATH_S}
              onCommit={(seconds) => onChange({ ...mine, speed: 'custom', seconds: Math.min(MAX_PATH_S, Math.max(MIN_PATH_S, seconds)) })}
              testId="anim-path-seconds"
            />
            <label className="flex items-center gap-2 text-[13px] text-mist-200">
              <Check checked={path.orient} onChange={(orient) => onChange({ ...mine, path: { ...path, orient } })} data-testid="anim-path-orient" />
              {t('motion.path.orient')}
            </label>
            <label className="flex items-center gap-2 text-[13px] text-mist-200">
              <Check checked={path.even} onChange={(even) => onChange({ ...mine, path: { ...path, even } })} data-testid="anim-path-even" />
              {t('motion.path.even')}
            </label>
            <p className="m-0 text-[12px] leading-[1.4] text-mist-500">{t('motion.path.handles')}</p>
            <button type="button" className={CHIP + ' self-start'} onClick={() => onChange({ ...mine, kind: 'page', path: null, speed: 'normal' })} data-testid="anim-path-remove">
              {t('motion.path.remove')}
            </button>
          </>
        )}
      </div>
    </Row>
  )
}


export function AnimatePanel({
  doc,
  page,
  size,
  element,
  onPage,
  onElement,
  onDoc,
  onClose,
  recording = false,
  onRecord,
}: {
  doc: DesignDocument
  page: Page
  size: { width: number; height: number }
  element: Element | null
  onPage: (patch: Partial<Page>) => void
  onElement: (animation: Record<string, unknown> | undefined) => void
  onDoc: (doc: DesignDocument) => void
  onClose: () => void
  /** Whether a way is being recorded on the surface ("Bahn aufnehmen"). */
  recording?: boolean
  onRecord?: (on: boolean) => void
}) {
  const { t, i18n } = useTranslation()
  const [playing, setPlaying] = useState(0)
  const [reduced] = useState(reducedMotion)
  const pageAnim = pageAnimationOf(page)
  const transition = transitionOf(page)
  const own = element ? elementAnimationOf(element) : null
  const mine: ElementAnimation = own ?? NO_ANIMATION
  const line = useMemo(() => timeline(page), [page])
  const stepOf = element ? (line.items.get(element.id)?.step ?? 0) : 0
  const group = element?.type === 'group'
  // A group going part by part offers the text styles too when a text is among its members.
  const textual = element?.type === 'text' || (group && mine.parts && (element?.children ?? []).some((child) => child.type === 'text'))
  const stop = useMemo(() => () => setPlaying(0), [])
  const setMine = (next: ElementAnimation) => onElement(storedAnimation(next))
  const pageSet = pageSeconds(page)
  const secondsText = (ms: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(ms / 1000)
  return (
    <aside className="flex w-[292px] shrink-0 flex-col gap-[13px] overflow-y-auto border-l border-ink-700 bg-ink-900 p-4" data-testid="animate-panel">
      <div className="flex items-center gap-2">
        <button type="button" className="nn-btn nn-btn-ghost h-8 px-2" onClick={onClose} aria-label={t('motion.back')} title={t('motion.back')} data-testid="animate-back">
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
        <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('motion.title')}</h2>
      </div>
      <Preview page={page} size={size} playing={playing} onDone={stop} />
      <button type="button" className="nn-btn nn-btn-ghost w-full" onClick={() => setPlaying(playing ? 0 : Date.now())} data-testid="animate-play">
        {playing ? <Square className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
        {playing ? t('motion.stop') : t('motion.preview')}
      </button>
      {reduced && <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400">{t('motion.reduced')}</p>}
      {element && (
        <Group title={t('motion.element', { kind: t(kindKey(element.type)) })} testId="animate-element">
          <Chips options={['page', 'none', ...BASIC_MOTIONS] as const} value={isTextMotion(mine.kind) ? ('' as 'page') : mine.kind} onPick={(kind) => setMine({ ...mine, kind })} label={(kind) => t(`motion.kinds.${kind}`)} testPrefix="anim-element" />
          {textual && (
            <Row label={t('motion.textStyles')}>
              <Chips options={TEXT_MOTIONS} value={isTextMotion(mine.kind) ? mine.kind : ('' as 'typewriter')} onPick={(kind) => setMine({ ...mine, kind })} label={(kind) => t(`motion.textKinds.${kind}`)} testPrefix="anim-text" />
            </Row>
          )}
          {mine.kind !== 'page' && mine.kind !== 'none' && mine.kind !== 'path' && <HowRows value={mine} onChange={setMine} testPrefix="anim-element" text={textual && isTextMotion(mine.kind)} />}
          {onRecord && <PathRows mine={mine} recording={recording} onRecord={onRecord} onChange={setMine} />}
          {group && mine.kind !== 'none' && mine.kind !== 'path' && (
            <>
              <label className="flex items-center gap-2 text-[13px] text-mist-200">
                <Check
                  checked={mine.parts}
                  // Without parts a group knows no text styles: it fades in as one instead.
                  onChange={(parts) => setMine({ ...mine, parts, kind: !parts && isTextMotion(mine.kind) ? 'fade' : mine.kind })}
                  data-testid="anim-parts"
                />
                {t('motion.parts')}
              </label>
              <p className="m-0 text-[12px] leading-[1.4] text-mist-500">{t(mine.parts ? 'motion.partsOn' : 'motion.partsOff')}</p>
            </>
          )}
          <label className="flex items-center gap-2 text-[13px] text-mist-200">
            <Check checked={mine.click} onChange={(click) => setMine({ ...mine, click })} data-testid="anim-click" />
            {t('motion.click')}
          </label>
          {mine.click && (
            <>
              <NumberField label={t('motion.order')} value={mine.order ?? stepOf} suffix="" digits={0} min={1} max={999} onCommit={(order) => setMine({ ...mine, order: Math.round(order) })} testId="anim-order" />
              <p className="m-0 text-[12px] leading-[1.4] text-mist-500">{t('motion.orderHint')}</p>
            </>
          )}
          <Row label={t('motion.loop')}>
            <Chips options={LOOPS} value={mine.loop} onPick={(loop) => setMine({ ...mine, loop })} label={(loop) => t(`motion.loops.${loop}`)} testPrefix="anim-loop" />
          </Row>
          {mine.loop !== 'none' && (
            <Row label={t('motion.strength')}>
              <Segment value={mine.strength} testPrefix="anim-strength" onPick={(strength) => setMine({ ...mine, strength })} options={STRENGTHS.map((strength) => ({ value: strength, label: t(`motion.strengths.${strength}`) }))} />
            </Row>
          )}
          {mine.loop === 'pan' && (
            <Row label={t('motion.direction')}>
              <Segment
                value={directionOf('pan', mine.loopDirection)}
                testPrefix="anim-loop-direction"
                onPick={(loopDirection) => setMine({ ...mine, loopDirection })}
                options={DIRECTIONS.map((direction) => {
                  const Icon = ARROWS[direction]
                  return { value: direction, title: t(`motion.directions.${direction}`), label: <Icon className="mx-auto h-4 w-4" aria-label={t(`motion.directions.${direction}`)} /> }
                })}
              />
            </Row>
          )}
          <Row label={t('motion.timing')}>
            <div className="grid grid-cols-2 gap-2">
              <NumberField label={t('motion.from')} value={mine.from ?? 0} suffix="s" digits={1} min={0} max={MAX_PAGE_S} onCommit={(from) => setMine({ ...mine, from: from > 0 ? from : null })} testId="anim-from" />
              <NumberField
                label={t('motion.until')}
                value={mine.until ?? line.duration / 1000}
                suffix="s"
                digits={1}
                min={0.1}
                max={MAX_PAGE_S}
                onCommit={(until) => setMine({ ...mine, until: until * 1000 < line.duration ? until : null })}
                testId="anim-until"
              />
            </div>
          </Row>
          <TimeBar
            duration={line.duration / 1000}
            from={mine.from}
            until={mine.until}
            inSeconds={(line.items.get(element.id)?.inLength ?? 0) / 1000}
            outSeconds={(line.items.get(element.id)?.outLength ?? 0) / 1000}
            onChange={(times) => setMine({ ...mine, ...times })}
          />
          <p className="m-0 text-[12px] leading-[1.4] text-mist-500">{t('motion.timingHint')}</p>
          {own && (
            <button type="button" className={CHIP + ' self-start'} onClick={() => onElement(undefined)} data-testid="anim-element-reset">
              {t('motion.reset')}
            </button>
          )}
        </Group>
      )}
      <Group title={t('motion.page')} testId="animate-page">
        <Chips options={PAGE_MOTIONS} value={pageAnim.kind} onPick={(kind) => onPage({ animation: { ...pageAnim, kind } })} label={(kind) => t(`motion.kinds.${kind}`)} testPrefix="anim-page" />
        {pageAnim.kind !== 'none' && <HowRows value={pageAnim} onChange={(next) => onPage({ animation: next })} testPrefix="anim-page" text={false} />}
      </Group>
      <Group title={t('motion.duration')} testId="animate-duration">
        <NumberField
          label={t('motion.durationField')}
          value={line.duration / 1000}
          suffix="s"
          digits={1}
          min={MIN_PAGE_S}
          max={MAX_PAGE_S}
          onCommit={(duration) => onPage({ duration: Math.round(duration * 10) / 10 })}
          testId="anim-duration"
        />
        <p className="m-0 text-[12px] leading-[1.4] text-mist-500" data-testid="anim-duration-note">
          {pageSet === null ? t('motion.durationAuto') : t('motion.durationOwnNote', { s: secondsText(line.auto) })}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {pageSet !== null && (
            <button type="button" className={CHIP} onClick={() => onPage({ duration: undefined })} data-testid="anim-duration-auto">
              {t('motion.durationOwn')}
            </button>
          )}
          {doc.pages.length > 1 && (
            <button
              type="button"
              className={CHIP}
              onClick={() => onDoc({ ...doc, pages: doc.pages.map((one) => ({ ...one, duration: pageSet === null ? undefined : pageSet })) })}
              data-testid="anim-duration-all"
            >
              {t('motion.durationAll')}
            </button>
          )}
        </div>
      </Group>
      <Group title={t('motion.transition')} testId="animate-transition">
        <Chips options={TRANSITIONS} value={transition.kind} onPick={(kind) => onPage({ transition: { ...transition, kind } })} label={(kind) => t(`motion.transitions.${kind}`)} testPrefix="anim-transition" />
        {transition.kind !== 'none' && (
          <HowRows
            value={{ ...transition, mode: 'in', reverse: false, unit: 'letter' }}
            onChange={(next) => onPage({ transition: { kind: next.kind, speed: next.speed, seconds: next.seconds, direction: next.direction } })}
            testPrefix="anim-transition"
            text={false}
            inOut={false}
          />
        )}
        {transition.kind === 'glide' && <p className="m-0 text-[12px] leading-[1.4] text-mist-400" data-testid="anim-glide-hint">{t('motion.glideHint')}</p>}
        <p className="m-0 text-[12px] leading-[1.4] text-mist-500">{t('motion.transitionHint')}</p>
      </Group>
      <Group title={t('motion.oneStyle')} testId="animate-one-style">
        <p className="m-0 text-[12px] leading-[1.4] text-mist-500">{t('motion.oneStyleHint')}</p>
        <div className="grid grid-cols-2 gap-1.5">
          {ONE_STYLES.map((style) => (
            <button key={style} type="button" className={CHIP + ' h-auto min-h-8 justify-center px-1.5 py-1 text-center text-[12.5px] leading-tight'} onClick={() => onDoc(withOneStyle(doc, style, size))} data-testid={`anim-one-${style}`}>
              {t(`motion.styles.${style}`)}
            </button>
          ))}
        </div>
        <button type="button" className={CHIP + ' self-start'} onClick={() => onDoc(withOneStyle(doc, null, size))} data-testid="anim-one-remove">
          {t('motion.removeAll')}
        </button>
      </Group>
      {line.steps > 0 && (
        <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400" data-testid="animate-steps">
          {t('motion.steps', { count: line.steps })}
        </p>
      )}
    </aside>
  )
}
