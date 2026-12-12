/**
 * The places of the sidebar: "Neues Design", "Suchen", "Meine Designs" with its number, the
 * places "Mit mir geteilt", "Vorlagen" and "Marken-Sets", "Ordner" with "+" and the tree, and at the bottom "Papierkorb" with
 * its number. The tree opens and closes per device; designs and folders can be dragged onto a folder. Each
 * folder shows its symbol in its color and opens its menu from "…" or the right mouse button, as in nexnotes.
 */
import { ChevronDown, ChevronRight, Frame, LayoutGrid, LayoutTemplate, MoreHorizontal, Palette, Plus, Search, Trash2, Users } from 'lucide-react'
import { useState, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, useMatch, useNavigate } from 'react-router-dom'

import { useDevicePref } from '../lib/devicePref'
import { useShareTexts } from '../vendor/nexteilen'
import { problemText } from '../lib/errors'
import { useFolderActions } from './actions'
import { designsApi, type Folder } from './api'
import { FolderMark } from './FolderMark'
import { FormatDialog } from './FormatDialog'
import { requestOpen } from './gallery/OpenFiles'
import { children, countLabel, countWords, designsChanged, indent, useDesignsState } from './store'
import { DRAG_DESIGN, DRAG_FOLDER, useOpenFolder } from './places'
import { showToast } from './toastStore'

const ENTRY = 'flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-sm transition-colors '
const look = ({ isActive }: { isActive: boolean }) => ENTRY + (isActive ? 'nn-chosen' : 'text-mist-300 hover:bg-ink-800 hover:text-mist-100')


/** What a drop onto a folder (or the top, `null`) does: move the design or the folder there. */
async function dropOn(event: DragEvent, target: string | null): Promise<void> {
  // .nexdesign files dropped here open into this place.
  if (event.dataTransfer.types.includes('Files')) {
    requestOpen(Array.from(event.dataTransfer.files), target)
    return
  }
  const design = event.dataTransfer.getData(DRAG_DESIGN)
  const folder = event.dataTransfer.getData(DRAG_FOLDER)
  try {
    if (design) await designsApi.move(design, target)
    else if (folder && folder !== target) await designsApi.moveFolder(folder, target)
    else return
    designsChanged()
  } catch (error) {
    showToast(problemText(error))
  }
}

function accepts(event: DragEvent): boolean {
  const types = event.dataTransfer.types
  return types.includes(DRAG_DESIGN) || types.includes(DRAG_FOLDER) || types.includes('Files')
}

function Count({ value }: { value: ReactNode }) {
  return <span className="shrink-0 text-xs text-mist-500 tabular-nums">{value}</span>
}

/** A folder in the tree, built like nexnotes' row: the arrow when it has subfolders, its symbol in its color, its name
 *  and its number; "…" on hover (on touch always) and the right mouse button open its menu. */
function FolderRow({ folder, depth, open, toggle, onMenu }: { folder: Folder; depth: number; open: Set<string>; toggle: (id: string) => void; onMenu: (folder: Folder, anchor: HTMLElement | { x: number; y: number }) => void }) {
  const { t } = useTranslation()
  const { tree } = useDesignsState()
  const [over, setOver] = useState(false)
  const kids = children(tree, folder.id)
  const isOpen = open.has(folder.id)
  const chosen = useMatch('/folder/:id')?.params.id === folder.id
  return (
    <li>
      <div
        className={
          'group relative flex h-8 items-center gap-1.5 rounded-lg pr-1 text-[13.5px] select-none pointer-coarse:h-11 ' +
          (chosen ? 'nn-chosen font-semibold' : 'text-mist-100 hover:bg-ink-800') +
          (over ? ' ring-2 ring-accent-500' : '')
        }
        style={{ paddingLeft: indent(depth) }}
        data-testid="sidebar-folder-row"
        onDragOver={(event) => {
          if (!accepts(event)) return
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setOver(false)
          void dropOn(event, folder.id)
        }}
        onContextMenu={(event) => {
          event.preventDefault()
          onMenu(folder, { x: event.clientX, y: event.clientY })
        }}
      >
        {kids.length > 0 ? (
          <button
            type="button"
            className="-mx-[5px] flex h-6 w-6 shrink-0 items-center justify-center rounded text-mist-500 hover:text-mist-100"
            aria-label={isOpen ? t('designs.folders.collapse') : t('designs.folders.expand')}
            aria-expanded={isOpen}
            onClick={() => toggle(folder.id)}
            data-testid="sidebar-folder-toggle"
          >
            {isOpen ? <ChevronDown className="h-3 w-3" strokeWidth={3} aria-hidden /> : <ChevronRight className="h-3 w-3" strokeWidth={3} aria-hidden />}
          </button>
        ) : (
          <span aria-hidden className="w-3.5 shrink-0" />
        )}
        <NavLink
          to={`/folder/${folder.id}`}
          className="relative flex h-full min-w-0 flex-1 items-center gap-1.5 outline-offset-[-2px]"
          // The count's meaning: in the title for the pointer (the number hides while hovered), in words for a screen
          // reader.
          title={`${folder.name}\n${countWords(folder, t)}`}
          draggable
          onDragStart={(event) => event.dataTransfer.setData(DRAG_FOLDER, folder.id)}
          data-testid="sidebar-folder"
        >
          <FolderMark folder={folder} />
          <span className="min-w-0 flex-1 truncate">{folder.name}</span>
          <span
            aria-hidden
            className={'shrink-0 text-xs tabular-nums group-focus-within:hidden group-hover:hidden pointer-coarse:hidden ' + (chosen ? 'text-accent-400' : 'text-mist-500')}
            data-testid="sidebar-folder-count"
          >
            {countLabel(folder)}
          </span>
          <span className="sr-only" data-testid="sidebar-folder-count-words">
            {countWords(folder, t)}
          </span>
        </NavLink>
        <button
          type="button"
          aria-label={t('designs.menu.label', { name: folder.name })}
          title={t('designs.menu.label', { name: folder.name })}
          onClick={(event) => onMenu(folder, event.currentTarget.parentElement as HTMLElement)}
          className="hidden shrink-0 rounded p-0.5 text-mist-400 group-focus-within:block group-hover:block hover:bg-ink-700 hover:text-mist-100 pointer-coarse:block"
          data-testid="sidebar-folder-more"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {isOpen && kids.length > 0 && (
        <ul className="m-0 list-none p-0">
          {kids.map((kid) => (
            <FolderRow key={kid.id} folder={kid} depth={depth + 1} open={open} toggle={toggle} onMenu={onMenu} />
          ))}
        </ul>
      )}
    </li>
  )
}

export function SidebarPlaces() {
  const { t } = useTranslation()
  const { terms } = useShareTexts()
  const navigate = useNavigate()
  const { tree, failed } = useDesignsState()
  const openFolder = useOpenFolder()
  const [newDesign, setNewDesign] = useState(false)
  const folders = useFolderActions()
  const [openRaw, setOpenRaw] = useDevicePref('folders.open', (raw) => raw ?? '[]')
  const open = new Set<string>(safeList(openRaw))
  const toggle = (id: string) => {
    const next = new Set(open)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setOpenRaw(JSON.stringify([...next]))
  }
  const [overTop, setOverTop] = useState(false)
  return (
    <div className="space-y-0.5 pb-3" data-testid="sidebar-designs">
      <button type="button" className="nn-btn nn-btn-accent mb-1.5 w-full" onClick={() => setNewDesign(true)} data-testid="sidebar-new-design">
        <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
        {t('home.newDesign')}
      </button>
      <button type="button" className={ENTRY + 'w-full text-mist-300 hover:bg-ink-800 hover:text-mist-100'} onClick={() => navigate('/', { state: { search: Date.now() } })} data-testid="sidebar-search">
        <Search className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
        <span className="min-w-0 flex-1 truncate text-left">{t('designs.search')}</span>
      </button>
      <NavLink
        to="/"
        end
        className={(state) => look(state) + (overTop ? ' ring-2 ring-accent-500' : '')}
        data-testid="sidebar-my-designs"
        onDragOver={(event) => {
          if (!accepts(event)) return
          event.preventDefault()
          setOverTop(true)
        }}
        onDragLeave={() => setOverTop(false)}
        onDrop={(event) => {
          event.preventDefault()
          setOverTop(false)
          void dropOn(event, null)
        }}
      >
        <LayoutGrid className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{t('home.myDesigns')}</span>
        {tree && <Count value={tree.designs} />}
      </NavLink>
      <NavLink to="/shared" className={look} data-testid="sidebar-shared">
        <Users className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{terms.sharedWithMe}</span>
        {tree && tree.shared > 0 && <Count value={tree.shared} />}
      </NavLink>
      {/* "Meine Bilder" lives in the workbench only; no place of its own here. */}
      <NavLink to="/templates" className={look} data-testid="sidebar-templates">
        <LayoutTemplate className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{t('designs.places.templates')}</span>
      </NavLink>
      <NavLink to="/mockups" className={look} data-testid="sidebar-mockups">
        <Frame className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{t('mockups.title')}</span>
      </NavLink>
      <NavLink to="/brands" className={look} data-testid="sidebar-brands">
        <Palette className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{t('designs.places.brandSets')}</span>
        {tree && !!tree.brands && <Count value={tree.brands} />}
      </NavLink>
      <div className="flex items-center justify-between px-2.5 pt-4 pb-1">
        <span className="text-[11px] font-semibold tracking-[0.06em] text-mist-500 uppercase">{t('designs.folders.section')}</span>
        <button
          type="button"
          className="rounded-md p-1 text-mist-500 hover:bg-ink-800 hover:text-mist-100"
          aria-label={t('designs.folders.newTop')}
          title={t('designs.folders.newTop')}
          onClick={() => folders.newFolder(null)}
          data-testid="sidebar-new-folder"
        >
          <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
        </button>
      </div>
      {failed && <p className="px-2.5 text-xs text-bad-500">{t('designs.folders.loadFailed')}</p>}
      <ul className="m-0 list-none p-0" aria-label={t('designs.folders.section')}>
        {children(tree, null).map((folder) => (
          <FolderRow key={folder.id} folder={folder} depth={0} open={open} toggle={toggle} onMenu={(f, anchor) => folders.openFolder(f, anchor)} />
        ))}
      </ul>
      {newDesign && <FormatDialog mode="new" folderId={openFolder} onClose={() => setNewDesign(false)} />}
      {folders.node}
    </div>
  )
}

function safeList(raw: string): string[] {
  try {
    const value = JSON.parse(raw)
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []
  } catch {
    return []
  }
}

/** "Papierkorb" with its number: the last of the sidebar's places, under a line, as in the other nex apps. */
export function SidebarTrash() {
  const { t } = useTranslation()
  const { tree } = useDesignsState()
  return (
    <div className="mt-3 border-t border-ink-700 pt-2 pb-2">
      <NavLink to="/trash" className={look} data-testid="sidebar-trash">
        <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{t('designs.trash.title')}</span>
        {tree && tree.trash > 0 && <Count value={tree.trash} />}
      </NavLink>
    </div>
  )
}
