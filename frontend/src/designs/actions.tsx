/**
 * The menus of a design's tile and of a folder, and what their entries do. A place (the list,
 * a folder page, the sidebar) calls `openDesign` / `openFolder` with the button or the point that opened the menu and
 * renders `node`. A design somebody shared shows what its level allows: "Teilen …" with "Verwalten",
 * renaming from "Bearbeiten" on, and "Verlassen …" instead of "In den Papierkorb".
 */
/* eslint-disable react-refresh/only-export-components -- hooks that render their menus and dialogs */
import {
  Copy,
  Download,
  FileDown,
  FolderInput,
  FolderPlus,
  FolderOpen,
  LayoutTemplate,
  LogOut,
  Maximize2,
  Palette,
  PenLine,
  Share2,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { Menu, type MenuAnchor } from '../components/Menu'
import { problemText } from '../lib/errors'
import { useShareTexts } from '../vendor/nexteilen'
import { designsApi, isOwn, mayEdit, mayShare, requestId, type DesignSummary } from './api'
import { DESIGN_NAME_MAX, FOLDER_NAME_MAX, FolderStyleDialog, FolderTrashDialog, MoveDialog, NameDialog } from './dialogs'
import { save } from './download/choice'
import { DownloadDialog } from './download/DownloadDialog'
import { FormatDialog } from './FormatDialog'
import { filesApi } from './gallery/api'
import { fileRefusal } from './gallery/fileRefusals'
import { OfferDialog } from './gallery/TemplateView'
import { LeaveDialog, ShareFor } from './sharing/Share'
import { designsChanged } from './store'
import { showToast } from './toastStore'

type FolderRef = { id: string; name: string; parent_id: string | null; icon?: string; color?: string }

function Item({ icon: Icon, label, onClick, danger = false, disabled = false, testId }: { icon: LucideIcon; label: string; onClick?: () => void; danger?: boolean; disabled?: boolean; testId?: string }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      aria-disabled={disabled || undefined}
      onClick={onClick}
      data-testid={testId}
      className={'nn-menu-item ' + (danger ? 'text-bad-500 not-disabled:hover:text-bad-500' : '')}
    >
      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
      {label}
    </button>
  )
}

/** Into the trash without a question, with "Rückgängig" for 10 seconds. */
export async function trashDesign(design: { id: string; name: string }, t: (key: string, values?: Record<string, unknown>) => string): Promise<void> {
  try {
    await designsApi.trash(design.id)
    designsChanged()
    showToast(t('designs.toast.trashed', { name: design.name }), () => {
      void designsApi.restore('design', design.id).then(designsChanged, (error) => showToast(problemText(error)))
    })
  } catch (error) {
    showToast(problemText(error))
  }
}

export function useDesignActions() {
  const { t } = useTranslation()
  const { terms } = useShareTexts()
  const navigate = useNavigate()
  const [menu, setMenu] = useState<{ design: DesignSummary; anchor: MenuAnchor } | null>(null)
  const [dialog, setDialog] = useState<ReactNode>(null)
  const close = () => setDialog(null)

  const rename = (design: DesignSummary) =>
    setDialog(
      <NameDialog
        title={t('designs.menu.rename')}
        initial={design.name}
        placeholder={t('designs.namePlaceholder')}
        max={DESIGN_NAME_MAX}
        saveLabel={t('designs.save')}
        save={async (name) => {
          await designsApi.rename(design.id, name)
          designsChanged()
        }}
        onClose={close}
      />,
    )

  const copy = async (design: DesignSummary) => {
    try {
      await designsApi.copy(design.id, t('designs.copyName', { name: design.name }), requestId())
      designsChanged()
    } catch (error) {
      showToast(problemText(error))
    }
  }

  /** "Als Datei sichern": the last saved state as "{Name}.nexdesign". */
  const asFile = async (design: DesignSummary) => {
    try {
      const { blob, name } = await filesApi.fetch(`/api/designs/${design.id}/file`)
      save(blob, name)
    } catch (error) {
      showToast(fileRefusal(error, 'save') ?? problemText(error))
    }
  }

  const pick = (run: () => void) => () => {
    setMenu(null)
    run()
  }
  const own = menu ? isOwn(menu.design.level) : true

  const node = (
    <>
      {menu && (
        <Menu anchor={menu.anchor} onClose={() => setMenu(null)} label={t('designs.menu.label', { name: menu.design.name })} width={230} testId="design-menu">
          <Item icon={FolderOpen} label={t('designs.menu.open')} onClick={pick(() => navigate(`/design/${menu.design.id}`))} />
          {mayEdit(menu.design.level) && <Item icon={PenLine} label={t('designs.menu.rename')} onClick={pick(() => rename(menu.design))} testId="menu-rename" />}
          {own && (
            <Item
              icon={FolderInput}
              label={t('designs.menu.move')}
              onClick={pick(() => setDialog(<MoveDialog item={{ kind: 'design', id: menu.design.id, name: menu.design.name, at: menu.design.folder_id }} onClose={close} />))}
              testId="menu-move"
            />
          )}
          <Item icon={Copy} label={t('designs.menu.copy')} onClick={pick(() => void copy(menu.design))} testId="menu-copy" />
          <Item
            icon={Maximize2}
            label={t('designs.menu.reformat')}
            onClick={pick(() => setDialog(<FormatDialog mode="reformat" source={menu.design} onClose={close} />))}
            testId="menu-reformat"
          />
          {mayShare(menu.design.level) && (
            <Item icon={Share2} label={terms.shareMenu} onClick={pick(() => setDialog(<ShareFor kind="design" id={menu.design.id} name={menu.design.name} onClose={close} />))} testId="menu-share" />
          )}
          <Item icon={Download} label={t('designs.menu.download')} onClick={pick(() => setDialog(<DownloadDialog design={menu.design} onClose={close} />))} testId="menu-download" />
          <Item icon={FileDown} label={t('designs.menu.asFile')} onClick={pick(() => void asFile(menu.design))} testId="menu-as-file" />
          {own && (
            <Item
              icon={LayoutTemplate}
              label={t('designs.menu.offerTemplate')}
              onClick={pick(() => setDialog(<OfferDialog design={menu.design} onClose={close} />))}
              testId="menu-offer-template"
            />
          )}
          {own ? (
            <Item icon={Trash2} label={t('designs.menu.trash')} danger onClick={pick(() => void trashDesign(menu.design, t))} testId="menu-trash" />
          ) : (
            <Item
              icon={LogOut}
              label={terms.leaveMenu}
              danger
              onClick={pick(() => setDialog(<LeaveDialog kind="design" id={menu.design.id} name={menu.design.name} onClose={close} />))}
              testId="menu-leave"
            />
          )}
        </Menu>
      )}
      {dialog}
    </>
  )
  return { openDesign: (design: DesignSummary, anchor: MenuAnchor) => setMenu({ design, anchor }), node }
}

export function useFolderActions() {
  const { t } = useTranslation()
  const { terms } = useShareTexts()
  const navigate = useNavigate()
  const [menu, setMenu] = useState<{ folder: FolderRef; anchor: MenuAnchor } | null>(null)
  const [dialog, setDialog] = useState<ReactNode>(null)
  const close = () => setDialog(null)

  const newFolder = (parent: string | null) =>
    setDialog(
      <NameDialog
        title={parent ? t('designs.folders.newSubfolder') : t('designs.folders.newTop')}
        placeholder={t('designs.folders.namePlaceholder')}
        max={FOLDER_NAME_MAX}
        saveLabel={t('designs.create')}
        save={async (name) => {
          await designsApi.createFolder(name, parent)
          designsChanged()
        }}
        onClose={close}
      />,
    )

  const pick = (run: () => void) => () => {
    setMenu(null)
    run()
  }

  const node = (
    <>
      {menu && (
        <Menu anchor={menu.anchor} onClose={() => setMenu(null)} label={t('designs.menu.label', { name: menu.folder.name })} width={230} testId="folder-menu">
          <Item icon={FolderPlus} label={t('designs.folders.newSubfolder')} onClick={pick(() => newFolder(menu.folder.id))} testId="folder-new-sub" />
          <Item
            icon={PenLine}
            label={t('designs.menu.rename')}
            testId="folder-rename"
            onClick={pick(() =>
              setDialog(
                <NameDialog
                  title={t('designs.menu.rename')}
                  initial={menu.folder.name}
                  placeholder={t('designs.folders.namePlaceholder')}
                  max={FOLDER_NAME_MAX}
                  saveLabel={t('designs.save')}
                  save={async (name) => {
                    await designsApi.renameFolder(menu.folder.id, name)
                    designsChanged()
                  }}
                  onClose={close}
                />,
              ),
            )}
          />
          <Item icon={Palette} label={t('designs.folders.style')} onClick={pick(() => setDialog(<FolderStyleDialog folder={menu.folder} onClose={close} />))} testId="folder-style-open" />
          <Item
            icon={FolderInput}
            label={t('designs.menu.move')}
            testId="folder-move"
            onClick={pick(() => setDialog(<MoveDialog item={{ kind: 'folder', id: menu.folder.id, name: menu.folder.name, at: menu.folder.parent_id }} onClose={close} />))}
          />
          <Item icon={Share2} label={terms.shareMenu} onClick={pick(() => setDialog(<ShareFor kind="folder" id={menu.folder.id} name={menu.folder.name} onClose={close} />))} testId="folder-share" />
          <Item
            icon={Trash2}
            label={t('designs.menu.trash')}
            danger
            testId="folder-trash"
            onClick={pick(() =>
              setDialog(
                <FolderTrashDialog
                  folder={menu.folder}
                  onClose={close}
                  onDone={() => {
                    if (window.location.pathname.startsWith('/folder/')) navigate('/')
                  }}
                />,
              ),
            )}
          />
        </Menu>
      )}
      {dialog}
    </>
  )
  return { openFolder: (folder: FolderRef, anchor: MenuAnchor) => setMenu({ folder, anchor }), newFolder, node }
}
