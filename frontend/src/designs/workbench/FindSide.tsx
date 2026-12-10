/**
 * The side part "Suchen und ersetzen" (Ctrl/⌘+F): a search over every page of the design, the hits as a list grouped
 * by page, jumping to a hit (its page, its element chosen), replacing the current hit or all of them. While only looking
 * (another holder, an older version) there is no replacing.
 */
import { ChevronDown, ChevronUp, Lock, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Check } from '../../components/Check'
import { SearchField } from '../../vendor/nexui'
import type { DesignDocument } from '../model'
import { findHits, hitKey, MOST_HITS, type Hit } from './findReplace'

type Props = {
  doc: DesignDocument
  readOnly: boolean
  /** Put the cursor into the search (Ctrl/⌘+F was pressed again). */
  focus: number
  onShow: (hit: Hit) => void
  /** Replaces the hits and says how many it replaced. */
  onReplace: (hits: Hit[], replacement: string, all: boolean) => number
  onClose: () => void
}

export function FindSide({ doc, readOnly, focus, onShow, onReplace, onClose }: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [current, setCurrent] = useState(0)
  const field = useRef<HTMLInputElement | null>(null)
  const list = useRef<HTMLDivElement | null>(null)
  const hits = useMemo(() => findHits(doc, query, matchCase), [doc, query, matchCase])
  const at = hits.length ? Math.min(current, hits.length - 1) : -1
  const open = hits.filter((hit) => !hit.locked).length

  useEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [focus])

  // The current hit stays in sight in the list.
  useEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [at, hits])

  // The hit shown last: the first Enter (or "Weiter") shows the current hit, the next one moves on.
  const shown = useRef('')
  const go = (index: number) => {
    if (!hits.length) return
    const next = (index + hits.length) % hits.length
    shown.current = hitKey(hits[next])
    setCurrent(next)
    onShow(hits[next])
  }
  const forward = () => go(at >= 0 && shown.current === hitKey(hits[at]) ? at + 1 : Math.max(0, at))
  const back = () => go(at - 1)
  const replaceOne = () => {
    const hit = hits[at]
    if (!hit || hit.locked) return
    onReplace([hit], replacement, false)
    shown.current = ''
  }

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-r border-ink-700 bg-ink-900" data-testid="side-find">
      <div className="flex items-center gap-2 px-4 pt-4 pb-2">
        <h2 className="m-0 flex-1 text-[15px] font-bold text-mist-100">{t('find.title')}</h2>
        <button type="button" className="nn-btn nn-btn-ghost h-8 w-8 p-0" aria-label={t('find.close')} title={t('find.close')} onClick={onClose} data-testid="find-close">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div className="flex flex-col gap-2.5 px-4 pb-3">
        <SearchField
          value={query}
          onValue={(value) => {
            setQuery(value)
            setCurrent(0)
          }}
          label={t('find.search')}
          inputRef={field}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            if (event.shiftKey) back()
            else forward()
          }}
          end={
            query ? (
              <span className="shrink-0 text-[12px] text-mist-400 tabular-nums" data-testid="find-count">
                {hits.length ? t('find.position', { n: at + 1, count: hits.length }) : '0'}
              </span>
            ) : undefined
          }
          testId="find-query"
        />
        <div className="flex items-center gap-1.5">
          <label className="flex flex-1 items-center gap-2 text-[13px] text-mist-200">
            <Check checked={matchCase} onChange={setMatchCase} data-testid="find-case" />
            {t('find.matchCase')}
          </label>
          <button type="button" className="nn-btn nn-btn-ghost h-8 w-8 p-0" aria-label={t('find.previous')} title={t('find.previous')} disabled={!hits.length} onClick={back} data-testid="find-previous">
            <ChevronUp className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" className="nn-btn nn-btn-ghost h-8 w-8 p-0" aria-label={t('find.next')} title={t('find.next')} disabled={!hits.length} onClick={forward} data-testid="find-next">
            <ChevronDown className="h-4 w-4" aria-hidden />
          </button>
        </div>
        {!readOnly && (
          <>
            <input
              className="h-10 min-w-0 rounded-[10px] border border-ink-700 bg-ink-850 px-3 text-sm text-mist-100 outline-none placeholder:text-mist-500 focus:border-focus focus:ring-3 focus:ring-focus-halo"
              aria-label={t('find.replace')}
              placeholder={t('find.replace')}
              value={replacement}
              onChange={(event) => setReplacement(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  replaceOne()
                }
              }}
              data-testid="find-replacement"
            />
            <div className="flex gap-2">
              <button type="button" className="nn-btn nn-btn-ghost h-9 flex-1" disabled={at < 0 || hits[at].locked} onClick={replaceOne} data-testid="find-replace-one">
                {t('find.replaceOne')}
              </button>
              <button type="button" className="nn-btn nn-btn-accent h-9 flex-1" disabled={!open} onClick={() => onReplace(hits, replacement, true)} data-testid="find-replace-all">
                {t('find.replaceAll')}
              </button>
            </div>
          </>
        )}
      </div>
      <div ref={list} className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto border-t border-ink-700 px-3 py-3" data-testid="find-list">
        {!query && (
          <div className="flex flex-col items-center gap-2 px-2 py-8 text-center text-[13px] text-mist-400">
            <Search className="h-6 w-6 text-mist-500" aria-hidden />
            {t('find.empty')}
          </div>
        )}
        {query && !hits.length && (
          <p className="m-0 px-2 py-6 text-center text-[13px] text-mist-400" data-testid="find-none">
            {t('find.none')}
          </p>
        )}
        {hits.length >= MOST_HITS && <p className="m-0 px-2 pb-1 text-[12px] text-mist-400">{t('find.many', { most: MOST_HITS })}</p>}
        {hits.map((hit, index) => {
          const heading = index === 0 || hit.page !== hits[index - 1].page
          return (
            <div key={hitKey(hit)} className="flex flex-col">
              {heading && <h3 className="m-0 mt-2 mb-1 px-2 text-[11.5px] font-semibold tracking-[0.04em] text-mist-500 uppercase first:mt-0">{t('find.page', { n: hit.page + 1 })}</h3>}
              <button
                type="button"
                aria-current={index === at}
                className={'flex items-start gap-2 rounded-[8px] px-2 py-1.5 text-left text-[13px] text-mist-200 hover:bg-ink-800' + (index === at ? ' nn-chosen' : '')}
                onClick={() => go(index)}
                title={hit.locked ? t('find.locked') : undefined}
                data-testid="find-hit"
              >
                <span className="min-w-0 flex-1 break-words">
                  {hit.before}
                  <mark className="rounded-[3px] bg-accent-500/30 px-0.5 text-mist-100">{hit.match}</mark>
                  {hit.after}
                </span>
                {hit.locked && <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mist-500" aria-label={t('find.locked')} />}
              </button>
            </div>
          )
        })}
      </div>
    </aside>
  )
}
