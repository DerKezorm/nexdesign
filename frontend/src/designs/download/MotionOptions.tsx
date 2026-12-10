/**
 * The choices of the moving downloads in "Herunterladen": MP4 with "Qualität" (720p, 1080p), GIF with "Größe" (50, 75,
 * 100 %) and "Transparent", the length of the chosen pages and what stops a download (too long, no video in this
 * browser). The dialog itself only adds the two tiles, the progress bar and the call of ``motion.ts``.
 */
import { useTranslation } from 'react-i18next'

import { Check } from '../../components/Check'
import type { DesignDocument } from '../model'
import type { Choice } from './files'
import { gifSize, showFor, videoSize, type GifScale, type VideoQuality } from './motion'
import { gifScaleOf, qualityOf, type MotionCheck } from './motionChoice'
const QUALITIES: VideoQuality[] = [720, 1080]
const SCALES: GifScale[] = [50, 75, 100]

export function MotionOptions({ doc, indices, choice, change, check, chip }: {
  doc: DesignDocument
  indices: number[]
  choice: Choice
  change: (patch: Partial<Choice>) => void
  check: MotionCheck
  chip: (on: boolean) => string
}) {
  const { t } = useTranslation()
  const size = indices.length ? showFor(doc, indices).from.size : null
  if (!size) return null
  return (
    <>
      {choice.kind === 'mp4' && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11.5px] font-semibold text-mist-400">{t('motion.download.quality')}</span>
          <div className="flex flex-wrap gap-2">
            {QUALITIES.map((quality) => {
              const box = videoSize(size, quality)
              return (
                <button key={quality} type="button" className={chip(qualityOf(choice) === quality)} aria-pressed={qualityOf(choice) === quality} onClick={() => change({ quality })} data-testid={`download-quality-${quality}`}>
                  {t('motion.download.resolution', { p: quality, w: box.width, h: box.height })}
                </button>
              )
            })}
          </div>
        </div>
      )}
      {choice.kind === 'gif' && (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-[11.5px] font-semibold text-mist-400">{t('motion.download.size')}</span>
            <div className="flex flex-wrap gap-2">
              {SCALES.map((scale) => {
                const box = gifSize(doc.format, size, scale)
                return (
                  <button key={scale} type="button" className={chip(gifScaleOf(choice) === scale)} aria-pressed={gifScaleOf(choice) === scale} onClick={() => change({ gifScale: scale })} data-testid={`download-gif-${scale}`}>
                    {t('motion.download.scale', { n: scale, w: box.width, h: box.height })}
                  </button>
                )
              })}
            </div>
          </div>
          <label className="flex items-start gap-2.5 text-[13.5px] text-mist-100">
            <Check checked={choice.gifTransparent === true} onChange={(gifTransparent) => change({ gifTransparent })} data-testid="download-gif-transparent" />
            <span className="flex flex-col gap-0.5">
              <span>{t('motion.download.transparent')}</span>
              <span className="text-xs text-mist-400">{t('motion.download.transparentHint')}</span>
            </span>
          </label>
        </>
      )}
      {check.tooLong && (
        <p className="m-0 text-[13px] text-bad-500" role="alert" data-testid="download-too-long">
          {t(choice.kind === 'gif' ? 'motion.download.tooLongGif' : 'motion.download.tooLongVideo')}
        </p>
      )}
      {choice.kind === 'mp4' && check.container === null && (
        <p className="m-0 text-[13px] text-mist-300" data-testid="download-no-video">
          {t('motion.download.noVideo')}
        </p>
      )}
      {choice.kind === 'mp4' && check.container === 'webm' && (
        <p className="m-0 text-xs text-mist-400" data-testid="download-webm">
          {t('motion.download.webm')}
        </p>
      )}
    </>
  )
}

/** The foot while a moving download is made: a bar and the share done. */
export function MotionProgress({ part }: { part: number }) {
  const { t } = useTranslation()
  const n = Math.round(part * 100)
  return (
    <div className="flex flex-col gap-1" data-testid="download-progress">
      <div className="h-1.5 overflow-hidden rounded-full bg-ink-800" role="progressbar" aria-label={t('motion.download.progressName')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={n}>
        <div className="h-full rounded-full bg-accent-500 transition-[width] duration-150" style={{ width: `${n}%` }} />
      </div>
      <span className="text-xs text-mist-400">{t('motion.download.progress', { n })}</span>
    </div>
  )
}
