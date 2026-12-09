/**
 * Mein Konto › Benachrichtigungen: nexdesign sends a person one kind of mail, when
 * somebody shares a design or folder with it. So the kit's card "Auf welchem Weg" with the one way "Mail" (the address,
 * confirmed or not, "Im Profil ändern"), and the card of the module teilen with its switch (`ShareMailRow`, teilen
 * 0.1.3: on until switched off, kept in the account's design preferences).
 */
import { Share2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { problemText } from '../../lib/errors'
import { sharedApi } from '../../designs/sharing/api'
import { useMe } from '../../state/auth'
import { ShareMailRow, useShareTexts } from '../../vendor/nexteilen'
import { Card, Notice, NotifyWays } from '../../vendor/nexui'
import { areaPath } from './areas'

export function NotificationsArea() {
  const { t } = useTranslation()
  const me = useMe()
  const { terms } = useShareTexts()
  const [on, setOn] = useState<boolean | null>(null)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    sharedApi.shareMail().then((found) => setOn(found.on), (error) => setProblem(problemText(error)))
  }, [])

  const change = (value: boolean) => {
    setProblem('')
    setOn(value)
    sharedApi.setShareMail(value).then(
      (saved) => setOn(saved.on),
      (error: unknown) => {
        setOn(!value)
        setProblem(problemText(error))
      },
    )
  }

  if (!me) return null
  return (
    <div className="space-y-6">
      <NotifyWays mail={{ address: me.email, confirmed: me.email_confirmed !== false, href: areaPath('profile') }} />
      <Card id="sharing" icon={Share2} title={terms.sharing}>
        {on !== null && (
          <ShareMailRow
            checked={on}
            hint={me.mail === false ? t('settings.notifications.noServer') : !me.email ? t('settings.notifications.noAddress') : undefined}
            onChange={change}
          />
        )}
        {problem && <Notice tone="danger" testId="share-mail-problem">{problem}</Notice>}
      </Card>
    </div>
  )
}
