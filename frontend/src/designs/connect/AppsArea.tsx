/**
 * The cards of the module verbinden in nexdesign's settings: "Andere nex-Apps" under My account › Connections (one card per partner in use: nexnotes, nexlore) and
 * under Server › Connections, and the two pages of connecting (`/connect/app`, `/connect/return`). nexdesign only
 * hosts: the partners read designs as the picture of their first page; it uses nothing at them. The folders are the
 * areas a partner may be given.
 */
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'

import { useAuth } from '../../state/auth'
import { ConnectionsArea, ConnectionsOperatorCard, ConsentPage, ReturnPage } from '../../vendor/nexverbinden'
import { connectRequest, leave } from './request'

export function AppsArea() {
  const { t, i18n } = useTranslation()
  const operator = useAuth().me?.role === 'operator'
  return (
    <ConnectionsArea
      app="nexdesign"
      operator={operator}
      request={connectRequest}
      areaWord={t('settings.keyAreas')}
      language={i18n.language}
      navigate={(address) => leave.to(address)}
    />
  )
}

export function AppsOperator() {
  const { i18n } = useTranslation()
  return <ConnectionsOperatorCard app="nexdesign" request={connectRequest} language={i18n.language} />
}

export function Consent() {
  const { t, i18n } = useTranslation()
  const { search } = useLocation()
  return <ConsentPage app="nexdesign" request={connectRequest} search={search} areaWord={t('settings.keyAreas')} language={i18n.language} navigate={(address) => leave.to(address)} />
}

export function Return() {
  const { i18n } = useTranslation()
  const { search } = useLocation()
  return <ReturnPage app="nexdesign" request={connectRequest} search={search} language={i18n.language} navigate={(address) => leave.to(address)} />
}
