/**
 * "Stile" in "Seiten" (while nothing is chosen): palettes that colour the whole design anew (a second click mixes the
 * colours again) and pairs of fonts for headlines and running text. The brand sets come first with their colours and
 * fonts. Every click is one step in the history.
 */
import { useTranslation } from 'react-i18next'

import { FontLabel } from '../brands/BrandsPage'
import { byUse, markUsed, useBrandSets } from '../brands/store'
import { fontName } from '../render/assets'
import { FONT_PAIRS, STYLE_PALETTES } from './colors'
import { GROUP_LABEL } from './controls'

export type StyleActions = {
  /** ``key`` names the palette: the same one again turns the colours on. */
  onPalette: (key: string, colors: string[]) => void
  onFonts: (heading: string, body: string) => void
  /** The palette clicked last, while the design stayed as it made it. */
  current: string | null
}

function PaletteTile({ colors, label, chosen, onPick, testId }: { colors: string[]; label: string; chosen: boolean; onPick: () => void; testId: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={chosen}
      title={label}
      onClick={onPick}
      className={'flex h-9 min-w-0 overflow-hidden rounded-[8px] border ' + (chosen ? 'border-accent-500 ring-2 ring-accent-500' : 'border-[#dcdce4] hover:border-accent-500')}
      data-testid={testId}
    >
      {colors.map((color, index) => (
        <span key={`${color}-${index}`} className="h-full flex-1" style={{ background: color }} />
      ))}
    </button>
  )
}

function PairTile({ heading, body, label, onPick, testId }: { heading: string; body: string; label: string; onPick: () => void; testId: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onPick}
      className="flex min-w-0 flex-col items-stretch justify-start gap-0.5 rounded-[9px] border border-ink-700 px-2 py-2 text-left hover:border-accent-500 hover:bg-ink-800"
      data-testid={testId}
    >
      <FontLabel family={heading} name={fontName(heading)} className="text-[16px] leading-tight text-mist-100" wrap />
      <FontLabel family={body} name={fontName(body)} className="text-[12px] text-mist-400" wrap />
    </button>
  )
}

export function StylesGroup({ onPalette, onFonts, current }: StyleActions) {
  const { t } = useTranslation()
  const { sets } = useBrandSets()
  const brands = byUse(sets ?? [])
    .map((set) => {
      const colors = set.colors.map((color) => color.value)
      const role = (wanted: string) => set.fonts.find((font) => font.role === wanted)?.family
      const heading = role('heading') ?? set.fonts[0]?.family
      const body = role('body') ?? role('subheading') ?? set.fonts.find((font) => font.family !== heading)?.family ?? heading
      return { set, colors: colors.length >= 2 ? colors : [], pair: heading && body ? { heading, body } : null }
    })
    .filter((one) => one.colors.length || one.pair)
  return (
    <div className="flex flex-col gap-2.5 border-t border-ink-700 pt-3" data-testid="styles">
      <div className="flex flex-col gap-1">
        <h3 className={GROUP_LABEL}>{t('styling.styles.title')}</h3>
        <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400">{t('styling.styles.hint')}</p>
      </div>
      {brands.map(({ set, colors, pair }) => (
        <div key={set.id} className="flex min-w-0 flex-col gap-1.5" data-testid="styles-brand">
          <span className="truncate text-[11.5px] font-semibold text-mist-500" title={set.name}>
            {t('brands.section', { name: set.name })}
          </span>
          {colors.length > 0 && (
            <PaletteTile
              colors={colors}
              label={t('styling.styles.brandColors', { name: set.name })}
              chosen={current === `brand:${set.id}`}
              onPick={() => {
                onPalette(`brand:${set.id}`, colors)
                markUsed(set.id)
              }}
              testId="styles-brand-palette"
            />
          )}
          {pair && (
            <PairTile
              heading={pair.heading}
              body={pair.body}
              label={t('styling.styles.pair', { heading: fontName(pair.heading), body: fontName(pair.body) })}
              onPick={() => {
                onFonts(pair.heading, pair.body)
                markUsed(set.id)
              }}
              testId="styles-brand-fonts"
            />
          )}
        </div>
      ))}
      <span className="text-[11.5px] font-semibold text-mist-500">{t('styling.styles.palettes')}</span>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('styling.styles.palettes')}>
        {STYLE_PALETTES.map((palette) => (
          <PaletteTile
            key={palette.id}
            colors={palette.colors}
            label={t(`styling.stylePalettes.${palette.id}`)}
            chosen={current === palette.id}
            onPick={() => onPalette(palette.id, palette.colors)}
            testId={`style-palette-${palette.id}`}
          />
        ))}
      </div>
      <span className="text-[11.5px] font-semibold text-mist-500">{t('styling.styles.fonts')}</span>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('styling.styles.fonts')}>
        {FONT_PAIRS.map((pair) => (
          <PairTile
            key={pair.id}
            heading={pair.heading}
            body={pair.body}
            label={t('styling.styles.pair', { heading: pair.heading, body: pair.body })}
            onPick={() => onFonts(pair.heading, pair.body)}
            testId={`style-fonts-${pair.id}`}
          />
        ))}
      </div>
    </div>
  )
}
