/**
 * The workbench: one design on its own page,
 * without the sidebar. The head with the way back, the saving state and the buttons; the tools on the left, the surface
 * in the middle with the pages under it, the properties on the right (there "Seiten" while nothing is chosen). Under
 * 1100 px the side parts fold away and come when a tool or an element is chosen; a smaller window scrolls the whole
 * workbench. On a phone (the device, not the size of the window) "Ansehen" shows instead. Every step goes into the
 * history and, a moment later, to the server (`Saver`).
 */
import { History, Keyboard, MessageSquare, Redo2, Search, Undo2, WifiOff, HardDrive } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom'

import { ApiError } from '../../api/client'
import { LogoMark } from '../../components/Logo'
import type { MenuAnchor } from '../../components/Menu'
import { SessionDialog } from '../../components/SessionDialog'
import { problemText } from '../../lib/errors'
import { offlineNow, phoneDevice } from '../../lib/phone'
import { useTitle } from '../../lib/title'
import { onWaiting } from '../../state/account'
import { useAccountId } from '../../state/auth'
import { Dialog } from '../../components/Dialog'
import { CrashPage, ErrorBoundary } from '../../components/ErrorBoundary'
import { designsApi, isOwn, mayEdit, mayShare, versionsApi, type DesignFull, type FormatChoice, type LockState, type Preview, type VersionItem } from '../api'
import { NameDialog } from '../dialogs'
import { DownloadDialog } from '../download/DownloadDialog'
import { FormatDialog } from '../FormatDialog'
import { Present } from '../Present'
import { isHiddenPage, shownPages, startAmong } from '../hidden'
import { formatLine } from '../formats'
import { GRID_STEP, pagePx, PX_PER, type DesignDocument, type Element, type Page } from '../model'
import { knowPages, mockupOf, surfaceFrame, withContent } from '../render/mockup'
import { fontsLoaded, onAssets } from '../render/assets'
import { applyFonts, recolor, textsOf } from './colors'
import { comboElements, comboFonts, type Combo } from './combos'
import { PhotoColorsContext, usePhotoColors } from './photoColors'
import { applyStyle, pickStyle, styleKind, type CopiedStyle } from './styleCopy'
import { StylesGroup } from './StylePanels'
import { backgroundOf, firstColor, lettersRatio, strokeOf } from '../render/draw'
import { canRound, cornersOf, cornersPatch } from '../render/corners'
import { grownForText, hasShapeText, holdsText, shapeTextField, takesText, withShapeText, withoutShapeText } from '../render/shapeText'
import { lineEnd, swappedEnds } from '../render/lines'
import { frameSpec, lettersOf } from '../render/frames'
import { listFields, listKind, nextList, plainText, sameList, styleAll, styleAt, textOf, type TextStyle } from '../render/text'
import { useShareTexts } from '../../vendor/nexteilen'
import { ShareFor } from '../sharing/Share'
import { designsChanged } from '../store'
import * as toasts from '../toastStore'
import { DesignName } from './DesignName'
import { showToast } from '../toastStore'
import { commentsApi, openCounts, type CommentThread } from '../comments/api'
import { CommentsSide } from '../comments/CommentsSide'
import { Canvas } from './Canvas'
import { CANVA_FAMILIES, isCanva, readCanva, skippedLine, type CanvaReport } from './canva'
import { CanvaPanel } from './CanvaPanel'
import { fontListing } from './fontData'
import * as ops from './ops'
import { draggedImage, withDropped, type Dragged } from './dragged'
import { canSwap, swapShape } from './formen'
import { Overview, PageMenu, PageStrip, type PageAction } from './Pages'
import { designColors } from './controls'
import { IconButton, PagesSide, Properties, Toolbar, ToolSide } from './Panels'
import { FindSide } from './FindSide'
import { replaceHits, type Hit } from './findReplace'
import { TextEditor, type TextEditorHandle, type TextSelection } from './TextEditor'
import { FontSide, sizeFactor, TextProps, TextSide } from './TextPanels'
import { ContextBar, ElementMenu, FloatingBar, stepSize, type ElementAction, type TextBar } from './Bars'
import { BrandSide, BrandTexts } from '../brands/BrandSide'
import { newBasic, newChart, newFrame, newFrameOf, newIcon, newImage, newLibrary, newLine, newLineOf, newQr, newStroke, newTable } from './make'
import { cellField, TableOverlay, TableProps, TableSide, type TableAction } from './TablePanels'
import { cellAt, clipboardTable, deleteCols, deleteRows, insertCol, insertRow, patchCells, setLines, tableLayout, tableOf, withTable, type CellRange, type TableFields } from '../render/table'
import { ERASER_START, IMAGE_DRAG, ImageProps, ImagesSide, type EraserChange, type EraserState } from './ImagePanels'
import { EraseOverlay } from './EraseOverlay'
import { eraseOf } from '../render/erase'
import { CropEditor, coverCrop } from './CropEditor'
import { pastedName, uploadOne } from './uploads'
import { landed, type Aim } from './arrive'
import type { ImageInfo } from '../api'
import { ShapesSide } from './ElementsSide'
import { LINE_PRESETS } from './elements'
import { galleryItem, itemName, madeElement } from './gallery'
import { galleryFrame } from './gallery/frameData'
import { FORMS } from './gallery/formData'
import { ChartProps, IconProps } from './ChartPanels'
import { StickerProps } from '../stickers/StickerPanel'
import { PathHandles, PathRecorder } from './PathOverlay'
import { pathOf } from '../present/motionPath'
import { iconByName, iconLabel, loadIcons } from './iconData'
import { CHART_PRESETS, chartOf } from '../render/chart'
import { gridLayout, gridOfSelection, newGrid, relayoutGrid } from './grids'
import { GridGroup, ShortcutsDialog, ViewOptions } from './RestPanels'
import { asksForFind, asksForShortcuts, plainKeysFree, shortcutText, type KeyName } from './shortcuts'
import { selectionDownloader } from './selectionPicture'
import { typingEnd } from './typingEnd'
import { fileName } from '../download/files'
import { iconLook } from '../render/icons'
import { bleedOf, safeMargin } from './marks'
import { guidesOf, hasGuides } from './guides'
import { linkText } from './links'
import { AnimatePanel } from './AnimatePanel'
import { Player } from './Player'
import { clockText, elementAnimationOf, moves, NO_ANIMATION, showOf, storedAnimation, timeline } from '../present/animation'
import { PEN_START, type DrawTool, type PenSetting } from './pens'
import { DrawSide, LettersGroup, LineProps, lineWidthPatch, QrDialog, QrProps, SHAPE_DRAG, ShapeProps, StrokeProps, type ShapeChoice } from './ShapePanels'
import { shapeDef } from '../shapes/registry'
import type { Look } from '../shapes/library/looks'
import { leaveAnswer } from './leaveAnswer'
import { Saver, type SaveState } from './saver'
import { BEAT_MS, browserBeats, browserShelf, dropAll, goneWindows, KeptChanges, keptKey, offered, rescueChoice, sweep, type Kept } from './rescue'
import { OlderProps, VersionsSide, ViewOnlyProps } from './VersionPanels'
import { shortDate, versionTime } from './versions'
import { Phone, PhoneOffline, PhoneSkeleton } from './Phone'
import { TOOLS, type Tool } from './tools'
import { TemplatesSide } from '../gallery/TemplatesSide'
import { PhotosSide } from '../photos/PhotosSide'
import { STOCK_DRAG, takeStock } from '../photos/stock'
import { creditsDropped, syncCredits } from '../photos/origin'
import { cancelCut, cancelDesign, cutRows, onCutDone, type CutDone } from '../background/queue'
import { fitView, zoomedAt, type View } from './view'
import { AiSide, type AiTarget } from '../ai/AiSide'
import { AiMarks } from '../ai/AiMarks'
import { accessOf, aiApi } from '../ai/api'
import { applyFill, fillable, findText, hasTextFields, replaceRange, withText, type FillField } from '../ai/text'
import type { AiState } from '../../vendor/nexki'
import { canReroll, graphicColors, isGraphic, recolored, rerolled } from '../graphics/element'

const CLIPBOARD = 'nexdesign.clipboard'
const CLIPBOARD_TYPE = 'application/x-nexdesign-elements'
const HISTORY = 200

type Step = { doc: DesignDocument; page: number; selection: string[] }
type History = { doc: DesignDocument; past: Step[]; future: Step[] }

function useWindowSize(): { width: number; height: number } {
  const read = () => `${window.innerWidth}x${window.innerHeight}`
  const raw = useSyncExternalStore(
    (listener) => {
      window.addEventListener('resize', listener)
      return () => window.removeEventListener('resize', listener)
    },
    read,
  )
  const [width, height] = raw.split('x').map(Number)
  return { width, height }
}

function coarsePointer(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
}

function typing(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  if (!element) return false
  return element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName)
}

export function Workbench() {
  const { id = '' } = useParams()
  // On a phone only "Ansehen", without a lock. Decided once by the device: resizing or zooming a window never takes an
  // open workbench (its history, its choice) away.
  const [phone] = useState(phoneDevice)
  return phone ? <PhoneLoader key={id} id={id} /> : <Loader key={id} id={id} />
}

/** "Ansehen" on a phone: the last saved state, read without taking the lock. Without a network it
 * says so instead of staying empty, and tries again once the network is back. */
function PhoneLoader({ id }: { id: string }) {
  const [design, setDesign] = useState<DesignFull | null | 'missing' | 'offline'>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let alive = true
    let timer: number | undefined
    const load = () => {
      designsApi.read(id).then(
        (found) => alive && setDesign(found),
        (error) => {
          if (!alive) return
          if (error instanceof ApiError && (error.status === 404 || error.status === 403 || error.status === 422)) setDesign('missing')
          else if (offlineNow()) setDesign('offline')
          else timer = window.setTimeout(load, 3000)
        },
      )
    }
    load()
    const again = () => setAttempt((count) => count + 1)
    window.addEventListener('online', again)
    return () => {
      alive = false
      window.clearTimeout(timer)
      window.removeEventListener('online', again)
    }
  }, [id, attempt])
  // A sign-in that ran out shows the sign-in dialog of the accounts module here too.
  return (
    <>
      {design === 'missing' ? <Missing /> : design === 'offline' ? <PhoneOffline retry={() => setAttempt((count) => count + 1)} /> : !design ? <PhoneSkeleton /> : <Phone design={design} doc={design.document} />}
      <SessionDialog />
    </>
  )
}

/** How often "Im Design ändern" asks again when the design changed while the server adapted it. */
const ADAPT_TRIES = 3

const mounted = new Map<string, number>()

/** One id per open workbench: the server knows by it which window edits. */
function newSession(): string {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  return 'wb-' + Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function Loader({ id }: { id: string }) {
  const [design, setDesign] = useState<DesignFull | null | 'missing'>(null)
  const [lock, setLock] = useState<LockState | null>(null)
  const [tool, setTool] = useState<Tool | null>(null)
  const [singleKeys, setSingleKeys] = useState(true)
  const [session] = useState(newSession)
  // The state the workbench showed last, for "Stand als Kopie sichern" when it can draw no more.
  const heldRef = useRef<DesignDocument | null>(null)
  // The name as renamed in the head, for the copy of the crash page.
  const nameRef = useRef('')
  // Set once the workbench could draw no more: then nothing goes to the server (the state may be what broke it).
  const crashedRef = useRef(false)
  // Changes of a window that is gone and never reached the server, kept in this browser (undefined while it looks).
  const account = useAccountId()
  const [kept, setKept] = useState<Offered | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    const done = (found: Offered | null) => alive && setKept((now) => (now === undefined ? found : now))
    // Old entries nobody took go first.
    void sweep(browserShelf, account)
      .catch(() => undefined)
      .then(() => offered(browserShelf, account, id, session))
      .then(done, () => done(null))
    // A browser that does not answer does not keep the workbench closed.
    const timer = window.setTimeout(() => done(null), 3000)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [id, account, session])
  useEffect(() => {
    let alive = true
    let timer: number | undefined
    const load = () => {
      designsApi.read(id).then(
        (found) => {
          if (!alive) return
          // A window of this browser that is gone may still hold the lock (it left without a network): it gives the
          // lock up first, so this window edits and offers what that one kept. Only its own lock goes.
          const freed = goneWindows(browserShelf, account, id, session).then((windows) => Promise.all(windows.map((window) => versionsApi.release(id, window))))
          const waited = Promise.race([freed, new Promise((resolve) => window.setTimeout(resolve, 3000))]).catch(() => undefined)
          // Edit or only look; without an answer the window edits, saving takes the lock.
          void waited.then(() => versionsApi.open(id, session)).then(
            (state) => {
              if (!alive) return
              setLock(state)
              setDesign(found)
            },
            () => {
              if (!alive) return
              setLock({ mode: 'edit', holder: null, trashed_by: null, revision: found.revision })
              setDesign(found)
            },
          )
        },
        (error) => {
          if (!alive) return
          if (error instanceof ApiError && (error.status === 404 || error.status === 403 || error.status === 422)) {
            setDesign('missing')
            // Kept changes of a design that is not there any more have nowhere to go.
            if (error.status === 404) void dropAll(browserShelf, account, id)
          }
          // No server for now: the placeholders stay and it tries again.
          else timer = window.setTimeout(load, 3000)
        },
      )
    }
    load()
    designsApi.prefs().then(
      (prefs) => {
        if (!alive) return
        setTool((TOOLS as readonly string[]).includes(prefs.tool) ? (prefs.tool as Tool) : 'templates')
        setSingleKeys(prefs.single_keys !== false)
      },
      () => alive && setTool('templates'),
    )
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [id, session, account])
  if (design === 'missing') return <Missing />
  if (!design || !tool || !lock || kept === undefined) return <Skeleton />
  // A new, empty design opens with "Vorlagen", every other with the tool chosen last.
  const fresh = design.revision <= 1 && design.document.pages.length === 1 && design.document.pages[0].elements.length === 0
  return (
    <ErrorBoundary onCrash={() => (crashedRef.current = true)} fallback={() => <WorkbenchCrash design={design} name={nameRef.current || design.name} heldRef={heldRef} />}>
      <Editor design={design} firstTool={fresh ? 'templates' : tool} firstLock={lock} session={session} kept={kept} heldRef={heldRef} nameRef={nameRef} crashedRef={crashedRef} singleKeys={singleKeys} />
    </ErrorBoundary>
  )
}

/** The workbench could not be drawn on: "Neu laden" (what was not saved is offered then) or the state shown last as
 * a copy, "{Name} (Kopie)". */
function WorkbenchCrash({ design, name, heldRef }: { design: DesignFull; name: string; heldRef: { current: DesignDocument | null } }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const copy = async () => {
    if (busy || !heldRef.current) return
    setBusy(true)
    setProblem('')
    try {
      const copyName = t('designs.copyName', { name })
      await designsApi.copy(design.id, copyName, newSession(), heldRef.current)
      designsChanged()
      setDone(copyName)
    } catch (error) {
      setProblem(problemText(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <CrashPage title={t('crash.workbenchTitle')} text={done ? t('crash.copied', { name: done }) : problem || t('crash.workbenchText')} testId="workbench-crash">
      {!done && heldRef.current && (
        <button type="button" className="nn-btn nn-btn-ghost" disabled={busy} onClick={() => void copy()} data-testid="crash-copy">
          {t('crash.copy')}
        </button>
      )}
    </CrashPage>
  )
}

/** "Dieses Design gibt es hier nicht mehr": never an empty workbench. */
function Missing() {
  const { t } = useTranslation()
  useTitle(t('workbench.notFound.title'))
  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink-950 p-6" data-testid="design-missing">
      <div className="flex max-w-[440px] flex-col items-center gap-3 rounded-[16px] border-[1.5px] border-dashed border-mist-500 px-12 py-10 text-center">
        <svg viewBox="0 0 24 24" className="h-12 w-12 text-accent-400" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" aria-hidden>
          <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
          <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        </svg>
        <h1 className="m-0 text-lg font-bold text-mist-100">{t('workbench.notFound.title')}</h1>
        <p className="m-0 text-sm leading-normal text-mist-400">{t('workbench.notFound.text')}</p>
        <Link to="/" className="nn-btn nn-btn-accent mt-2">
          {t('workbench.notFound.back')}
        </Link>
      </div>
    </div>
  )
}

/** Grey placeholders in the shape of head, tools, surface and properties, no spinner. */
function Skeleton() {
  const block = 'animate-pulse rounded-[8px] bg-ink-800'
  return (
    <div className="flex h-dvh flex-col bg-ink-950" data-testid="workbench-skeleton" aria-busy="true">
      <div className="flex h-[60px] shrink-0 items-center gap-3 border-b border-ink-700 bg-ink-900 px-4">
        <div className={block + ' h-7 w-7'} />
        <div className={block + ' h-4 w-48'} />
        <div className={block + ' ml-auto h-9 w-64'} />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="flex w-20 flex-col items-center gap-2 border-r border-ink-700 bg-ink-900 p-2">
          {Array.from({ length: 9 }, (_, index) => (
            <div key={index} className={block + ' h-14 w-16'} />
          ))}
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className={block + ' h-[60%] w-[40%]'} />
        </div>
        <div className="hidden w-[292px] flex-col gap-3 border-l border-ink-700 bg-ink-900 p-4 min-[1100px]:flex">
          <div className={block + ' h-5 w-24'} />
          <div className={block + ' h-10 w-full'} />
          <div className={block + ' h-10 w-full'} />
        </div>
      </div>
    </div>
  )
}

/** Kept changes of a window that is gone: where they lie and what they are. */
type Offered = { key: string; kept: Kept }

function Editor({
  design,
  firstTool,
  firstLock,
  session,
  kept,
  heldRef,
  nameRef,
  crashedRef,
  singleKeys = true,
}: {
  design: DesignFull
  firstTool: Tool
  firstLock: LockState
  session: string
  kept: Offered | null
  heldRef: { current: DesignDocument | null }
  /** Where the crash page finds the name as renamed. */
  nameRef?: { current: string }
  crashedRef: { current: boolean }
  /** The shortcuts of one letter (T, R, C, L), as the account chose them. */
  singleKeys?: boolean
}) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const id = design.id
  // The name as the head shows it: renaming there changes it at once, the server hears it after.
  const [name, setName] = useState(design.name)
  useTitle(name)
  useEffect(() => {
    if (nameRef) nameRef.current = name
  }, [name, nameRef])
  // "Auswahl herunterladen" says while the picture is made and when it fails, like the normal download.
  const [selectionDownload] = useState(() =>
    selectionDownloader((state) => {
      const making = i18n.t('workbench.export.selectionMaking')
      if (state === 'making') showToast(making)
      else if (state === 'hidden') showToast(i18n.t('workbench.export.selectionHidden'))
      else if (state === 'failed') showToast(i18n.t('workbench.export.failed'))
      else if (toasts.current?.text === making) toasts.hideToast()
    }),
  )

  const [history, setHistory] = useState<History>({ doc: design.document, past: [], future: [] })
  // The document as the server gave it last (at the start, or read anew): kept changes go into it only unchanged.
  const [serverDoc, setServerDoc] = useState(design.document)
  const doc = history.doc
  // Mockups on the surface show pages of this design.
  useMemo(() => knowPages(doc.pages, pagePx(doc.format)), [doc])
  // "Im Design ändern" changes the format in the design itself: both follow the document.
  const unit = doc.format.unit
  const formatText = formatLine({ format_key: doc.format.key, width: doc.format.width, height: doc.format.height, unit })
  const [pageIndex, setPageIndex] = useState(0)
  const [selection, setSelection] = useState<string[]>([])
  const [tool, setTool] = useState<Tool>(firstTool)
  const [toolOpen, setToolOpen] = useState(false)
  const [pagesOpen, setPagesOpen] = useState(false)
  const [grid, setGrid] = useState(false)
  // "Ränder anzeigen" and "Beschnitt anzeigen": overlays of the surface only.
  const [showMargins, setShowMargins] = useState(false)
  const [showBleed, setShowBleed] = useState(false)
  const [overview, setOverview] = useState(false)
  const [view, setView] = useState<View | null>(null)
  const [panKey, setPanKey] = useState(false)
  const [pageMenu, setPageMenu] = useState<{ index: number; anchor: MenuAnchor } | null>(null)
  const [dialog, setDialog] = useState<ReactNode>(null)
  const [typingId, setTypingId] = useState<string | null>(null)
  const [marked, setMarked] = useState<TextSelection | null>(null)
  const [fontSide, setFontSide] = useState(false)
  // Tables: the chosen cells of the chosen table, and the cell being typed into.
  const [cells, setCells] = useState<{ id: string; range: CellRange } | null>(null)
  const [typingCell, setTypingCell] = useState<{ r: number; c: number } | null>(null)
  const editor = useRef<TextEditorHandle>(null)
  const typingStep = useRef<{ created: boolean; stepped: boolean } | null>(null)
  const [look, setLook] = useState<Look>('smooth')
  const [drawOn, setDrawOn] = useState(firstTool === 'draw')
  // "Zeichnen": the chosen pen or the eraser, each with its own colour and width.
  const [drawTool, setDrawTool] = useState<DrawTool>('pen')
  const [penSettings, setPenSettings] = useState<Record<DrawTool, PenSetting>>(PEN_START)
  const pen = penSettings[drawTool]
  const [cropId, setCropId] = useState<string | null>(null)
  // The surface of a mockup whose image is being cut (its flat frame lies over it while cutting).
  const [cropSurface, setCropSurface] = useState(0)
  // "Radierer" of photos: the image being wiped, and the brush (kept for the next time).
  const [erasingId, setErasingId] = useState<string | null>(null)
  const [eraser, setEraser] = useState<EraserState>(ERASER_START)
  const [lock, setLock] = useState<LockState>(firstLock)
  const [versionsOpen, setVersionsOpen] = useState(false)
  // Comments (Werkzeugleisten): the threads of the design, the side part and its field.
  const [commentsOpen, setCommentsOpen] = useState(false)
  // "Suchen und ersetzen" (Ctrl/⌘+F) and a counter that puts the cursor into its search.
  const [findOpen, setFindOpen] = useState(false)
  const [findFocus, setFindFocus] = useState(0)
  // "Form tauschen": the shape that takes the next outline picked in "Elemente".
  const [swapping, setSwapping] = useState<string | null>(null)
  useEffect(() => {
    // Choosing something else, or closing the side part, ends "Form tauschen".
    if (swapping && (selection.length !== 1 || selection[0] !== swapping || tool !== 'shapes')) setSwapping(null)
  }, [swapping, selection, tool])
  const [threads, setThreads] = useState<CommentThread[]>([])
  const [commentsBusy, setCommentsBusy] = useState(false)
  const [commentFocus, setCommentFocus] = useState(0)
  useEffect(() => {
    let alive = true
    const read = () => commentsApi.list(id).then((answer) => alive && setThreads(answer.comments), () => undefined)
    void read()
    // While the side part is open, what others write arrives within half a minute.
    const timer = commentsOpen ? window.setInterval(read, 30_000) : undefined
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [id, commentsOpen])
  const [older, setOlder] = useState<{ item: VersionItem; doc: DesignDocument; request: string } | null>(null)
  const [versionsStamp, setVersionsStamp] = useState(0)
  const [busy, setBusy] = useState(false)
  const [presenting, setPresenting] = useState(false)
  // Whether the last action came by pointer: after a click that chooses or adds something for the surface, and after
  // a dialog opened by a click, the workbench's keys act again from the surface. By keyboard the focus stays put.
  const byPointer = useRef(false)
  useEffect(() => {
    const pointer = () => (byPointer.current = true)
    const key = (event: KeyboardEvent) => {
      if (!['Shift', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(event.key)) byPointer.current = false
    }
    window.addEventListener('pointerdown', pointer, true)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('pointerdown', pointer, true)
      window.removeEventListener('keydown', key, true)
    }
  }, [])
  /** The focus to the surface after a pointer action, unless somebody types or a dialog or menu holds it. */
  const toSurface = useCallback((always = false) => {
    if (!always && !byPointer.current) return
    const surface = document.querySelector<HTMLElement>('[data-surface]')
    const at = document.activeElement
    if (!surface || surface.contains(at)) return
    if (at instanceof Element && (typing(at) || at.closest('[aria-modal="true"], [role="menu"]'))) return
    surface.focus({ preventScroll: true })
  }, [])
  // Chosen or added by a click (a layer, a shape, an image, a drop): the keys act on it from the surface.
  useEffect(() => {
    if (selection.length) toSurface()
  }, [selection, toSurface])
  // A dialog or the presentation opened by a click hands the focus to the surface when it closes; opened by a key,
  // the dialog gives it back to where it was.
  const openedByPointer = useRef(false)
  const wasOpen = useRef(false)
  useEffect(() => {
    const open = !!dialog || presenting
    if (open && !wasOpen.current) openedByPointer.current = byPointer.current
    if (!open && wasOpen.current && openedByPointer.current) toSurface(true)
    wasOpen.current = open
  }, [dialog, presenting, toSurface])
  // "Animieren": the side part in place of the properties or "Seiten".
  const [animating, setAnimating] = useState(false)
  // "Bahn aufnehmen": the id of the element whose way is being recorded on the surface.
  const [recordingPath, setRecordingPath] = useState<string | null>(null)
  // "Abspielen": the design plays over the surface from the page shown (its index among the pages presented).
  const [playing, setPlaying] = useState<number | null>(null)
  // Texte mit KI: whether the AI works for this person, its side part, and proposals of "Texte füllen".
  const [aiState, setAiState] = useState<AiState | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [filled, setFilled] = useState<{ asked: FillField[]; answers: Record<string, string> } | null>(null)
  const viewOnly = lock.mode === 'view'
  const own = isOwn(design.level)
  const { terms } = useShareTexts()
  const readOnly = viewOnly || !!older
  const readOnlyRef = useRef(readOnly)
  readOnlyRef.current = readOnly
  const liveBase = useRef<Step | null>(null)
  const boxRef = useRef<{ width: number; height: number } | null>(null)
  const pasted = useRef(0)
  /** What came from Canva, shown as "Eingefügt" while just these elements are chosen. */
  const [fromCanva, setFromCanva] = useState<{ report: CanvaReport; ids: string[] } | null>(null)
  const [coarse] = useState(coarsePointer)
  const windowSize = useWindowSize()
  const wide = windowSize.width >= 1100

  useEffect(() => {
    // Whether "Texte mit KI …" is there; asked again when the window comes back, where the person may
    // have switched it in Mein Konto › KI. Without an answer the button stays away.
    let alive = true
    const ask = () => aiApi.state().then((found) => alive && setAiState(found), () => undefined)
    void ask()
    window.addEventListener('focus', ask)
    return () => {
      alive = false
      window.removeEventListener('focus', ask)
    }
  }, [])
  const aiAccess = accessOf(aiState)
  useEffect(() => {
    // The eraser ends with the image it wipes no longer chosen alone.
    if (erasingId && (selection.length !== 1 || selection[0] !== erasingId)) setErasingId(null)
  }, [erasingId, selection])
  useEffect(() => {
    // The side part goes with the AI, with the tool "Text" and with read-only; its proposals go with it.
    if (aiOpen && (aiAccess === 'none' || tool !== 'text' || readOnly)) setAiOpen(false)
  }, [aiOpen, aiAccess, tool, readOnly])
  useEffect(() => {
    if (!aiOpen) setFilled(null)
  }, [aiOpen])

  const lost = useRef<(doc: DesignDocument, name: string) => void>(() => undefined)
  // What waits for the server is kept in this browser too, until the server has it: in this window's own entry.
  const account = useAccountId()
  const keeper = useMemo(() => new KeptChanges(keptKey(account, id, session), browserShelf), [account, id, session])
  const saver = useMemo(() => new Saver(id, session, design.revision, (doc, name) => lost.current(doc, name), keeper), [id, session, design.revision, keeper])
  // Kept changes of a window that is gone: offered at the start of a window that edits, taken into the design or as
  // a copy. A window that only looks offers nothing; the changes wait for the next one that edits.
  const [rescue, setRescue] = useState<(Offered & { choice: 'take' | 'copy' }) | null>(() => {
    const choice = kept && firstLock.mode === 'edit' ? rescueChoice(kept.kept, design) : 'none'
    return kept && choice !== 'none' ? { ...kept, choice } : null
  })
  useEffect(() => {
    // Kept changes the server has already: nothing to offer, the entry goes.
    if (kept && rescueChoice(kept.kept, design) === 'none') void browserShelf.delete(kept.key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    // This window is open: its entry is its own, no other window offers or deletes it.
    const beat = () => browserBeats.beat(session)
    const seen = () => document.visibilityState === 'visible' && beat()
    const away = () => browserBeats.end(session)
    beat()
    const timer = window.setInterval(beat, BEAT_MS)
    window.addEventListener('pageshow', beat)
    window.addEventListener('pagehide', away)
    document.addEventListener('visibilitychange', seen)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('pageshow', beat)
      window.removeEventListener('pagehide', away)
      document.removeEventListener('visibilitychange', seen)
      away()
    }
  }, [session])
  const save = useSyncExternalStore(
    useCallback((listener: () => void) => saver.subscribe(listener), [saver]),
    useCallback(() => saverSnapshot(saver), [saver]),
  )
  // Gone after a crash: what waits stays in this browser and is offered at the next opening, nothing is sent.
  // The lock ends after the last save has its answer, or that save would take it back for a window that is gone.
  const lastSave = useRef<Promise<void>>(Promise.resolve())
  useEffect(() => {
    saver.open()
    return () => {
      // The value at the moment the workbench goes is the one that counts.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      if (crashedRef.current) saver.crashed()
      else lastSave.current = saver.dispose()
    }
  }, [saver, crashedRef])
  useEffect(() => {
    if (firstLock.mode === 'view') saver.pause(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saver])
  useEffect(() => onWaiting(() => saver.pending()), [saver])
  useEffect(() => {
    // The browser's own question while changes wait.
    const leave = (event: BeforeUnloadEvent) => {
      if (!saver.pending()) return
      event.preventDefault()
      event.returnValue = ''
    }
    const back = () => saver.retry()
    // Out of sight (another app or tab; an iPad asks nothing before it ends a page): what waits is kept and goes
    // out now. A page that goes sends it once more, as far as the browser lets it.
    const hidden = () => {
      if (document.visibilityState === 'hidden') saver.hidden()
    }
    const gone = () => saver.last()
    window.addEventListener('beforeunload', leave)
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', gone)
    return () => {
      window.removeEventListener('beforeunload', leave)
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', gone)
    }
  }, [saver])
  // Leaving the workbench inside the app (the way back, the browser's "Back") asks while changes wait.
  const blocker = useBlocker(useCallback(({ currentLocation, nextLocation }: { currentLocation: { pathname: string }; nextLocation: { pathname: string } }) => saver.pending() > 0 && currentLocation.pathname !== nextLocation.pathname, [saver]))
  const blocked = blocker.state === 'blocked'
  useEffect(() => {
    if (blocked) saver.retry()
  }, [blocked, saver])
  const answerLeave = useMemo(() => leaveAnswer(), [])
  useEffect(() => {
    // Saved while the question stands: the way goes on by itself.
    if (blocked && save.waiting === 0 && !save.sending) answerLeave(blocker, true)
  }, [blocked, blocker, save.waiting, save.sending, answerLeave])
  const refused = save.problem === 'refused' ? save.error : null
  useEffect(() => {
    if (refused) showToast(problemText(refused))
  }, [refused])

  const docRef = useRef(doc)
  docRef.current = doc
  useEffect(() => {
    heldRef.current = doc
  }, [heldRef, doc])
  // The page shown and the choice as they are now, for steps that come after a wait (an upload, a font).
  const pageRef = useRef(pageIndex)
  pageRef.current = pageIndex
  const selectionRef = useRef(selection)
  selectionRef.current = selection
  // An older version open shows on the surface in place of the current state.
  // Proposals of "Texte füllen" stand in the fields until they are taken or discarded.
  const preview = useMemo(() => (filled ? applyFill(doc, filled.asked, filled.answers) : null), [doc, filled])
  const shown = older ? older.doc : preview && preview.ids.length ? preview.doc : doc
  const previewing = !older && !!preview && preview.ids.length > 0
  const page = shown.pages[Math.min(pageIndex, shown.pages.length - 1)]
  // Presenting leaves hidden pages out ("Seite ausblenden").
  const presented = shownPages(shown)
  const moving = useMemo(() => moves(shown.pages), [shown.pages])
  const durations = useMemo(() => (moving ? shown.pages.map((one) => timeline({ ...one, elements: one.elements.filter((element) => !element.hidden) }).duration) : []), [moving, shown.pages])
  const playTotal = useMemo(() => (moving ? showOf(presented.doc.pages).total : 0), [moving, presented.doc.pages])
  const size = useMemo(() => pagePx(doc.format), [doc.format])
  const elements = page.elements
  // An image dragged over a picture frame shows inside it before it is let go; nothing is saved until the drop.
  const [dropHover, setDropHover] = useState<(Dragged & { frame: string; surface?: number }) | null>(null)
  const surface = useMemo(() => {
    if (!dropHover) return page
    const shownIn = withDropped(page.elements, dropHover.frame, dropHover, dropHover.surface)
    return shownIn === page.elements ? page : { ...page, elements: shownIn }
  }, [page, dropHover])
  useEffect(() => {
    // A drag that ends anywhere (let go beside the page, Escape) takes the preview away.
    const end = () => setDropHover(null)
    window.addEventListener('dragend', end)
    window.addEventListener('drop', end)
    return () => {
      window.removeEventListener('dragend', end)
      window.removeEventListener('drop', end)
    }
  }, [])
  // "Farben aus Fotos" in every colour field: the main colours of the page's pictures.
  const photoColors = usePhotoColors(elements)
  // "Stil kopieren": the look taken last, and the element it came from while the next click takes it.
  const [copied, setCopied] = useState<CopiedStyle | null>(null)
  const [elementMenu, setElementMenu] = useState<MenuAnchor | null>(null)
  const [painting, setPainting] = useState<string | null>(null)
  // "Stile": the palette clicked last, the design before it and what it made (a second click turns the colours on).
  const [styled, setStyled] = useState<{ key: string; shift: number; base: DesignDocument; made: DesignDocument } | null>(null)

  // ---- History and saving -------------------------------------------------------------------------------------------

  /** One step on the document as it is now (never on the one of an earlier screen: a step after a wait would
   * otherwise throw away what happened meanwhile). */
  const commit = (given: DesignDocument, after?: { page?: number; selection?: string[] }) => {
    const base = docRef.current
    // The credit line of stock photos follows the photos on each page.
    const next = given === base ? given : ops.numberPages(syncCredits(creditsDropped(base, given), pagePx(base.format), t))
    if (next === base || readOnlyRef.current) return
    const step: Step = { doc: base, page: pageRef.current, selection: selectionRef.current }
    docRef.current = next
    setHistory((old) => ({ doc: next, past: [...old.past, step].slice(-HISTORY), future: [] }))
    if (after?.page !== undefined) {
      pageRef.current = after.page
      setPageIndex(after.page)
    }
    if (after?.selection) {
      selectionRef.current = after.selection
      setSelection(after.selection)
    }
    saver.change(next)
  }
  /** Pages from the side part "Vorlagen": on an empty page in its place, otherwise after it (one step). */
  const takeTemplate = (pages: Page[]) => {
    const made = ops.insertPages(docRef.current, pageRef.current, pages)
    if (!made) return showToast(t('workbench.pages.most'))
    commit(made.doc, { page: made.index, selection: [] })
    toSurface()
  }
  const commitElements = (list: Element[], chosen?: string[]) => commit(ops.withElements(docRef.current, pageRef.current, () => list), chosen ? { selection: chosen } : undefined)
  /** The elements of the page shown, as they are now. */
  const elementsNow = (): Element[] => docRef.current.pages[pageRef.current]?.elements ?? []
  /** A change that arrives after a wait (a cut-out, fonts loaded, an answer): a step of its own. While somebody types,
   * the next letter starts a step of its own too, so ending to type in an empty new field removes that field and
   * never takes back what arrived. */
  const commitLate = (next: DesignDocument, after?: { page?: number; selection?: string[] }) => {
    if (typingStep.current) typingStep.current = { created: false, stepped: false }
    commit(next, after)
  }

  // ---- Removing backgrounds ------------------------------------------------------------------------------

  /** A cut-out that is done takes the place of its picture, the original kept beside it; one step in the
   * history. An element that went meanwhile takes nothing. */
  const cutDone = useRef<(done: CutDone) => void>(() => undefined)
  cutDone.current = (done) => {
    if (done.design !== id || readOnlyRef.current) return
    const base = docRef.current
    const index = base.pages.findIndex((one) => one.elements.some((element) => element.id === done.element))
    if (index < 0) return
    commitLate(ops.withElements(base, index, (list) => ops.patch(list, [done.element], (element) => ({ ...element, image: done.info.id, original: done.original }))))
  }
  useEffect(() => onCutDone((done) => cutDone.current(done)), [])
  // Closing the design ends what runs for it.
  useEffect(() => () => cancelDesign(id), [id])
  // A picture deleted while its background goes: the work ends, nothing changes.
  useEffect(() => {
    const here = new Set(doc.pages.flatMap((one) => one.elements.map((element) => element.id)))
    for (const cut of cutRows()) if (cut.design === id && !here.has(cut.element)) cancelCut(cut.element)
  }, [doc, id])

  /** A change that joins the step before it (typing: one field, one step). */
  const replace = (next: DesignDocument) => {
    if (readOnlyRef.current) return
    docRef.current = next
    setHistory((old) => ({ ...old, doc: next }))
    saver.change(next)
  }

  // ---- Texte mit KI -------------------------------------------------------------------------------------

  /** The chosen text field, its marked part while typing or else all of it; none for a locked field or the
   * credit line of stock photos. */
  const aiTarget: AiTarget | null = (() => {
    if (selection.length !== 1) return null
    const element = findText(doc, selection[0])?.element
    if (!element || element.type !== 'text' || element.locked || element.creditLine === true) return null
    const all = plainText(textOf(element).paragraphs)
    if (typingId === element.id && marked && marked.end > marked.start) return { id: element.id, start: marked.start, end: marked.end, text: all.slice(marked.start, marked.end), whole: false }
    return { id: element.id, start: 0, end: all.length, text: all, whole: true }
  })()

  /** What an asked text is now: null when the field went. */
  const aiCurrent = (asked: AiTarget): string | null => {
    const found = findText(docRef.current, asked.id)
    if (!found || found.element.type !== 'text') return null
    const all = plainText(textOf(found.element).paragraphs)
    return asked.whole ? all : all.slice(asked.start, asked.end)
  }

  /** "Übernehmen": one step, in the formatting at the start of what it replaces, the field as high
   * as the text needs. */
  const aiTake = (asked: AiTarget, text: string) => {
    if (aiCurrent(asked) !== asked.text) return
    if (typingId) endTyping()
    const base = docRef.current
    const found = findText(base, asked.id)
    if (!found) return
    const fields = textOf(found.element)
    const end = asked.whole ? plainText(fields.paragraphs).length : asked.end
    const next = withText(base, asked.id, (element) => ops.fitText({ ...element, paragraphs: replaceRange(fields.paragraphs, asked.start, end, text) }))
    commit(next, { page: found.page, selection: [asked.id] })
  }

  /** "Übernehmen" of "Texte füllen": all proposals in one step. */
  const aiFillTake = () => {
    if (preview && preview.ids.length) commit(preview.doc)
    setFilled(null)
  }

  // ---- Text ----------------------------------------------------------------------------------------------

  const startTyping = (one: string, created = false) => {
    // The credit line of stock photos may be moved and styled, not rewritten.
    if (docRef.current.pages[pageIndex]?.elements.some((element) => element.id === one && element.creditLine === true)) return setSelection([one])
    setSelection([one])
    setTypingId(one)
    setMarked(null)
    typingStep.current = { created, stepped: created }
  }

  const typed = (one: string, fields: { paragraphs: unknown; style: unknown }) => {
    const base = docRef.current
    // A shape keeps what is typed as its text and grows when it does not fit (Text in Formen).
    const next = ops.withElements(base, pageIndex, (list) =>
      ops.patch(list, [one], (element) => (takesText(element) ? withShapeText(element, { paragraphs: fields.paragraphs, style: fields.style }) : ops.fitText({ ...element, paragraphs: fields.paragraphs, style: fields.style }))),
    )
    const info = typingStep.current
    if (info && !info.stepped) {
      info.stepped = true
      commit(next)
    } else replace(next)
  }

  /** Ends typing; says what became of the field ('dropStep': a new field stayed empty and went with its step). */
  const endTyping = (): ReturnType<typeof typingEnd>['kind'] | null => {
    const one = typingId
    if (!one) return null
    setTypingId(null)
    setMarked(null)
    setFontSide(false)
    if (typingCell) {
      // A cell may stay empty: the table keeps it.
      setTypingCell(null)
      typingStep.current = null
      return null
    }
    const info = typingStep.current
    typingStep.current = null
    // The field's own page, also when another page is shown already.
    const end = typingEnd(docRef.current, one, info?.created === true, history.past.length > 0)
    if (end.kind === 'clearShapeText') replace(ops.withElements(docRef.current, end.page, (list) => ops.patch(list, [one], withoutShapeText)))
    else if (end.kind === 'dropStep') {
      const last = history.past[history.past.length - 1]
      setHistory((old) => ({ doc: last.doc, past: old.past.slice(0, -1), future: [] }))
      docRef.current = last.doc
      saver.change(last.doc)
      selectionRef.current = []
      setSelection([])
    } else if (end.kind === 'remove') commit(ops.withElements(docRef.current, end.page, (list) => ops.remove(list, [one])), { selection: [] })
    return end.kind
  }

  const addText = (kind: ops.TextKind, text = '') => {
    if (typingId) endTyping()
    const element = ops.newText(kind, size, text)
    commitElements([...elementsNow(), element], [element.id])
    setPagesOpen(false)
    if (!text) startTyping(element.id, true)
  }

  /** "Seitenzahl einfügen": on every page or on this one, with or without "von N"; one step. */
  const addPageNumber = (where: 'all' | 'this', withCount: boolean) => {
    if (typingId) endTyping()
    const made = ops.addPageNumbers(doc, where === 'all' ? 'all' : pageIndex, size, withCount ? t('edit.pageNumber.of') : null)
    const here = new Set(made.doc.pages[pageIndex].elements.map((element) => element.id))
    if (!made.ids.length) return showToast(t('edit.pageNumber.already'))
    commit(made.doc, { selection: made.ids.filter((one) => here.has(one)) })
    setPagesOpen(false)
  }

  /** A text of a brand set's sample: its kind in the set's font and colour. */
  const addBrandText = (kind: ops.TextKind, font: string, color?: string) => {
    if (typingId) endTyping()
    const made = ops.newText(kind, size, '')
    const element = ops.fitText({ ...made, ...styleAll(textOf(made), color ? { font, color } : { font }) })
    commitElements([...elementsNow(), element], [element.id])
    setPagesOpen(false)
    startTyping(element.id, true)
  }

  const mockupInput = useRef<HTMLInputElement>(null)
  const fresh = useRef<{ land: typeof land; landImage: typeof landImage; placeNow: typeof placeNow }>(null!)

  /** Changes that wait for fonts take the workbench as it is when they arrive. */
  const later = useRef<{ commit: typeof commit; page: number; readOnly: boolean; typing: boolean }>({ commit: () => undefined, page: 0, readOnly: false, typing: false })
  later.current = { commit: commitLate, page: pageIndex, readOnly, typing: !!typingId }

  /** A ready combination of texts in the middle of the page, its fields chosen together; one step. */
  const addCombo = (combo: Combo, words: string[]) => {
    if (typingId) endTyping()
    void fontsLoaded(comboFonts(combo, words)).then(() => {
      const now = later.current
      if (now.readOnly) return
      const made = comboElements(combo, size, words)
      // Chosen only when nobody types meanwhile.
      now.commit(ops.withElements(docRef.current, now.page, (list) => [...list, ...made]), now.typing ? undefined : { selection: made.map((one) => one.id) })
      setPagesOpen(false)
    })
  }

  /** "Stile": the whole design on a palette; the same palette again mixes the colours anew. One step per click. */
  const applyPalette = (key: string, colors: string[]) => {
    if (typingId) endTyping()
    const again = styled && styled.key === key && styled.made === docRef.current
    const base = again ? styled.base : docRef.current
    const shift = again ? styled.shift + 1 : 0
    const made = recolor(base, colors, shift)
    setStyled({ key, shift, base, made })
    commit(made)
  }

  /** "Stile": a font for headlines (the big texts of each page) and one for the rest; one step once both are there. */
  const applyPair = (heading: string, body: string) => {
    if (typingId) endTyping()
    const text = textsOf(docRef.current) || 'Aa'
    const wanted = [heading, body].flatMap((family) => [false, true].map((bold) => ({ family, bold, italic: false, text })))
    void fontsLoaded(wanted).then(() => {
      const now = later.current
      if (now.readOnly) return
      now.commit(applyFonts(docRef.current, heading, body))
    })
  }

  /** "Stil kopieren": the chosen element's look waits for the next click on another element (Esc ends). */
  const startCopy = (source: Element) => {
    if (painting) return setPainting(null)
    const found = pickStyle(source)
    if (!found) return
    setCopied(found)
    setPainting(source.id)
  }

  const pasteStyle = (ids: string[], style: CopiedStyle | null = copied) => {
    if (!style || !ids.length) return
    commitElements(ops.patch(elements, ids, (element) => applyStyle(element, style)), ids)
  }

  /** A colour of a brand set for what is chosen: text, fill of a shape or frame, a line, a QR code. */
  const colorChosen = (color: string) => {
    if (typingId || (chosen.length === 1 && chosen[0].type === 'table')) return styleText({ color })
    commitElements(
      ops.patch(elements, selection, (element) => {
        switch (element.type) {
          case 'text':
            return ops.fitText({ ...element, ...styleAll(textOf(element), { color }) })
          case 'shape':
          case 'frame':
            return { ...element, fill: color }
          case 'line':
          case 'draw': {
            const stroke = strokeOf(element)
            return stroke ? { ...element, stroke: { ...stroke, color } } : element
          }
          case 'qr':
            return { ...element, color }
          default:
            return element
        }
      }),
    )
  }

  /** Formatting from the properties: the marked part while typing, else the whole field. */
  const styleText = (change: TextStyle) => {
    if (typingId && editor.current) {
      editor.current.style(change)
      return
    }
    if (chosen.length === 1 && chosen[0].type === 'table') {
      tableCells(change)
      return
    }
    commitElements(ops.patchTexts(elements, selection, (element) => ops.fitText({ ...element, ...styleAll(textOf(element), change) })))
  }

  /** A size for the chosen texts from − and + or the field of the bar: ``next`` gets each text's size in the unit the
   * bar shows (px or pt) and gives the new one. */
  const sizeText = (next: (size: number) => number) => {
    const factor = sizeFactor(unit)
    if (typingId && editor.current) {
      const now = marked?.style.size
      if (typeof now === 'number') editor.current.style({ size: next(now / factor) * factor })
      return
    }
    if (chosen.length === 1 && chosen[0].type === 'table') {
      const field = cellField(chosen[0], cellRange?.r0 ?? 0, cellRange?.c0 ?? 0)
      const now = textOf(field).paragraphs.flatMap((p) => p.runs).find((run) => run.size)?.size ?? textOf(field).style.size
      tableCells({ size: next(now / factor) * factor })
      return
    }
    commitElements(
      ops.patchTexts(elements, selection, (element) => {
        const fields = textOf(element)
        const now = styleAt(fields.paragraphs, fields.style, 0, Math.max(1, plainText(fields.paragraphs).length)).size ?? fields.style.size
        return ops.fitText({ ...element, ...styleAll(fields, { size: next(now / factor) * factor }) })
      }),
    )
  }

  const fieldText = (change: Record<string, unknown>) => {
    if (typingId && typingCell) {
      // In a cell only the alignment belongs to the cell.
      if (change.align) changeTable(typingId, (table) => patchCells(table, { r0: typingCell.r, c0: typingCell.c, r1: typingCell.r, c1: typingCell.c }, (cell) => ({ ...cell, align: change.align as 'left' })))
      return
    }
    const typedShape = typingId ? docRef.current.pages[pageIndex]?.elements.find((element) => element.id === typingId) : null
    if (takesText(typedShape)) {
      // A shape being typed into, maybe before its first letter: its text takes the change.
      commit(ops.withElements(docRef.current, pageIndex, (list) => ops.patch(list, [typedShape.id], (element) => withShapeText(element, change))))
      return
    }
    const next = ops.withElements(docRef.current, pageIndex, (list) => ops.patchTexts(list, selection, (element) => ops.fitText({ ...element, ...change })))
    commit(next)
  }

  const listText = () => {
    if (typingId && editor.current) {
      editor.current.list()
      return
    }
    const kind = nextList(ops.textsIn(chosen).flatMap((one) => textOf(one).paragraphs.map(listKind)))
    commitElements(
      ops.patchTexts(elements, selection, (element) => {
        const paragraphs = textOf(element).paragraphs
        return ops.fitText({ ...element, paragraphs: paragraphs.map((one) => ({ runs: one.runs, ...listFields(kind) })) })
      }),
    )
  }

  // ---- Tables ------------------------------------------------------------------------------------------------

  /** The table with changed fields as one step; ``null`` takes the whole table away. */
  const changeTable = (target: string, change: (table: TableFields) => TableFields | null, range?: CellRange | null) => {
    const list = docRef.current.pages[pageIndex].elements
    const element = list.find((one) => one.id === target)
    if (!element || element.type !== 'table') return
    const next = change(tableOf(element))
    if (!next) {
      setCells(null)
      commitElements(ops.remove(list, [target]), [])
      return
    }
    commitElements(ops.patch(list, [target], (one) => withTable(one, next)))
    if (range !== undefined) setCells(range ? { id: target, range } : null)
  }

  const insertTable = (rows: number, cols: number) => {
    const element = newTable(rows, cols, t('workbench.kinds.table'), size)
    if (element) place(element)
  }

  /** Formatting of the chosen cells, or of every cell while none is chosen. */
  const tableCells = (change: { fill?: unknown; align?: string } & TextStyle) => {
    const table = chosen.length === 1 && chosen[0].type === 'table' ? chosen[0] : null
    if (!table) return
    const fields = tableOf(table)
    const area = cellRange ?? { r0: 0, c0: 0, r1: fields.rows.length - 1, c1: fields.cols.length - 1 }
    const { fill, align, ...style } = change
    changeTable(table.id, (now) =>
      patchCells(now, area, (cell) => {
        let next = { ...cell }
        if (fill !== undefined) {
          if (fill === 'none') delete next.fill
          else next.fill = fill as never
        }
        if (align !== undefined) {
          if (align === 'left') delete next.align
          else next.align = align as never
        }
        if (Object.keys(style).length) {
          const styled = styleAll({ paragraphs: next.paragraphs, style: next.style }, style)
          next = { ...next, paragraphs: styled.paragraphs, style: styled.style as typeof next.style }
        }
        return next
      }),
    )
  }

  const tableAction = (action: TableAction) => {
    const table = chosen.length === 1 && chosen[0].type === 'table' ? chosen[0] : null
    const range = cellRange
    if (!table || !range) return
    const fields = tableOf(table)
    const row = range.c0 === 0 && range.c1 === fields.cols.length - 1
    const lastRow = fields.rows.length
    const lastCol = fields.cols.length
    switch (action) {
      case 'rowAbove':
        return changeTable(table.id, (now) => insertRow(now, range.r0), { r0: range.r0, c0: 0, r1: range.r0, c1: lastCol - 1 })
      case 'rowBelow':
        return changeTable(table.id, (now) => insertRow(now, range.r1 + 1), row ? { r0: range.r1 + 1, c0: 0, r1: range.r1 + 1, c1: lastCol - 1 } : { ...range, r1: lastRow })
      case 'colLeft':
        return changeTable(table.id, (now) => insertCol(now, range.c0), { r0: 0, c0: range.c0, r1: lastRow - 1, c1: range.c0 })
      case 'colRight':
        return changeTable(table.id, (now) => insertCol(now, range.c1 + 1), row ? { ...range, c1: lastCol } : { r0: 0, c0: range.c1 + 1, r1: lastRow - 1, c1: range.c1 + 1 })
      case 'delete':
        // What comes after the deleted part is chosen next, so deleting goes on with one click each.
        return changeTable(
          table.id,
          (now) => (row ? deleteRows(now, range.r0, range.r1) : deleteCols(now, range.c0, range.c1)),
          row
            ? { r0: Math.min(range.r0, lastRow - 2 - (range.r1 - range.r0)), c0: 0, r1: Math.min(range.r0, lastRow - 2 - (range.r1 - range.r0)), c1: lastCol - 1 }
            : { r0: 0, c0: Math.min(range.c0, lastCol - 2 - (range.c1 - range.c0)), r1: lastRow - 1, c1: Math.min(range.c0, lastCol - 2 - (range.c1 - range.c0)) },
        )
    }
  }

  /** Typing in a cell: the table keeps the text, the row grows with it. */
  const startCell = (target: string, r: number, c: number) => {
    setSelection([target])
    setCells({ id: target, range: { r0: r, c0: c, r1: r, c1: c } })
    setTypingId(target)
    setTypingCell({ r, c })
    setMarked(null)
    typingStep.current = { created: false, stepped: false }
  }

  const typedCell = (target: string, r: number, c: number, fields: { paragraphs: unknown; style: unknown }) => {
    const base = docRef.current
    const next = ops.withElements(base, pageIndex, (list) =>
      ops.patch(list, [target], (element) => {
        const table = tableOf(element)
        const cell = table.cells[r]?.[c]
        if (!cell) return element
        return withTable(element, patchCells(table, { r0: r, c0: c, r1: r, c1: c }, () => ({ ...cell, paragraphs: fields.paragraphs as typeof cell.paragraphs, style: fields.style as typeof cell.style })))
      }),
    )
    const info = typingStep.current
    if (info && !info.stepped) {
      info.stepped = true
      commit(next)
    } else replace(next)
  }

  /** Tab to the next cell, Shift+Tab back; Tab in the last cell makes a new row. */
  const tabCell = (back: boolean) => {
    const target = typingId
    const at = typingCell
    const element = target ? docRef.current.pages[pageIndex].elements.find((one) => one.id === target) : null
    if (!target || !at || !element) return
    const table = tableOf(element)
    const cols = table.cols.length
    let index = at.r * cols + at.c + (back ? -1 : 1)
    if (index < 0) index = 0
    if (index >= table.rows.length * cols) {
      changeTable(target, (now) => insertRow(now, now.rows.length))
      index = table.rows.length * cols
    }
    startCell(target, Math.floor(index / cols), index % cols)
  }

  // ---- Shapes, lines, strokes, QR codes --------------------------------------------------------------------

  const place = (element: Element) => {
    if (typingId) endTyping()
    commitElements([...elementsNow(), element], [element.id])
    setPagesOpen(false)
  }

  /** Where something that loads first is asked for: the page shown, a point on it, the frame there (or chosen). */
  const aimHere = (at?: { x: number; y: number }, intoFrame = false): Aim => {
    const list = elementsNow()
    const chosenNow = list.filter((element) => selectionRef.current.includes(element.id))
    const found = !intoFrame
      ? null
      : at
        ? ops.frameAtPoint(list, at)
        : chosenNow.length === 1 && (chosenNow[0].type === 'frame' || chosenNow[0].type === 'mockup')
          ? { frame: chosenNow[0], surface: chosenNow[0].type === 'mockup' ? 0 : undefined }
          : null
    return { page: docRef.current.pages[pageRef.current]?.id ?? '', at, frame: found?.frame.id, surface: found?.surface }
  }

  /** What arrived after a wait lands where it was asked for, on the document as it is then (one step). It is chosen
   * only on the page shown and not while typing; when its page or frame went meanwhile, nothing changes. */
  const land = (aim: Aim, element: Element | null, fill?: (frame: Element) => Element, now = false) => {
    if (readOnlyRef.current) return
    const made = landed(docRef.current, aim, element, fill)
    if (!made) return showToast(t(fill ? 'workbench.arrived.imageGone' : 'workbench.arrived.elementGone'))
    const here = made.index === pageRef.current && (now || !typingId)
    commitLate(made.doc, here ? { selection: [made.chosen] } : undefined)
    if (here) setPagesOpen(false)
  }

  /** The name a shape gets for its outline, as the side part names it. */
  const outlineName = (element: Element): string => {
    if (typeof element.lib === 'string') {
      const def = shapeDef(element.lib)
      return def ? (def.name[i18n.language.startsWith('de') ? 'de' : 'en'] ?? def.name.en ?? '') : ''
    }
    if (element.shape === 'path') {
      const form = FORMS.find((one) => one.outline?.d === element.path)
      return form ? form.name[i18n.language.startsWith('de') ? 'de' : 'en'] : ''
    }
    return typeof element.shape === 'string' ? t(`elements.shapes.${element.shape}`) : ''
  }

  const startSwap = (id: string) => {
    if (typingId) endTyping()
    setSwapping(id)
    setCommentsOpen(false)
    setDrawOn(false)
    setToolOpen(true)
    if (tool !== 'shapes') setTool('shapes')
  }

  /** "Form tauschen": the chosen outline for the shape being swapped, in one step (Rückgängig). */
  const swapTo = (choice: ShapeChoice): boolean => {
    const target = swapping ? elements.find((element) => element.id === swapping) : null
    if (!canSwap(target)) return false
    let from: Element | null = null
    if (choice.kind === 'basic') from = newBasic(choice.shape, t(`elements.shapes.${choice.shape}`), size)
    else if (choice.kind === 'gallery') {
      const item = galleryItem(choice.id)
      const made = item?.swap ? madeElement(item, size, itemName(item, i18n.language)) : null
      // Only what is there at once can be another outline (a tile that loads first is not offered for swapping).
      if (made && !(made instanceof Promise) && made.type === 'shape') from = made
    } else if (choice.kind === 'library') {
      const def = shapeDef(choice.key)
      if (def) from = newLibrary(choice.key, def, choice.look, def.name[i18n.language.startsWith('de') ? 'de' : 'en'] ?? def.name.en ?? '', size)
    }
    if (!from) return false
    const swapped = swapShape(target, from, outlineName(target))
    commitElements(ops.patch(elements, [target.id], () => swapped), [target.id])
    setSwapping(null)
    return true
  }

  const pickShape = (choice: ShapeChoice, at?: { x: number; y: number }) => {
    if (swapping && !at && swapTo(choice)) return
    switch (choice.kind) {
      case 'basic':
        return place(newBasic(choice.shape, t(`elements.shapes.${choice.shape}`), size, at))
      case 'line': {
        const preset = LINE_PRESETS.find((one) => one.id === choice.preset)
        if (preset) return place(newLineOf(preset, t(`elements.lines.${preset.id}`), size, at))
        return place(newLine(choice.arrow, t(choice.arrow ? 'workbench.shapes.names.arrow' : 'workbench.shapes.names.line'), size, at))
      }
      case 'frame': {
        const spec = frameSpec(choice.frame) ?? galleryFrame(choice.frame ?? '')?.spec
        const name = t('workbench.shapes.names.frame')
        if (!spec) return place(newFrame(name, size, at))
        if (spec.fields.shape !== 'letters') return place(newFrameOf(spec, name, size, at))
        // Letters take the proportions of their font, once it is there.
        const { letters, font } = lettersOf(spec.fields)
        const aim = aimHere(at)
        void fontsLoaded([{ family: font, bold: false, italic: false, text: letters }]).then(() => fresh.current.land(aim, newFrameOf(spec, name, size, at, lettersRatio(letters, font))))
        return
      }
      case 'grid': {
        const layout = gridLayout(choice.layout)
        if (!layout) return
        if (typingId) endTyping()
        const frames = newGrid(layout, t('workbench.shapes.names.frame'), size)
        commitElements([...docRef.current.pages[pageIndex].elements, ...frames], frames.map((one) => one.id))
        setPagesOpen(false)
        return
      }
      case 'qr':
        return setDialog(<QrDialog colors={colors} onInsert={(link, color) => place(newQr(link, color, t('workbench.qr.title'), size, at))} onClose={() => setDialog(null)} />)
      case 'icon': {
        const make = (icon: NonNullable<ReturnType<typeof iconByName>>) => newIcon(icon.name, icon.nodes, iconLabel(icon.name), size, at)
        const ready = iconByName(choice.icon)
        if (ready) return place(make(ready))
        const aim = aimHere(at)
        void loadIcons().then(() => {
          const icon = iconByName(choice.icon)
          if (icon) fresh.current.land(aim, make(icon))
        }, () => undefined)
        return
      }
      case 'chart': {
        const preset = CHART_PRESETS.find((one) => one.id === choice.preset)
        if (!preset) return
        const words = {
          categories: [1, 2, 3, 4].map((n) => t('charts.example.quarter', { n })),
          series: [t('charts.example.first'), t('charts.example.second')],
          parts: [t('charts.example.rent'), t('charts.example.food'), t('charts.example.leisure'), t('charts.example.savings')],
          locale: i18n.language.startsWith('de') ? 'de' : 'en',
        }
        return place(newChart(preset, words, t(`charts.presets.${preset.id}`), size, at))
      }
      case 'library': {
        const def = shapeDef(choice.key)
        if (!def) return
        const name = def.name[i18n.language.startsWith('de') ? 'de' : 'en'] ?? def.name.en ?? ''
        return place(newLibrary(choice.key, def, choice.look, name, size, at))
      }
      case 'gallery': {
        // A tile of a section that registers itself (shapes, frames, graphics): its own element or group.
        const item = galleryItem(choice.id)
        if (!item) return
        const frameName = choice.id.startsWith('frame/') ? t('workbench.shapes.names.frame') : itemName(item, i18n.language)
        const made = madeElement(item, size, frameName, at)
        // A tile that loads its drawing first places it when it comes; a failed load leaves the page as it was.
        const aim = aimHere(at)
        if (made instanceof Promise) void made.then((ready) => ready && fresh.current.land(aim, ready), () => showToast(t('elements.notLoaded')))
        else if (made) place(made)
        return
      }
    }
  }

  const changeOne = (target: string, patch: Partial<Element>) =>
    commitElements(
      ops.patch(elements, [target], (element) => {
        const next: Element = { ...element, ...patch }
        for (const key of Object.keys(patch)) if (patch[key] === undefined) delete next[key]
        return next
      }),
    )

  const stroke = (points: number[]) => {
    if (drawTool === 'eraser') return
    const element = newStroke(points, pen.color, pen.width, t('workbench.kinds.draw'), drawTool)
    commitElements([...docRef.current.pages[pageIndex].elements, element])
  }

  // ---- Own images ---------------------------------------------------------------------------------------

  /** The front picture frame under a point of the page. */
  /** The frame under a point, also a cell of a frame with several images (a group). */
  const frameAt = (at: { x: number; y: number }): ReturnType<typeof ops.frameAtPoint> => ops.frameAtPoint(elementsNow(), at)

  /** An image into the frame of ``aim`` or onto its page, on the document as it is now. */
  const landImage = (info: ImageInfo, aim: Aim, now = false) => {
    const pixels: [number, number] = [info.width, info.height]
    const patch: Partial<Element> = { image: info.id, pixels, origin: info.origin ?? undefined, showCredit: info.origin ? true : undefined }
    const fill = (frame: Element): Element => {
      if (frame.type === 'mockup') return withContent(frame, aim.surface ?? 0, { kind: 'image', image: info.id, pixels, ...credit(info.origin, info.origin ? true : undefined) })
      const next: Element = { ...frame, ...patch, crop: coverCrop(frame, pixels) }
      for (const key of Object.keys(patch)) if (next[key] === undefined) delete next[key]
      return next
    }
    const element = aim.frame
      ? null
      : {
          ...newImage(info, info.name, pagePx(docRef.current.format), aim.at),
          pixels,
          ...(info.source ? { source: info.source, credit: info.credit } : {}),
          // A stock photo brings its origin and shows its source from the start.
          ...(info.origin ? { origin: info.origin, showCredit: true } : {}),
        }
    land(aim, element, fill, now)
  }

  /** The origin of a stock photo going onto a mockup's surface, so its source keeps showing in the credit line. */
  const credit = (origin: unknown, showCredit: unknown): { origin?: Record<string, unknown>; showCredit?: boolean } =>
    origin && typeof origin === 'object' ? { origin: origin as Record<string, unknown>, ...(showCredit === false ? { showCredit: false } : {}) } : {}

  /** An image on the page that can go into a frame or a mockup: one of its own, not locked. */
  const movedImage = (id: string): Dragged | null => {
    const element = elementsNow().find((one) => one.id === id)
    if (!element || element.type !== 'image' || typeof element.image !== 'string' || element.locked) return null
    const raw = Array.isArray(element.pixels) ? element.pixels : []
    const pixels: [number, number] = raw.length === 2 ? [Number(raw[0]) || element.width, Number(raw[1]) || element.height] : [element.width, element.height]
    return { image: element.image, pixels }
  }

  /** An image moved on the page and let go over a frame or a mockup's surface: it goes in, like one dropped from a side
   * part, and leaves the page. Its origin and shown source go with it into a frame. */
  const moveInto = (id: string, at: { x: number; y: number }): boolean => {
    const moved = movedImage(id)
    const list = elementsNow()
    const found = moved ? ops.frameAtPoint(list.filter((one) => one.id !== id), at) : null
    if (!moved || !found) return false
    const image = list.find((one) => one.id === id)!
    const fill = (frame: Element): Element => {
      if (frame.type === 'mockup') return withContent(frame, found.surface ?? 0, { kind: 'image', image: moved.image, pixels: moved.pixels, ...credit(image.origin, image.showCredit) })
      const next: Element = { ...frame, image: moved.image, pixels: moved.pixels, crop: coverCrop(frame, moved.pixels), origin: image.origin, showCredit: image.showCredit, source: image.source, credit: image.credit }
      delete next.erase
      for (const key of ['origin', 'showCredit', 'source', 'credit']) if (next[key] === undefined) delete next[key]
      return next
    }
    setDropHover(null)
    commitElements(ops.patchDeep(list.filter((one) => one.id !== id), found.frame.id, fill), [found.top.id])
    return true
  }

  /** An image of "Meine Bilder" onto the page, or into the frame it lands on or that is chosen. */
  const placeImage = (info: ImageInfo, at?: { x: number; y: number }) => fresh.current.placeNow(info, at)
  const placeNow = (info: ImageInfo, at?: { x: number; y: number }) => {
    if (typingId) endTyping()
    landImage(info, aimHere(at, true), true)
  }

  const uploadFiles = (files: File[], options: { at?: { x: number; y: number }; pasted?: boolean } = {}) => {
    files.forEach((file, index) => {
      const unnamed = !file.name || (options.pasted && /^image\.(png|jpe?g|gif|webp|bmp|tiff?)$/i.test(file.name))
      const name = unnamed ? pastedName(t) : file.name
      // Meant for the page (and frame) where it was dropped; it lands there once it is up.
      const aim = aimHere(options.at ? { x: options.at.x + index * offset, y: options.at.y + index * offset } : undefined, true)
      void uploadOne(file, name).then((info) => {
        if (info) fresh.current.landImage(info, aim)
      })
    })
  }

  /** A slider moving: the surface follows at once, the history gets one step when it is let go. */
  const live = (target: string, patch: Partial<Element>) => {
    if (!liveBase.current) liveBase.current = { doc: docRef.current, page: pageIndex, selection }
    replace(ops.withElements(docRef.current, pageIndex, (list) => ops.patch(list, [target], (element) => ({ ...element, ...patch }))))
  }
  const liveDone = () => {
    const base = liveBase.current
    liveBase.current = null
    if (!base || base.doc === docRef.current) return
    setHistory((old) => ({ ...old, past: [...old.past, base].slice(-HISTORY), future: [] }))
  }

  const dropped = (data: DataTransfer, at: { x: number; y: number }) => {
    const stock = data.getData(STOCK_DRAG)
    if (stock) {
      try {
        const { first, done } = takeStock(JSON.parse(stock), id)
        const aim = aimHere(at, true)
        if (first) done.then((info) => fresh.current.landImage(info, aim), () => showToast(t('photos.notTaken')))
      } catch {
        // Not ours.
      }
      return
    }
    const image = data.getData(IMAGE_DRAG)
    if (image) {
      try {
        placeImage(JSON.parse(image) as ImageInfo, at)
      } catch {
        // Not ours.
      }
      return
    }
    if (data.files.length) {
      uploadFiles(Array.from(data.files), { at })
      return
    }
    const shape = data.getData(SHAPE_DRAG)
    if (shape) {
      try {
        pickShape(JSON.parse(shape) as ShapeChoice, at)
      } catch {
        // Not ours.
      }
    }
  }

  // A font that arrives later measures differently: the field being typed into fits itself again.
  useEffect(
    () =>
      onAssets(() => {
        if (!typingId) return
        const element = docRef.current.pages[pageIndex]?.elements.find((one) => one.id === typingId)
        if (!element) return
        const fitted = takesText(element) ? grownForText(element) : ops.fitText(element)
        if (fitted !== element) replace(ops.withElements(docRef.current, pageIndex, (list) => ops.patch(list, [typingId], () => fitted)))
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [typingId, pageIndex],
  )

  /** The ways of things that arrive after a wait, as this screen has them (a wait ends on a later one). */
  fresh.current = { land, landImage, placeNow }

  /** ``skip``: steps back in one go; the ones in between are dropped (an emptied field is no state to come back to). */
  const travel = (back: boolean, skip = 1) => {
    const from = back ? history.past : history.future
    if (from.length < skip || readOnly) return
    const step = back ? from[from.length - skip] : from[0]
    const here: Step = { doc, page: pageIndex, selection }
    setHistory((old) =>
      back
        ? { doc: step.doc, past: old.past.slice(0, -skip), future: [here, ...old.future] }
        : { doc: step.doc, past: [...old.past, here], future: old.future.slice(1) },
    )
    // The workbench goes to the page of the change.
    const target = Math.min(step.page, step.doc.pages.length - 1)
    setPageIndex(target)
    setSelection(step.selection.filter((one) => step.doc.pages[target].elements.some((element) => element.id === one)))
    saver.change(step.doc)
  }

  // "Rückgängig" and "Wiederholen" by button while typing: the typed text becomes its step first, then the workbench
  // goes back (or forward) from there, once the history holds that step. A new field left empty went with its step:
  // that was the going back already.
  // A field there before and typed empty went as a step of its own: one click brings its text back, past the empty
  // field (`through`), and "Wiederholen" takes it away again.
  const travelAfterTyping = useRef<{ back: boolean; through: boolean } | null>(null)
  const travelButton = (back: boolean) => {
    if (!typingId) return travel(back)
    const end = endTyping()
    if (end === 'dropStep' && back) return
    travelAfterTyping.current = { back, through: back && end === 'remove' }
  }
  useEffect(() => {
    const next = travelAfterTyping.current
    if (next === null || typingId) return
    travelAfterTyping.current = null
    travel(next.back, next.through && history.past.length > 1 ? 2 : 1)
  })

  // ---- What the buttons and keys do ---------------------------------------------------------------------------------

  const chosen = elements.filter((element) => selection.includes(element.id))
  const cellTable = chosen.length === 1 && chosen[0].type === 'table' && cells?.id === chosen[0].id ? tableOf(chosen[0]) : null
  const cellRange: CellRange | null =
    cellTable && cells
      ? {
          r0: Math.min(cells.range.r0, cellTable.rows.length - 1),
          c0: Math.min(cells.range.c0, cellTable.cols.length - 1),
          r1: Math.min(cells.range.r1, cellTable.rows.length - 1),
          c1: Math.min(cells.range.c1, cellTable.cols.length - 1),
        }
      : null
  const offset = GRID_STEP[unit] * PX_PER[unit]

  const change = (one: string, patch: Partial<Element>, keep?: { ratio: boolean; edge: 'width' | 'height' }) => {
    commitElements(
      ops.patch(elements, [one], (element) => {
        let width = patch.width ?? element.width
        let height = patch.height ?? element.height
        if (keep?.ratio && element.width && element.height) {
          if (keep.edge === 'width') height = (width * element.height) / element.width
          else width = (height * element.width) / element.height
        }
        const next = { ...element, ...patch }
        return width !== element.width || height !== element.height ? ops.resized({ ...next, width: element.width, height: element.height }, width, height) : next
      }),
    )
  }

  const toggle = (one: string, what: 'hidden' | 'locked') => commitElements(ops.patch(elements, [one], (element) => ({ ...element, [what]: !element[what] })))

  const groupOrUngroup = () => {
    if (chosen.length === 1 && chosen[0].type === 'group') {
      const result = ops.ungroup(elements, chosen[0].id)
      commitElements(result.elements, result.ids)
    } else if (chosen.length > 1) {
      const result = ops.group(elements, selection)
      if (result.id) commitElements(result.elements, [result.id])
    }
  }

  const lockAll = () => {
    const unlock = chosen.length > 0 && chosen.every((element) => element.locked)
    commitElements(ops.patch(elements, selection, (element) => ({ ...element, locked: !unlock })))
  }

  const duplicate = () => {
    if (!chosen.length) return
    const result = ops.duplicate(elements, selection, offset)
    commitElements(result.elements, result.ids)
  }

  const removeChosen = () => {
    if (!chosen.length) return
    const left = ops.remove(elements, selection)
    if (left.length === elements.length) return
    commitElements(left, chosen.filter((element) => element.locked).map((element) => element.id))
  }

  const copy = (cut: boolean, data?: DataTransfer | null) => {
    if (!chosen.length) return false
    const held = JSON.stringify({ design: id, elements: chosen })
    localStorage.setItem(CLIPBOARD, held)
    if (data) {
      data.setData(CLIPBOARD_TYPE, held)
      data.setData('text/plain', chosen.map((element) => (element.type === 'text' ? plainText(textOf(element).paragraphs) : '')).filter(Boolean).join('\n\n'))
    }
    pasted.current = 0
    if (cut) removeChosen()
    return true
  }

  const paste = (data?: DataTransfer | null) => {
    let held: { design: string; elements: Element[] } | null
    try {
      held = JSON.parse(data?.getData(CLIPBOARD_TYPE) || (data ? 'null' : localStorage.getItem(CLIPBOARD)) || 'null')
    } catch {
      held = null
    }
    if (!held && data) {
      // From Canva: its texts, shapes and frames in their places; the fonts need the catalogue first.
      const html = data.getData('text/html')
      if (isCanva(html)) {
        void fontListing()
          .then((found) => new Set(found.fonts.map((font) => font[0])) as ReadonlySet<string>)
          .catch(() => CANVA_FAMILIES)
          .then((families) => canvaPaste.current(html, families))
        return
      }
      // A table from a spreadsheet or a page: a new table with its texts only.
      const texts = clipboardTable(data.getData('text/html'), data.getData('text/plain'))
      if (texts && (texts.length > 1 || (texts[0]?.length ?? 0) > 1)) {
        const element = newTable(0, 0, t('workbench.kinds.table'), size, texts)
        if (element) {
          place(element)
          return
        }
      }
      // Text from another app or page: a new "Fließtext" with it, as plain text.
      const text = data.getData('text/plain')
      if (text.trim()) {
        addText('body', text)
        return
      }
    }
    if (!held || !Array.isArray(held.elements) || !held.elements.length) return
    // In the same design a little apart, so the copy shows; in another one at the same place.
    pasted.current += held.design === id ? 1 : 0
    const result = ops.paste(elements, held.elements, offset * pasted.current)
    commitElements(result.elements, result.ids)
  }

  /** One step in the history, chosen, marked as from Canva; "Rückgängig" takes it out again. */
  const canvaPaste = useRef<(html: string, families: ReadonlySet<string>) => void>(() => undefined)
  canvaPaste.current = (html, families) => {
    if (readOnlyRef.current) return
    const read = readCanva(html, size, families)
    if (!read) return
    if (!read.elements.length) {
      const left = skippedLine(read.report, t)
      if (left) showToast(left)
      return
    }
    if (typingId) endTyping()
    const ids = read.elements.map((element) => element.id)
    commitElements([...elements, ...read.elements], ids)
    saver.markCanva()
    setFromCanva({ report: read.report, ids })
    setPagesOpen(false)
    showToast(t('canva.toast'), () => canvaUndo.current(ids))
  }
  const canvaUndo = useRef<(ids: string[]) => void>(() => undefined)
  canvaUndo.current = (ids) => {
    const page = docRef.current.pages.findIndex((one) => one.elements.some((element) => ids.includes(element.id)))
    if (page < 0 || readOnlyRef.current) return
    commit(ops.withElements(docRef.current, page, (list) => list.filter((element) => !ids.includes(element.id))), { page, selection: [] })
  }

  const nudge = (dx: number, dy: number) => {
    if (!chosen.some((element) => !element.locked)) return
    commitElements(ops.moveBy(elements, selection, dx, dy))
  }

  const goPage = (index: number) => {
    // Typing ends on its own page: an empty field does not stay behind there.
    if (typingId) endTyping()
    setPageIndex(index)
    setSelection([])
    setOverview(false)
  }

  const pageAction = (index: number, action: PageAction) => {
    if (action === 'rename') {
      setDialog(
        <NameDialog
          title={t('workbench.pages.renameTitle')}
          initial={doc.pages[index].name}
          placeholder={t('workbench.pages.namePlaceholder')}
          max={60}
          allowEmpty
          saveLabel={t('designs.save')}
          save={async (name) => {
            const at = docRef.current.pages.findIndex((one) => one.id === doc.pages[index].id)
            if (at >= 0) commit(ops.withPage(docRef.current, at, (one) => ({ ...one, name })))
          }}
          onClose={() => setDialog(null)}
        />,
      )
      return
    }
    if (action === 'hide') {
      commit(ops.withPage(doc, index, (one) => {
        const rest = { ...one }
        if (isHiddenPage(one)) delete rest.hidden
        else rest.hidden = true
        return rest
      }))
      return
    }
    if (action === 'guides') {
      commit(ops.withPage(doc, index, (one) => {
        const rest = { ...one }
        delete rest.guides
        return rest
      }))
      return
    }
    const result =
      action === 'copy'
        ? ops.duplicatePage(doc, index)
        : action === 'right'
          ? ops.shiftPage(doc, index, 1)
          : action === 'left'
            ? ops.shiftPage(doc, index, -1)
            : ops.deletePage(doc, index)
    commit(result.doc, { page: result.index, selection: [] })
  }

  const addPage = () => {
    // A new page is a page change too: typing ends on its own page first.
    if (typingId) endTyping()
    const result = ops.addPage(docRef.current, pageRef.current)
    commit(result.doc, { page: result.index, selection: [] })
  }

  /** "Im Design ändern": this design adapted to the new format, one step that "Rückgängig" takes back. */
  const inDesign = async (choice: FormatChoice) => {
    // What landed while the server adapted (an upload, a cut-out) must not be lost: then it adapts once more.
    for (let attempt = 0; attempt < ADAPT_TRIES; attempt++) {
      const sent = docRef.current
      const got = await designsApi.adapt(id, { ...choice, document: sent })
      if (docRef.current !== sent) continue
      commitLate(got.document, { selection: [] })
      return
    }
    showToast(t('workbench.format.changedMeanwhile'))
  }

  const reformat = async () => {
    // The copy is made from what the server has: what waits goes first.
    await saver.flush()
    setDialog(
      <FormatDialog
        mode="reformat"
        source={{ id, name: name }}
        current={doc.format}
        onInDesign={readOnly ? undefined : inDesign}
        onClose={() => setDialog(null)}
      />,
    )
  }

  const leave = async () => {
    await Promise.race([saver.flush(), new Promise((resolve) => window.setTimeout(resolve, 4000))])
    // The lock ends when the workbench goes, after its last save.
    designsChanged()
    navigate(own ? '/' : '/shared')
  }

  // ---- The lock and versions -----------------------------------------------------------------------------

  /** Back to the server's state: after getting the design back from somebody else or losing changes to a copy. */
  const reload = async (): Promise<DesignFull | null> => {
    try {
      const found = await designsApi.read(id)
      setHistory({ doc: found.document, past: [], future: [] })
      setServerDoc(found.document)
      docRef.current = found.document
      saver.rebase(found.revision)
      setPageIndex((index) => Math.min(index, found.document.pages.length - 1))
      return found
    } catch {
      // The next sign of life tries again.
      return null
    }
  }

  /** This window edits from now on ("Hier bearbeiten", or the lock came back): what a window that is gone kept is
   * offered now, as at the start of a window that edits. */
  const offerKept = async (server: DesignFull) => {
    const found = await offered(browserShelf, account, id, session).catch(() => null)
    if (!found) return
    const choice = rescueChoice(found.kept, server)
    if (choice === 'none') {
      void browserShelf.delete(found.key)
      return
    }
    setRescue({ ...found, choice })
    setRescueAsk(true)
  }

  const lockRef = useRef(lock)
  lockRef.current = lock
  const input = useRef(false)

  /** What the server says about the lock: going to "Nur ansehen" saves first, getting it back reads the design anew. */
  const applyLock = async (next: LockState) => {
    const before = lockRef.current
    lockRef.current = next
    if (before.mode === 'edit' && next.mode === 'view') {
      setTypingId(null)
      setCropId(null)
      setSelection([])
      // What still waits is saved first; with somebody else's lock it becomes a copy.
      await saver.flush()
      saver.pause(true)
    }
    if (before.mode === 'edit' && next.mode === 'edit' && saver.base() !== undefined && next.revision !== saver.base() && !saver.pending()) {
      // Somebody (another window) changed the design while this one did not hold it: show what is there now.
      await reload()
    }
    if (before.mode === 'view' && next.mode === 'edit') {
      saver.pause(false)
      const found = await reload()
      if (found) void offerKept(found)
      const name = before.holder && !before.holder.same ? before.holder.name : ''
      if (name && !before.trashed_by) showToast(t('workbench.lock.done', { name }))
    }
    // Only looking shows what the server has, and follows the other window's saves.
    if (next.mode === 'view' && next.revision !== saver.base()) await reload()
    setLock(next)
  }
  const applyRef = useRef(applyLock)
  applyRef.current = applyLock

  useEffect(() => {
    const mark = () => {
      input.current = true
    }
    window.addEventListener('keydown', mark, true)
    window.addEventListener('pointerdown', mark, true)
    return () => {
      window.removeEventListener('keydown', mark, true)
      window.removeEventListener('pointerdown', mark, true)
    }
  }, [])

  // A sign of life every minute while editing, every 15 seconds while only looking, so the band goes soon
  // after the other person is done.
  const beatEvery = viewOnly ? 15_000 : 60_000
  useEffect(() => {
    const timer = window.setInterval(() => {
      const typed = input.current
      input.current = false
      versionsApi.beat(id, session, typed).then((state) => applyRef.current(state), () => undefined)
    }, beatEvery)
    return () => window.clearInterval(timer)
  }, [id, session, beatEvery])

  useEffect(() => {
    // Leaving ends the lock, also with changes still waiting ("Trotzdem gehen", no network): they are kept in this
    // browser and offered by the next window that edits, which must not find the lock held by one that is gone.
    const gone = () => void versionsApi.release(id, session)
    mounted.set(session, (mounted.get(session) ?? 0) + 1)
    window.addEventListener('pagehide', gone)
    return () => {
      window.removeEventListener('pagehide', gone)
      mounted.set(session, (mounted.get(session) ?? 1) - 1)
      // Only when the workbench is really gone, not when React mounts it a second time right away.
      window.setTimeout(() => {
        if (!mounted.get(session)) void lastSave.current.then(gone)
      }, 0)
    }
  }, [id, session, saver])

  /** The waiting changes could not go into the design: they land as a copy, the workbench follows the server. */
  lost.current = (lostDoc: DesignDocument, who: string) => {
    void (async () => {
      try {
        await designsApi.copy(id, t('designs.copyName', { name }), newSession(), lostDoc)
        if (!saver.pending()) keeper.drop()
        designsChanged()
        showToast(t('workbench.lock.conflict', { name: who }))
      } catch (error) {
        showToast(problemText(error))
      }
      try {
        await applyRef.current(await versionsApi.beat(id, session, false))
      } catch {
        // The next sign of life tells.
      }
      await reload()
    })()
  }

  /** "Hier bearbeiten": the editing moves to this window, the other one only looks. */
  const editHere = async () => {
    try {
      await applyLock(await versionsApi.take(id, session))
    } catch (error) {
      showToast(problemText(error))
    }
  }

  /** "Kopie anlegen" while only looking: "{Name} (Kopie)", opened at once. */
  const copyRequest = useRef(newSession())
  const copyDesign = async () => {
    if (busy) return
    setBusy(true)
    try {
      const made = await designsApi.copy(id, t('designs.copyName', { name }), copyRequest.current)
      designsChanged()
      navigate(`/design/${made.id}`)
    } catch (error) {
      showToast(problemText(error))
    } finally {
      setBusy(false)
    }
  }

  /** Kept changes of an earlier window: into the design (one step), as a copy, or away. Closing the question leaves
   * it as a band; once the design was changed here, they only go into a copy. */
  const [rescueBusy, setRescueBusy] = useState(false)
  const [rescueAsk, setRescueAsk] = useState(true)
  const rescueTakes = !!rescue && rescue.choice === 'take' && history.past.length === 0 && history.doc === serverDoc && !readOnly
  const rescueText = rescue ? t(rescueTakes ? 'workbench.rescue.take' : 'workbench.rescue.copy', { time: versionTime(new Date(rescue.kept.at), new Date(), i18n.language, t, true) }) : ''
  const takeRescue = async () => {
    if (!rescue || rescueBusy) return
    if (rescueTakes) {
      commit(rescue.kept.doc, { page: 0, selection: [] })
      // Now in this window's own entry; only then the old one goes.
      keeper.now()
      void browserShelf.delete(rescue.key)
      setRescue(null)
      return
    }
    setRescueBusy(true)
    try {
      await designsApi.copy(id, t('designs.copyName', { name }), newSession(), rescue.kept.doc)
      void browserShelf.delete(rescue.key)
      designsChanged()
      showToast(t('workbench.rescue.copied'))
      setRescue(null)
    } catch (error) {
      showToast(problemText(error))
    } finally {
      setRescueBusy(false)
    }
  }
  const dropRescue = () => {
    if (rescue) void browserShelf.delete(rescue.key)
    setRescue(null)
  }

  const toggleVersions = () => {
    if (versionsOpen) {
      setVersionsOpen(false)
      setOlder(null)
      return
    }
    if (typingId) endTyping()
    setCropId(null)
    setCommentsOpen(false)
    setFindOpen(false)
    setVersionsOpen(true)
  }

  /** "Suchen und ersetzen": the side part with the cursor in its search (Ctrl/⌘+F again puts it back there). */
  const openFind = () => {
    if (versionsOpen) {
      setVersionsOpen(false)
      setOlder(null)
    }
    if (typingId) endTyping()
    setCommentsOpen(false)
    setFindOpen(true)
    setFindFocus((now) => now + 1)
  }
  /** A hit of the search: its page, its element chosen (the group or table that holds it). */
  const showHit = (hit: Hit) => {
    if (typingId) endTyping()
    if (hit.page !== pageIndex) goPage(hit.page)
    setSelection(doc.pages[hit.page]?.elements.some((one) => one.id === hit.path[0]) ? [hit.path[0]] : [])
  }
  /** Replacing hits: one step for the history, also for "Alle ersetzen". */
  const replaceFound = (hits: Hit[], replacement: string, all: boolean): number => {
    if (readOnly || previewing) return 0
    if (typingId) endTyping()
    const made = replaceHits(docRef.current, hits, replacement)
    if (made.count) commit(made.doc)
    const skipped = hits.filter((hit) => hit.locked).length
    if (all) showToast(skipped ? t('find.doneLocked', { count: made.count, locked: skipped }) : t('find.done', { count: made.count }))
    return made.count
  }

  /** "Kommentar": the side part with the field for the chosen element (or the page), the cursor in it. */
  const openComments = () => {
    if (versionsOpen) {
      setVersionsOpen(false)
      setOlder(null)
    }
    if (typingId) endTyping()
    setFindOpen(false)
    setCommentsOpen(true)
    setCommentFocus((now) => now + 1)
    void commentsApi.list(id).then((answer) => setThreads(answer.comments), () => undefined)
  }

  const commentCall = async (call: () => Promise<{ comments: CommentThread[] }>, done?: string): Promise<boolean> => {
    setCommentsBusy(true)
    try {
      setThreads((await call()).comments)
      if (done) showToast(done)
      return true
    } catch (error) {
      showToast(problemText(error))
      return false
    } finally {
      setCommentsBusy(false)
    }
  }

  /** An older version on the surface, or back to the current state. */
  const openVersion = async (item: VersionItem | null) => {
    if (!item) {
      setOlder(null)
      setPageIndex(0)
      return
    }
    try {
      const found = await versionsApi.read(id, item.id)
      setSelection([])
      setOlder({ item, doc: found.document, request: newSession() })
      setPageIndex(0)
    } catch {
      showToast(t('workbench.history.unreadable'))
    }
  }

  /** "Diese Fassung zurückholen": it becomes the current state, the state so far stays a version. */
  const restoreVersion = async () => {
    if (!older || busy) return
    setBusy(true)
    try {
      await saver.flush()
      // Only from a saved state: what still waits would otherwise go out on top of what was brought back.
      if (saver.pending()) {
        const state = saver.state()
        showToast(state.problem === 'offline' || !state.error ? t('workbench.offline') : problemText(state.error))
        return
      }
      const made = await versionsApi.restore(id, older.item.id, session)
      const step: Step = { doc, page: pageIndex, selection: [] }
      setHistory((old) => ({ doc: made.document, past: [...old.past, step].slice(-HISTORY), future: [] }))
      docRef.current = made.document
      saver.restored(made.revision)
      setOlder(null)
      setPageIndex(0)
      setVersionsStamp((stamp) => stamp + 1)
    } catch (error) {
      showToast(problemText(error))
    } finally {
      setBusy(false)
    }
  }

  /** "Als Kopie anlegen": "{Name} (Fassung vom {Datum})", opened at once; twice is once. */
  const copyVersion = async () => {
    if (!older || busy) return
    setBusy(true)
    try {
      const date = shortDate(new Date(older.item.created_at), new Date(), i18n.language)
      const made = await versionsApi.copy(id, older.item.id, t('workbench.history.copyName', { name, date }), older.request)
      designsChanged()
      navigate(`/design/${made.id}`)
    } catch (error) {
      showToast(problemText(error))
    } finally {
      setBusy(false)
    }
  }

  /** "Herunterladen": what the surface shows, an older version too. */
  const openDownload = () => {
    if (typingId) endTyping()
    setDialog(<DownloadDialog design={{ ...design, name }} doc={older ? older.doc : docRef.current} page={pageIndex} onClose={() => setDialog(null)} />)
  }

  /** "Tastenkürzel": the shortcuts of the workbench and of presenting. */
  const openShortcuts = () => setDialog(<ShortcutsDialog onClose={() => setDialog(null)} />)
  const findLabel = `${t('find.title')} (${shortcutText(['mod', 'F'], /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), (name: KeyName) => t(`rest.keys.names.${name}`))})`

  /** "Teilen …": for the owner and whoever manages it. */
  const openShare = () => {
    if (typingId) endTyping()
    setDialog(<ShareFor kind="design" id={design.id} name={name} onClose={() => setDialog(null)} onLeave={() => navigate('/shared')} />)
  }

  /** "Präsentieren": from the page shown, back to the page shown last. */
  const present = () => {
    if (typingId) endTyping()
    setCropId(null)
    setPresenting(true)
  }

  const pickTool = (next: Tool) => {
    setCommentsOpen(false)
    if (versionsOpen) {
      setVersionsOpen(false)
      setOlder(null)
    }
    if (!wide && next === tool && toolOpen) setToolOpen(false)
    else setToolOpen(true)
    setDrawOn(next === 'draw')
    if (next !== tool) {
      setTool(next)
      void designsApi.savePrefs({ tool: next }).catch(() => undefined)
    }
  }

  const fit = useCallback(() => {
    if (boxRef.current) setView(fitView(boxRef.current, size))
  }, [size])

  // Another format ("Im Design ändern", its undo): the whole page in view again.
  const shownSize = useRef(size)
  useEffect(() => {
    if (shownSize.current.width === size.width && shownSize.current.height === size.height) return
    shownSize.current = size
    fit()
  }, [size, fit])

  const onBox = useCallback(
    (box: { width: number; height: number }) => {
      const first = !boxRef.current
      boxRef.current = box
      if (first) setView(fitView(box, size))
    },
    [size],
  )

  const zoom = (factor: number) => {
    if (!view || !boxRef.current) return
    setView(zoomedAt(view, factor, { x: boxRef.current.width / 2, y: boxRef.current.height / 2 }))
  }

  // ---- The bars and the element menu (Werkzeugleisten) ----------------------------------------------------------------

  /** Brings a group of the properties into view and marks it for a moment (the bar's "Effekte", "Bearbeiten" …). */
  const jump = (testId: string) => {
    window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
      if (!target) return
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      target.classList.remove('nd-flash')
      void target.offsetWidth
      target.classList.add('nd-flash')
      window.setTimeout(() => target.classList.remove('nd-flash'), 1300)
    })
  }

  const copyStyleNow = () => {
    const found = chosen.length === 1 ? pickStyle(chosen[0]) : null
    if (!found) return
    setCopied(found)
    showToast(t('styling.copy.copied'))
  }

  const opacityAll = (opacity: number) => commitElements(ops.patch(elements, selection, (element) => (element.locked ? element : { ...element, opacity: Math.min(1, Math.max(0, opacity)) })))

  // Renamed twice quickly: only the answer to the last renaming counts; a refusal puts back the name the server has.
  const renameTurn = useRef(0)
  const serverName = useRef({ turn: 0, name: design.name })
  const rename = (next: string) => {
    const turn = ++renameTurn.current
    setName(next)
    designsApi.rename(id, next).then(
      (saved) => {
        if (turn > serverName.current.turn) serverName.current = { turn, name: saved?.name || next }
        if (turn === renameTurn.current) setName(serverName.current.name)
        designsChanged()
      },
      () => {
        if (turn !== renameTurn.current) return
        setName(serverName.current.name)
        showToast(t('workbench.rename.failed'))
      },
    )
  }
  const downloadSelection = () => selectionDownload(chosen, fileName(t('bars.downloadName', { name })) + '.png')

  const elementAction = (action: ElementAction) => {
    if (readOnlyRef.current && action !== 'copy' && action !== 'download') return
    switch (action) {
      case 'copy':
      case 'cut':
        copy(action === 'cut')
        return
      case 'paste':
        return paste()
      case 'copyStyle':
        return copyStyleNow()
      case 'pasteStyle':
        return pasteStyle(selection)
      case 'duplicate':
        return duplicate()
      case 'delete':
        return removeChosen()
      case 'front':
      case 'forward':
      case 'backward':
      case 'back':
        return commitElements(ops.reorder(elements, selection, action))
      case 'group':
      case 'ungroup':
        return groupOrUngroup()
      case 'lock':
      case 'unlock':
        return lockAll()
      case 'hide':
        commitElements(ops.patch(elements, selection, (element) => ({ ...element, hidden: true })), [])
        showToast(t('bars.hiddenToast'))
        return
      case 'link':
        return jump('link-group')
      case 'background': {
        const made = chosen.length === 1 ? ops.asBackground(elements, chosen[0].id, size) : null
        if (made) commitElements(made.elements, [made.id])
        return
      }
      case 'download':
        void downloadSelection()
        return
      case 'comment':
        openComments()
        return
      default:
        if (action.startsWith('align-')) commitElements(ops.align(elements, selection, action.slice(6) as ops.Align, size))
    }
  }

  // ---- Keys ---------------------------------------------------------------------------------------------------

  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined)
  keys.current = (event: KeyboardEvent) => {
    // "Suchen und ersetzen" (Ctrl/⌘+F): also from a field and while only looking; the browser's own search stays away.
    if (asksForFind(event) && !dialog && !presenting) {
      event.preventDefault()
      openFind()
      return
    }
    if (typing(event.target) || dialog || pageMenu || elementMenu || presenting) return
    const mod = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    // Keys without Ctrl, ⌘ or Alt act only from the surface or from nothing one can work with ("?" goes everywhere).
    if (!mod && !event.altKey && !asksForShortcuts(event) && !plainKeysFree(event.target, event.key)) return
    if (key === ' ' && !mod) {
      event.preventDefault()
      setPanKey(true)
      return
    }
    if (mod && key === 'k') return // the family's search stays
    // "Tastenkürzel" with "?" (Shift+7 on German keyboards), also while only looking.
    if (asksForShortcuts(event)) {
      event.preventDefault()
      openShortcuts()
      return
    }
    // "Kommentar" (Ctrl+Alt+N, by the key's place): also while only looking.
    if (mod && event.altKey && event.code === 'KeyN') {
      event.preventDefault()
      openComments()
      return
    }
    // Only looking: zooming goes, changing does not.
    if ((readOnly || previewing) && !(mod && ['+', '=', '-', '0'].includes(key))) return
    const run = (action: () => void) => {
      event.preventDefault()
      action()
    }
    if (mod) {
      // "Stil kopieren" and "Stil einfügen" (Ctrl+Alt+C, Ctrl+Alt+V): by the key's place, AltGr gives other letters.
      if (event.altKey && event.code === 'KeyC') return run(copyStyleNow)
      if (event.altKey && event.code === 'KeyV') return run(() => pasteStyle(selection))
      // Copying, cutting and pasting come as the browser's clipboard events (below).
      if (key === 'c' || key === 'x' || key === 'v') return
      if (key === 'd') return run(duplicate)
      if (key === 'a') return run(() => setSelection(elements.filter((element) => !element.hidden).map((element) => element.id)))
      if (key === 'g' && event.shiftKey) return run(() => chosen.length === 1 && chosen[0].type === 'group' && groupOrUngroup())
      if (key === 'g') return run(() => chosen.length > 1 && groupOrUngroup())
      if (key === 'z' && event.shiftKey) return run(() => travel(false))
      if (key === 'z') return run(() => travel(true))
      if (key === 'y') return run(() => travel(false))
      if (key === '+' || key === '=') return run(() => zoom(1.25))
      if (key === '-') return run(() => zoom(1 / 1.25))
      if (key === '0') return run(fit)
      // Layers: one step with Ctrl+] and Ctrl+[, all the way with Shift (which gives } and { on many keyboards).
      if (key === ']' || key === '}' || key === '[' || key === '{') {
        const ahead = key === ']' || key === '}'
        const way: ops.Arrange = event.shiftKey ? (ahead ? 'front' : 'back') : ahead ? 'forward' : 'backward'
        return run(() => chosen.length && commitElements(ops.reorder(elements, selection, way)))
      }
      return
    }
    if (cellRange && chosen.length === 1 && chosen[0].type === 'table') {
      // Cells of a table: arrows move between them, Enter types, Esc goes back to the table.
      const table = tableOf(chosen[0])
      const moves: Record<string, [number, number]> = { arrowleft: [0, -1], arrowright: [0, 1], arrowup: [-1, 0], arrowdown: [1, 0] }
      if (moves[key]) {
        const r = Math.min(table.rows.length - 1, Math.max(0, cellRange.r0 + moves[key][0]))
        const c = Math.min(table.cols.length - 1, Math.max(0, cellRange.c0 + moves[key][1]))
        return run(() => setCells({ id: chosen[0].id, range: { r0: r, c0: c, r1: r, c1: c } }))
      }
      if (key === 'escape') return run(() => setCells(null))
      if (key === 'enter' && !chosen[0].locked) return run(() => startCell(chosen[0].id, cellRange.r0, cellRange.c0))
      if (key === 'delete' || key === 'backspace') return run(() => !chosen[0].locked && changeTable(chosen[0].id, (now) => patchCells(now, cellRange, (cell) => ({ ...cell, paragraphs: [{ runs: [] }] }))))
    }
    if (key === 'delete' || key === 'backspace') return run(removeChosen)
    // "Sperren" (Alt+Shift+L, by the key's place).
    if (event.altKey && event.shiftKey && event.code === 'KeyL') return run(() => chosen.length && lockAll())
    // Quick elements with one letter: T text, R rectangle, C circle, L line; unless the account switched them off.
    if (singleKeys && !event.altKey && !event.shiftKey && ['t', 'r', 'c', 'l'].includes(key)) {
      return run(() => {
        if (key === 't') addText('body')
        else if (key === 'l') pickShape({ kind: 'line', arrow: false })
        else pickShape({ kind: 'basic', shape: key === 'r' ? 'rect' : 'ellipse' })
      })
    }
    if (key === 'escape' && painting) return run(() => setPainting(null))
    if (key === 'escape') return run(() => setSelection([]))
    if (key === 'enter' && chosen.length === 1 && (chosen[0].type === 'text' || takesText(chosen[0])) && !chosen[0].locked) return run(() => startTyping(chosen[0].id))
    const step = event.shiftKey ? 10 : 1
    const arrows: Record<string, [number, number]> = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }
    if (arrows[key] && chosen.length) return run(() => nudge(arrows[key][0], arrows[key][1]))
  }
  const clip = useRef<(event: ClipboardEvent) => void>(() => undefined)
  clip.current = (event: ClipboardEvent) => {
    if (typing(event.target) || dialog || pageMenu) return
    if ((readOnly || previewing) && event.type !== 'copy') return
    if (event.type === 'paste') {
      event.preventDefault()
      const files = Array.from(event.clipboardData?.files ?? [])
      // An image from another program counts as an uploaded one.
      if (files.length) uploadFiles(files, { pasted: true })
      else paste(event.clipboardData)
    } else if (copy(event.type === 'cut', event.clipboardData)) event.preventDefault()
  }
  useEffect(() => {
    const onClip = (event: ClipboardEvent) => clip.current(event)
    window.addEventListener('copy', onClip)
    window.addEventListener('cut', onClip)
    window.addEventListener('paste', onClip)
    return () => {
      window.removeEventListener('copy', onClip)
      window.removeEventListener('cut', onClip)
      window.removeEventListener('paste', onClip)
    }
  }, [])

  useEffect(() => {
    const down = (event: KeyboardEvent) => keys.current(event)
    const up = (event: KeyboardEvent) => {
      if (event.key === ' ') setPanKey(false)
    }
    const blur = () => setPanKey(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  // ---- The screen -----------------------------------------------------------------------------------------------------


  const one = chosen.length === 1 ? chosen[0] : null
  // "Eigene Bewegungsbahn": recording on the surface, or the way of the chosen element with its handles. Switching
  // between "Hinein zum Platz" and "Während der Seite" moves the element along the way, so the way stays where it was
  // drawn on the page (in: the element rests at its end; during: at its start).
  const pathMoved = (element: Element, animation: Record<string, unknown> | undefined): Partial<Element> => {
    const before = elementAnimationOf(element)
    const after = animation?.kind === 'path' ? pathOf(animation.path) : null
    if (!before?.path || before.kind !== 'path' || !after || before.path.use === after.use) return {}
    const first = after.points[0]
    const last = after.points[after.points.length - 1]
    const sign = after.use === 'enter' ? 1 : -1
    return { x: element.x + sign * (last[0] - first[0]), y: element.y + sign * (last[1] - first[1]) }
  }
  // "Eigene Bewegungsbahn": recording on the surface, or the way of the chosen element with its handles.
  const pathRecording = animating && one && recordingPath === one.id && !one.locked ? one : null
  const pathAnimation = animating && one ? elementAnimationOf(one) : null
  const pathShown = one && pathAnimation && pathAnimation.kind === 'path' && pathAnimation.path ? { element: one, animation: pathAnimation, path: pathAnimation.path } : null
  const tableOne = one && one.type === 'table' ? one : null
  // Typing in a cell edits it like a text field of its own.
  const cellOne = tableOne && typingCell && typingId === tableOne.id ? cellField(tableOne, typingCell.r, typingCell.c) : null
  // A shape with a text, or being typed into, formats it like a text field (Text in Formen).
  const shapeTextOne = one && takesText(one) && (typingId === one.id || hasShapeText(one)) ? shapeTextField(one) : null
  const textOne = cellOne ?? (one && one.type === 'text' ? one : shapeTextOne)
  const typingOrText = !!textOne
  const chartOne = one && one.type === 'chart' ? one : null
  // "Raster bearbeiten": the chosen frames of one grid.
  const gridChosen = gridOfSelection(elements, selection)
  const fontSource = textOne ?? (tableOne ? cellField(tableOne, cellRange?.r0 ?? 0, cellRange?.c0 ?? 0) : null)
  const fontNow = fontSource ? ((typingId && marked ? marked.style.font : undefined) ?? (textOf(fontSource).paragraphs.flatMap((p) => p.runs).find((run) => run.font)?.font ?? textOf(fontSource).style.font)) : ''
  const typingElement = typingId ? elements.find((element) => element.id === typingId) ?? null : null
  const colors = designColors(doc)
  const cropTarget = cropId ? elements.find((element) => element.id === cropId) ?? null : null
  const cropElement = cropTarget?.type === 'mockup' ? surfaceFrame(cropTarget, cropSurface) : cropTarget
  const eraseElement = erasingId && !readOnly && !previewing && one && one.id === erasingId && typeof one.image === 'string' && !cropId ? one : null
  const fontFor = fontSide && (typingOrText || !!tableOne || !!chartOne)
  const showSide = !readOnly && !versionsOpen && !commentsOpen && !findOpen && (wide || toolOpen || fontFor)
  const commentCounts = openCounts(threads)
  const showRight = readOnly || wide || selection.length > 0 || pagesOpen
  // "Eingefügt" stays while just the pasted elements are chosen.
  const canvaChosen = fromCanva && selection.length === fromCanva.ids.length && fromCanva.ids.every((one) => selection.includes(one)) ? fromCanva.report : null
  const holder = lock.holder
  const nowPreview: Preview = { ...size, background: doc.pages[0].background, elements: doc.pages[0].elements as unknown as Preview['elements'] }
  const olderWhen = older ? versionTime(new Date(older.item.created_at), new Date(), i18n.language, t) : ''
  const stateText = viewOnly
    ? t('workbench.lock.viewOnly')
    : save.problem
    ? t('workbench.waiting', { count: save.waiting })
    : save.waiting || save.sending
      ? t('workbench.saving')
      : t('workbench.saved')

  // ---- What the bars show (Werkzeugleisten) ---------------------------------------------------------------------------
  const factor = sizeFactor(unit)
  const roundSize = (value: number | undefined) => (typeof value === 'number' ? Math.round((value / factor) * 10) / 10 : null)
  let textBar: TextBar | null = null
  if (textOne) {
    const fields = textOf(textOne)
    const style: TextStyle = typingId && marked ? marked.style : styleAt(fields.paragraphs, fields.style, 0, Math.max(1, plainText(fields.paragraphs).length))
    textBar = {
      fonts: style.font ? [style.font] : [],
      size: roundSize(style.size),
      style,
      color: style.color ?? fields.style.color,
      caps: !!fields.caps,
      list: sameList(fields.paragraphs.map(listKind)),
      align: fields.align,
      lineHeight: fields.lineHeight,
      letterSpacing: fields.letterSpacing,
      cell: !!cellOne,
    }
  } else if (tableOne && fontSource) {
    const fields = textOf(fontSource)
    const style = styleAt(fields.paragraphs, fields.style, 0, Math.max(1, plainText(fields.paragraphs).length))
    textBar = { fonts: style.font ? [style.font] : [], size: roundSize(style.size), style, color: style.color ?? fields.style.color, caps: false, list: null, align: null, lineHeight: null, letterSpacing: null, cell: true }
  } else {
    const texts = ops.textsIn(chosen)
    // Only texts, or groups that hold texts: the bar formats them all.
    if (texts.length && chosen.every((element) => element.type === 'text' || element.type === 'group' || holdsText(element))) {
      const all = texts.map((element) => {
        const fields = textOf(element)
        return { fields, style: styleAt(fields.paragraphs, fields.style, 0, Math.max(1, plainText(fields.paragraphs).length)) }
      })
      const same = <T,>(values: T[]): T | null => (values.every((value) => JSON.stringify(value) === JSON.stringify(values[0])) ? values[0] : null)
      const every = (key: 'bold' | 'italic' | 'underline' | 'strike') => all.every((one) => !!one.style[key])
      textBar = {
        fonts: [...new Set(all.map((one) => one.style.font).filter((font): font is string => !!font))],
        size: roundSize(same(all.map((one) => one.style.size)) ?? undefined),
        style: { bold: every('bold'), italic: every('italic'), underline: every('underline'), strike: every('strike') },
        color: all[0].style.color ?? all[0].fields.style.color,
        caps: all.every((one) => !!one.fields.caps),
        list: sameList(all.flatMap((one) => one.fields.paragraphs.map(listKind))),
        align: same(all.map((one) => one.fields.align)),
        lineHeight: same(all.map((one) => one.fields.lineHeight)),
        letterSpacing: same(all.map((one) => one.fields.letterSpacing)),
        cell: false,
      }
    }
  }
  const sameKind = chosen.length > 0 && chosen.every((element) => element.type === chosen[0].type) ? chosen[0].type : null
  const plainFrame = (element: Element) => element.type === 'shape' || (element.type === 'frame' && !element.image)
  const patchChosen = (change: (element: Element) => Partial<Element>) => commitElements(ops.patch(elements, selection, (element) => (element.locked ? element : { ...element, ...change(element) })))
  const barPaint: Parameters<typeof ContextBar>[0]['paint'] = (() => {
    if (!chosen.length || (textBar && !shapeTextOne && !chosen.every((element) => element.type === 'shape'))) return null
    if (chosen.some(isGraphic)) return null
    if (chosen.every(plainFrame)) return { label: t('workbench.shape.fill'), value: (chosen[0].fill ?? 'none') as never, allowNone: true, allowGradient: true, onChange: (paint) => patchChosen(() => ({ fill: paint })) }
    if (sameKind === 'line' || sameKind === 'draw') {
      const stroke = strokeOf(chosen[0])
      return { label: t('workbench.line.color'), value: stroke?.color ?? '#14141a', allowNone: false, allowGradient: false, onChange: (paint) => typeof paint === 'string' && paint !== 'none' && patchChosen((element) => ({ stroke: { ...(strokeOf(element) ?? { width: 3, style: 'solid' as const }), color: paint } })) }
    }
    if (sameKind === 'icon') return { label: t('icons.color'), value: iconLook(chosen[0]).color, allowNone: false, allowGradient: false, onChange: (paint) => typeof paint === 'string' && paint !== 'none' && patchChosen(() => ({ color: paint })) }
    if (sameKind === 'qr') return { label: t('workbench.qr.color'), value: typeof chosen[0].color === 'string' ? chosen[0].color : '#14141a', allowNone: false, allowGradient: false, onChange: (paint) => typeof paint === 'string' && paint !== 'none' && patchChosen(() => ({ color: paint })) }
    return null
  })()
  const graphicOne = one && isGraphic(one) ? one : null
  const barGraphic: Parameters<typeof ContextBar>[0]['graphic'] = graphicOne
    ? (() => {
        const shown = graphicColors(graphicOne)
        return {
          colors: shown,
          onColor: (index: number, color: string) => changeOne(graphicOne.id, recolored(graphicOne, shown[index], color)),
          onReroll: canReroll(graphicOne) ? () => { const next = rerolled(graphicOne); if (next) changeOne(graphicOne.id, next) } : null,
        }
      })()
    : null
  const border = one && plainFrame(one) && !one.lib ? strokeOf(one) : null
  const barBorder: Parameters<typeof ContextBar>[0]['border'] =
    one && plainFrame(one) && !one.lib && !(isGraphic(one) && one.shape === 'path')
      ? {
          width: border?.width ?? 0,
          color: border?.color ?? '#14141a',
          onWidth: (width) => changeOne(one.id, { stroke: width > 0 ? { ...(border ?? { color: '#14141a', style: 'solid' as const }), width } : undefined }),
          onColor: (color) => changeOne(one.id, { stroke: { ...(border ?? { width: 2, style: 'solid' as const }), color } }),
        }
      : null
  const lineStroke = one && (one.type === 'line' || one.type === 'draw') ? strokeOf(one) : null
  const barLineWidth: Parameters<typeof ContextBar>[0]['lineWidth'] =
    one && lineStroke ? { value: lineStroke.width, onChange: (width) => changeOne(one.id, one.type === 'line' ? lineWidthPatch(one, width) : { stroke: { ...lineStroke, width } }) } : null
  const shapeOne = one && (one.type === 'shape' || one.type === 'frame') && one.shape !== 'letters' ? one : null
  const barCorners: Parameters<typeof ContextBar>[0]['corners'] =
    shapeOne && canRound(shapeOne) && !(isGraphic(shapeOne) && shapeOne.shape === 'path') ? { value: cornersOf(shapeOne), onChange: (radius) => changeOne(shapeOne.id, cornersPatch(shapeOne, radius)) } : null
  const lineOne = one && one.type === 'line' ? one : null
  const barSwapEnds = lineOne && lineEnd(lineOne.start) !== lineEnd(lineOne.end) ? () => changeOne(lineOne.id, swappedEnds(lineOne)) : null
  const imageOne = one && (one.type === 'image' || (one.type === 'frame' && one.image)) ? one : null
  const barImage: Parameters<typeof ContextBar>[0]['image'] = imageOne
    ? {
        flipX: !!imageOne.flipX,
        flipY: !!imageOne.flipY,
        onCrop: () => setCropId(imageOne.id),
        onFlip: (axis) => changeOne(imageOne.id, axis === 'x' ? { flipX: !imageOne.flipX } : { flipY: !imageOne.flipY }),
        onBackground: imageOne.type === 'image' && !ops.isBackground(imageOne, size) ? () => elementAction('background') : undefined,
      }
    : null
  const mockupOne = one && one.type === 'mockup' ? one : null
  const mockupFields = mockupOne ? mockupOf(mockupOne) : null
  const mockupShown = mockupFields?.surfaces[0]?.content ?? null
  const barMockup: Parameters<typeof ContextBar>[0]['mockup'] =
    mockupOne && mockupFields
      ? {
          pages: doc.pages.map((page, index) => ({ id: page.id, label: t('mockups.page', { n: index + 1 }), here: index === pageIndex })),
          shown: mockupShown?.kind === 'page' ? mockupShown.page : null,
          filled: !!mockupShown,
          lighting: mockupFields.lighting,
          onPage: (page) => commitElements(ops.patch(elements, [mockupOne.id], (element) => withContent(element, 0, { kind: 'page', page }))),
          onUpload: () => mockupInput.current?.click(),
          onClear: () => commitElements(ops.patch(elements, [mockupOne.id], (element) => withContent(element, 0, null))),
          onLighting: (on) => changeOne(mockupOne.id, { lighting: on }),
          onCrop: mockupShown?.kind === 'image' && !mockupOne.locked ? () => {
            setCropSurface(0)
            setCropId(mockupOne.id)
          } : null,
          onDownload: () => void downloadSelection(),
        }
      : null
  const textHead = textOne ? (
    <TextProps
      cell={!!cellOne}
      element={textOne}
      elements={elements}
      unit={unit}
      marked={marked}
      typing={typingId === textOne.id}
      colors={colors}
      onStyle={styleText}
      onField={fieldText}
      onList={listText}
      onFont={() => {
        setFontSide(true)
        setToolOpen(true)
      }}
    />
  ) : null
  const groupState: 'group' | 'ungroup' | null = chosen.length === 1 && chosen[0].type === 'group' ? 'ungroup' : chosen.length > 1 ? 'group' : null
  const allLocked = chosen.length > 0 && chosen.every((element) => element.locked)

  return (
    <PhotoColorsContext.Provider value={photoColors}>
    <div className="flex h-dvh min-h-[600px] min-w-[768px] flex-col bg-ink-950 text-mist-100" data-testid="workbench">
      <header className="flex h-[60px] shrink-0 items-center gap-3 border-b border-ink-700 bg-ink-900 px-4">
        <LogoMark size={30} />
        <nav className="flex min-w-0 items-center gap-2 text-[13px]">
          <a
            href="/"
            className="shrink-0 text-mist-400 hover:text-mist-100"
            onClick={(event) => {
              event.preventDefault()
              void leave()
            }}
            data-testid="back-to-designs"
          >
            {own ? t('home.myDesigns') : terms.sharedWithMe}
          </a>
          <span className="text-mist-600" aria-hidden>
            /
          </span>
          <DesignName name={name} editable={mayEdit(design.level) && !readOnly} onRename={rename} />
        </nav>
        <span className="shrink-0 text-[12.5px] text-mist-400" role="status" data-testid="save-state">
          {stateText}
        </span>
        <div className="ml-1.5 flex shrink-0 items-center gap-0.5">
          <IconButton icon={Undo2} label={t('workbench.undo')} disabled={readOnly || previewing || !history.past.length} onClick={() => travelButton(true)} size="md" testId="undo" />
          <IconButton icon={Redo2} label={t('workbench.redo')} disabled={readOnly || previewing || !history.future.length} onClick={() => travelButton(false)} size="md" testId="redo" />
          <IconButton icon={History} label={t('workbench.versions')} pressed={versionsOpen} onClick={toggleVersions} size="md" testId="versions" />
          <IconButton icon={Search} label={findLabel} pressed={findOpen} onClick={() => (findOpen ? setFindOpen(false) : openFind())} size="md" testId="find" />
          <IconButton icon={MessageSquare} label={t('comments.button')} pressed={commentsOpen} onClick={() => (commentsOpen ? setCommentsOpen(false) : openComments())} size="md" testId="comments" />
          <IconButton icon={Keyboard} label={t('rest.keys.title')} onClick={openShortcuts} size="md" testId="shortcuts" />
        </div>
        {viewOnly ? (
          <div className="ml-auto flex shrink-0 items-center gap-2.5">
            {holder && !holder.same && (
              <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-[#ede9fe] text-xs font-bold text-[#5b21b6]" title={holder.name} data-testid="lock-holder">
                {holder.name.trim().charAt(0).toUpperCase()}
              </span>
            )}
            {mayShare(design.level) && (
              <button type="button" className="nn-btn nn-btn-ghost h-9" onClick={openShare} data-testid="share">
                {terms.shareMenu}
              </button>
            )}
            <button type="button" className="nn-btn nn-btn-ghost h-9" onClick={present} data-testid="present-start">
              {t('workbench.present')}
            </button>
            <button type="button" className="nn-btn nn-btn-accent h-9" disabled={busy} onClick={() => void copyDesign()} data-testid="view-copy">
              {t('workbench.lock.copy')}
            </button>
          </div>
        ) : (
        <div className="ml-auto flex shrink-0 items-center gap-2.5">
          {mayShare(design.level) && (
            <button type="button" className="nn-btn nn-btn-ghost h-9" onClick={openShare} data-testid="share">
              {terms.shareMenu}
            </button>
          )}
          <button type="button" className="nn-btn nn-btn-ghost h-9" onClick={present} data-testid="present-start">
            {t('workbench.present')}
          </button>
          <button type="button" className="nn-btn nn-btn-accent h-9" onClick={openDownload} data-testid="download">
            {t('workbench.download')}
          </button>
        </div>
        )}
      </header>
      {older && (
        <Band
          tone="calm"
          text={t('workbench.history.band', { time: versionTime(new Date(older.item.created_at), new Date(), i18n.language, t, true) })}
          action={<BandButton onClick={() => void openVersion(null)} label={t('workbench.history.current')} testId="version-current" />}
        />
      )}
      {viewOnly && lock.trashed_by && <Band text={t('workbench.lock.trashed', { name: lock.trashed_by })} testId="lock-band" />}
      {viewOnly && !lock.trashed_by && holder?.same && (
        <Band text={t('workbench.lock.same')} action={<BandButton onClick={() => void editHere()} label={t('workbench.lock.editHere')} testId="edit-here" />} testId="lock-band" />
      )}
      {viewOnly && !lock.trashed_by && holder && !holder.same && <Band text={t('workbench.lock.band', { name: holder.name })} testId="lock-band" />}
      {(save.problem === 'offline' || save.problem === 'session') && (
        <Band icon={<WifiOff className="h-4 w-4 shrink-0" aria-hidden />} text={t('workbench.offline')} action={<BandButton onClick={saver.retry} label={t('workbench.retry')} testId="retry" />} />
      )}
      {save.problem === 'full' && <Band icon={<HardDrive className="h-4 w-4 shrink-0" aria-hidden />} text={t('workbench.full')} />}
      {rescue && !rescueAsk && (
        <Band
          text={rescueText}
          testId="rescue-band"
          action={
            <>
              <BandButton onClick={dropRescue} label={t('workbench.rescue.discard')} testId="rescue-band-drop" />
              <BandButton onClick={() => void takeRescue()} label={t(rescueTakes ? 'workbench.rescue.takeGo' : 'workbench.rescue.copyGo')} testId="rescue-band-take" />
            </>
          }
        />
      )}
      <div className="flex min-h-0 flex-1">
        <Toolbar tool={tool} open={showSide} onTool={pickTool} disabled={readOnly} />
        {commentsOpen && !versionsOpen && (
          <CommentsSide
            threads={threads}
            pages={doc.pages}
            pageIndex={pageIndex}
            target={chosen.length === 1 ? chosen[0] : null}
            focus={commentFocus}
            busy={commentsBusy}
            onAdd={(text, parent) =>
              commentCall(() => commentsApi.add(id, parent ? { parent_id: parent, text } : { page_id: page.id, element_id: chosen.length === 1 ? chosen[0].id : null, text }))
            }
            onChange={(comment, change) => commentCall(() => commentsApi.change(id, comment, change))}
            onRemove={(comment) => void commentCall(() => commentsApi.remove(id, comment), t('comments.deleted'))}
            onShow={(index, element) => {
              if (index !== pageIndex) goPage(index)
              setSelection(element && doc.pages[index]?.elements.some((one) => one.id === element) ? [element] : [])
            }}
            onClose={() => setCommentsOpen(false)}
          />
        )}
        {findOpen && !versionsOpen && !commentsOpen && (
          <FindSide doc={doc} readOnly={readOnly || previewing} focus={findFocus} onShow={showHit} onReplace={replaceFound} onClose={() => setFindOpen(false)} />
        )}
        {versionsOpen && <VersionsSide id={id} nowPreview={nowPreview} nowAuthor="" open={older?.item.id ?? null} onOpen={(item) => void openVersion(item)} stamp={versionsStamp} />}
        {showSide && fontFor && (
          <FontSide
            current={chartOne && !typingOrText ? chartOf(chartOne).font : fontNow}
            onPick={(family) => (chartOne && !typingOrText ? changeOne(chartOne.id, { chart: { ...chartOf(chartOne), font: family } }) : styleText({ font: family }))}
            onBack={() => setFontSide(false)}
          />
        )}
        {showSide && !fontFor && tool === 'text' && aiOpen && (
          <AiSide
            design={id}
            state={aiState}
            access={aiAccess}
            hasFields={hasTextFields(doc)}
            target={aiTarget}
            current={aiCurrent}
            fields={() => fillable(docRef.current)}
            previewing={previewing}
            onBack={() => setAiOpen(false)}
            onTake={aiTake}
            onFill={(asked, answers) => setFilled({ asked, answers })}
            onFillTake={aiFillTake}
            onFillDrop={() => setFilled(null)}
          />
        )}
        {showSide && !fontFor && tool === 'text' && !aiOpen && (
          <TextSide
            onPageNumber={readOnly ? undefined : addPageNumber}
            onAdd={(kind) => addText(kind)} brand={<BrandTexts onAdd={addBrandText} />} onAi={aiAccess !== 'none' && !readOnly ? () => setAiOpen(true) : undefined} onCombo={readOnly ? undefined : addCombo} />
        )}
        {showSide && !fontFor && tool === 'brand' && (
          <BrandSide
            canColor={chosen.length > 0 || !!typingId}
            canFont={typingOrText || !!tableOne}
            onLogo={(info) => placeImage(info)}
            onColor={colorChosen}
            onFont={(family) => styleText({ font: family })}
          />
        )}
        {showSide && !fontFor && tool === 'shapes' && <ShapesSide onPick={(choice) => pickShape(choice)} look={look} onLook={setLook} swapping={!!swapping && selection.length === 1 && selection[0] === swapping} onCancelSwap={() => setSwapping(null)} />}
        {showSide && !fontFor && tool === 'draw' && (
          <DrawSide
            on={drawOn}
            tool={drawTool}
            color={pen.color}
            width={pen.width}
            colors={colors}
            onTool={(next) => {
              setDrawTool(next)
              setDrawOn(true)
            }}
            onColor={(color) => setPenSettings((all) => ({ ...all, [drawTool]: { ...all[drawTool], color } }))}
            onWidth={(width) => setPenSettings((all) => ({ ...all, [drawTool]: { ...all[drawTool], width } }))}
            onDone={() => setDrawOn(false)}
            onAgain={() => setDrawOn(true)}
          />
        )}
        {showSide && !fontFor && tool === 'images' && <ImagesSide onFiles={(files) => uploadFiles(files)} onPick={(info) => placeImage(info)} />}
        {showSide && !fontFor && tool === 'table' && <TableSide onInsert={insertTable} />}
        {showSide && !fontFor && tool === 'photos' && <PhotosSide design={id} onPlace={(info) => placeImage(info)} />}
        {showSide && !fontFor && tool === 'templates' && <TemplatesSide design={id} format={doc.format} readOnly={readOnly} onPages={takeTemplate} />}
        {showSide && !fontFor && !['text', 'shapes', 'draw', 'images', 'table', 'brand', 'photos', 'templates'].includes(tool) && (
          <ToolSide
            tool={tool}
            elements={elements}
            selection={selection}
            onSelect={(ids) => {
              setSelection(ids)
              setOverview(false)
              toSurface()
            }}
            onRemove={(one) => {
              if (readOnly || previewing) return
              const left = ops.remove(elements, [one])
              if (left.length < elements.length) commitElements(left, selection.filter((chosenId) => chosenId !== one))
            }}
            onToggle={toggle}
            onMoveLayer={(one, index) => commitElements(ops.moveTo(elements, one, index))}
            onBackground={() => {
              setSelection([])
              setPagesOpen(true)
            }}
          />
        )}
        <main className="flex min-w-0 flex-1 flex-col">
          {/* An image for the surface of the chosen mockup: it lands there like one dropped on it. */}
          <input
            ref={mockupInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
            className="hidden"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? [])
              event.target.value = ''
              if (files.length) uploadFiles(files.slice(0, 1))
            }}
            data-testid="mockup-input"
          />
          {!overview && (
            <ContextBar
              readOnly={readOnly || previewing || !!cropId || !!eraseElement}
              chosen={chosen}
              sizeUnit={unit === 'px' ? 'px' : 'pt'}
              colors={colors}
              text={textBar}
              shapeText={!!shapeTextOne || (chosen.length > 0 && chosen.every((element) => element.type === 'shape'))}
              onFont={() => {
                setFontSide(true)
                setToolOpen(true)
              }}
              onStyle={styleText}
              onSize={(value) => sizeText(() => value)}
              onSizeStep={(direction) => sizeText((now) => stepSize(now, direction))}
              onField={fieldText}
              onList={listText}
              paint={barPaint}
              graphic={barGraphic}
              border={barBorder}
              lineWidth={barLineWidth}
              corners={barCorners}
              onSwapShape={canSwap(one) && !isGraphic(one) ? () => startSwap(one.id) : null}
              onSwapEnds={barSwapEnds}
              image={barImage}
              mockup={barMockup}
              chart={!!chartOne}
              table={!!tableOne && !typingId}
              opacity={chosen.length ? (chosen.every((element) => (element.opacity ?? 1) === (chosen[0].opacity ?? 1)) ? (chosen[0].opacity ?? 1) : null) : null}
              onOpacity={opacityAll}
              onAnimate={() => setAnimating(true)}
              onArrange={(direction) => commitElements(ops.reorder(elements, selection, direction))}
              onAlign={(how) => commitElements(ops.align(elements, selection, how, size))}
              copyStyle={one && styleKind(one) ? { active: painting === one.id, onClick: () => startCopy(one) } : undefined}
              onUnlock={lockAll}
              onJump={jump}
              page={{
                background: backgroundOf(page),
                onBackground: (paint) => commit(ops.withPage(doc, pageIndex, (current) => ({ ...current, background: firstColor(paint), fill: typeof paint === 'string' ? undefined : paint }))),
                onReformat: () => void reformat(),
                onAnimate: () => setAnimating(true),
                onNotes: () => {
                  setPagesOpen(true)
                  jump('page-notes')
                },
              }}
            />
          )}
          <div className="relative min-h-0 flex-1 overflow-hidden bg-ink-950">
            {overview ? (
              <Overview pages={shown.pages} index={pageIndex} size={size} onOpen={goPage} onAdd={addPage} onMenu={(index, anchor) => setPageMenu({ index, anchor })} />
            ) : (
              <Canvas
                page={surface}
                size={size}
                unit={unit}
                selection={selection}
                readOnly={readOnly || previewing}
                onSelect={(ids) => {
                  if (readOnlyRef.current) return
                  if (painting) {
                    // "Stil kopieren": the click on another element takes the look; a click beside ends it.
                    setPainting(null)
                    if (ids.length === 1 && ids[0] !== painting) {
                      setCells(null)
                      return pasteStyle(ids)
                    }
                  }
                  setSelection(ids)
                  setCells(null)
                  if (!ids.length) setPagesOpen(false)
                }}
                onCommit={(list) => commitElements(list)}
                grid={grid}
                view={view}
                onView={setView}
                onBox={onBox}
                panKey={panKey}
                coarse={coarse}
                typing={typingId ?? cropId}
                onEndTyping={endTyping}
                typingCell={typingCell}
                hideLabel={!!cellRange}
                onPickAgain={(target, at) => {
                  const element = elements.find((candidate) => candidate.id === target)
                  const cell = element?.type === 'table' && !element.locked ? tableCellAt(element, at) : null
                  if (element && cell) setCells({ id: element.id, range: { r0: cell.r, c0: cell.c, r1: cell.r, c1: cell.c } })
                }}
                onDouble={(target, at) => {
                  if (readOnlyRef.current) return
                  const element = elements.find((candidate) => candidate.id === target)
                  if (element?.type === 'table' && !element.locked) {
                    const cell = tableCellAt(element, at)
                    if (cell) startCell(element.id, cell.r, cell.c)
                  }
                  if ((element?.type === 'text' || takesText(element)) && !element.locked) startTyping(element.id)
                  if ((element?.type === 'image' || element?.type === 'frame') && element.image && !element.locked) setCropId(element.id)
                  // A mockup: the image on the surface under the click is cut, flat over the surface.
                  if (element?.type === 'mockup' && !element.locked) {
                    const hit = ops.surfaceUnder(element, at)
                    if (hit >= 0 && surfaceFrame(element, hit)) {
                      setCropSurface(hit)
                      setCropId(element.id)
                    }
                  }
                }}
                overlay={(current) =>
                  pathRecording ? (
                    <PathRecorder
                      key={pathRecording.id}
                      element={pathRecording}
                      view={current}
                      page={size}
                      onCancel={() => setRecordingPath(null)}
                      onDone={(way) => {
                        setRecordingPath(null)
                        const own = elementAnimationOf(pathRecording) ?? NO_ANIMATION
                        const before = own.path
                        // "Hinein zum Platz": the element lands where the drag ended, so it plays as it was dragged.
                        const end = way.points[way.points.length - 1]
                        const lands = before?.use === 'enter' ? { x: pathRecording.x + end[0], y: pathRecording.y + end[1] } : {}
                        changeOne(pathRecording.id, {
                          ...lands,
                          animation: storedAnimation({
                            ...own,
                            kind: 'path',
                            speed: 'custom',
                            seconds: way.seconds,
                            path: { points: way.points, use: before?.use ?? 'move', orient: before?.orient ?? false, even: before?.even ?? false },
                          }),
                        })
                      }}
                    />
                  ) : pathShown && !readOnly ? (
                    <PathHandles
                      element={pathShown.element}
                      path={pathShown.path}
                      view={current}
                      onChange={(path) => changeOne(pathShown.element.id, { animation: storedAnimation({ ...pathShown.animation, path }) })}
                    />
                  ) : previewing && preview ? (
                    <AiMarks elements={page.elements} ids={preview.ids} view={current} />
                  ) : eraseElement ? (
                    <EraseOverlay
                      element={eraseElement}
                      view={current}
                      mode={eraser.mode}
                      size={eraser.size}
                      onStroke={(stroke) => changeOne(eraseElement.id, { erase: [...eraseOf(eraseElement), stroke] })}
                      onEnd={() => setErasingId(null)}
                    />
                  ) : cropElement ? (
                    <CropEditor
                      key={cropElement.id}
                      element={cropElement}
                      view={current}
                      onCancel={() => setCropId(null)}
                      onDone={(result) => {
                        setCropId(null)
                        if (cropTarget?.type === 'mockup') {
                          const content = mockupOf(cropTarget)?.surfaces[cropSurface]?.content
                          if (content?.kind === 'image') commitElements(ops.patch(elements, [cropTarget.id], (element) => withContent(element, cropSurface, { ...content, crop: result.crop })))
                          return
                        }
                        changeOne(cropElement.id, cropElement.type === 'frame' ? { crop: result.crop } : result)
                      }}
                    />
                  ) : typingElement && cellOne && typingCell ? (
                    <TextEditor
                      key={`${typingElement.id}:${typingCell.r}:${typingCell.c}`}
                      ref={editor}
                      element={cellOne}
                      view={current}
                      onChange={(fields) => typedCell(typingElement.id, typingCell.r, typingCell.c, fields)}
                      onSelection={setMarked}
                      onDone={endTyping}
                      onTab={tabCell}
                      onCanva={() => saver.markCanva()}
                    />
                  ) : typingElement ? (
                    <TextEditor
                      key={typingElement.id}
                      ref={editor}
                      element={takesText(typingElement) ? shapeTextField(typingElement) : typingElement}
                      view={current}
                      onChange={(fields) => typed(typingElement.id, fields)}
                      onSelection={setMarked}
                      onDone={endTyping}
                      onCanva={() => saver.markCanva()}
                    />
                  ) : tableOne && cellRange && !tableOne.locked ? (
                    <TableOverlay
                      element={tableOne}
                      view={current}
                      range={cellRange}
                      onRange={(range) => setCells({ id: tableOne.id, range })}
                      onType={(r, c) => startCell(tableOne.id, r, c)}
                      onLive={(fields) => live(tableOne.id, withTable(tableOne, fields))}
                      onLiveDone={liveDone}
                    />
                  ) : null
                }
                drawing={drawOn && tool === 'draw' ? { color: pen.color, width: pen.width, tool: drawTool } : null}
                onErase={(ids) => commitElements(docRef.current.pages[pageIndex].elements.filter((element) => !ids.includes(element.id)), selection.filter((one) => !ids.includes(one)))}
                picking={!!painting}
                onStroke={stroke}
                onDropAt={dropped}
                onDragAt={(at) => {
                  const dragged = at ? draggedImage() : null
                  const found = dragged && at ? frameAt(at) : null
                  const next = dragged && found ? { ...dragged, frame: found.frame.id, surface: found.surface } : null
                  setDropHover((old) => (old?.frame === next?.frame && old?.image === next?.image && old?.surface === next?.surface ? old : next))
                }}
                onMoveOver={(target, at) => {
                  const moved = at ? movedImage(target) : null
                  const found = moved && at ? frameAt(at) : null
                  const next = moved && found ? { ...moved, frame: found.frame.id, surface: found.surface } : null
                  setDropHover((old) => (old?.frame === next?.frame && old?.image === next?.image && old?.surface === next?.surface ? old : next))
                  return !!next
                }}
                onMoveInto={moveInto}
                guides={grid ? guidesOf(page) : null}
                linkLabel={(href) => linkText(href, doc.pages, (n) => t('present.link.page', { n }))}
                onGuides={(next) => commit(ops.withPage(doc, pageIndex, (one) => ({ ...one, guides: next })))}
                margin={showMargins ? safeMargin(doc.format, size) : null}
                bleed={showBleed ? bleedOf(doc.format) : null}
                floating={
                  readOnly || previewing || painting || cropId || eraseElement || cellRange
                    ? undefined
                    : (box, room, pageBox, edge) => (
                        <FloatingBar
                          box={box}
                          room={room}
                          page={pageBox}
                          edge={edge}
                          group={groupState}
                          locked={allLocked}
                          comments={chosen.length === 1 ? (commentCounts.get(chosen[0].id) ?? 0) : 0}
                          onComment={chosen.length === 1 ? openComments : undefined}
                          onGroup={groupOrUngroup}
                          onLock={lockAll}
                          onDuplicate={duplicate}
                          onDelete={removeChosen}
                          onMore={(anchor) => setElementMenu(anchor)}
                        />
                      )
                }
                marks={!previewing && !presenting ? commentCounts : undefined}
                onMark={(element) => {
                  setSelection([element])
                  openComments()
                }}
                onMenu={(at, target) => {
                  if (readOnlyRef.current) return
                  if (target) setElementMenu(at)
                  else setPageMenu({ index: pageIndex, anchor: at })
                }}
              />
            )}
            {playing !== null && (
              <Player
                doc={presented.doc}
                indices={presented.indices}
                start={playing}
                size={size}
                onEnd={(last) => {
                  setPlaying(null)
                  goPage(last)
                }}
              />
            )}
            {painting && (
              <div className="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[#14141a] px-3.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap text-white shadow" role="status" data-testid="copy-style-hint">
                {t('styling.copy.hint')}
              </div>
            )}
          </div>
          <PageStrip
            pages={shown.pages}
            index={pageIndex}
            size={size}
            overview={overview}
            grid={grid}
            scale={view?.scale ?? null}
            formatText={formatText}
            onPage={(index) => {
              if (index === pageIndex && !overview) setPagesOpen(true)
              goPage(index)
            }}
            onAdd={addPage}
            onMenu={(index, anchor) => setPageMenu({ index, anchor })}
            onOverview={() => setOverview((open) => !open)}
            onGrid={() => setGrid((on) => !on)}
            onFit={fit}
            play={moving && presented.doc.pages.length ? { total: clockText(playTotal), durations, onPlay: () => setPlaying(startAmong(presented.indices, pageIndex)) } : undefined}
            viewOptions={<ViewOptions margins={showMargins} bleed={showBleed} canBleed={bleedOf(doc.format) !== null} onMargins={setShowMargins} onBleed={setShowBleed} />}
          />
        </main>
        {showRight &&
          (older ? (
            <OlderProps when={olderWhen} busy={busy} mayRestore={!viewOnly} onRestore={() => void restoreVersion()} onCopy={() => void copyVersion()} />
          ) : viewOnly ? (
            <ViewOnlyProps holder={holder && !holder.same && !lock.trashed_by ? holder.name : null} onDownload={openDownload} />
          ) : canvaChosen ? (
            <CanvaPanel report={canvaChosen} />
          ) : animating && page ? (
            <AnimatePanel
              doc={doc}
              page={page}
              size={size}
              element={one}
              onPage={(change) => commit(ops.withPage(doc, pageIndex, (current) => ({ ...current, ...change })))}
              onElement={(animation) => one && changeOne(one.id, { animation, ...pathMoved(one, animation) })}
              onDoc={(next) => commit(next)}
              onClose={() => {
                setAnimating(false)
                setRecordingPath(null)
              }}
              recording={!!one && recordingPath === one.id}
              onRecord={!readOnly && one ? (on) => setRecordingPath(on ? one.id : null) : undefined}
            />
          ) : chosen.length ? (
            <Properties
              head={
                typingOrText && textOne ? (
                  shapeTextOne && one && !cellOne ? (
                    // A shape with a text: the shape's own properties, then its text's (Text in Formen).
                    <div className="flex flex-col gap-[22px]">
                      <ShapeProps element={one} elements={elements} colors={colors} onChange={(patch) => changeOne(one.id, patch)} onSwap={canSwap(one) && !isGraphic(one) && !readOnly ? () => startSwap(one.id) : undefined} />
                      {textHead}
                    </div>
                  ) : (
                    textHead
                  )
                ) : tableOne ? (
                  <TableProps
                    element={tableOne}
                    elements={elements}
                    range={cellRange}
                    colors={colors}
                    onAction={tableAction}
                    onCells={tableCells}
                    onLines={(kind, width) => {
                      const fields = tableOf(tableOne)
                      changeTable(tableOne.id, (now) => setLines(now, cellRange ?? { r0: 0, c0: 0, r1: fields.rows.length - 1, c1: fields.cols.length - 1 }, kind, width))
                    }}
                    onLineColor={(lineColor) => changeTable(tableOne.id, (now) => ({ ...now, lineColor }))}
                    onFont={() => {
                      setFontSide(true)
                      setToolOpen(true)
                    }}
                  />
                ) : one && (one.type === 'image' || (one.type === 'frame' && one.image)) ? (
                  <ImageProps
                    design={id}
                    element={one}
                    elements={elements}
                    onChange={(patch) => changeOne(one.id, patch)}
                    onLive={(patch) => live(one.id, patch)}
                    onLiveDone={liveDone}
                    onCrop={() => setCropId(one.id)}
                    background={ops.isBackground(one, size)}
                    onBackground={() => {
                      const made = ops.asBackground(elements, one.id, size)
                      if (made) commitElements(made.elements, [made.id])
                    }}
                    onDetach={() => changeOne(one.id, { locked: false })}
                    eraser={eraseElement ? eraser : null}
                    onEraser={(change: EraserChange) => {
                      if (!change) return setErasingId(null)
                      setEraser((now) => ({ ...now, ...change }))
                      setErasingId(one.id)
                    }}
                  >
                    {one.type === 'frame' && one.shape === 'letters' && <LettersGroup element={one} onChange={(patch) => changeOne(one.id, patch)} />}
                  </ImageProps>
                ) : one && (one.type === 'shape' || one.type === 'frame') ? (
                  <ShapeProps element={one} elements={elements} colors={colors} onChange={(patch) => changeOne(one.id, patch)} onSwap={canSwap(one) && !isGraphic(one) && !readOnly ? () => startSwap(one.id) : undefined} />
                ) : one && one.type === 'line' ? (
                  <LineProps element={one} elements={elements} onChange={(patch) => changeOne(one.id, patch)} />
                ) : one && one.type === 'draw' ? (
                  <StrokeProps element={one} elements={elements} colors={colors} onChange={(patch) => changeOne(one.id, patch)} />
                ) : one && one.type === 'qr' ? (
                  <QrProps element={one} elements={elements} colors={colors} onChange={(patch) => changeOne(one.id, patch)} />
                ) : one && one.type === 'icon' ? (
                  <IconProps element={one} elements={elements} colors={colors} onChange={(patch) => changeOne(one.id, patch)} />
                ) : one && one.type === 'sticker' ? (
                  <StickerProps element={one} elements={elements} colors={colors} onChange={(patch) => changeOne(one.id, patch)} />
                ) : chartOne ? (
                  <ChartProps
                    element={chartOne}
                    elements={elements}
                    colors={colors}
                    onChange={(patch) => changeOne(chartOne.id, patch)}
                    onFont={() => {
                      setFontSide(true)
                      setToolOpen(true)
                    }}
                  />
                ) : undefined
              }
              extra={
                gridChosen && !readOnly ? (
                  <GridGroup grid={gridChosen} unit={unit} onChooseAll={() => setSelection(gridChosen.members)} onChange={(change) => commitElements(relayoutGrid(elements, gridChosen.id, change))} />
                ) : undefined
              }
              hideOpacity={!!one && (one.type === 'shape' || one.type === 'frame')}
              copyStyle={one && styleKind(one) ? { active: painting === one.id, onClick: () => startCopy(one) } : undefined}
              pages={doc.pages}
              onAnimate={() => setAnimating(true)}
              elements={elements}
              selection={selection}
              unit={unit}
              onChange={change}
              onArrange={(direction) => commitElements(ops.reorder(elements, selection, direction))}
              onAlign={(how) => commitElements(ops.align(elements, selection, how, size))}
              onDistribute={(axis) => commitElements(ops.distribute(elements, selection, axis))}
              onTidy={() => commitElements(ops.tidy(elements, selection))}
              onGroup={groupOrUngroup}
              onLock={lockAll}
              onDuplicate={duplicate}
              onDelete={removeChosen}
            />
          ) : (
            <PagesSide
              pages={shown.pages}
              page={page}
              formatText={formatText}
              onReformat={() => void reformat()}
              onBackground={(color) => commit(ops.withPage(doc, pageIndex, (one) => ({ ...one, background: color })))}
              onNotes={(notes) => commit(ops.withPage(doc, pageIndex, (one) => ({ ...one, notes })))}
              onAnimate={() => setAnimating(true)}
            >
              <StylesGroup onPalette={applyPalette} onFonts={applyPair} current={styled && styled.made === doc ? styled.key : null} />
            </PagesSide>
          ))}
      </div>
      {elementMenu && chosen.length > 0 && (
        <ElementMenu
          anchor={elementMenu}
          facts={{
            count: chosen.length,
            group: groupState,
            locked: allLocked,
            canPasteStyle: !!copied,
            hasStyle: chosen.length === 1 && !!styleKind(chosen[0]),
            canBackground: !!imageOne && imageOne.type === 'image' && !ops.isBackground(imageOne, size),
            canComment: true,
          }}
          onAction={elementAction}
          onClose={() => setElementMenu(null)}
        />
      )}
      {pageMenu && <PageMenu anchor={pageMenu.anchor} index={pageMenu.index} count={doc.pages.length} guides={hasGuides(doc.pages[pageMenu.index] ?? {})} hidden={isHiddenPage(doc.pages[pageMenu.index] ?? {})} onAction={(action) => pageAction(pageMenu.index, action)} onClose={() => setPageMenu(null)} />}
      {dialog}
      {rescue && rescueAsk && (
        <Dialog title={t('workbench.rescue.title')} onClose={() => setRescueAsk(false)} testId="rescue-dialog">
          <p className="m-0 text-sm leading-normal text-mist-200">{rescueText}</p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" className="nn-btn nn-btn-ghost" onClick={dropRescue} disabled={rescueBusy} data-testid="rescue-drop">
              {t('workbench.rescue.discard')}
            </button>
            <button type="button" className="nn-btn nn-btn-accent" onClick={() => void takeRescue()} disabled={rescueBusy} data-testid="rescue-take">
              {t(rescueTakes ? 'workbench.rescue.takeGo' : 'workbench.rescue.copyGo')}
            </button>
          </div>
        </Dialog>
      )}
      {blocked && (
        <Dialog title={t('workbench.leave.title')} onClose={() => answerLeave(blocker, false)} testId="leave-dialog">
          <p className="m-0 text-sm leading-normal text-mist-200">{t('workbench.leave.text', { count: Math.max(1, save.waiting) })}</p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" className="nn-btn nn-btn-ghost" onClick={() => answerLeave(blocker, true)} data-testid="leave-anyway">
              {t('workbench.leave.go')}
            </button>
            <button type="button" className="nn-btn nn-btn-accent" onClick={() => answerLeave(blocker, false)} data-testid="leave-stay">
              {t('workbench.leave.stay')}
            </button>
          </div>
        </Dialog>
      )}
      {presenting && (
        <Present
          doc={presented.doc}
          start={startAmong(presented.indices, pageIndex)}
          onEnd={(last) => {
            setPresenting(false)
            setSelection([])
            setPageIndex(presented.indices[last] ?? pageIndex)
          }}
        />
      )}
      <SessionDialog />
    </div>
    </PhotoColorsContext.Provider>
  )
}

/** The cell of a table under a point of the page (turned back around the table's centre). */
function tableCellAt(element: Element, at: { x: number; y: number }): { r: number; c: number } | null {
  const angle = (-(element.rotation || 0) * Math.PI) / 180
  const cx = element.x + element.width / 2
  const cy = element.y + element.height / 2
  const lx = (at.x - cx) * Math.cos(angle) - (at.y - cy) * Math.sin(angle) + element.width / 2
  const ly = (at.x - cx) * Math.sin(angle) + (at.y - cy) * Math.cos(angle) + element.height / 2
  return cellAt(tableLayout(tableOf(element)), lx, ly)
}

const snapshots = new WeakMap<Saver, { key: string; state: SaveState }>()

/** The saver's state as one object per change, for `useSyncExternalStore`. */
function saverSnapshot(saver: Saver): SaveState {
  const state = saver.state()
  const key = `${state.waiting}|${state.sending}|${state.problem}`
  const last = snapshots.get(saver)
  if (last && last.key === key && last.state.error === state.error) return last.state
  snapshots.set(saver, { key, state })
  return state
}

/** The band under the head: what is wrong with the server, and that nothing is lost. */
function Band({ icon, text, action, tone = 'warn', testId = 'save-band' }: { icon?: ReactNode; text: string; action?: ReactNode; tone?: 'warn' | 'calm'; testId?: string }) {
  const colors = tone === 'calm' ? 'bg-[#f1f9e4] text-[#4a7000]' : 'bg-[#fdf1e6] text-[#b45309]'
  return (
    <div className={'flex min-h-11 shrink-0 items-center gap-3 border-b border-ink-700 px-4 py-1.5 text-[13px] font-medium ' + colors} role={tone === 'calm' ? 'status' : 'alert'} data-testid={tone === 'calm' ? 'version-band' : testId}>
      {icon}
      <span className="min-w-0 flex-1">{text}</span>
      {action}
    </div>
  )
}

function BandButton({ onClick, label, testId }: { onClick: () => void; label: string; testId: string }) {
  return (
    <button type="button" className="h-[30px] shrink-0 rounded-[8px] border-[1.5px] border-current px-3 text-[12.5px] font-semibold whitespace-nowrap" onClick={onClick} data-testid={testId}>
      {label}
    </button>
  )
}
