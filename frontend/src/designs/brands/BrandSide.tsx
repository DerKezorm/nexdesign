/**
 * The brand sets in the workbench: the side part of the tool "Marke" with a section
 * per set, the one used last first: tapping or dragging a logo puts it in, a colour goes to what is chosen, a font to
 * the chosen text. And "Aus dem Marken-Set" in the side part "Text": samples nexdesign makes itself from
 * the fonts with a role and the set's colours. Whatever a design takes is copied into it; the set may change later.
 */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { imagesApi, type ImageInfo } from '../api'
import { useSwatchName } from '../colorWords'
import { imageUrl } from '../render/assets'
import { IMAGE_DRAG } from '../workbench/ImagePanels'
import { dragImage } from '../workbench/dragged'
import type { TextKind } from '../workbench/ops'
import type { BrandSet, Role } from './api'
import { BrandsEmpty, FontLabel, useNewBrand } from './BrandsPage'
import { byUse, markUsed, useBrandSets } from './store'

const SIDE = 'flex w-[272px] shrink-0 flex-col gap-4 overflow-y-auto border-r border-ink-700 bg-ink-900 p-4'

const infos = new Map<string, Promise<ImageInfo | null>>()
function infoOf(id: string): Promise<ImageInfo | null> {
  let found = infos.get(id)
  if (!found) {
    found = imagesApi.info(id).catch(() => null)
    infos.set(id, found)
  }
  return found
}

function Logo({ id, label, onPick }: { id: string; label: string; onPick: (info: ImageInfo) => void }) {
  const { t } = useTranslation()
  const [info, setInfo] = useState<ImageInfo | null>(null)
  useEffect(() => {
    let alive = true
    void infoOf(id).then((found) => alive && setInfo(found))
    return () => {
      alive = false
    }
  }, [id])
  return (
    <button
      type="button"
      className="flex aspect-square items-center justify-center rounded-[10px] border border-ink-700 bg-[repeating-conic-gradient(#e8e8ee_0_25%,#ffffff_0_50%)] bg-[length:14px_14px] p-1.5 hover:border-accent-500 disabled:opacity-50"
      disabled={!info}
      draggable={!!info}
      onDragStart={(event) => {
        if (!info) return
        event.dataTransfer.setData(IMAGE_DRAG, JSON.stringify(info))
        event.dataTransfer.effectAllowed = 'copy'
        dragImage({ image: info.id, pixels: [info.width, info.height] })
      }}
      onDragEnd={() => dragImage(null)}
      onClick={() => info && onPick(info)}
      aria-label={t('brands.insert', { name: label })}
      title={t('brands.insert', { name: label })}
      data-testid="brand-side-logo"
    >
      <img src={imageUrl(id, 'thumb')} alt="" className="max-h-full max-w-full object-contain" draggable={false} />
    </button>
  )
}

function Heading({ text }: { text: string }) {
  return (
    <h3 className="m-0 truncate text-[12px] font-semibold text-mist-400" title={text}>
      {text}
    </h3>
  )
}

/** "Marke": logos, colours and fonts of every set the account sees. */
export function BrandSide({
  canColor,
  canFont,
  onLogo,
  onColor,
  onFont,
}: {
  /** Something is chosen that takes a colour. */
  canColor: boolean
  /** A text is chosen. */
  canFont: boolean
  onLogo: (info: ImageInfo) => void
  onColor: (color: string) => void
  onFont: (family: string) => void
}) {
  const { t } = useTranslation()
  const named = useSwatchName()
  const { sets } = useBrandSets()
  const fresh = useNewBrand()
  const use = (set: BrandSet, run: () => void) => {
    run()
    markUsed(set.id)
  }
  return (
    <aside className={SIDE} data-testid="side-brand">
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('workbench.tools.brand')}</h2>
      {sets && !sets.length && <BrandsEmpty compact onNew={fresh.start} />}
      {byUse(sets ?? []).map((set) => (
        <section key={set.id} className="flex min-w-0 flex-col gap-2.5 border-t border-ink-700 pt-3 first-of-type:border-t-0 first-of-type:pt-0" data-testid="brand-side-set">
          <Heading text={t('brands.section', { name: set.name })} />
          {set.logos.length > 0 && (
            <div className="grid grid-cols-3 gap-2" aria-label={t('brands.logos')} role="group">
              {set.logos.map((logo, index) => (
                <Logo key={logo.id} id={logo.image} label={`${t('brands.logo')} ${index + 1}`} onPick={(info) => use(set, () => onLogo(info))} />
              ))}
            </div>
          )}
          {set.colors.length > 0 && (
            <div className="flex flex-wrap gap-2" aria-label={t('brands.colors')} role="group">
              {set.colors.map((color) => (
                <button
                  key={color.id}
                  type="button"
                  disabled={!canColor}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => use(set, () => onColor(color.value))}
                  className="h-7 w-7 shrink-0 rounded-[8px] border border-[#dcdce4] disabled:cursor-not-allowed disabled:opacity-60"
                  style={{ background: color.value }}
                  aria-label={named(color.value)}
                  title={named(color.value)}
                  data-testid="brand-side-color"
                />
              ))}
            </div>
          )}
          {set.fonts.length > 0 && (
            <div className="flex flex-col gap-0.5" aria-label={t('brands.fonts')} role="group">
              {set.fonts.map((font) => (
                <button
                  key={font.id}
                  type="button"
                  disabled={!canFont}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => use(set, () => onFont(font.family))}
                  className="flex min-w-0 items-center rounded-[8px] px-2 py-1.5 text-left hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60"
                  title={font.name}
                  data-testid="brand-side-font"
                >
                  <FontLabel family={font.family} name={font.name} className="text-[16px] text-mist-100" />
                </button>
              ))}
            </div>
          )}
        </section>
      ))}
      {fresh.node}
    </aside>
  )
}

const KIND_OF: Record<Exclude<Role, ''>, TextKind> = { heading: 'heading', subheading: 'subheading', body: 'body' }

/** The samples of a set for "Aus dem Marken-Set": its fonts with a role, coloured with its colours. */
function samplesOf(set: BrandSet): { kind: TextKind; family: string; name: string; color?: string }[] {
  const colors = set.colors.map((color) => color.value)
  const out: { kind: TextKind; family: string; name: string; color?: string }[] = []
  for (const role of ['heading', 'subheading', 'body'] as const) {
    const font = set.fonts.find((one) => one.role === role)
    if (!font) continue
    const color = role === 'heading' ? colors[0] : role === 'subheading' ? (colors[1] ?? colors[0]) : colors[2]
    out.push({ kind: KIND_OF[role], family: font.family, name: font.name, color })
  }
  return out
}

/** "Aus dem Marken-Set" in the side part "Text": nothing while no set has a font with a role. */
export function BrandTexts({ onAdd }: { onAdd: (kind: TextKind, font: string, color?: string) => void }) {
  const { t } = useTranslation()
  const { sets } = useBrandSets()
  const groups = byUse(sets ?? [])
    .map((set) => ({ set, samples: samplesOf(set) }))
    .filter((group) => group.samples.length)
  if (!groups.length) return null
  const size: Record<TextKind, string> = { heading: 'text-[22px] font-bold', subheading: 'text-[16px] font-semibold', body: 'text-[13.5px]' }
  return (
    <div className="flex flex-col gap-2" data-testid="brand-texts">
      <h3 className="m-0 text-[12px] font-semibold text-mist-400">{t('brands.fromSet')}</h3>
      {groups.map(({ set, samples }) => (
        <div key={set.id} className="flex flex-col gap-1.5">
          {groups.length > 1 && <Heading text={set.name} />}
          {samples.map((sample) => (
            <button
              key={sample.kind}
              type="button"
              onClick={() => {
                onAdd(sample.kind, sample.family, sample.color)
                markUsed(set.id)
              }}
              className={'flex min-h-11 w-full min-w-0 items-center rounded-[10px] border border-ink-700 px-3 py-1.5 text-left hover:bg-ink-800 ' + (sample.color ? '' : 'text-mist-100')}
              style={sample.color ? { color: sample.color } : undefined}
              title={sample.name}
              data-testid="brand-text"
            >
              <FontLabel family={sample.family} name={sample.name} className={size[sample.kind]} />
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}
