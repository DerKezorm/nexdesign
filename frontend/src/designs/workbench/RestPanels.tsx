/**
 * Smaller parts of the workbench: editing a whole grid ("Raster bearbeiten"), the view options
 * of the page strip (margins and bleed) and the dialog of keyboard shortcuts.
 */
import { SquareDashed } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Check } from '../../components/Check'
import { Dialog } from '../../components/Dialog'
import { Menu } from '../../components/Menu'
import type { Unit } from '../api'
import { fromUnit, toUnit } from '../model'
import { CHIP, Group, NumberField } from './controls'
import { IconButton } from './Panels'
import { keyLabel, SHORTCUTS, type KeyName } from './shortcuts'
import { stopMotion, useMotionStopped } from '../stillMotion'
import { stopAllTiles } from '../tilePlay'

/** "Raster": the gap and corners of a whole grid while all its frames are chosen; "Ganzes Raster wählen" while only
 * some of them are. */
export function GridGroup({ grid, unit, onChooseAll, onChange }: { grid: { whole: boolean; gap: number; radius: number }; unit: Unit; onChooseAll: () => void; onChange: (change: { gap?: number; radius?: number }) => void }) {
  const { t } = useTranslation()
  const digits = unit === 'px' ? 0 : unit === 'mm' ? 1 : 2
  return (
    <Group title={t('rest.grid.title')} testId="grid-group">
      {grid.whole ? (
        <div className="grid grid-cols-2 gap-2.5">
          <NumberField label={t('rest.grid.gap')} value={toUnit(grid.gap, unit)} suffix={unit} digits={digits} min={0} onCommit={(value) => onChange({ gap: fromUnit(Math.max(0, value), unit) })} testId="grid-gap" />
          <NumberField label={t('rest.grid.corners')} value={Math.round(grid.radius)} suffix="px" digits={0} min={0} max={5000} onCommit={(radius) => onChange({ radius: Math.max(0, radius) })} testId="grid-corners" />
        </div>
      ) : (
        <button type="button" className={CHIP + ' justify-center'} onClick={onChooseAll} data-testid="grid-choose-all">
          {t('rest.grid.chooseAll')}
        </button>
      )}
    </Group>
  )
}

/** The view options of the page strip beside "Raster": the safe margin, and the bleed where the format is printed. */
export function ViewOptions({ margins, bleed, canBleed, onMargins, onBleed }: { margins: boolean; bleed: boolean; canBleed: boolean; onMargins: (on: boolean) => void; onBleed: (on: boolean) => void }) {
  const { t } = useTranslation()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const still = useMotionStopped()
  return (
    <span className="rounded-[8px] border border-ink-700">
      <IconButton icon={SquareDashed} label={t('rest.view.title')} pressed={margins || bleed || still} onClick={(event) => setAnchor(anchor ? null : event.currentTarget)} size="md" testId="view-options" />
      {anchor && (
        <Menu anchor={anchor} onClose={() => setAnchor(null)} label={t('rest.view.title')} width={260} testId="view-menu">
          <label className="nn-menu-item cursor-pointer">
            <Check checked={margins} onChange={onMargins} data-testid="view-margins" />
            <span className="flex flex-col">
              <span>{t('rest.view.margins')}</span>
              <span className="text-[11.5px] text-mist-400">{t('rest.view.marginsHint')}</span>
            </span>
          </label>
          {canBleed && (
            <label className="nn-menu-item cursor-pointer">
              <Check checked={bleed} onChange={onBleed} data-testid="view-bleed" />
              <span className="flex flex-col">
                <span>{t('rest.view.bleed')}</span>
                <span className="text-[11.5px] text-mist-400">{t('rest.view.bleedHint')}</span>
              </span>
            </label>
          )}
          <label className="nn-menu-item cursor-pointer">
            <Check
              checked={still}
              onChange={(on) => {
                stopMotion(on)
                if (on) stopAllTiles()
              }}
              data-testid="view-still"
            />
            <span className="flex flex-col">
              <span>{t('rest.view.still')}</span>
              <span className="text-[11.5px] text-mist-400">{t('rest.view.stillHint')}</span>
            </span>
          </label>
        </Menu>
      )}
    </span>
  )
}

function onMac(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
}

/** "Tastenkürzel": every shortcut of the workbench and of presenting, in groups. */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const mac = onMac()
  const word = (name: KeyName) => t(`rest.keys.names.${name}`)
  return (
    <Dialog title={t('rest.keys.title')} onClose={onClose} wide testId="shortcuts-dialog">
      <div className="grid max-h-[70vh] grid-cols-1 gap-x-8 gap-y-5 overflow-y-auto pr-1 md:grid-cols-2">
        {SHORTCUTS.map((group) => (
          <section key={group.id} className="flex flex-col gap-1.5">
            <h3 className="m-0 text-[12px] font-semibold tracking-wide text-mist-400 uppercase">{t(`rest.keys.groups.${group.id}`)}</h3>
            <ul className="m-0 flex list-none flex-col p-0">
              {group.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 border-b border-ink-700/60 py-1.5 text-[13px] text-mist-100 last:border-b-0" data-testid={`shortcut-${item.id}`}>
                  <span className="min-w-[7.5rem] flex-1">{t(`rest.keys.items.${item.id}`)}</span>
                  <span className="flex flex-wrap items-center justify-end gap-1">
                    {item.ways.map((way, index) => (
                      <span key={index} className="flex items-center gap-0.5">
                        {index > 0 && <span className="px-1 text-[11.5px] text-mist-500">{t('rest.keys.or')}</span>}
                        {way.map((key, at) => (
                          <kbd key={at} className="min-w-[22px] rounded-[6px] border border-ink-600 bg-ink-800 px-1.5 py-0.5 text-center font-sans text-[11.5px] font-semibold text-mist-200">
                            {keyLabel(key, mac, word)}
                          </kbd>
                        ))}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Dialog>
  )
}
