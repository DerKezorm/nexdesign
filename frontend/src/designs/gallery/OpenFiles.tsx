/**
 * "Datei öffnen": one row per file with its facts read
 * from the head of the file before anything is sent ("3 Seiten · 8 Bilder · 2 Schriften · Vorlage"), for a template the
 * choice "Als eigenes Design" (chosen) or "Als Vorlage in die Galerie". A file that is too new, broken or too large
 * says so in its row and does not hold up the others. "Öffnen" sends the files one after another, each with its own
 * request id, so a double click makes one design per file.
 */
/* eslint-disable react-refresh/only-export-components -- the hook renders the dialog it opens */
import { Check, FileWarning } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { ApiError } from '../../api/client'
import { Dialog } from '../../components/Dialog'
import { problemText } from '../../lib/errors'
import { requestId } from '../api'
import { designsChanged } from '../store'
import { filesApi, OCCASIONS, type Occasion } from './api'
import { fileRefusal } from './fileRefusals'

export const FILE_SUFFIX = '.nexdesign'
export const FILE_MAX = 500 * 1024 * 1024
/** The version of the file format this nexdesign reads (`services/nexfile.py`). */
const FILE_VERSION = 1

export type Head = {
  kind: 'design' | 'template'
  name: string
  pages: number
  images: number
  fonts: number
  occasion: string
}

type Problem = { kind: 'tooNew'; version: string } | { kind: 'broken' } | { kind: 'tooLarge' }

/** The facts of a file from its first entry `info.json`, stored as it is, or what is wrong with it. */
export async function readHead(file: Blob): Promise<Head | Problem> {
  if (file.size > FILE_MAX) return { kind: 'tooLarge' }
  try {
    const start = new DataView(await file.slice(0, 30).arrayBuffer())
    if (start.byteLength < 30 || start.getUint32(0, true) !== 0x04034b50 || start.getUint16(8, true) !== 0) return { kind: 'broken' }
    const size = start.getUint32(18, true)
    const nameLength = start.getUint16(26, true)
    const extra = start.getUint16(28, true)
    if (size > 4 * 1024 * 1024) return { kind: 'broken' }
    const name = new TextDecoder().decode(await file.slice(30, 30 + nameLength).arrayBuffer())
    if (name !== 'info.json') return { kind: 'broken' }
    const from = 30 + nameLength + extra
    const info = JSON.parse(new TextDecoder().decode(await file.slice(from, from + size).arrayBuffer())) as Record<string, unknown>
    if (info.format !== 'nexdesign' || typeof info.version !== 'number') return { kind: 'broken' }
    if (info.version > FILE_VERSION) return { kind: 'tooNew', version: typeof info.app === 'string' && info.app ? info.app : String(info.version) }
    if (info.kind !== 'design' && info.kind !== 'template') return { kind: 'broken' }
    const template = (info.template && typeof info.template === 'object' ? info.template : {}) as Record<string, unknown>
    return {
      kind: info.kind,
      name: typeof info.name === 'string' ? info.name : '',
      pages: typeof info.pages === 'number' ? info.pages : 1,
      images: Array.isArray(info.images) ? info.images.length : 0,
      fonts: Array.isArray(info.fonts) ? info.fonts.length : 0,
      occasion: typeof template.occasion === 'string' ? template.occasion : '',
    }
  } catch {
    return { kind: 'broken' }
  }
}

type Row = {
  file: File
  head: Head | Problem | null
  choice: 'design' | 'template'
  state: 'ready' | 'busy' | 'done' | 'failed'
  problem?: string
  request: string
}

function isProblem(head: Head | Problem | null): head is Problem {
  return !!head && (head.kind === 'tooNew' || head.kind === 'broken' || head.kind === 'tooLarge')
}

export function OpenFilesDialog({ files, folderId, onClose }: { files: File[]; folderId: string | null; onClose: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [rows, setRows] = useState<Row[]>(() => files.map((file) => ({ file, head: null, choice: 'design', state: 'ready', request: requestId() })))
  const [busy, setBusy] = useState(false)
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    let alive = true
    void Promise.all(files.map(readHead)).then((heads) => {
      if (alive) setRows((now) => now.map((row, index) => ({ ...row, head: heads[index] })))
    })
    return () => {
      alive = false
    }
  }, [files])

  const problemFor = (row: Row): string => {
    const head = row.head
    if (!isProblem(head)) return ''
    if (head.kind === 'tooNew') return t('gallery.files.tooNew', { file: row.file.name, version: head.version })
    if (head.kind === 'tooLarge') return t('gallery.files.tooLarge', { file: row.file.name, limit_mb: FILE_MAX / (1024 * 1024) })
    return t('gallery.files.broken', { file: row.file.name })
  }

  const facts = (head: Head) =>
    [
      t('gallery.files.pages', { count: head.pages }),
      t('gallery.files.images', { count: head.images }),
      t('gallery.files.fonts', { count: head.fonts }),
      ...(head.kind === 'template' ? [t('gallery.files.template')] : []),
    ].join(' · ')

  const openable = rows.filter((row) => row.head && !isProblem(row.head) && row.state !== 'done')
  const loading = rows.some((row) => row.head === null)

  const go = async () => {
    if (busy) return
    setBusy(true)
    let made: { id: string } | null = null
    let count = 0
    for (const [index, row] of rows.entries()) {
      if (!row.head || isProblem(row.head) || row.state === 'done') continue
      setRows((now) => now.map((item, at) => (at === index ? { ...item, state: 'busy' } : item)))
      try {
        const answer = await filesApi.open(row.file, { mode: row.choice, request_id: row.request, ...(folderId && row.choice === 'design' ? { folder_id: folderId } : {}) })
        count += 1
        if (answer.kind === 'design') made = answer.design
        setRows((now) => now.map((item, at) => (at === index ? { ...item, state: 'done' } : item)))
      } catch (error) {
        const code = error instanceof ApiError ? error.code : ''
        const text =
          code === 'file_too_new'
            ? t('gallery.files.tooNew', { file: row.file.name, version: String((error as ApiError).values.version ?? '') })
            : code === 'file_broken'
              ? t('gallery.files.broken', { file: row.file.name })
              : (fileRefusal(error, 'open', row.file.name) ?? problemText(error))
        setRows((now) => now.map((item, at) => (at === index ? { ...item, state: 'failed', problem: text } : item)))
      }
    }
    designsChanged()
    setBusy(false)
    const failed = rows.some((row) => isProblem(row.head))
    setFinished(true)
    // One design and nothing else to read: straight on; otherwise the rows tell.
    if (count === 1 && made && rows.length === 1 && !failed) {
      onClose()
      navigate(`/design/${made.id}`)
    }
  }

  const done = finished && openable.length === 0

  return (
    <Dialog title={t('gallery.files.title')} onClose={onClose} testId="open-files">
      <ul className="m-0 list-none space-y-3 p-0">
        {rows.map((row, index) => {
          const head = row.head
          const problem = row.problem || problemFor(row)
          const template = head && !isProblem(head) && head.kind === 'template'
          const knownOccasion = template && OCCASIONS.includes((head as Head).occasion as Occasion)
          return (
            <li key={index} className="rounded-[10px] border border-ink-700 px-3 py-2.5" data-testid="open-file-row">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-mist-100" title={row.file.name}>
                  {row.file.name}
                </span>
                {row.state === 'done' && (
                  <span className="flex items-center gap-1 text-xs text-accent-500" data-testid="open-file-done">
                    <Check className="h-3.5 w-3.5" aria-hidden />
                    {t('gallery.files.done')}
                  </span>
                )}
                {row.state === 'busy' && <span className="text-xs text-mist-400">{t('gallery.files.opening')}</span>}
              </div>
              {head && !isProblem(head) && <p className="m-0 mt-0.5 text-[12.5px] text-mist-400" data-testid="open-file-facts">{facts(head)}</p>}
              {problem && (
                <p className="m-0 mt-1 flex items-start gap-1.5 text-[12.5px] text-bad-500" role="alert" data-testid="open-file-problem">
                  <FileWarning className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  {problem}
                </p>
              )}
              {template && row.state !== 'done' && (
                <fieldset className="mt-2 border-0 p-0" disabled={busy}>
                  <legend className="mb-1.5 text-[12.5px] text-mist-300">{t('gallery.files.question')}</legend>
                  {knownOccasion ? (
                    (['design', 'template'] as const).map((choice) => (
                      <label key={choice} className="flex cursor-pointer items-start gap-2 rounded-[8px] px-1 py-1 hover:bg-ink-800">
                        <input
                          type="radio"
                          className="mt-0.5 accent-[var(--color-accent-500)]"
                          name={`choice-${index}`}
                          checked={row.choice === choice}
                          onChange={() => setRows((now) => now.map((item, at) => (at === index ? { ...item, choice } : item)))}
                          data-testid={`open-file-${choice}`}
                        />
                        <span>
                          <span className="block text-sm text-mist-100">{t(choice === 'design' ? 'gallery.files.asDesign' : 'gallery.files.asTemplate')}</span>
                          <span className="block text-xs text-mist-500">{t(choice === 'design' ? 'gallery.files.asDesignHint' : 'gallery.files.asTemplateHint')}</span>
                        </span>
                      </label>
                    ))
                  ) : (
                    <p className="m-0 text-xs text-mist-500">{t('gallery.files.occasionMissing')}</p>
                  )}
                </fieldset>
              )}
            </li>
          )
        })}
      </ul>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {done ? (
          <button type="button" className="nn-btn nn-btn-accent" onClick={onClose} data-testid="open-files-close">
            {t('gallery.files.close')}
          </button>
        ) : (
          <>
            <button type="button" className="nn-btn nn-btn-ghost" onClick={onClose}>
              {t('gallery.files.cancel')}
            </button>
            <button type="button" className="nn-btn nn-btn-accent" disabled={busy || loading || openable.length === 0} onClick={() => void go()} data-testid="open-files-go">
              {busy ? t('gallery.files.opening') : t('gallery.files.go')}
            </button>
          </>
        )}
      </div>
    </Dialog>
  )
}

// ---- One dialog for the whole page: the foot of "Neues Design", drops on "Meine Designs", a folder or the sidebar ----

type Request = { files: File[]; folder: string | null; id: number }
let pending: Request | null = null
let counter = 0
const listeners = new Set<() => void>()

/** Opens the dialog for these files; designs land in ``folder`` (or at the top). */
export function requestOpen(files: File[], folder: string | null): void {
  if (!files.length) return
  counter += 1
  pending = { files, folder, id: counter }
  for (const listener of [...listeners]) listener()
}

export function OpenFilesHost() {
  const [request, setRequest] = useState<Request | null>(pending)
  useEffect(() => {
    const listener = () => setRequest(pending)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])
  if (!request) return null
  return (
    <OpenFilesDialog
      key={request.id}
      files={request.files}
      folderId={request.folder}
      onClose={() => {
        pending = null
        setRequest(null)
      }}
    />
  )
}

/** "Datei öffnen …": the chooser of the browser, then the dialog. */
export function useOpenFiles(folderId: string | null, before?: () => void) {
  const input = useRef<HTMLInputElement | null>(null)
  const node = (
    <input
      ref={input}
      type="file"
      multiple
      accept={FILE_SUFFIX}
      className="hidden"
      data-testid="open-files-input"
      onChange={(event) => {
        const files = Array.from(event.target.files ?? [])
        event.target.value = ''
        if (!files.length) return
        before?.()
        requestOpen(files, folderId)
      }}
    />
  )
  return { choose: () => input.current?.click(), node }
}

/** Whether a drag carries files (the page offers to open them). */
export function draggingFiles(event: React.DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files')
}
