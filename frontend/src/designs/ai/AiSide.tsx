/**
 * The side part "Texte mit KI": the chips "Umformulieren", "Kürzen", "Verlängern", "Übersetzen" for the chosen field
 * or its marked part with "Original" and one "Vorschlag", and "Texte füllen" for every field at once. Above the
 * buttons the module's sentence where the text goes; while the AI writes "Die KI schreibt …" with "Abbrechen"; a
 * refusal in the module's words. One request at a time; an answer that comes after "Abbrechen" or after the part
 * closed changes nothing. Buttons keep the focus where it is, so a part marked in the field stays marked.
 */
import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { fillKi, refusalText, useKiTexts, type AiState } from '../../vendor/nexki'
import { areaPath } from '../../pages/settings/areas'
import { aiApi, refusalBody, type AiAccess, type WriteTask } from './api'
import { languageList, rememberLanguage, startLanguage, type FillField, type Language } from './text'

const SIDE = 'flex w-[272px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-ink-700 bg-ink-900 p-4'
const LABEL = 'text-[11px] font-semibold uppercase tracking-[0.06em] text-mist-500'
const TASKS: WriteTask[] = ['rephrase', 'shorten', 'lengthen', 'translate']

/** What the chips work on: the chosen field, the whole text or the marked part (offsets in its plain text). */
export type AiTarget = { id: string; start: number; end: number; text: string; whole: boolean }

/** A proposal for one field, with what was asked (for "Noch einmal"). */
type Written = { task: WriteTask; language?: Language; asked: AiTarget; proposal: string | null; problem: string | null }
type Filling = { asked: FillField[]; description: string; problem: string | null }

export function AiSide({
  design,
  state,
  access,
  hasFields,
  target,
  current,
  fields,
  previewing,
  onBack,
  onTake,
  onFill,
  onFillTake,
  onFillDrop,
}: {
  design: string
  state: AiState | null
  access: AiAccess
  /** Whether the design has any text field. */
  hasFields: boolean
  target: AiTarget | null
  /** The text a target holds now, or null when the field went. */
  current: (asked: AiTarget) => string | null
  /** The fields "Texte füllen" fills, as they are now. */
  fields: () => FillField[]
  /** Proposals of "Texte füllen" stand in the fields. */
  previewing: boolean
  onBack: () => void
  onTake: (asked: AiTarget, text: string) => void
  onFill: (asked: FillField[], answers: Record<string, string>) => void
  onFillTake: () => void
  onFillDrop: () => void
}) {
  const { t, i18n } = useTranslation()
  const { texts: ki } = useKiTexts(i18n.language)
  const [written, setWritten] = useState<Written | null>(null)
  const [filling, setFilling] = useState<Filling | null>(null)
  const [description, setDescription] = useState('')
  const [waiting, setWaiting] = useState(false)
  const turn = useRef(0)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      // A late answer finds nobody to take it.
      alive.current = false
    }
  }, [])

  const names = useMemo(() => {
    try {
      const display = new Intl.DisplayNames([i18n.language], { type: 'language' })
      return (code: string) => display.of(code) ?? code
    } catch {
      return (code: string) => code
    }
  }, [i18n.language])

  const problemOf = (error: unknown): string => {
    const body = refusalBody(error) as { code?: string }
    // nexdesign's own refusals (an empty text, a language not on the list) first, then the module's words.
    if (body?.code && !(body.code in ki.errors) && i18n.exists(`errors.${body.code}`)) return t(`errors.${body.code}`)
    return refusalText(ki, body, 'nexdesign')
  }

  const ask = async (task: WriteTask, asked: AiTarget, language?: Language) => {
    if (waiting) return
    const mine = ++turn.current
    setFilling(null)
    if (previewing) onFillDrop()
    setWritten({ task, language, asked, proposal: null, problem: null })
    setWaiting(true)
    try {
      const answer = await aiApi.write(design, task, asked.text, language)
      if (!alive.current || turn.current !== mine) return
      setWritten({ task, language, asked, proposal: answer.text, problem: null })
    } catch (error) {
      if (!alive.current || turn.current !== mine) return
      setWritten({ task, language, asked, proposal: null, problem: problemOf(error) })
    } finally {
      if (alive.current && turn.current === mine) setWaiting(false)
    }
  }

  const fill = async () => {
    if (waiting || !description.trim()) return
    const asked = fields()
    const mine = ++turn.current
    setWritten(null)
    if (previewing) onFillDrop()
    setFilling({ asked, description, problem: null })
    setWaiting(true)
    try {
      const answer = await aiApi.fill(design, description, asked)
      if (!alive.current || turn.current !== mine) return
      onFill(asked, Object.fromEntries(answer.fields.map((one) => [one.id, one.text])))
    } catch (error) {
      if (!alive.current || turn.current !== mine) return
      setFilling({ asked, description, problem: problemOf(error) })
    } finally {
      if (alive.current && turn.current === mine) setWaiting(false)
    }
  }

  const cancel = () => {
    turn.current++
    setWaiting(false)
    setWritten(null)
    setFilling(null)
  }

  // Keeps the focus (and a part marked in the field) where it is.
  const keep = (event: MouseEvent) => event.preventDefault()

  const header = (
    <div className="flex items-center gap-1.5">
      <button type="button" className="-ml-1.5 inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-mist-300 hover:bg-ink-800" aria-label={t('workbench.fonts.back')} title={t('workbench.fonts.back')} onClick={onBack} onMouseDown={keep} data-testid="ai-back">
        <ArrowLeft className="h-4 w-4" aria-hidden />
      </button>
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('aiTexts.title')}</h2>
    </div>
  )

  if (access === 'self') {
    // The person switched it off or lacks the own service; the module's sentence and the way to change it.
    return (
      <aside className={SIDE} data-testid="side-ai">
        {header}
        <p className="m-0 text-[13px] leading-relaxed text-mist-300" data-testid="ai-self">
          {refusalText(ki, { code: state?.reason ?? 'ai_switched_off' }, 'nexdesign')}
        </p>
        <Link to={areaPath('ai')} className="nn-btn nn-btn-ghost w-full" data-testid="ai-to-account">
          {t('aiTexts.toAccount')}
        </Link>
      </aside>
    )
  }

  const changed = written?.proposal != null && current(written.asked) !== written.asked.text
  const translating = written?.task === 'translate'
  const where = state?.to ? fillKi(ki.me.toHost, { host: state.to }) : ki.me.toLocal
  const blankTarget = !target || !target.text.trim()

  return (
    <aside className={SIDE} data-testid="side-ai">
      {header}
      <p className="m-0 text-[12.5px] text-mist-500" data-testid="ai-where">
        {where}
      </p>
      {!hasFields ? (
        <p className="m-0 text-[13px] text-mist-300" data-testid="ai-no-fields">
          {t('aiTexts.noFields')}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('aiTexts.title')}>
            {TASKS.map((task) => {
              const on = written?.task === task
              return (
                <button
                  key={task}
                  type="button"
                  disabled={blankTarget || waiting}
                  onMouseDown={keep}
                  onClick={() => {
                    if (!target) return
                    const language = task === 'translate' ? startLanguage(target.text) : undefined
                    void ask(task, target, language)
                  }}
                  aria-pressed={on}
                  className={
                    'h-[30px] whitespace-nowrap rounded-[15px] px-[13px] text-[13px] disabled:opacity-50 ' +
                    (on ? 'border-[1.5px] border-accent-500 bg-accent-500/15 font-semibold text-accent-400' : 'border border-ink-700 text-mist-100 hover:bg-ink-800')
                  }
                  data-testid={`ai-${task}`}
                >
                  {t(`aiTexts.${task}`)}
                </button>
              )
            })}
          </div>
          {!target && !written && (
            <p className="m-0 text-[13px] text-mist-300" data-testid="ai-choose">
              {t('aiTexts.choose')}
            </p>
          )}
          {translating && written && (
            <label className="flex items-center gap-2 text-[13px] text-mist-300">
              {t('aiTexts.to')}
              <select
                className="h-9 min-w-0 flex-1 rounded-[8px] border border-ink-700 bg-ink-850 px-2 text-[13px] text-mist-100"
                value={written.language}
                disabled={waiting}
                onChange={(event) => {
                  const language = event.target.value as Language
                  rememberLanguage(language)
                  const now = current(written.asked)
                  void ask('translate', now === null ? written.asked : { ...written.asked, text: now }, language)
                }}
                data-testid="ai-language"
              >
                {languageList().map((code) => (
                  <option key={code} value={code}>
                    {names(code)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {written && (
            <>
              <span className={LABEL}>{t('aiTexts.original')}</span>
              <span className="whitespace-pre-wrap text-[13.5px] leading-normal text-mist-300" data-testid="ai-original">
                {written.asked.text}
              </span>
              {waiting ? (
                <Waiting onCancel={cancel} keep={keep} />
              ) : written.problem ? (
                <p className="m-0 text-[13px] text-bad-500" role="alert" data-testid="ai-problem">
                  {written.problem}
                </p>
              ) : (
                <>
                  <span className={LABEL}>{t('aiTexts.proposal')}</span>
                  <div className="whitespace-pre-wrap rounded-[10px] border-[1.5px] border-accent-500 bg-accent-500/15 px-3 py-2.5 text-[13.5px] leading-normal text-mist-100" data-testid="ai-proposal">
                    {written.proposal}
                  </div>
                  {changed && (
                    <p className="m-0 text-[12.5px] text-mist-300" data-testid="ai-changed">
                      {t('aiTexts.changed')}
                    </p>
                  )}
                </>
              )}
              {!waiting && (
                <div className="flex flex-wrap gap-2">
                  {written.proposal != null && (
                    <button
                      type="button"
                      className="nn-btn nn-btn-accent"
                      disabled={changed}
                      onMouseDown={keep}
                      onClick={() => {
                        if (written.proposal == null) return
                        onTake(written.asked, written.proposal)
                        setWritten(null)
                      }}
                      data-testid="ai-take"
                    >
                      {t('aiTexts.take')}
                    </button>
                  )}
                  {written.proposal != null && (
                    <button type="button" className="nn-btn nn-btn-ghost" onMouseDown={keep} onClick={() => setWritten(null)} data-testid="ai-discard">
                      {t('aiTexts.discard')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="nn-btn nn-btn-ghost"
                    onMouseDown={keep}
                    onClick={() => {
                      // Again with the text as it is now; a field that went asks with what it was.
                      const now = current(written.asked)
                      void ask(written.task, now === null ? written.asked : { ...written.asked, text: now, end: written.asked.start + now.length }, written.language)
                    }}
                    data-testid="ai-again"
                  >
                    {t('aiTexts.again')}
                  </button>
                </div>
              )}
            </>
          )}
          <div className="flex flex-col gap-2 border-t border-ink-700 pt-3">
            <strong className="text-[14px] text-mist-100">{t('aiTexts.fill')}</strong>
            <span className="text-[12.5px] text-mist-500">{t('aiTexts.fillText')}</span>
            <textarea
              aria-label={t('aiTexts.description')}
              className="h-16 resize-none rounded-[9px] border-[1.5px] border-ink-600 bg-ink-850 p-2 text-[13px] text-mist-100 outline-none focus:border-focus focus:ring-3 focus:ring-focus-halo"
              value={description}
              maxLength={1000}
              onChange={(event) => setDescription(event.target.value)}
              data-testid="ai-description"
            />
            {filling && waiting ? (
              <Waiting onCancel={cancel} keep={keep} />
            ) : filling?.problem ? (
              <p className="m-0 text-[13px] text-bad-500" role="alert" data-testid="ai-fill-problem">
                {filling.problem}
              </p>
            ) : null}
            {previewing && !waiting ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="nn-btn nn-btn-accent"
                  onClick={() => {
                    onFillTake()
                    setFilling(null)
                  }}
                  data-testid="ai-fill-take"
                >
                  {t('aiTexts.take')}
                </button>
                <button
                  type="button"
                  className="nn-btn nn-btn-ghost"
                  onClick={() => {
                    onFillDrop()
                    setFilling(null)
                  }}
                  data-testid="ai-fill-discard"
                >
                  {t('aiTexts.discard')}
                </button>
                <button type="button" className="nn-btn nn-btn-ghost" disabled={!description.trim()} onClick={() => void fill()} data-testid="ai-fill-again">
                  {t('aiTexts.again')}
                </button>
              </div>
            ) : (
              !(filling && waiting) && (
                <button type="button" className="nn-btn nn-btn-ghost w-full" disabled={!description.trim() || waiting} onClick={() => void fill()} data-testid="ai-fill">
                  {t('aiTexts.fetch')}
                </button>
              )
            )}
          </div>
        </>
      )}
    </aside>
  )
}

function Waiting({ onCancel, keep }: { onCancel: () => void; keep: (event: MouseEvent) => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center justify-between gap-2" role="status" data-testid="ai-waiting">
      <span className="text-[13px] text-mist-300">{t('aiTexts.writing')}</span>
      <button type="button" className="nn-btn nn-btn-ghost" onMouseDown={keep} onClick={onCancel} data-testid="ai-cancel">
        {t('aiTexts.cancel')}
      </button>
    </div>
  )
}
