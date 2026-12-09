/**
 * "Herkunft" of a stock photo in the properties: service and author with links
 * to them, the licence, and "Quelle im Design zeigen", free also where the licence asks for the author's name, which
 * the sentence under it says (whoever turns it off knows what they do).
 */
import { useTranslation } from 'react-i18next'

import { Check } from '../../components/Check'
import type { StockOrigin } from '../api'
import { Group } from '../workbench/controls'
import { creditRequired, licenseLine, SERVICE_NAMES, serviceLine } from './origin'
import { OutLink } from './PhotosSide'

export function OriginGroup({ origin, show, onShow }: { origin: StockOrigin; show: boolean; onShow: (value: boolean) => void }) {
  const { t } = useTranslation()
  const required = creditRequired(origin)
  const service = SERVICE_NAMES[origin.service]
  return (
    <Group title={t('photos.origin.title')} testId="image-origin">
      <p className="m-0 truncate text-[13px] text-mist-100" title={serviceLine(origin, t)} data-testid="origin-service">
        {origin.author
          ? t('photos.origin.by', { service: '[[S]]', author: '[[A]]' })
              .split(/(\[\[S\]\]|\[\[A\]\])/)
              .map((part, index) =>
                part === '[[S]]' ? (
                  <OutLink key={index} href={origin.page_url}>
                    {service}
                  </OutLink>
                ) : part === '[[A]]' ? (
                  <OutLink key={index} href={origin.author_url}>
                    {origin.author ?? ''}
                  </OutLink>
                ) : (
                  part
                ),
              )
          : <OutLink href={origin.page_url}>{service}</OutLink>}
      </p>
      <p className="m-0 text-[12.5px] leading-[1.4] text-mist-300" data-testid="origin-license">
        <OutLink href={origin.license_url}>{licenseLine(origin, t)}</OutLink>
      </p>
      <label className="flex items-center gap-2 text-[13px] text-mist-200">
        <Check checked={show} onChange={(value) => onShow(value)} data-testid="origin-show" />
        {t('photos.origin.show')}
      </label>
      {required && (
        <p className="m-0 text-[12px] leading-[1.4] text-mist-400" data-testid="origin-required">
          {t('photos.origin.required')}
        </p>
      )}
    </Group>
  )
}
