/**
 * The side part "Kommentare" (Werkzeugleisten): write on the chosen element or the page, answer, mark a thread as
 * done, change or delete the own comments. Everyone who reaches the design comments, also with "read".
 */
import { Check as Done, MessageSquare, MoreHorizontal, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Avatar } from '../../components/Avatar'
import { Check } from '../../components/Check'
import { Menu, type MenuAnchor } from '../../components/Menu'
import type { Element, Page } from '../model'
import { versionTime } from '../workbench/versions'
import { COMMENT_MOST, elementLabel, ordered, type CommentItem, type CommentThread } from './api'

type Props = {
  threads: CommentThread[]
  pages: Page[]
  pageIndex: number
  /** The element the next comment goes to; null: the page. */
  target: Element | null
  /** Put the cursor into the field (the comment button was pressed). */
  focus: number
  busy: boolean
  onAdd: (text: string, parent?: string) => Promise<boolean>
  onChange: (comment: string, change: { text?: string; resolved?: boolean }) => Promise<boolean>
  onRemove: (comment: string) => void
  onShow: (pageIndex: number, elementId: string | null) => void
  onClose: () => void
}

export function CommentsSide({ threads, pages, pageIndex, target, focus, busy, onAdd, onChange, onRemove, onShow, onClose }: Props) {
  const { t } = useTranslation()
  const [withDone, setWithDone] = useState(false)
  const page = pages[pageIndex]
  const list = ordered(threads, pages.map((one) => one.id), page?.id ?? '', withDone)
  const done = threads.filter((thread) => thread.resolved).length
  const where = target ? t('comments.onElement', { name: elementLabel(target, t) }) : t('comments.onPage', { n: pageIndex + 1 })
  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-r border-ink-700 bg-ink-900" data-testid="side-comments">
      <div className="flex items-center gap-2 px-4 pt-4 pb-2">
        <h2 className="m-0 flex-1 text-[15px] font-bold text-mist-100">{t('comments.title')}</h2>
        <button type="button" className="nn-btn nn-btn-ghost h-8 w-8 p-0" aria-label={t('comments.close')} title={t('comments.close')} onClick={onClose} data-testid="comments-close">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div className="px-4 pb-3">
        <Composer label={where} focus={focus} busy={busy} onSend={(text) => onAdd(text)} testId="comment-new" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto border-t border-ink-700 px-4 py-3" data-testid="comments-list">
        {list.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-8 text-center text-[13px] text-mist-400" data-testid="comments-empty">
            <MessageSquare className="h-6 w-6 text-mist-500" aria-hidden />
            {threads.length ? t('comments.allDone') : t('comments.empty')}
          </div>
        )}
        {list.map((thread, index) => {
          const at = pages.findIndex((one) => one.id === thread.page_id)
          const before = list[index - 1]
          const heading = thread.page_id !== page?.id && (!before || before.page_id !== thread.page_id)
          const element = at >= 0 && thread.element_id ? pages[at].elements.find((one) => one.id === thread.element_id) ?? null : null
          return (
            <div key={thread.id} className="flex flex-col gap-2">
              {heading && <h3 className="m-0 mt-2 text-[11.5px] font-semibold tracking-[0.04em] text-mist-500 uppercase">{at >= 0 ? t('comments.page', { n: at + 1 }) : t('comments.gonePage')}</h3>}
              <Thread thread={thread} element={element} busy={busy} onAdd={onAdd} onChange={onChange} onRemove={onRemove} onShow={() => onShow(Math.max(0, at), element ? element.id : null)} />
            </div>
          )
        })}
      </div>
      {done > 0 && (
        <label className="flex items-center gap-2 border-t border-ink-700 px-4 py-3 text-[13px] text-mist-200">
          <Check checked={withDone} onChange={setWithDone} data-testid="comments-done" />
          {t('comments.showDone', { count: done })}
        </label>
      )}
    </aside>
  )
}

function Thread({ thread, element, busy, onAdd, onChange, onRemove, onShow }: {
  thread: CommentThread
  element: Element | null
  busy: boolean
  onAdd: Props['onAdd']
  onChange: Props['onChange']
  onRemove: Props['onRemove']
  onShow: () => void
}) {
  const { t } = useTranslation()
  const [answering, setAnswering] = useState(false)
  return (
    <article className={'flex flex-col gap-2 rounded-[12px] border border-ink-700 p-3 ' + (thread.resolved ? 'opacity-70' : '')} data-testid="comment-thread" data-resolved={thread.resolved || undefined}>
      {element && (
        <button type="button" className="self-start truncate rounded-full bg-ink-800 px-2 py-0.5 text-[11.5px] font-medium text-mist-300 hover:text-mist-100" onClick={onShow} title={t('comments.show')} data-testid="comment-element">
          {elementLabel(element, t)}
        </button>
      )}
      <Comment item={thread} busy={busy} onChange={onChange} onRemove={onRemove} onShow={element ? undefined : onShow} />
      {thread.answers.map((answer) => (
        <div key={answer.id} className="border-l-2 border-ink-700 pl-2.5">
          <Comment item={answer} busy={busy} onChange={onChange} onRemove={onRemove} />
        </div>
      ))}
      {answering ? (
        <Composer
          label={t('comments.answer')}
          focus={1}
          busy={busy}
          small
          onSend={async (text) => {
            const sent = await onAdd(text, thread.id)
            if (sent) setAnswering(false)
            return sent
          }}
          onCancel={() => setAnswering(false)}
          testId="comment-answer-field"
        />
      ) : (
        <div className="flex gap-1">
          <button type="button" className="nn-btn nn-btn-ghost h-7 px-2 text-[12.5px]" onClick={() => setAnswering(true)} data-testid="comment-answer">
            {t('comments.answer')}
          </button>
          <button type="button" className="nn-btn nn-btn-ghost h-7 gap-1 px-2 text-[12.5px]" disabled={busy} onClick={() => void onChange(thread.id, { resolved: !thread.resolved })} data-testid="comment-resolve">
            {thread.resolved ? <RotateCcw className="h-3.5 w-3.5" aria-hidden /> : <Done className="h-3.5 w-3.5" aria-hidden />}
            {thread.resolved ? t('comments.reopen') : t('comments.resolve')}
          </button>
        </div>
      )}
    </article>
  )
}

function Comment({ item, busy, onChange, onRemove, onShow }: {
  item: CommentItem
  busy: boolean
  onChange: Props['onChange']
  onRemove: Props['onRemove']
  onShow?: () => void
}) {
  const { t, i18n } = useTranslation()
  const [menu, setMenu] = useState<MenuAnchor | null>(null)
  const [editing, setEditing] = useState(false)
  const name = item.author?.name ?? t('comments.someone')
  const when = versionTime(new Date(item.created_at), new Date(), i18n.language, t)
  if (editing)
    return (
      <Composer
        label={t('comments.edit')}
        initial={item.text}
        focus={1}
        busy={busy}
        small
        onSend={async (text) => {
          const sent = await onChange(item.id, { text })
          if (sent) setEditing(false)
          return sent
        }}
        onCancel={() => setEditing(false)}
        testId="comment-edit-field"
      />
    )
  return (
    <div className="flex flex-col gap-1" data-testid="comment">
      <div className="flex items-center gap-2">
        {item.author ? <Avatar accountId={item.author.id} name={name} stamp={item.author.avatar} size={22} /> : <span className="h-[22px] w-[22px] shrink-0 rounded-full bg-ink-800" aria-hidden />}
        <span className="min-w-0 flex-1 truncate text-[12.5px]">
          <strong className="font-semibold text-mist-100">{name}</strong> <span className="text-mist-500">{when}</span>
          {item.edited && <span className="text-mist-500"> · {t('comments.edited')}</span>}
        </span>
        {(item.mine || item.can_delete) && (
          <button type="button" className="nn-btn nn-btn-ghost h-6 w-6 p-0" aria-label={t('comments.more')} title={t('comments.more')} onClick={(event) => setMenu(event.currentTarget)} data-testid="comment-more">
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
      <p className={'m-0 text-[13px] leading-[1.45] break-words whitespace-pre-wrap text-mist-200' + (onShow ? ' cursor-pointer' : '')} onClick={onShow} data-testid="comment-text">
        {item.text}
      </p>
      {menu && (
        <Menu anchor={menu} onClose={() => setMenu(null)} label={t('comments.more')} align="end" width={200} testId="comment-menu">
          {item.mine && (
            <button type="button" role="menuitem" className="nn-menu-item" onClick={() => (setMenu(null), setEditing(true))} data-testid="comment-edit">
              {t('comments.edit')}
            </button>
          )}
          {item.can_delete && (
            <button type="button" role="menuitem" className="nn-menu-item text-bad-500" onClick={() => (setMenu(null), onRemove(item.id))} data-testid="comment-delete">
              {t('comments.delete')}
            </button>
          )}
        </Menu>
      )}
    </div>
  )
}

/** A field with "Senden": Ctrl+Enter sends, Esc gives up. Sending keeps the text when the server refuses it. */
function Composer({ label, initial = '', focus, busy, small, onSend, onCancel, testId }: {
  label: string
  initial?: string
  focus: number
  busy: boolean
  small?: boolean
  onSend: (text: string) => Promise<boolean>
  onCancel?: () => void
  testId: string
}) {
  const { t } = useTranslation()
  const [text, setText] = useState(initial)
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (focus) field.current?.focus()
  }, [focus])
  const send = async () => {
    if (!text.trim() || busy) return
    if (await onSend(text.trim())) setText('')
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span className="truncate text-[12px] font-semibold text-mist-400" title={label}>
        {label}
      </span>
      <textarea
        ref={field}
        className={(small ? 'min-h-[56px]' : 'min-h-[72px]') + ' resize-y rounded-[8px] border border-ink-700 bg-ink-850 px-2.5 py-2 text-[13px] leading-[1.45] text-mist-100 outline-none placeholder:text-mist-600 focus:border-focus focus:ring-3 focus:ring-focus-halo'}
        placeholder={t('comments.hint')}
        value={text}
        maxLength={COMMENT_MOST}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            void send()
          }
          if (event.key === 'Escape') {
            if (onCancel) onCancel()
            else (event.target as HTMLTextAreaElement).blur()
          }
        }}
        data-testid={testId}
      />
      <div className="flex justify-end gap-1.5">
        {onCancel && (
          <button type="button" className="nn-btn nn-btn-ghost h-8 px-3 text-[13px]" onClick={onCancel}>
            {t('comments.cancel')}
          </button>
        )}
        <button type="button" className="nn-btn nn-btn-accent h-8 px-3 text-[13px]" disabled={!text.trim() || busy} onClick={() => void send()} data-testid={`${testId}-send`}>
          {t('comments.send')}
        </button>
      </div>
    </div>
  )
}
