/**
 * "Mit mir geteilt": the designs and folders others share with the account, each with
 * whose it is, and a shared folder opened with its folders and designs at the folder's level. A design opens in the
 * workbench at its level; the menus offer what the level allows (`actions.tsx`).
 */
import { LogOut, MoreHorizontal, Share2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { Menu, type MenuAnchor } from '../../components/Menu'
import { NotFound } from '../../components/NotFound'
import { usePhone } from '../../lib/phone'
import { useTitle } from '../../lib/title'
import { useShareTexts } from '../../vendor/nexteilen'
import { useDesignActions } from '../actions'
import { mayShare, type FolderLook, type Level } from '../api'
import { DesignItem, Skeletons } from '../DesignsPage'
import { isGone, ListProblem } from '../ListProblem'
import { FolderMark } from '../FolderMark'
import { PhoneShared } from '../phone/PhoneHome'
import { useDesignsState } from '../store'
import { sharedApi, type SharedDesign } from './api'
import { LeaveDialog, ShareFor } from './Share'

type FolderEntry = FolderLook & { id: string; name: string; designs_total: number; owner?: string; level?: Level }

/** A folder tile; a folder shared directly has its menu ("Teilen …" with "Verwalten", "Verlassen …"). */
function SharedFolderTile({ folder, onMenu }: { folder: FolderEntry; onMenu?: (anchor: MenuAnchor) => void }) {
  const { t } = useTranslation()
  const more = useRef<HTMLButtonElement>(null)
  return (
    <div className="nn-card flex items-center gap-1 pr-1.5 hover:bg-ink-800">
      <Link
        to={`/shared/folder/${folder.id}`}
        className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-3"
        title={folder.name}
        onContextMenu={(event) => {
          if (!onMenu) return
          event.preventDefault()
          onMenu({ x: event.clientX, y: event.clientY })
        }}
        data-testid="shared-folder-tile"
      >
        <FolderMark folder={folder} size={20} fallback="var(--color-accent-400)" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-semibold text-mist-100">{folder.name}</span>
          {folder.owner && <span className="block truncate text-xs text-mist-500">{t('sharing.by', { name: folder.owner })}</span>}
        </span>
        <span className="text-xs text-mist-500 tabular-nums">{folder.designs_total}</span>
      </Link>
      {onMenu && (
        <button
          ref={more}
          type="button"
          aria-label={t('designs.menu.label', { name: folder.name })}
          title={t('designs.menu.label', { name: folder.name })}
          className="rounded-md p-1 text-mist-500 hover:bg-ink-700 hover:text-mist-100"
          onClick={() => onMenu(more.current!)}
          data-testid="shared-folder-more"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  )
}

/** "Mit mir geteilt" and a shared folder; on a phone the phone overview instead. */
export function SharedPage() {
  const phone = usePhone()
  const { id } = useParams()
  return phone ? <PhoneShared key={id ?? ''} folderId={id} /> : <DesktopShared />
}

function DesktopShared() {
  const { t } = useTranslation()
  const { terms } = useShareTexts()
  const { id: folderId } = useParams()
  const navigate = useNavigate()
  const { version } = useDesignsState()
  const actions = useDesignActions()
  const [designs, setDesigns] = useState<SharedDesign[] | null>(null)
  const [folders, setFolders] = useState<FolderEntry[]>([])
  // The head belongs to the folder it was read for: when the next folder fails, the one before does not show on.
  const [read, setHead] = useState<(FolderLook & { id: string; name: string; owner: string; level: Level; path: { id: string; name: string }[] }) | null>(null)
  const head = read && read.id === folderId ? read : null
  const [missing, setMissing] = useState(false)
  // Not loaded for another reason than a share that is gone (the connection, the server).
  const [failed, setFailed] = useState(false)
  const asked = useRef(0)
  const [menu, setMenu] = useState<{ folder: FolderEntry; anchor: MenuAnchor } | null>(null)
  const [dialog, setDialog] = useState<ReactNode>(null)
  const close = () => setDialog(null)

  useTitle(head?.name ?? terms.sharedWithMe)

  const load = useCallback(async () => {
    // An answer to an older request (another folder opened meanwhile) is thrown away.
    const ticket = ++asked.current
    setFailed(false)
    try {
      if (folderId) {
        const found = await sharedApi.folder(folderId)
        if (ticket !== asked.current) return
        setHead({ id: found.folder.id, name: found.folder.name, icon: found.folder.icon, color: found.folder.color, owner: found.folder.owner, level: found.folder.level, path: found.path })
        setFolders(found.folders)
        setDesigns(found.designs)
      } else {
        const found = await sharedApi.list()
        if (ticket !== asked.current) return
        setHead(null)
        setFolders(found.folders)
        setDesigns(found.designs)
      }
      setMissing(false)
    } catch (error) {
      if (ticket !== asked.current) return
      if (isGone(error)) setMissing(true)
      else setFailed(true)
    }
  }, [folderId])

  useEffect(() => {
    setDesigns(null)
    setFolders([])
    void load()
  }, [load])

  // Somebody's change (a share taken back, left, renamed) shows at once.
  useEffect(() => {
    if (version) void load()
  }, [version, load])

  if (missing) return <NotFound text={t('sharing.gone')} to="/shared" back={terms.sharedWithMe} />

  const empty = designs !== null && !designs.length && !folders.length
  const pick = (run: () => void) => () => {
    setMenu(null)
    run()
  }

  return (
    <div className="flex min-h-full flex-col px-6 py-6" data-testid="shared-page">
      {folderId && head && (
        <nav aria-label={t('designs.path')} className="mb-1 flex flex-wrap items-center gap-1 text-sm text-mist-500" data-testid="shared-path">
          <Link to="/shared" className="hover:text-mist-100 hover:underline">
            {terms.sharedWithMe}
          </Link>
          {head.path.slice(0, -1).map((step) => (
            <span key={step.id} className="flex min-w-0 items-center gap-1">
              <span aria-hidden>›</span>
              <Link to={`/shared/folder/${step.id}`} className="truncate hover:text-mist-100 hover:underline" title={step.name}>
                {step.name}
              </Link>
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {head && (
          <span data-testid="folder-head-mark">
            <FolderMark folder={head} size={22} fallback="var(--color-accent-400)" />
          </span>
        )}
        <h1 className="m-0 min-w-0 truncate text-2xl font-bold tracking-[-0.02em] text-mist-100" title={head?.name}>
          {head?.name ?? terms.sharedWithMe}
        </h1>
        {head && <span className="text-sm text-mist-500">{t('sharing.by', { name: head.owner })}</span>}
      </div>

      {empty && !folderId && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 pb-24 text-center" data-testid="shared-empty">
          <h2 className="m-0 text-lg font-semibold text-mist-100">{t('sharing.empty')}</h2>
          <p className="m-0 max-w-md text-sm text-mist-400">{t('sharing.emptyText')}</p>
        </div>
      )}
      {empty && folderId && (
        <div className="mt-10 rounded-[14px] border border-dashed border-ink-600 px-6 py-12 text-center" data-testid="shared-folder-empty">
          <h2 className="m-0 text-lg font-semibold text-mist-100">{t('designs.emptyFolder.title')}</h2>
        </div>
      )}

      {folders.length > 0 && (
        <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3" data-testid="shared-folders">
          {folders.map((folder) => (
            <SharedFolderTile key={folder.id} folder={folder} onMenu={folderId ? undefined : (anchor) => setMenu({ folder, anchor })} />
          ))}
        </div>
      )}

      {failed && designs === null && <ListProblem kind="shared" onRetry={() => void load()} />}
      {!empty && !(failed && designs === null) && (
        <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4" data-testid="shared-designs" aria-busy={designs === null || undefined}>
          {designs === null ? <Skeletons view="tiles" count={6} /> : designs.map((design) => (
                <DesignItem
                  key={design.id}
                  design={design}
                  view="tiles"
                  onMenu={actions.openDesign}
                  onFavorite={(changed, on) => setDesigns((now) => now && now.map((item) => (item.id === changed.id ? { ...item, favorite: on } : item)))}
                />
              ))}
        </div>
      )}

      {menu && (
        <Menu anchor={menu.anchor} onClose={() => setMenu(null)} label={t('designs.menu.label', { name: menu.folder.name })} width={230} testId="shared-folder-menu">
          {mayShare(menu.folder.level) && (
            <button
              type="button"
              role="menuitem"
              className="nn-menu-item"
              onClick={pick(() => setDialog(<ShareFor kind="folder" id={menu.folder.id} name={menu.folder.name} onClose={close} onLeave={() => navigate('/shared')} />))}
              data-testid="shared-folder-share"
            >
              <Share2 className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
              {terms.shareMenu}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="nn-menu-item text-bad-500 not-disabled:hover:text-bad-500"
            onClick={pick(() => setDialog(<LeaveDialog kind="folder" id={menu.folder.id} name={menu.folder.name} onClose={close} />))}
            data-testid="shared-folder-leave"
          >
            <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
            {terms.leaveMenu}
          </button>
        </Menu>
      )}
      {dialog}
      {actions.node}
    </div>
  )
}
