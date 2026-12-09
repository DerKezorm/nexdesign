/**
 * The properties of a graphic (G4): a colour field for every colour of the graphic, the usual colour picker below the
 * chosen one, and "Neu würfeln" for the generated ones. Stands in the panel instead of the fill of a shape.
 */
import { Dices } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { Element } from '../model'
import { Group, PaintField } from '../workbench/controls'
import { canReroll, graphicColors, recolored, rerolled } from './element'

export function GraphicColors({ element, colors, onChange }: { element: Element; colors: string[]; onChange: (patch: Partial<Element>) => void }) {
  const { t } = useTranslation()
  const own = graphicColors(element)
  const [chosen, setChosen] = useState(0)
  const at = Math.min(chosen, Math.max(0, own.length - 1))
  const current = own[at]
  return (
    <>
      <Group title={t('graphics.colors')} testId="graphic-colors">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('graphics.colors')}>
          {own.map((color, index) => (
            <button
              key={`${index}-${color}`}
              type="button"
              aria-label={t('graphics.color', { n: index + 1 })}
              aria-pressed={index === at}
              title={`${t('graphics.color', { n: index + 1 })} · ${color.toUpperCase()}`}
              onClick={() => setChosen(index)}
              className={'h-8 w-8 shrink-0 rounded-[8px] border border-[#dcdce4] ' + (index === at ? 'ring-2 ring-accent-500 ring-offset-2 ring-offset-ink-900' : '')}
              style={{ background: color }}
              data-testid="graphic-color"
            />
          ))}
        </div>
        {current && <PaintField label="" value={current} colors={colors} allowGradient={false} onChange={(paint) => typeof paint === 'string' && paint !== 'none' && onChange(recolored(element, current, paint))} testId="graphic-paint" />}
      </Group>
      {canReroll(element) && (
        <button
          type="button"
          className="nn-btn nn-btn-ghost w-full"
          onClick={() => {
            const next = rerolled(element)
            if (next) onChange(next)
          }}
          data-testid="graphic-reroll"
        >
          <Dices className="h-4 w-4" aria-hidden />
          {t('graphics.reroll')}
        </button>
      )}
    </>
  )
}
