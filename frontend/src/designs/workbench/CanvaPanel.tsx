/**
 * "Eingefügt": what came from Canva, in the place of the properties while the pasted elements are
 * chosen. Counts, the images left behind, the fonts replaced and what was left out.
 */
import { useTranslation } from 'react-i18next'
import { countLine, skippedLine, type CanvaReport } from './canva'

export function CanvaPanel({ report }: { report: CanvaReport }) {
  const { t } = useTranslation()
  const skipped = skippedLine(report, t)
  const counted = report.texts + report.shapes + report.frames > 0
  return (
    <aside className="flex w-[292px] shrink-0 flex-col gap-[13px] overflow-y-auto border-l border-ink-700 bg-ink-900 p-4" data-testid="canva-panel">
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('canva.title')}</h2>
      {report.fallback && (
        <p className="m-0 rounded-[10px] p-3 text-[13px] leading-normal" style={{ background: 'rgba(234, 88, 12, 0.10)', color: '#b45309' }} data-testid="canva-fallback">
          {t('canva.fallback')}
        </p>
      )}
      {counted && (
        <div className="flex items-start gap-2.5 rounded-[10px] border border-ink-700 bg-ink-850 p-3" data-testid="canva-counts">
          <span className="mt-[5px] h-2 w-2 shrink-0 rounded-full bg-accent-500" aria-hidden />
          <p className="m-0 text-[13px] leading-normal text-mist-100">{countLine(report, t)}</p>
        </div>
      )}
      {report.images > 0 && (
        <p className="m-0 rounded-[10px] p-3 text-[13px] leading-normal" style={{ background: 'rgba(234, 88, 12, 0.10)', color: '#b45309' }} data-testid="canva-images">
          {t('canva.images', { count: report.images })}
        </p>
      )}
      {report.fonts.length > 0 && (
        <div className="rounded-[10px] border border-ink-700 bg-ink-850 p-3" data-testid="canva-fonts">
          <h3 className="m-0 mb-1.5 text-[13px] font-semibold text-mist-100">{t('canva.fonts')}</h3>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {report.fonts.map((line) => (
              <li key={`${line.from}|${line.to}`} className="text-[12.5px] text-mist-300">
                {line.from === null
                  ? t('canva.unknownFont', { to: line.to })
                  : line.similar
                    ? t('canva.fontSimilar', { from: line.from, to: line.to })
                    : t('canva.font', { from: line.from, to: line.to })}
              </li>
            ))}
          </ul>
        </div>
      )}
      {skipped && (
        <p className="m-0 text-[12.5px] leading-normal text-mist-400" data-testid="canva-skipped">
          {skipped}
        </p>
      )}
    </aside>
  )
}
