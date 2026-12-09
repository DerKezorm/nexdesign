/**
 * The dialogs of the designs and folders, worded as in nexnotes with "Designs" for "Notizen": a name (new folder, rename), "Symbol und Farbe" (the kit's dialog, as in nexnotes), "Verschieben …" with search, the question before a folder goes into the trash, and
 * the questions before deleting for good.
 */
import { Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '../components/Dialog'
import { Problem } from '../components/Field'
import { problemText } from '../lib/errors'
import { useAccountId } from '../state/auth'
import { SymbolColorDialog } from '../vendor/nexui'
import { designsApi, type FolderLook, type Impact } from './api'
import { DEFAULT_SYMBOL, FolderMark } from './FolderMark'
import { colorChoices, recentColorsKey } from './palette'
import { designsChanged, flatTree, subtreeOf, useDesignsState } from './store'

export const FOLDER_NAME_MAX = 60
export const DESIGN_NAME_MAX = 120

function Buttons({ children }: { children: React.ReactNode }) {
  return <div className="mt-5 flex flex-wrap justify-end gap-2">{children}</div>
}

/** A name: a new folder, a folder or design renamed. */
export function NameDialog({
  title,
  initial = '',
  placeholder,
  max,
  save,
  saveLabel,
  onClose,
  allowEmpty = false,
}: {
  title: string
  initial?: string
  placeholder: string
  max: number
  save: (name: string) => Promise<void>
  saveLabel: string
  onClose: () => void
  /** A name that may go again (a page's). */
  allowEmpty?: boolean
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const go = async () => {
    if ((!name.trim() && !allowEmpty) || busy) return
    setBusy(true)
    setProblem('')
    try {
      await save(name.trim())
      onClose()
    } catch (error) {
      setProblem(problemText(error))
      setBusy(false)
    }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void go()
        }}
        className="space-y-3"
      >
        <input
          className="nn-field"
          value={name}
          maxLength={max}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(event) => setName(event.target.value)}
          onFocus={(event) => event.target.select()}
          data-testid="name-field"
        />
        <Problem text={problem} />
        <Buttons>
          <button type="button" className="nn-btn nn-btn-ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="nn-btn nn-btn-accent" disabled={(!name.trim() && !allowEmpty) || busy} data-testid="name-save">
            {saveLabel}
          </button>
        </Buttons>
      </form>
    </Dialog>
  )
}

/** "Verschieben …": a folder (with everything in it) or a design, into a folder or to the top. */
export function MoveDialog({
  item,
  onClose,
}: {
  item: { kind: 'folder' | 'design'; id: string; name: string; at: string | null }
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { tree } = useDesignsState()
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const blocked = useMemo(() => (item.kind === 'folder' ? subtreeOf(tree, item.id) : new Set<string>()), [tree, item])
  const rows = flatTree(tree).filter(({ folder }) => folder.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const go = async (target: string | null) => {
    setBusy(true)
    setProblem('')
    try {
      if (item.kind === 'folder') await designsApi.moveFolder(item.id, target)
      else await designsApi.move(item.id, target)
      designsChanged()
      onClose()
    } catch (error) {
      setProblem(problemText(error))
      setBusy(false)
    }
  }
  const row = (id: string | null, name: string, depth: number, look?: FolderLook) => {
    const self = id !== null && id === item.id && item.kind === 'folder'
    const inside = id !== null && !self && blocked.has(id)
    const here = id === item.at
    const off = self || inside || here || busy
    return (
      <li key={id ?? 'top'}>
        <button
          type="button"
          disabled={off}
          onClick={() => void go(id)}
          className="flex w-full items-center gap-2 rounded-[9px] px-2.5 py-2 text-left text-sm text-mist-100 hover:bg-ink-800 disabled:cursor-default disabled:text-mist-600 disabled:hover:bg-transparent"
          style={{ paddingLeft: 10 + depth * 16 }}
          title={name}
        >
          {look && <FolderMark folder={look} />}
          <span className="min-w-0 flex-1 truncate">{name}</span>
          {self && <span className="text-xs">{t('designs.move.itself')}</span>}
          {inside && <span className="text-xs">{t('designs.move.inside')}</span>}
          {here && <span className="text-xs">{t('designs.move.here')}</span>}
        </button>
      </li>
    )
  }
  return (
    <Dialog title={t('designs.move.title', { name: item.name })} onClose={onClose}>
      <div className="space-y-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-mist-500" aria-hidden />
          <input className="nn-field pl-9" value={query} placeholder={t('designs.move.search')} aria-label={t('designs.move.search')} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <ul className="nn-scroll max-h-72 overflow-y-auto" aria-label={t('designs.move.targets')} data-testid="move-targets">
          {!query.trim() && row(null, t('home.myDesigns'), 0)}
          {rows.map(({ folder, depth }) => row(folder.id, folder.name, query.trim() ? 0 : depth + 1, folder))}
          {query.trim() && rows.length === 0 && <li className="px-2.5 py-2 text-sm text-mist-500">{t('designs.move.none')}</li>}
        </ul>
        {item.kind === 'folder' && blocked.size > 1 && <p className="text-xs text-mist-500">{t('designs.move.notInside')}</p>}
        <Problem text={problem} />
      </div>
    </Dialog>
  )
}

/** Before a folder goes into the trash: how much goes with it and for how long. */
/** "Symbol und Farbe" of a folder: the kit's dialog with the twelve colors of the folders and the own colors this
 *  browser used last for the account; nothing is stored before "Speichern" (ui 1.6.0), as in nexnotes. */
export function FolderStyleDialog({ folder, onClose }: { folder: { id: string; name: string } & Partial<FolderLook>; onClose: () => void }) {
  const { t } = useTranslation()
  const account = useAccountId()
  const { tree } = useDesignsState()
  const now = tree?.folders.find((entry) => entry.id === folder.id) ?? folder
  const icon = now.icon ?? ''
  const color = now.color ?? ''
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async ({ symbol, color: chosen }: { symbol: string; color: string }) => {
    const change: Partial<FolderLook> = {}
    if (symbol !== (icon || DEFAULT_SYMBOL)) change.icon = symbol
    if (chosen !== color) change.color = chosen
    if (Object.keys(change).length === 0) return onClose()
    setBusy(true)
    setProblem('')
    try {
      await designsApi.styleFolder(folder.id, change)
      designsChanged()
      onClose()
    } catch (error) {
      setProblem(problemText(error))
      setBusy(false)
    }
  }
  return (
    <SymbolColorDialog
      value={{ symbol: icon || DEFAULT_SYMBOL, color }}
      colors={colorChoices(t)}
      none
      recentKey={recentColorsKey(account)}
      title={t('designs.folders.styleTitle')}
      name={now.name}
      fallback={DEFAULT_SYMBOL}
      busy={busy}
      error={problem || undefined}
      onSave={(look) => void save(look)}
      onClose={onClose}
      testId="folder-style"
    />
  )
}

export function FolderTrashDialog({ folder, onClose, onDone }: { folder: { id: string; name: string }; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation()
  const [impact, setImpact] = useState<Impact | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    designsApi.impact(folder.id).then(setImpact, (error) => setProblem(problemText(error)))
  }, [folder.id])
  const go = async () => {
    setBusy(true)
    try {
      await designsApi.trashFolder(folder.id)
      designsChanged()
      onDone?.()
      onClose()
    } catch (error) {
      setProblem(problemText(error))
      setBusy(false)
    }
  }
  const empty = impact && impact.designs === 0 && impact.folders === 0
  return (
    <Dialog title={t('designs.folderTrash.title', { name: folder.name })} onClose={onClose}>
      <div className="space-y-2 text-sm text-mist-200" data-testid="folder-trash">
        {impact && (
          <p className="m-0">
            {empty
              ? t('designs.folderTrash.empty')
              : t('designs.folderTrash.with', {
                  folders: t('designs.count.subfolders', { count: impact.folders }),
                  designs: t('designs.count.designs', { count: impact.designs }),
                })}
          </p>
        )}
        {impact && <p className="m-0 text-mist-400">{t('designs.folderTrash.keep', { count: impact.trash_days })}</p>}
        <Problem text={problem} />
      </div>
      <Buttons>
        <button type="button" className="nn-btn nn-btn-ghost" onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button type="button" className="nn-btn nn-btn-danger" disabled={!impact || busy} onClick={() => void go()} data-testid="folder-trash-go">
          {t('designs.menu.trash')}
        </button>
      </Buttons>
    </Dialog>
  )
}

/** "Endgültig löschen?" and "Papierkorb leeren?" (worded as in nexnotes). */
export function FinalDialog({ title, text, go, onClose }: { title: string; text: string; go: () => Promise<void>; onClose: () => void }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const run = async () => {
    setBusy(true)
    try {
      await go()
      onClose()
    } catch (error) {
      setProblem(problemText(error))
      setBusy(false)
    }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="space-y-2 text-sm text-mist-200" data-testid="final-dialog">
        <p className="m-0">{text}</p>
        <p className="m-0 text-mist-400">{t('designs.trash.final')}</p>
        <Problem text={problem} />
      </div>
      <Buttons>
        <button type="button" className="nn-btn nn-btn-ghost" onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button type="button" className="nn-btn nn-btn-danger" disabled={busy} onClick={() => void run()} data-testid="final-go">
          {t('designs.trash.purgeGo')}
        </button>
      </Buttons>
    </Dialog>
  )
}
