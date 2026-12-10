/**
 * Own images on the workbench: the side part "Bilder" with "Hochladen …", the rows of running uploads and
 * "Meine Bilder", newest first; the properties of an image with crop, filters, sliders, flipping, corners and border.
 */
import { FlipHorizontal2, FlipVertical2, ImageDown, ImageOff, Trash2, Upload, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Check } from '../../components/Check'
import { imagesApi, type ImageInfo, type StockOrigin } from '../api'
import type { Element } from '../model'
import { imageLoaded, imageUrl } from '../render/assets'
import { lookOf, strokeOf, type Stroke } from '../render/draw'
import { eraseOf, type EraseMode } from '../render/erase'
import { ADJUST_KEYS, DUOTONES, FILTERS, filtered, LEGACY_FILTERS, PLAIN, type Adjust, type ImageLook } from '../render/filters'
import { BackgroundState, RemoveBackgroundButton } from '../background/BackgroundPart'
import { isOrigin, SERVICE_NAMES } from '../photos/origin'
import { OriginGroup } from '../photos/OriginGroup'
import { showToast } from '../toastStore'
import { ColorInput, Group, NumberField, Segment } from './controls'
import { INK } from './make'
import { layerOf } from './ops'
import { dismiss, imagesChanged, onImages, onUploads, uploadRows } from './uploads'
import { dragImage } from './dragged'

export const IMAGE_DRAG = 'application/x-nexdesign-image'
const PAGE = 60

function useUploads() {
  return useSyncExternalStore(onUploads, uploadRows)
}

function mac(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
}

/** The quiet line under an image that came from somewhere else; own uploads have none. */
// eslint-disable-next-line react-refresh/only-export-components
export function originLine(info: { source: string; credit: string; origin?: StockOrigin | null }, t: (key: string, values?: Record<string, unknown>) => string): string {
  if (info.source === 'immich') return t('workbench.images.fromImmich')
  // A stock photo with service, author and, for Openverse, the licence.
  if (isOrigin(info.origin)) return [SERVICE_NAMES[info.origin.service], info.origin.author, info.origin.service === 'openverse' ? info.origin.license : ''].filter(Boolean).join(' · ')
  if (info.source && info.credit) return t('workbench.images.credit', { service: info.source.charAt(0).toUpperCase() + info.source.slice(1), author: info.credit })
  return ''
}

/** "Bilder". */
export function ImagesSide({ onFiles, onPick }: { onFiles: (files: File[]) => void; onPick: (info: ImageInfo) => void }) {
  const { t } = useTranslation()
  const rows = useUploads()
  const [items, setItems] = useState<ImageInfo[] | null>(null)
  const [total, setTotal] = useState(0)
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const loading = useRef(false)

  const refresh = useCallback(() => {
    imagesApi.list(0, PAGE).then(
      (answer) => {
        setItems(answer.items)
        setTotal(answer.total)
      },
      () => setItems((old) => old ?? []),
    )
  }, [])
  useEffect(() => {
    refresh()
    return onImages(refresh)
  }, [refresh])

  const more = () => {
    if (!items || loading.current || items.length >= total) return
    loading.current = true
    imagesApi.list(items.length, PAGE).then(
      (answer) => {
        setItems((old) => [...(old ?? []), ...answer.items.filter((one) => !(old ?? []).some((have) => have.id === one.id))])
        setTotal(answer.total)
        loading.current = false
      },
      () => {
        loading.current = false
      },
    )
  }

  const remove = async (info: ImageInfo) => {
    try {
      await imagesApi.remove(info.id)
    } catch {
      return
    }
    imagesChanged()
    showToast(t('workbench.images.deleted'), () => {
      void imagesApi.restore(info.id).then(imagesChanged, () => undefined)
    })
  }

  const drop = (event: DragEvent) => {
    if (!event.dataTransfer.files.length) return
    event.preventDefault()
    setOver(false)
    onFiles(Array.from(event.dataTransfer.files))
  }

  return (
    <aside
      className={'flex w-[272px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-ink-700 bg-ink-900 p-4 ' + (over ? 'ring-2 ring-accent-500 ring-inset' : '')}
      onDragOver={(event) => {
        if (Array.from(event.dataTransfer.types).includes('Files')) {
          event.preventDefault()
          setOver(true)
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      onScroll={(event) => {
        const box = event.currentTarget
        if (box.scrollTop + box.clientHeight > box.scrollHeight - 400) more()
      }}
      data-testid="side-images"
    >
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('workbench.tools.images')}</h2>
      <button type="button" className="nn-btn nn-btn-accent w-full" onClick={() => input.current?.click()} data-testid="images-upload">
        <Upload className="h-4 w-4" aria-hidden />
        {t('workbench.images.upload')}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/svg+xml,.heic,.heif,.svg"
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          if (files.length) onFiles(files)
        }}
        data-testid="images-input"
      />
      <p className="-mt-1 m-0 text-center text-[12px] text-mist-500">{mac() ? t('workbench.images.hintMac') : t('workbench.images.hint')}</p>
      {rows.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0" data-testid="upload-rows">
          {rows.map((row) => (
            <li key={row.key} className="flex flex-col gap-1 rounded-[9px] border border-ink-700 px-2.5 py-2" data-testid="upload-row">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-mist-100" title={row.name}>
                  {row.name}
                </span>
                {row.problem ? (
                  <button type="button" className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-mist-400 hover:bg-ink-800" aria-label={t('workbench.images.dismiss')} onClick={() => dismiss(row.key)}>
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                ) : (
                  <span className="shrink-0 text-[12px] text-mist-400 tabular-nums">{Math.round(row.part * 100)} %</span>
                )}
              </div>
              {row.problem ? (
                <span className="text-[12px] leading-[1.4] text-bad-500" role="alert" data-testid="upload-problem">
                  {t(`workbench.images.${row.problem}`, { ...row.limits, name: row.name })}
                </span>
              ) : (
                <span className="block h-1 overflow-hidden rounded-full bg-ink-800">
                  <span className="block h-full bg-accent-500" style={{ width: `${Math.round(row.part * 100)}%` }} />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <h3 className="m-0 text-[11.5px] font-semibold text-mist-500">{t('workbench.images.mine')}</h3>
      {items && !items.length && (
        <p className="m-0 text-[13px] text-mist-400" data-testid="images-empty">
          {t('workbench.images.empty')}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2" data-testid="my-images">
        {!items && Array.from({ length: 6 }, (_, index) => <div key={index} className="aspect-square animate-pulse rounded-[10px] bg-ink-800" />)}
        {items?.map((info) => (
          <MyImage key={info.id} info={info} onPick={onPick} onDelete={() => void remove(info)} />
        ))}
      </div>
    </aside>
  )
}

function MyImage({ info, onPick, onDelete }: { info: ImageInfo; onPick: (info: ImageInfo) => void; onDelete: () => void }) {
  const { t } = useTranslation()
  const [ready, setReady] = useState(false)
  const origin = originLine(info, t)
  return (
    <div className="group flex min-w-0 flex-col gap-1" style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 140px' }}>
      <div className="relative">
        <button
          type="button"
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(IMAGE_DRAG, JSON.stringify(info))
            event.dataTransfer.effectAllowed = 'copy'
            dragImage({ image: info.id, pixels: [info.width, info.height] })
          }}
          onDragEnd={() => dragImage(null)}
          onClick={() => onPick(info)}
          title={info.name}
          aria-label={info.name}
          className={'block aspect-square w-full overflow-hidden rounded-[10px] border border-ink-700 ' + (ready ? 'nd-checker' : 'animate-pulse bg-ink-800')}
          data-testid="my-image"
        >
          <img src={imageUrl(info.id, 'thumb')} alt="" loading="lazy" draggable={false} onLoad={() => setReady(true)} className={'h-full w-full object-contain ' + (ready ? '' : 'opacity-0')} />
        </button>
        <button
          type="button"
          className="absolute top-1 right-1 hidden h-7 w-7 items-center justify-center rounded-[8px] bg-ink-900/90 text-mist-200 group-focus-within:flex group-hover:flex hover:text-bad-500"
          aria-label={t('workbench.images.delete')}
          title={t('workbench.images.delete')}
          onClick={onDelete}
          data-testid="my-image-delete"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
      {origin && (
        <span className="truncate text-[11px] text-mist-500" title={origin}>
          {origin}
        </span>
      )}
    </div>
  )
}

/** A small preview of the image itself in a look (a filter's or a duotone's tile). */
function LookPreview({ id, look }: { id: string; look: ImageLook }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const key = JSON.stringify(look)
  useEffect(() => {
    let alive = true
    void imageLoaded(id, 'thumb').then((image) => {
      const target = canvas.current
      const ctx = target?.getContext('2d')
      if (!alive || !image || !target || !ctx) return
      const drawn = filtered(image, `${id}|thumb`, JSON.parse(key) as ImageLook)
      const side = Math.min(drawn.width, drawn.height)
      ctx.clearRect(0, 0, target.width, target.height)
      ctx.drawImage(drawn, (drawn.width - side) / 2, (drawn.height - side) / 2, side, side, 0, 0, target.width, target.height)
    })
    return () => {
      alive = false
    }
  }, [id, key])
  return <canvas ref={canvas} width={96} height={96} className="aspect-square w-full rounded-[8px] bg-ink-800" aria-hidden />
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0'
}

/** A slider from −100 (or ``min``) to +100 with its value beside it; the surface follows while it moves, one
 * step in the history when it is let go. */
function LookSlider({ label, value, onLive, onDone, testId, min = -100 }: { label: string; value: number; onLive: (value: number) => void; onDone: () => void; testId: string; min?: number }) {
  const [moving, setMoving] = useState<number | null>(null)
  const shown = moving ?? value
  const end = () => {
    if (moving === null) return
    setMoving(null)
    onDone()
  }
  return (
    <label className="flex flex-col gap-1">
      <span className="flex justify-between text-[11.5px] font-semibold text-mist-500">
        {label}
        <span className="text-mist-300 tabular-nums" data-testid={`${testId}-value`}>
          {min < 0 ? signed(shown) : String(shown)}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={100}
        step={1}
        value={shown}
        className="accent-accent-500"
        onChange={(event) => {
          const next = Number(event.target.value)
          setMoving(next)
          onLive(next)
        }}
        onDoubleClick={() => {
          // A double click puts the slider back to its start.
          const start = Math.max(0, min)
          if (shown === start) return
          onLive(start)
          onDone()
        }}
        onPointerUp={end}
        onKeyUp={end}
        onBlur={end}
        data-testid={testId}
      />
    </label>
  )
}

type PhotoTab = 'filter' | 'adjust' | 'duotone' | 'erase'

/** The eraser of "Foto bearbeiten" while it is on: wiping or bringing back, and the brush in pixels of the screen. */
export type EraserState = { mode: EraseMode; size: number }
// eslint-disable-next-line react-refresh/only-export-components
export const ERASER_START: EraserState = { mode: 'erase', size: 40 }
/** Turning the eraser on (``{}``), changing it, or off (``null``). */
export type EraserChange = Partial<EraserState> | null

/** The groups of "Anpassen", as the light of a photo is usually worked: white balance, light, colour, structure. */
const ADJUST_GROUPS: { key: string; fields: ('brightness' | 'contrast' | 'saturation' | keyof Adjust)[] }[] = [
  { key: 'balance', fields: ['temperature', 'tint'] },
  { key: 'light', fields: ['brightness', 'contrast', 'highlights', 'shadows'] },
  { key: 'color', fields: ['saturation', 'vibrance'] },
  { key: 'structure', fields: ['sharpness', 'clarity', 'blur', 'vignette'] },
]

/** "Foto bearbeiten": filters with their strength, the adjustments in groups, duotone. */
function PhotoEditor({
  id,
  element,
  onChange,
  onLive,
  onLiveDone,
  eraser,
  onEraser,
}: {
  id: string
  element: Element
  onChange: (patch: Partial<Element>) => void
  onLive: (patch: Partial<Element>) => void
  onLiveDone: () => void
  eraser?: EraserState | null
  onEraser?: (change: EraserChange) => void
}) {
  const { t } = useTranslation()
  const [picked, setPicked] = useState<PhotoTab>('filter')
  const tab: PhotoTab = eraser ? 'erase' : picked === 'erase' ? 'filter' : picked
  const setTab = (next: PhotoTab) => {
    setPicked(next)
    onEraser?.(next === 'erase' ? {} : null)
  }
  const strokes = eraseOf(element).length
  const look = lookOf(element)
  const valueOf = (key: 'brightness' | 'contrast' | 'saturation' | keyof Adjust) => (key === 'brightness' || key === 'contrast' || key === 'saturation' ? look[key] : look.adjust[key])
  const patchOf = (key: 'brightness' | 'contrast' | 'saturation' | keyof Adjust, value: number): Partial<Element> =>
    key === 'brightness' || key === 'contrast' || key === 'saturation' ? { [key]: value } : { adjust: { ...look.adjust, [key]: value } }
  const adjusted = !!look.brightness || !!look.contrast || !!look.saturation || look.grayscale || ADJUST_KEYS.some((key) => !!look.adjust[key])
  const duotone = look.duotone
  return (
    <Group title={t('edit.photo.title')} testId="image-filter">
      <Segment
        testPrefix="photo-tab"
        label={t('edit.photo.title')}
        value={tab}
        onPick={setTab}
        options={[
          { value: 'filter', label: t('workbench.image.filter') },
          { value: 'adjust', label: t('edit.photo.adjust') },
          { value: 'duotone', label: t('edit.photo.duotone') },
          ...(onEraser ? [{ value: 'erase' as const, label: t('rest.erase.tab') }] : []),
        ]}
      />
      {tab === 'erase' && eraser && onEraser && (
        <>
          <p className="m-0 text-[12.5px] leading-normal text-mist-400">{t('rest.erase.hint')}</p>
          <Segment
            testPrefix="erase-mode"
            label={t('rest.erase.tab')}
            value={eraser.mode}
            onPick={(mode) => onEraser({ mode })}
            options={[
              { value: 'erase', label: t('rest.erase.erase') },
              { value: 'restore', label: t('rest.erase.restore') },
            ]}
          />
          <NumberField
            label={t('rest.erase.size')}
            value={eraser.size}
            suffix="px"
            digits={0}
            min={4}
            max={400}
            onCommit={(size) => onEraser({ size: Math.min(400, Math.max(4, size)) })}
            testId="erase-size"
          />
          <button type="button" className="nn-btn nn-btn-ghost w-full" disabled={!strokes} onClick={() => onChange({ erase: undefined })} data-testid="erase-reset">
            {t('rest.erase.reset')}
          </button>
        </>
      )}
      {tab === 'filter' && (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            {FILTERS.map((filter) => {
              const name = t(filter === 'original' || (LEGACY_FILTERS as readonly string[]).includes(filter) ? `workbench.image.filters.${filter}` : `edit.filters.${filter}`)
              return (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={look.filter === filter}
                  onClick={() => onChange({ filter, strength: undefined })}
                  className={'flex min-w-0 flex-col items-center gap-1 rounded-[9px] p-1 text-[11.5px] ' + (look.filter === filter ? 'nn-chosen font-semibold' : 'text-mist-200 hover:bg-ink-800')}
                  title={name}
                  data-testid={`filter-${filter}`}
                >
                  <LookPreview id={id} look={{ ...PLAIN, filter }} />
                  <span className="max-w-full text-center leading-tight break-words hyphens-auto">{name}</span>
                </button>
              )
            })}
          </div>
          {look.filter !== 'original' && (
            <LookSlider label={t('edit.photo.strength')} min={0} value={look.strength} onLive={(strength) => onLive({ strength })} onDone={onLiveDone} testId="image-strength" />
          )}
        </>
      )}
      {tab === 'adjust' && (
        <>
          {ADJUST_GROUPS.map((group) => (
            <div key={group.key} className="flex flex-col gap-2 border-t border-ink-700 pt-2 first:border-t-0 first:pt-0">
              <h4 className="m-0 text-[12px] font-semibold text-mist-300">{t(`edit.photo.groups.${group.key}`)}</h4>
              {group.fields.map((key) => (
                <LookSlider
                  key={key}
                  label={t(key === 'brightness' || key === 'contrast' || key === 'saturation' ? `workbench.image.${key}` : `edit.photo.${key}`)}
                  min={key === 'sharpness' || key === 'blur' ? 0 : -100}
                  value={valueOf(key)}
                  onLive={(value) => onLive(patchOf(key, value))}
                  onDone={onLiveDone}
                  testId={`image-${key}`}
                />
              ))}
              {group.key === 'color' && (
                <label className="flex items-center gap-2 text-[13px] text-mist-200">
                  <Check checked={look.grayscale} onChange={(value) => onChange({ grayscale: value })} data-testid="image-grayscale" />
                  {t('workbench.image.grayscale')}
                </label>
              )}
            </div>
          ))}
          <button
            type="button"
            className="nn-btn nn-btn-ghost w-full"
            disabled={!adjusted}
            onClick={() => onChange({ brightness: 0, contrast: 0, saturation: 0, grayscale: false, adjust: undefined })}
            data-testid="image-reset"
          >
            {t('workbench.image.reset')}
          </button>
        </>
      )}
      {tab === 'duotone' && (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              aria-pressed={!duotone}
              onClick={() => onChange({ duotone: undefined })}
              className={'flex min-w-0 flex-col items-center gap-1 rounded-[9px] p-1 text-[11.5px] ' + (!duotone ? 'nn-chosen font-semibold' : 'text-mist-200 hover:bg-ink-800')}
              data-testid="duotone-none"
            >
              <LookPreview id={id} look={PLAIN} />
              <span className="max-w-full text-center leading-tight break-words hyphens-auto">{t('edit.photo.duotoneNone')}</span>
            </button>
            {DUOTONES.map((tone, index) => {
              const on = !!duotone && duotone.dark === tone.dark && duotone.light === tone.light
              return (
                <button
                  key={index}
                  type="button"
                  aria-pressed={on}
                  title={t('edit.photo.duotoneOf', { dark: tone.dark, light: tone.light })}
                  aria-label={t('edit.photo.duotoneOf', { dark: tone.dark, light: tone.light })}
                  onClick={() => onChange({ duotone: { ...tone } })}
                  className={'flex min-w-0 flex-col items-center gap-1 rounded-[9px] p-1 ' + (on ? 'nn-chosen' : 'hover:bg-ink-800')}
                  data-testid={`duotone-${index}`}
                >
                  <LookPreview id={id} look={{ ...PLAIN, duotone: tone }} />
                  <span className="flex h-2 w-full overflow-hidden rounded-full" aria-hidden>
                    <span className="flex-1" style={{ background: tone.dark }} />
                    <span className="flex-1" style={{ background: tone.light }} />
                  </span>
                </button>
              )
            })}
          </div>
          {duotone && (
            <div className="flex flex-col gap-2">
              <span className="text-[11.5px] font-semibold text-mist-500">{t('edit.photo.duotoneDark')}</span>
              <ColorInput value={duotone.dark} label={t('edit.photo.duotoneDark')} onChange={(dark) => onChange({ duotone: { ...duotone, dark } })} testId="duotone-dark" />
              <span className="text-[11.5px] font-semibold text-mist-500">{t('edit.photo.duotoneLight')}</span>
              <ColorInput value={duotone.light} label={t('edit.photo.duotoneLight')} onChange={(light) => onChange({ duotone: { ...duotone, light } })} testId="duotone-light" />
            </div>
          )}
        </>
      )}
    </Group>
  )
}

/** "Rand" with kind, width and colour, as for shapes. */
export function BorderGroup({ element, onChange }: { element: Element; onChange: (patch: Partial<Element>) => void }) {
  const { t } = useTranslation()
  const stroke = strokeOf(element)
  const set = (patch: Partial<Stroke> | null) => {
    if (!patch) return onChange({ stroke: undefined })
    onChange({ stroke: { ...(stroke ?? { color: INK, width: 2, style: 'solid' }), ...patch } })
  }
  return (
    <Group title={t('workbench.shape.border')} testId="border">
      <div className="grid grid-cols-[1fr_96px] items-end gap-2.5">
        <select
          className="h-9 rounded-[8px] border border-ink-700 bg-ink-850 px-2 text-[13px] text-mist-100"
          value={stroke ? stroke.style : 'none'}
          aria-label={t('workbench.shape.border')}
          onChange={(event) => (event.target.value === 'none' ? set(null) : set({ style: event.target.value as Stroke['style'], width: stroke?.width || 2 }))}
          data-testid="border-style"
        >
          <option value="none">{t('workbench.shape.borderNone')}</option>
          <option value="solid">{t('workbench.shape.solid')}</option>
          <option value="dashed">{t('workbench.shape.dashed')}</option>
          <option value="dotted">{t('workbench.shape.dotted')}</option>
        </select>
        <NumberField label={t('workbench.shape.width')} value={stroke?.width ?? 0} suffix="px" digits={0} min={0} max={200} onCommit={(width) => (width > 0 ? set({ width }) : set(null))} testId="border-width" />
      </div>
      {stroke && <ColorInput value={stroke.color} label={t('workbench.shape.borderColor')} onChange={(color) => set({ color })} testId="border-color" />}
    </Group>
  )
}

/** "Bild". */
export function ImageProps({
  design,
  element,
  elements,
  onChange,
  onLive,
  onLiveDone,
  onCrop,
  background,
  onBackground,
  onDetach,
  eraser,
  onEraser,
  children,
}: {
  /** "Radierer": on while it is not null; the surface wipes the image then. */
  eraser?: EraserState | null
  onEraser?: (change: EraserChange) => void
  design: string
  element: Element
  elements: Element[]
  onChange: (patch: Partial<Element>) => void
  onLive: (patch: Partial<Element>) => void
  onLiveDone: () => void
  onCrop: () => void
  /** The image fills the page, locked ("Vom Hintergrund lösen" instead of "Als Hintergrund festlegen"). */
  background: boolean
  onBackground: () => void
  onDetach: () => void
  /** More settings under the head (the letters of a frame of letters). */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const id = typeof element.image === 'string' ? element.image : ''
  const pixels = Array.isArray(element.pixels) ? (element.pixels as number[]) : null
  const frame = element.type === 'frame'
  return (
    <div className="flex flex-col gap-[13px]">
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="m-0 truncate text-[15px] font-bold text-mist-100">{frame ? t('workbench.frame.title') : t('workbench.image.title')}</h2>
          <span className="shrink-0 text-xs text-mist-500" data-testid="layer-of">
            {t('workbench.layer', layerOf(elements, element.id))}
          </span>
        </div>
        {pixels && (
          <span className="truncate text-[12.5px] text-mist-400" title={element.name} data-testid="image-size">
            {t('workbench.image.size', { name: element.name || t('workbench.image.title'), w: pixels[0], h: pixels[1] })}
          </span>
        )}
      </div>
      {children}
      {id && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="nn-btn nn-btn-ghost" onClick={onCrop} data-testid="image-crop">
            {t('workbench.image.crop')}
          </button>
          <RemoveBackgroundButton design={design} element={element} />
        </div>
      )}
      {id && <BackgroundState design={design} element={element} onOriginal={() => onChange({ image: element.original as string, original: undefined })} />}
      {id && isOrigin(element.origin) && <OriginGroup origin={element.origin} show={element.showCredit !== false} onShow={(showCredit) => onChange({ showCredit })} />}
      {id && (
        <div className="grid grid-cols-1 gap-1.5">
          {background ? (
            <button type="button" className="nn-btn nn-btn-ghost w-full" onClick={onDetach} data-testid="image-detach">
              <ImageOff className="h-4 w-4" aria-hidden />
              {t('edit.photo.detach')}
            </button>
          ) : (
            <button type="button" className="nn-btn nn-btn-ghost w-full" onClick={onBackground} data-testid="image-background">
              <ImageDown className="h-4 w-4" aria-hidden />
              {t('edit.photo.background')}
            </button>
          )}
        </div>
      )}
      {id && <PhotoEditor id={id} element={element} onChange={onChange} onLive={onLive} onLiveDone={onLiveDone} eraser={eraser} onEraser={onEraser} />}
      {!frame && (
        <div className="grid grid-cols-1 gap-1.5">
          <button type="button" aria-pressed={!!element.flipX} className={'nn-btn nn-btn-ghost justify-start px-3 text-[12.5px] ' + (element.flipX ? 'nn-chosen' : '')} onClick={() => onChange({ flipX: !element.flipX })} data-testid="image-flip-x">
            <FlipHorizontal2 className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate">{t('workbench.image.flipX')}</span>
          </button>
          <button type="button" aria-pressed={!!element.flipY} className={'nn-btn nn-btn-ghost justify-start px-3 text-[12.5px] ' + (element.flipY ? 'nn-chosen' : '')} onClick={() => onChange({ flipY: !element.flipY })} data-testid="image-flip-y">
            <FlipVertical2 className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate">{t('workbench.image.flipY')}</span>
          </button>
        </div>
      )}
      {!frame && (
        <NumberField label={t('workbench.image.corners')} value={typeof element.radius === 'number' ? element.radius : 0} suffix="px" digits={0} min={0} max={5000} onCommit={(radius) => onChange({ radius })} testId="image-corners" />
      )}
      <BorderGroup element={element} onChange={onChange} />
    </div>
  )
}
