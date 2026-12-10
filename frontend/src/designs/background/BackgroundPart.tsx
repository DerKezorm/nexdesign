/**
 * "Hintergrund entfernen" in the properties of an image: the button
 * beside "Zuschneiden", the card while it works, its problems, and after it "Hintergrund entfernt." with
 * "Original zeigen". No button for an SVG graphic or a frame without a picture.
 */
import { X } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { imagesApi } from '../api'
import type { Element } from '../model'
import { cancelCut, cutRows, onCuts, startCut, type Cut } from './queue'

const kinds = new Map<string, Promise<string>>()

/** The kind of a picture (svg, jpg …), asked once per page. */
function kindOf(id: string): Promise<string> {
  let found = kinds.get(id)
  if (!found) {
    found = imagesApi.info(id).then(
      (info) => info.kind,
      () => '',
    )
    kinds.set(id, found)
  }
  return found
}

function useKind(id: string): string | null {
  const [kind, setKind] = useState<{ id: string; kind: string } | null>(null)
  useEffect(() => {
    let alive = true
    void kindOf(id).then((found) => alive && setKind({ id, kind: found }))
    return () => {
      alive = false
    }
  }, [id])
  return kind?.id === id ? kind.kind : null
}

function useCut(element: string): Cut | undefined {
  return useSyncExternalStore(onCuts, cutRows).find((cut) => cut.element === element)
}

/** The button "Hintergrund entfernen", or nothing for an SVG. */
export function RemoveBackgroundButton({ design, element }: { design: string; element: Element }) {
  const { t } = useTranslation()
  const id = typeof element.image === 'string' ? element.image : ''
  const kind = useKind(id)
  const cut = useCut(element.id)
  if (!id || kind === 'svg' || typeof element.original === 'string') return null
  return (
    <button
      type="button"
      className="nn-btn nn-btn-ghost"
      disabled={kind === null || (!!cut && cut.state !== 'problem')}
      onClick={() => startCut(design, element.id, id, element.name)}
      data-testid="image-remove-bg"
    >
      {t('workbench.image.removeBg')}
    </button>
  )
}

/** The card while a background goes, its problems, and "Hintergrund entfernt." afterwards. */
export function BackgroundState({ design, element, onOriginal }: { design: string; element: Element; onOriginal: () => void }) {
  const { t } = useTranslation()
  const cut = useCut(element.id)
  const id = typeof element.image === 'string' ? element.image : ''
  if (cut) {
    if (cut.state === 'problem') {
      const again = cut.problem === 'load' || cut.problem === 'failed'
      return (
        <div className="flex flex-col gap-2 rounded-[10px] border border-ink-700 bg-ink-850 p-3" role="alert" data-testid="bg-problem">
          <div className="flex items-start gap-2">
            <p className="m-0 min-w-0 flex-1 text-[12.5px] leading-[1.45] text-mist-200" data-testid={`bg-problem-${cut.problem}`}>
              {t(`background.${cut.problem ?? 'failed'}`)}
            </p>
            <button type="button" className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-mist-400 hover:bg-ink-800" aria-label={t('background.close')} onClick={() => cancelCut(element.id)} data-testid="bg-close">
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
          {again && (
            <button type="button" className="nn-btn nn-btn-ghost w-full" onClick={() => startCut(design, element.id, id, element.name)} data-testid="bg-again">
              {t('background.again')}
            </button>
          )}
        </div>
      )
    }
    return (
      <div className="flex flex-col gap-2 rounded-[10px] border border-ink-700 bg-ink-850 p-3" role="status" data-testid="bg-working">
        <p className="m-0 text-[13px] font-semibold text-mist-100">{t('background.busy')}</p>
        <span className="block h-1.5 overflow-hidden rounded-full bg-ink-800" role="progressbar" aria-label={t('background.busy')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(cut.part * 100)} data-testid="bg-bar">
          <span className="block h-full bg-accent-500 transition-[width]" style={{ width: `${Math.round(cut.part * 100)}%` }} />
        </span>
        <p className="m-0 text-[12px] leading-[1.45] text-mist-400" data-testid="bg-hint">
          {t('background.hint')}
        </p>
        <button type="button" className="nn-btn nn-btn-ghost w-full" onClick={() => cancelCut(element.id)} data-testid="bg-cancel">
          {t('background.cancel')}
        </button>
      </div>
    )
  }
  if (typeof element.original !== 'string') return null
  return (
    <div className="flex items-center justify-between gap-2" data-testid="bg-done">
      <span className="min-w-0 text-[12.5px] text-mist-300">{t('background.done')}</span>
      <button type="button" className="nn-btn nn-btn-ghost shrink-0 whitespace-nowrap px-3" onClick={onOriginal} data-testid="bg-original">
        {t('background.original')}
      </button>
    </div>
  )
}
