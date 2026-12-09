/**
 * "Schatten" for every element but texts: none, a shadow with distance and direction, or a glow all
 * round; colour, softness and opacity for both. The renderer draws it (``render/draw.ts › drawShadow``).
 */
import { useTranslation } from 'react-i18next'

import type { Element } from '../model'
import { cleanShadow, SHADOW_DEFAULTS, type Shadow } from '../render/draw'
import { ColorInput, Group, NumberField, Segment } from './controls'

/** The kinds that get "Schatten" in their properties. */
// eslint-disable-next-line react-refresh/only-export-components
export const SHADOW_KINDS: ReadonlySet<string> = new Set(['shape', 'image', 'frame', 'icon', 'line', 'chart', 'group', 'draw', 'qr', 'table'])

export function ShadowGroup({ element, onChange }: { element: Element; onChange: (patch: Partial<Element>) => void }) {
  const { t } = useTranslation()
  const shadow = cleanShadow(element.shadow)
  const set = (patch: Partial<Shadow>) => shadow && onChange({ shadow: { ...shadow, ...patch } })
  const pick = (kind: 'none' | Shadow['kind']) => {
    if (kind === 'none') return onChange({ shadow: undefined })
    if (shadow?.kind === kind) return
    // A softness that suits the element's size: small things get a small shadow.
    const base = SHADOW_DEFAULTS[kind]
    const side = Math.max(1, Math.min(element.width, element.height))
    const scale = Math.min(4, Math.max(0.3, side / 240))
    onChange({ shadow: { ...base, blur: Math.round(base.blur * scale), distance: Math.round(base.distance * scale), ...(shadow ? { color: kind === 'glow' ? base.color : shadow.color } : {}) } })
  }
  return (
    <Group title={t('edit.shadow.title')} testId="shadow">
      <Segment
        testPrefix="shadow"
        label={t('edit.shadow.title')}
        value={shadow ? shadow.kind : 'none'}
        onPick={pick}
        options={[
          { value: 'none', label: t('edit.shadow.none') },
          { value: 'drop', label: t('edit.shadow.drop') },
          { value: 'glow', label: t('edit.shadow.glow') },
        ]}
      />
      {shadow && (
        <>
          <ColorInput value={shadow.color} label={t('edit.shadow.color')} onChange={(color) => set({ color })} testId="shadow-color" />
          <div className="grid grid-cols-2 gap-2.5">
            <NumberField label={t('edit.shadow.blur')} value={Math.round(shadow.blur)} suffix="px" digits={0} min={0} max={500} onCommit={(blur) => set({ blur })} testId="shadow-blur" />
            <NumberField
              label={t('edit.shadow.opacity')}
              value={Math.round(shadow.opacity * 100)}
              suffix="%"
              digits={0}
              min={0}
              max={100}
              onCommit={(value) => set({ opacity: value / 100 })}
              testId="shadow-opacity"
            />
            {shadow.kind === 'drop' && (
              <>
                <NumberField label={t('edit.shadow.distance')} value={Math.round(shadow.distance)} suffix="px" digits={0} min={0} max={1000} onCommit={(distance) => set({ distance })} testId="shadow-distance" />
                <NumberField label={t('edit.shadow.angle')} value={Math.round(shadow.angle)} suffix="°" digits={0} onCommit={(angle) => set({ angle: ((angle % 360) + 360) % 360 })} testId="shadow-angle" />
              </>
            )}
          </div>
        </>
      )}
    </Group>
  )
}
