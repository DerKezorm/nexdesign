/**
 * The properties of a moving sticker: its colours (one field per colour, like the colours of a graphic) and, for a word
 * badge, the word.
 */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { Element } from '../model'
import { Group, PaintField } from '../workbench/controls'
import { layerOf } from '../workbench/ops'
import { recoloredSticker, stickerColors, stickerDef, stickerText } from './engine'

export function StickerProps({ element, elements, colors, onChange }: { element: Element; elements: Element[]; colors: string[]; onChange: (patch: Partial<Element>) => void }) {
  const { t } = useTranslation()
  const def = stickerDef(element.sticker)
  const own = stickerColors(element)
  const [chosen, setChosen] = useState(0)
  const at = Math.min(chosen, Math.max(0, own.length - 1))
  const current = own[at]
  const word = def?.word ? stickerText(element, def) : null
  const [typed, setTyped] = useState(word ?? '')
  useEffect(() => setTyped(word ?? ''), [word, element.id])
  const commitWord = () => {
    const next = typed.trim().slice(0, 40)
    if (next && next !== word) onChange({ text: next })
    else setTyped(word ?? '')
  }
  return (
    <div className="flex flex-col gap-[13px]">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="m-0 truncate text-[15px] font-bold text-mist-100">{t('workbench.kinds.sticker')}</h2>
        <span className="shrink-0 text-xs text-mist-500" data-testid="layer-of">
          {t('workbench.layer', layerOf(elements, element.id))}
        </span>
      </div>
      {own.length > 0 && (
        <Group title={t('motion.sticker.colors')} testId="sticker-colors">
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('motion.sticker.colors')}>
            {own.map((color, index) => (
              <button
                key={`${index}-${color}`}
                type="button"
                aria-label={t('motion.sticker.color', { n: index + 1 })}
                aria-pressed={index === at}
                title={`${t('motion.sticker.color', { n: index + 1 })} · ${color.toUpperCase()}`}
                onClick={() => setChosen(index)}
                className={'h-8 w-8 shrink-0 rounded-[8px] border border-[#dcdce4] ' + (index === at ? 'ring-2 ring-accent-500 ring-offset-2 ring-offset-ink-900' : '')}
                style={{ background: color }}
                data-testid="sticker-color"
              />
            ))}
          </div>
          {current && (
            <PaintField
              label=""
              value={current}
              colors={colors}
              allowGradient={false}
              onChange={(paint) => typeof paint === 'string' && paint !== 'none' && onChange(recoloredSticker(element, at, paint))}
              testId="sticker-paint"
            />
          )}
        </Group>
      )}
      {word !== null && (
        <Group title={t('motion.sticker.word')} testId="sticker-word">
          <input
            type="text"
            value={typed}
            maxLength={40}
            aria-label={t('motion.sticker.word')}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={commitWord}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitWord()
              if (event.key === 'Escape') setTyped(word)
            }}
            className="h-9 min-w-0 rounded-[8px] border border-ink-700 bg-ink-850 px-2.5 text-[13px] text-mist-100 outline-none placeholder:text-mist-600 focus:border-focus focus:ring-3 focus:ring-focus-halo"
            data-testid="sticker-word-input"
          />
        </Group>
      )}
      <span className="text-[11.5px] leading-[1.4] text-mist-500">{t('motion.sticker.hint')}</span>
    </div>
  )
}
