/**
 * One mockup on a page of its own: the photo large, and beside it what goes onto its surface: a picture uploaded or
 * dropped onto the photo, one of "Meine Bilder", or a page of one of the person's designs (drawn as a picture). The
 * light and shade of the photo can be left off. "Herunterladen" gives the mockup as a PNG in the size of the photo,
 * "Im Design verwenden" a new design in that size with the mockup on its page.
 */
import { ArrowLeft, Download, ImageUp, LayoutGrid, Images, Eraser } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'

import { problemText } from '../../lib/errors'
import { useTitle } from '../../lib/title'
import { Checkbox } from '../../vendor/nexui/Field'
import { SearchField } from '../../vendor/nexui'
import { designsApi, imagesApi, requestId, type DesignSummary, type ImageInfo } from '../api'
import { save } from '../download/choice'
import { blobOf, pagePicture, prepare } from '../download/render'
import { newId, pagePx, type Element } from '../model'
import { PagePreview } from '../Preview'
import { imageUrl, onAssets } from '../render/assets'
import { drawElement } from '../render/draw'
import { mockupOf, surfaceAt, withContent, type MockupContent } from '../render/mockup'
import { designsChanged } from '../store'
import { selectionPicture } from '../workbench/selectionPicture'
import { filled, mockupElement, named, photoPixels, scenes, type Scene } from './scenes'

type Source = 'upload' | 'images' | 'designs'

/** The longest side of a design page drawn for a surface: sharp on the photo, not larger than needed. */
const PAGE_SIDE = 2400
/** The preview is drawn at most this wide; the browser scales it to the room there is. */
const PREVIEW_SIDE = 1600

/** A design's page drawn as a PNG and kept as a picture of the account (out of "Meine Bilder"). */
async function pageAsImage(design: DesignSummary, index: number): Promise<ImageInfo> {
  const full = await designsApi.read(design.id)
  const page = full.document.pages[index]
  if (!page) throw new Error('page')
  const size = pagePx(full.document.format)
  const width = Math.round(size.width * Math.min(PAGE_SIDE / size.width, PAGE_SIDE / size.height))
  const images = await prepare([page])
  const blob = await blobOf(pagePicture(page, size, width, images, { transparent: false, white: true }), 'image/png')
  return imagesApi.uploadHidden(blob, `${design.name}.png`)
}

function Preview({ element, onDrop, dropping, setDropping }: { element: Element; onDrop: (files: File[], surface: number) => void; dropping: boolean; setDropping: (on: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [pw, ph] = photoPixels(element)
  const k = Math.min(1, PREVIEW_SIDE / pw)
  const draw = useCallback(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.scale(k, k)
    drawElement(ctx, element, { quality: 'display', editing: false })
  }, [element, k])
  useEffect(() => {
    draw()
    return onAssets(draw)
  }, [draw])

  const surfaceUnder = (event: DragEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    return surfaceAt(element, ((event.clientX - box.left) / box.width) * element.width, ((event.clientY - box.top) / box.height) * element.height)
  }
  return (
    <canvas
      ref={canvas}
      width={Math.round(pw * k)}
      height={Math.round(ph * k)}
      className={'block h-auto max-h-[calc(100vh-150px)] w-auto max-w-full rounded-[10px] shadow-lg ' + (dropping ? 'outline-3 outline-accent-500' : '')}
      data-testid="mockup-preview"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        setDropping(true)
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDropping(false)
        const files = Array.from(event.dataTransfer.files)
        if (files.length) onDrop(files, surfaceUnder(event))
      }}
    />
  )
}

export function MockupView() {
  const { key = '' } = useParams()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [scene, setScene] = useState<Scene | null | undefined>(undefined)
  const [element, setElement] = useState<Element | null>(null)
  const [at, setAt] = useState(0)
  const [source, setSource] = useState<Source>('upload')
  const [busy, setBusy] = useState<'' | 'content' | 'download' | 'design'>('')
  const [problem, setProblem] = useState('')
  const [dropping, setDropping] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const name = scene ? named(scene.name, i18n.language) : ''
  useTitle(name || t('mockups.title'))

  useEffect(() => {
    let alive = true
    scenes().then(
      (list) => {
        if (!alive) return
        const found = list.scenes.find((one) => one.key === key) ?? null
        setScene(found)
        if (found) {
          const [w, h] = photoPixels(found.element)
          setElement(mockupElement(found.element, { width: w, height: h }, 1))
        }
      },
      (error) => alive && setProblem(problemText(error)),
    )
    return () => {
      alive = false
    }
  }, [key])

  const mockup = useMemo(() => (element ? mockupOf(element) : null), [element])
  const content = mockup?.surfaces[at]?.content ?? null

  /** Puts content onto surface ``surface`` once it is ready; one step at a time, its problem said. */
  const place = async (making: () => Promise<MockupContent>, surface = at) => {
    if (busy) return
    setBusy('content')
    setProblem('')
    try {
      const made = await making()
      setElement((now) => (now ? filled(now, surface, made) : now))
      setAt(surface)
    } catch (error) {
      setProblem(problemText(error))
    } finally {
      setBusy('')
    }
  }
  const asImage = (info: ImageInfo): MockupContent => ({ kind: 'image', image: info.id, pixels: [info.width, info.height] })
  const upload = (files: File[], surface = at) => {
    const file = files.find((one) => one.type.startsWith('image/'))
    if (!file) {
      setProblem(t('mockups.notImage'))
      return
    }
    void place(async () => asImage(await imagesApi.upload(file, file.name)), surface < 0 ? at : surface)
  }

  const download = async () => {
    if (!element || busy) return
    setBusy('download')
    setProblem('')
    try {
      const blob = await selectionPicture([element])
      if (!blob) throw new Error('picture')
      save(blob, `${name || 'mockup'}.png`)
    } catch (error) {
      setProblem(problemText(error))
    } finally {
      setBusy('')
    }
  }

  const makeDesign = async () => {
    if (!element || busy) return
    setBusy('design')
    setProblem('')
    try {
      const made = await designsApi.create({ name: name || 'Mockup', folder_id: null, request_id: requestId(), format_key: null, width: element.width, height: element.height, unit: 'px', elements: [{ ...element, id: newId('e') }] })
      designsChanged()
      navigate(`/design/${made.id}`)
    } catch (error) {
      setProblem(problemText(error))
      setBusy('')
    }
  }

  if (scene === null) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-3 p-10 text-center" data-testid="mockup-missing">
        <h1 className="m-0 text-lg font-semibold text-mist-100">{t('mockups.missing')}</h1>
        <button type="button" className="nn-btn nn-btn-ghost" onClick={() => navigate('/mockups')}>
          {t('mockups.back')}
        </button>
      </div>
    )
  }

  const tab = (value: Source, icon: typeof ImageUp, label: string) => {
    const Icon = icon
    const chosen = source === value
    return (
      <button type="button" role="tab" aria-selected={chosen} onClick={() => setSource(value)} className={'flex flex-1 items-center justify-center gap-1 rounded-[8px] px-1.5 py-1.5 text-[12.5px] font-semibold whitespace-nowrap ' + (chosen ? 'bg-ink-700 text-mist-100' : 'text-mist-400 hover:text-mist-100')} data-testid={`mockup-source-${value}`}>
        <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden />
        {label}
      </button>
    )
  }

  return (
    <div className="flex min-h-full flex-col px-6 py-5 md:px-10" data-testid="mockup-view">
      <div className="flex items-center gap-3">
        <button type="button" className="nn-btn nn-btn-ghost flex items-center gap-1.5" onClick={() => navigate('/mockups')} data-testid="mockup-back">
          <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden />
          {t('mockups.back')}
        </button>
        <h1 className="m-0 min-w-0 truncate text-xl font-bold tracking-[-0.02em] text-mist-100">{name}</h1>
      </div>
      <div className="mt-4 flex flex-1 flex-col gap-6 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 items-start justify-center">
          {element ? <Preview element={element} onDrop={upload} dropping={dropping} setDropping={setDropping} /> : <div className="aspect-[4/3] w-full max-w-[900px] animate-pulse rounded-[10px] bg-ink-800" />}
        </div>
        <aside className="nn-card flex w-full shrink-0 flex-col gap-4 p-4 lg:w-[340px]" aria-label={t('mockups.panel')}>
          {mockup && mockup.surfaces.length > 1 && (
            <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={t('mockups.surfaces')}>
              {mockup.surfaces.map((_, index) => (
                <button key={index} type="button" role="radio" aria-checked={at === index} onClick={() => setAt(index)} className={'h-8 rounded-full border px-3 text-sm ' + (at === index ? 'border-accent-500 nn-chosen' : 'border-ink-700 text-mist-300 hover:bg-ink-800')} data-testid={`mockup-surface-${index}`}>
                  {t('mockups.surface', { n: index + 1 })}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-1 rounded-[10px] bg-ink-800 p-1" role="tablist" aria-label={t('mockups.source')}>
            {tab('upload', ImageUp, t('mockups.sources.upload'))}
            {tab('images', Images, t('mockups.sources.images'))}
            {tab('designs', LayoutGrid, t('mockups.sources.designs'))}
          </div>
          <input
            ref={input}
            type="file"
            accept="image/*"
            hidden
            data-testid="mockup-file"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? [])
              event.target.value = ''
              if (files.length) upload(files)
            }}
          />
          {source === 'upload' && (
            <div className="flex flex-col items-center gap-2 rounded-[12px] border border-dashed border-ink-600 px-4 py-6 text-center">
              <button type="button" className="nn-btn nn-btn-accent" onClick={() => input.current?.click()} disabled={!!busy} data-testid="mockup-upload">
                {t('mockups.upload')}
              </button>
              <p className="m-0 text-xs text-mist-400">{t('mockups.dropHint')}</p>
            </div>
          )}
          {source === 'images' && <MyImages onPick={(info) => void place(async () => asImage(info))} disabled={!!busy} />}
          {source === 'designs' && <MyDesigns onPick={(design, index) => void place(async () => asImage(await pageAsImage(design, index)))} disabled={!!busy} />}
          {busy === 'content' && (
            <p className="m-0 text-sm text-mist-300" role="status" data-testid="mockup-busy">
              {t('mockups.placing')}
            </p>
          )}
          {problem && (
            <p className="m-0 text-sm text-bad-500" role="alert" data-testid="mockup-problem">
              {problem}
            </p>
          )}
          {content && (
            <button type="button" className="nn-btn nn-btn-ghost flex items-center justify-center gap-1.5" onClick={() => setElement((now) => (now ? withContent(now, at, null) : now))} disabled={!!busy} data-testid="mockup-clear">
              <Eraser className="h-4 w-4" strokeWidth={1.8} aria-hidden />
              {t('mockups.clear')}
            </button>
          )}
          <Checkbox label={t('mockups.lighting')} checked={mockup?.lighting ?? true} onChange={(on) => setElement((now) => (now ? { ...now, lighting: on } : now))} testId="mockup-lighting" />
          <div className="flex flex-col gap-2 border-t border-ink-700 pt-4">
            <button type="button" className="nn-btn nn-btn-accent flex items-center justify-center gap-1.5" onClick={() => void download()} disabled={!element || !!busy} data-testid="mockup-download">
              <Download className="h-4 w-4" strokeWidth={2} aria-hidden />
              {busy === 'download' ? t('mockups.downloading') : t('mockups.downloadShort')}
            </button>
            <button type="button" className="nn-btn nn-btn-ghost" onClick={() => void makeDesign()} disabled={!element || !!busy} data-testid="mockup-use">
              {busy === 'design' ? t('mockups.making') : t('mockups.useInDesign')}
            </button>
          </div>
        </aside>
      </div>
    </div>
  )
}

/** "Meine Bilder": the account's pictures, newest first. */
function MyImages({ onPick, disabled }: { onPick: (info: ImageInfo) => void; disabled: boolean }) {
  const { t } = useTranslation()
  const [items, setItems] = useState<ImageInfo[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    imagesApi.list(0, 60).then(
      (found) => alive && setItems(found.items),
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [])
  if (failed) return <p className="m-0 text-sm text-bad-500">{t('mockups.imagesFailed')}</p>
  if (!items) return <div className="h-40 animate-pulse rounded-[10px] bg-ink-800" />
  if (!items.length) return <p className="m-0 text-sm text-mist-400">{t('mockups.noImages')}</p>
  return (
    <div className="grid max-h-[340px] grid-cols-3 gap-2 overflow-y-auto" data-testid="mockup-images">
      {items.map((info) => (
        <button key={info.id} type="button" disabled={disabled} onClick={() => onPick(info)} className="aspect-square overflow-hidden rounded-[8px] bg-ink-800 hover:ring-2 hover:ring-accent-500" aria-label={info.name} title={info.name} data-testid="mockup-image">
          <img src={imageUrl(info.id, 'thumb')} alt="" draggable={false} loading="lazy" className="h-full w-full object-cover" />
        </button>
      ))}
    </div>
  )
}

/** The account's designs, found by name; a design with several pages asks which one. */
function MyDesigns({ onPick, disabled }: { onPick: (design: DesignSummary, page: number) => void; disabled: boolean }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<DesignSummary[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState<DesignSummary | null>(null)
  useEffect(() => {
    let alive = true
    const timer = window.setTimeout(
      () =>
        designsApi.list({ q: query.trim() || undefined, sort: 'updated', limit: 30 }).then(
          (found) => alive && (setItems(found.items), setFailed(false)),
          () => alive && setFailed(true),
        ),
      query ? 200 : 0,
    )
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [query])

  if (open) {
    return (
      <div className="flex flex-col gap-2" data-testid="mockup-pages">
        <button type="button" className="flex items-center gap-1.5 self-start text-sm text-mist-300 hover:text-mist-100" onClick={() => setOpen(null)}>
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          {open.name}
        </button>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: open.pages }, (_, index) => (
            <button key={index} type="button" disabled={disabled} onClick={() => onPick(open, index)} className="h-8 rounded-full border border-ink-700 px-3 text-sm text-mist-300 hover:bg-ink-800" data-testid="mockup-page">
              {t('mockups.page', { n: index + 1 })}
            </button>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <SearchField value={query} onValue={setQuery} label={t('mockups.findDesign')} size="sm" testId="mockup-design-search" />
      {failed && <p className="m-0 text-sm text-bad-500">{t('designs.loadFailed.designs')}</p>}
      {!items && !failed && <div className="h-40 animate-pulse rounded-[10px] bg-ink-800" />}
      {items && !items.length && <p className="m-0 text-sm text-mist-400">{t('mockups.noDesigns')}</p>}
      {items && items.length > 0 && (
        <div className="grid max-h-[340px] grid-cols-2 gap-2 overflow-y-auto" data-testid="mockup-designs">
          {items.map((design) => (
            <button key={design.id} type="button" disabled={disabled} onClick={() => (design.pages > 1 ? setOpen(design) : onPick(design, 0))} className="flex flex-col overflow-hidden rounded-[8px] bg-ink-800 text-left hover:ring-2 hover:ring-accent-500" aria-label={design.name} data-testid="mockup-design">
              <div className="flex h-[84px] items-center justify-center p-1.5">{design.preview && <PagePreview {...design.preview} className="h-full w-full" />}</div>
              <span className="truncate px-2 pb-1.5 text-xs text-mist-300">{design.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
