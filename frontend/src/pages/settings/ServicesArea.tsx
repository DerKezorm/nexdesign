/**
 * Server › Dienste, nexdesign's own area: the card "Stockfotos"; the card "Ohne
 * Internet" stands here only while the server reaches nothing outside. Nowhere else shows an error
 * for it.
 */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { spaceApi } from '../../api/client'
import { StockCard } from '../../designs/photos/StockCard'
import { Card } from '../../vendor/nexui'

export function ServicesArea() {
  const { t } = useTranslation()
  const [online, setOnline] = useState<boolean | null>(null)
  useEffect(() => {
    spaceApi.outside().then(
      (found) => setOnline(found.online),
      () => setOnline(null),
    )
  }, [])
  return (
    <div className="space-y-6">
      <StockCard />
      {online === false && (
        <Card icon="Globe" title={t('server.offline.title')} id="offline" testId="offline">
          <p className="m-0 text-sm text-mist-200">{t('server.offline.text')}</p>
        </Card>
      )}
    </div>
  )
}
