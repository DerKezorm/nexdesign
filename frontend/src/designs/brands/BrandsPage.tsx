/**
 * "Marken-Sets": a tile per set with its name, its first colours and, for a shared one, "von
 * {Name}"; with none, "Noch keine Marken-Sets" and "Neues Marken-Set". And one set: the path "Marken-Sets › {Name}", the name as title, with whom it is shared, "Teilen …", the cards
 * "Logos", "Farben" and "Schriften" with "Hinzufügen", and "Schrift hochladen". Every change counts at once; what
 * somebody else changes shows within seconds.
 */
import { LogOut, MoreHorizontal, PenLine, Plus, Share2, Trash2, Upload, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { Dialog } from '../../components/Dialog'
import { Problem } from '../../components/Field'
import { Menu, type MenuAnchor } from '../../components/Menu'
import { NotFound } from '../../components/NotFound'
import { problemText } from '../../lib/errors'
import { useTitle } from '../../lib/title'
import { useShareTexts } from '../../vendor/nexteilen'
import { ConfirmDialog, SearchField } from '../../vendor/nexui'
import { imagesApi } from '../api'
import { NameDialog } from '../dialogs'
import { imageUrl } from '../render/assets'
import { LeaveDialog, ShareFor } from '../sharing/Share'
import { showToast } from '../toastStore'
import { fontListing, previewFace, previewFamily } from '../workbench/fontData'
import { brandsApi, type BrandFont, type BrandSet, type Role } from './api'
import { brandsChanged, putBrand, useBrandSets } from './store'

const NAME_MAX = 120
const ROLES: Exclude<Role, ''>[] = ['heading', 'subheading', 'body']
/** How often an open set looks for changes of others. */
const WATCH_MS = 5000

function Swatches({ colors, size = 'h-5 w-5' }: { colors: string[]; size?: string }) {
  return (
    <span className="flex min-w-0 gap-1 overflow-hidden" aria-hidden>
      {colors.map((color, index) => (
        <span key={`${color}-${index}`} className={size + ' shrink-0 rounded-[6px] border border-[#dcdce4]'} style={{ background: color }} />
      ))}
    </span>
  )
}

/** "Neues Marken-Set": a name, then the new set opens. */
// eslint-disable-next-line react-refresh/only-export-components
export function useNewBrand(): { start: () => void; node: ReactNode } {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const node = open ? (
    <NameDialog
      title={t('brands.new')}
      placeholder={t('brands.namePlaceholder')}
      max={NAME_MAX}
      saveLabel={t('designs.create')}
      save={async (name) => {
        const made = await brandsApi.create(name)
        brandsChanged()
        navigate(`/brands/${made.id}`)
      }}
      onClose={() => setOpen(false)}
    />
  ) : null
  return { start: () => setOpen(true), node }
}

/** The text and button when there is no set: on the page and in the tool "Marke". */
export function BrandsEmpty({ onNew, compact = false }: { onNew: () => void; compact?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className={compact ? 'flex flex-col items-start gap-2' : 'flex flex-1 flex-col items-center justify-center gap-3 pb-24 text-center'} data-testid="brands-empty">
      <h2 className={'m-0 font-semibold text-mist-100 ' + (compact ? 'text-[14px]' : 'text-lg')}>{t('brands.empty')}</h2>
      <p className={'m-0 max-w-md text-mist-400 ' + (compact ? 'text-[12.5px] leading-[1.45]' : 'text-sm')}>{t('brands.emptyText')}</p>
      <button type="button" className="nn-btn nn-btn-accent mt-1" onClick={onNew} data-testid="brands-new">
        <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
        {t('brands.new')}
      </button>
    </div>
  )
}

export function BrandsPage() {
  const { t } = useTranslation()
  const { sets, failed } = useBrandSets()
  const fresh = useNewBrand()
  useTitle(t('brands.title'))
  useEffect(() => brandsChanged(), [])
  const sorted = useMemo(() => [...(sets ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [sets])
  return (
    <div className="flex min-h-full flex-col px-6 py-6" data-testid="brands-page">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 min-w-0 flex-1 truncate text-2xl font-bold tracking-[-0.02em] text-mist-100">{t('brands.title')}</h1>
        {sorted.length > 0 && (
          <button type="button" className="nn-btn nn-btn-accent h-9" onClick={fresh.start} data-testid="brands-new">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
            {t('brands.new')}
          </button>
        )}
      </div>
      {failed && !sets && <Problem text={t('designs.folders.loadFailed')} />}
      {sets && !sets.length && <BrandsEmpty onNew={fresh.start} />}
      {sets === null && !failed && (
        <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="nn-card h-[104px] animate-pulse" data-testid="skeleton" />
          ))}
        </div>
      )}
      {sorted.length > 0 && (
        <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4" data-testid="brands-tiles">
          {sorted.map((set) => (
            <Link key={set.id} to={`/brands/${set.id}`} className="nn-card flex min-w-0 flex-col gap-3 p-4 hover:bg-ink-800" title={set.name} data-testid="brand-tile">
              <span className="block truncate text-[14px] font-semibold text-mist-100">{set.name}</span>
              <Swatches colors={set.colors.slice(0, 8).map((color) => color.value)} />
              <span className="block truncate text-xs text-mist-500">{set.own ? ' ' : t('sharing.by', { name: set.owner })}</span>
            </Link>
          ))}
        </div>
      )}
      {fresh.node}
    </div>
  )
}

// ---- One set -------------------------------------------------------------------------------------------------------

function Card({ title, onAdd, add, children, testId }: { title: string; onAdd?: () => void; add?: string; children: ReactNode; testId: string }) {
  return (
    <section className="nn-card flex min-w-0 flex-col gap-3 p-4" data-testid={testId}>
      <div className="flex items-center gap-2">
        <h2 className="m-0 min-w-0 flex-1 truncate text-[15px] font-bold text-mist-100">{title}</h2>
        {onAdd && (
          <button type="button" className="nn-btn nn-btn-ghost h-8 shrink-0" onClick={onAdd} data-testid={`${testId}-add`}>
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
            {add}
          </button>
        )}
      </div>
      {children}
    </section>
  )
}

function RemoveButton({ name, onClick, testId }: { name: string; onClick: () => void; testId: string }) {
  const { t } = useTranslation()
  return (
    <button type="button" className="rounded-md p-1 text-mist-500 hover:bg-ink-700 hover:text-mist-100" aria-label={t('brands.removeOne', { name })} title={t('brands.removeOne', { name })} onClick={onClick} data-testid={testId}>
      <X className="h-4 w-4" aria-hidden />
    </button>
  )
}

/** A font's name in itself, grey until its face is there. */
export function FontLabel({ family, name, className = 'text-[18px] text-mist-100', wrap = false }: { family: string; name: string; className?: string; wrap?: boolean }) {
  const [ready, setReady] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    void previewFace(family).then((ok) => alive && setReady(ok))
    return () => {
      alive = false
    }
  }, [family])
  return (
    // `wrap` for narrow tiles: a long name goes on over a second line instead of being cut.
    <span className={(wrap ? 'block max-w-full min-w-0 break-words hyphens-auto ' : 'block min-w-0 truncate ') + className} style={ready ? { fontFamily: previewFamily(family) } : undefined} title={name}>
      {name}
    </span>
  )
}

/** A Google font for the set: the list of Google fonts with its search. */
function AddFontDialog({ onPick, onClose }: { onPick: (family: string) => Promise<void>; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const [all, setAll] = useState<string[] | null>(null)
  const [query, setQuery] = useState('')
  const [problem, setProblem] = useState('')
  useEffect(() => {
    fontListing().then(
      (found) => setAll(found.fonts.map((entry) => entry[0])),
      (error) => setProblem(problemText(error)),
    )
  }, [])
  const needle = query.trim().toLocaleLowerCase()
  const hits = (all ?? []).filter((family) => !needle || family.toLocaleLowerCase().includes(needle)).slice(0, 60)
  return (
    <Dialog title={t('workbench.fonts.title')} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <SearchField size="sm" label={t('workbench.fonts.search', { number: new Intl.NumberFormat(i18n.language).format(all?.length ?? 0) })} value={query} onValue={setQuery} testId="brand-font-search" />
        <ul className="nn-scroll m-0 max-h-80 list-none overflow-y-auto p-0" data-testid="brand-font-list">
          {hits.map((family) => (
            <li key={family}>
              <button
                type="button"
                className="flex w-full items-center rounded-[8px] px-2 py-2 text-left hover:bg-ink-800"
                onClick={() =>
                  void onPick(family).then(onClose, (error) => setProblem(problemText(error)))
                }
                data-testid="brand-font-pick"
              >
                <FontLabel family={family} name={family} className="text-[17px] text-mist-100" />
              </button>
            </li>
          ))}
          {all && !hits.length && <li className="px-2 py-2 text-[13px] text-mist-400">{t('workbench.fonts.none')}</li>}
        </ul>
        <Problem text={problem} />
      </div>
    </Dialog>
  )
}

/** "Hinzufügen" of a colour: the colour picker or its code. */
function AddColor({ onAdd, onCancel }: { onAdd: (color: string) => Promise<void>; onCancel: () => void }) {
  const { t } = useTranslation()
  const [color, setColor] = useState('#84cc16')
  const [code, setCode] = useState('#84CC16')
  const valid = /^#[0-9a-fA-F]{6}$/.test(code.trim())
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid) void onAdd(code.trim().toLowerCase())
      }}
      data-testid="brand-color-form"
    >
      <input
        type="color"
        aria-label={t('workbench.paint.own')}
        className="h-9 w-11 shrink-0 cursor-pointer rounded-[8px] border border-ink-700 bg-ink-850 p-1"
        value={color}
        onChange={(event) => {
          setColor(event.target.value)
          setCode(event.target.value.toUpperCase())
        }}
      />
      <input
        className="nn-field h-9 w-28 uppercase"
        aria-label={t('brands.colorCode')}
        value={code}
        maxLength={7}
        onChange={(event) => {
          setCode(event.target.value)
          if (/^#[0-9a-fA-F]{6}$/.test(event.target.value)) setColor(event.target.value.toLowerCase())
        }}
        data-testid="brand-color-code"
      />
      <button type="submit" className="nn-btn nn-btn-accent h-9" disabled={!valid} data-testid="brand-color-save">
        {t('brands.add')}
      </button>
      <button type="button" className="nn-btn nn-btn-ghost h-9" onClick={onCancel}>
        {t('common.cancel')}
      </button>
    </form>
  )
}

function fontLine(font: BrandFont, t: (key: string, options?: Record<string, unknown>) => string): string {
  const files = font.source !== 'upload' ? '' : font.cuts > 1 ? t('brands.cuts', { count: font.cuts }) : font.file_name
  return [font.source === 'upload' ? t('brands.uploaded') : t('brands.google'), files, font.role ? t(`brands.roles.${font.role}`) : '']
    .filter(Boolean)
    .join(' · ')
}

export function BrandPage() {
  const { t } = useTranslation()
  const share = useShareTexts()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [set, setSet] = useState<BrandSet | null>(null)
  const [missing, setMissing] = useState(false)
  const [problem, setProblem] = useState('')
  const [dialog, setDialog] = useState<ReactNode>(null)
  const [menu, setMenu] = useState<MenuAnchor | null>(null)
  const [adding, setAdding] = useState<'color' | null>(null)
  const [uploading, setUploading] = useState(0)
  const [over, setOver] = useState(false)
  const logoInput = useRef<HTMLInputElement>(null)
  const fontInput = useRef<HTMLInputElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const close = () => setDialog(null)
  useTitle(set?.name ?? t('brands.title'))

  const show = useCallback((found: BrandSet) => {
    setSet((old) => (old && old.updated_at === found.updated_at && old.name === found.name && JSON.stringify(old) === JSON.stringify(found) ? old : found))
    putBrand(found)
  }, [])

  const load = useCallback(async () => {
    try {
      show(await brandsApi.get(id))
      setMissing(false)
    } catch {
      setMissing(true)
    }
  }, [id, show])

  useEffect(() => {
    setSet(null)
    void load()
  }, [load])

  // What somebody else adds or removes shows without reloading.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, WATCH_MS)
    return () => window.clearInterval(timer)
  }, [load])

  const run = async (change: () => Promise<BrandSet>) => {
    setProblem('')
    try {
      show(await change())
    } catch (error) {
      setProblem(problemText(error))
      void load()
    }
  }

  if (missing) return <NotFound text={t('sharing.gone')} to="/brands" back={t('brands.title')} />
  if (!set) return <div className="px-6 py-6" aria-busy data-testid="brand-loading" />

  const may = set.level === 'owner' || set.level === 'edit'
  const levelWord = (level: string) => (share.levels as Record<string, string>)[level] ?? level

  const uploadLogos = async (files: File[]) => {
    for (const file of files) {
      setProblem('')
      try {
        const image = await imagesApi.upload(file, file.name)
        show(await brandsApi.add(set.id, 'logo', image.id))
      } catch (error) {
        setProblem(problemText(error))
      }
    }
  }

  const uploadFonts = async (files: File[]) => {
    setProblem('')
    const problems: string[] = []
    for (const file of files) {
      setUploading((count) => count + 1)
      try {
        show(await brandsApi.uploadFont(set.id, file, file.name))
      } catch (error) {
        problems.push(problemText(error))
      } finally {
        setUploading((count) => count - 1)
      }
    }
    setProblem(problems.join(' '))
    brandsChanged()
  }

  const askTrash = () =>
    setDialog(
      <ConfirmDialog
        title={t('brands.trashAsk', { name: set.name })}
        text={[t('brands.trashText'), set.shared_with.length ? t('brands.trashShared', { count: set.shared_with.length }) : ''].filter(Boolean).join(' ')}
        confirm={{ label: t('brands.trashGo'), kind: 'danger', icon: 'Trash2' }}
        cancel={t('common.cancel')}
        closeLabel={t('common.close')}
        onConfirm={() =>
          void brandsApi.trash(set.id).then(
            () => {
              close()
              brandsChanged()
              navigate('/brands')
              showToast(t('designs.toast.trashed', { name: set.name }), () => {
                void brandsApi.restore(set.id).then(brandsChanged, (error) => showToast(problemText(error)))
              })
            },
            (error) => {
              close()
              setProblem(problemText(error))
            },
          )
        }
        onCancel={close}
        testId="brand-trash-dialog"
      />,
    )

  const rename = () =>
    setDialog(
      <NameDialog
        title={t('brands.rename')}
        initial={set.name}
        placeholder={t('brands.namePlaceholder')}
        max={NAME_MAX}
        saveLabel={t('designs.save')}
        save={async (name) => {
          show(await brandsApi.rename(set.id, name))
          brandsChanged()
        }}
        onClose={close}
      />,
    )

  const people = set.shared_with.map((person) => t('brands.person', { name: person.name, level: levelWord(person.level) })).join(', ')

  return (
    <div className="flex min-h-full flex-col px-6 py-6" data-testid="brand-page">
      <nav aria-label={t('designs.path')} className="mb-1 flex flex-wrap items-center gap-1 text-sm text-mist-500" data-testid="brand-path">
        <Link to="/brands" className="hover:text-mist-100 hover:underline">
          {t('brands.title')}
        </Link>
        <span aria-hidden>›</span>
        <span className="min-w-0 truncate" title={set.name}>
          {set.name}
        </span>
      </nav>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 min-w-0 flex-1 truncate text-2xl font-bold tracking-[-0.02em] text-mist-100" title={set.name} data-testid="brand-title">
          {set.name}
        </h1>
        {set.level === 'owner' && (
          <button type="button" className="nn-btn nn-btn-ghost h-9" onClick={() => setDialog(<ShareFor kind="brand" id={set.id} name={set.name} onClose={() => {
            close()
            void load()
          }} />)} data-testid="brand-share">
            <Share2 className="h-4 w-4" strokeWidth={1.8} aria-hidden />
            {share.terms.shareMenu}
          </button>
        )}
        <button ref={more} type="button" className="nn-btn nn-btn-ghost h-9 w-9 px-0" aria-label={t('brands.more', { name: set.name })} title={t('brands.more', { name: set.name })} onClick={() => setMenu(more.current)} data-testid="brand-more">
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <p className="m-0 mt-1 truncate text-sm text-mist-500" data-testid="brand-shared">
        {set.level === 'owner' ? (people ? t('brands.sharedWith', { people }) : ' ') : t('sharing.by', { name: set.owner })}
      </p>
      <Problem text={problem} />

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title={t('brands.logos')} add={t('brands.add')} onAdd={may ? () => logoInput.current?.click() : undefined} testId="brand-logos">
          <input ref={logoInput} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/svg+xml,.heic,.svg" onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            event.target.value = ''
            void uploadLogos(files)
          }} />
          {set.logos.length ? (
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-3 p-0">
              {set.logos.map((logo, index) => (
                <li key={logo.id} className="relative flex aspect-square items-center justify-center rounded-[10px] bg-[repeating-conic-gradient(#e8e8ee_0_25%,#ffffff_0_50%)] bg-[length:16px_16px] p-2" data-testid="brand-logo">
                  <img src={imageUrl(logo.image, 'thumb')} alt={`${t('brands.logo')} ${index + 1}`} className="max-h-full max-w-full object-contain" />
                  {may && (
                    <span className="absolute top-1 right-1 rounded-md bg-ink-900/80">
                      <RemoveButton name={`${t('brands.logo')} ${index + 1}`} onClick={() => void run(() => brandsApi.remove(set.id, logo.id))} testId="brand-logo-remove" />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
        </Card>

        <Card title={t('brands.colors')} add={t('brands.add')} onAdd={may ? () => setAdding('color') : undefined} testId="brand-colors">
          {adding === 'color' && (
            <AddColor
              onAdd={async (color) => {
                await run(() => brandsApi.add(set.id, 'color', color))
                setAdding(null)
              }}
              onCancel={() => setAdding(null)}
            />
          )}
          {set.colors.length > 0 && (
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 p-0">
              {set.colors.map((color) => (
                <li key={color.id} className="flex items-center gap-2 rounded-[10px] border border-ink-700 p-1.5" data-testid="brand-color">
                  <span className="h-8 w-8 shrink-0 rounded-[8px] border border-[#dcdce4]" style={{ background: color.value }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-mist-200">{color.value.toUpperCase()}</span>
                  {may && <RemoveButton name={color.value} onClick={() => void run(() => brandsApi.remove(set.id, color.id))} testId="brand-color-remove" />}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t('brands.fonts')} add={t('brands.add')} onAdd={may ? () => setDialog(<AddFontDialog onPick={(family) => run(() => brandsApi.add(set.id, 'font', family))} onClose={close} />) : undefined} testId="brand-fonts">
          {set.fonts.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {set.fonts.map((font) => (
                <li key={font.id} className="flex items-center gap-2 rounded-[10px] px-1 py-1.5" data-testid="brand-font">
                  <div className="min-w-0 flex-1">
                    <FontLabel family={font.family} name={font.name} />
                    <span className="block truncate text-xs text-mist-500" data-testid="brand-font-line">
                      {fontLine(font, t)}
                    </span>
                  </div>
                  {may && (
                    <>
                      <select
                        className="nn-field h-8 w-auto max-w-[11rem] shrink-0 py-0 text-[12.5px]"
                        aria-label={t('brands.roleOf', { name: font.name })}
                        value={font.role}
                        onChange={(event) => void run(() => brandsApi.role(set.id, font.id, event.target.value as Role))}
                        data-testid="brand-font-role"
                      >
                        <option value="">—</option>
                        {ROLES.map((role) => (
                          <option key={role} value={role}>
                            {t(`brands.roles.${role}`)}
                          </option>
                        ))}
                      </select>
                      {font.source === 'upload' && (
                        <button
                          type="button"
                          className="rounded-md p-1 text-mist-500 hover:bg-ink-700 hover:text-mist-100"
                          aria-label={t('brands.rename')}
                          title={t('brands.rename')}
                          onClick={() =>
                            setDialog(
                              <NameDialog
                                title={t('brands.rename')}
                                initial={font.name}
                                placeholder={font.file_name}
                                max={NAME_MAX}
                                saveLabel={t('designs.save')}
                                save={async (name) => show(await brandsApi.renameFont(set.id, font.id, name))}
                                onClose={close}
                              />,
                            )
                          }
                          data-testid="brand-font-rename"
                        >
                          <PenLine className="h-4 w-4" aria-hidden />
                        </button>
                      )}
                      <RemoveButton name={font.name} onClick={() => void run(() => brandsApi.remove(set.id, font.id))} testId="brand-font-remove" />
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {may && (
          <Card title={t('brands.upload')} testId="brand-upload">
            <input ref={fontInput} type="file" hidden multiple accept=".ttf,.otf,.woff2,font/ttf,font/otf,font/woff2" onChange={(event) => {
              const files = Array.from(event.target.files ?? [])
              event.target.value = ''
              void uploadFonts(files)
            }} />
            <button
              type="button"
              className={'flex min-h-28 flex-col items-center justify-center gap-2 rounded-[12px] border-2 border-dashed px-4 py-6 text-center text-[13px] ' + (over ? 'border-accent-500 bg-ink-800 text-mist-100' : 'border-ink-600 text-mist-400 hover:bg-ink-800')}
              onClick={() => fontInput.current?.click()}
              onDragOver={(event) => {
                if (!event.dataTransfer.types.includes('Files')) return
                event.preventDefault()
                setOver(true)
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(event) => {
                event.preventDefault()
                setOver(false)
                void uploadFonts(Array.from(event.dataTransfer.files))
              }}
              data-testid="brand-upload-drop"
            >
              <Upload className="h-5 w-5" aria-hidden />
              {uploading ? t('brands.uploading') : t('brands.drop')}
            </button>
            <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400" data-testid="brand-license">
              {t('brands.license')}
            </p>
          </Card>
        )}
      </div>

      {menu && (
        <Menu anchor={menu} onClose={() => setMenu(null)} label={t('brands.more', { name: set.name })} width={230} testId="brand-menu">
          {may && (
            <button type="button" role="menuitem" className="nn-menu-item" onClick={() => { setMenu(null); rename() }} data-testid="brand-rename">
              <PenLine className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
              {t('brands.rename')}
            </button>
          )}
          {set.level === 'owner' ? (
            <button type="button" role="menuitem" className="nn-menu-item text-bad-500 not-disabled:hover:text-bad-500" onClick={() => { setMenu(null); askTrash() }} data-testid="brand-trash">
              <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
              {t('designs.menu.trash')}
            </button>
          ) : (
            <button
              type="button"
              role="menuitem"
              className="nn-menu-item text-bad-500 not-disabled:hover:text-bad-500"
              onClick={() => {
                setMenu(null)
                setDialog(<LeaveDialog kind="brand" id={set.id} name={set.name} onClose={close} onDone={() => {
                  brandsChanged()
                  navigate('/brands')
                }} />)
              }}
              data-testid="brand-leave"
            >
              <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
              {share.terms.leaveMenu}
            </button>
          )}
        </Menu>
      )}
      {dialog}
    </div>
  )
}
