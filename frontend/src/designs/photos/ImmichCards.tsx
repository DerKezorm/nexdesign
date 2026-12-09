/**
 * The cards of the module immich in nexdesign's settings: "Immich" under My account › Connections and
 * under Server › Connections, as the module makes them (nexdesign adds nothing). A change of the person's card reaches
 * the workbench at once ("Aus Immich" appears or goes).
 */
import { useTranslation } from 'react-i18next'

import { useMe } from '../../state/auth'
import { ImmichCard, ImmichOperatorCard } from '../../vendor/neximmich'
import { immichRequest, keepImmich } from './immich'

export function ImmichAccountCard() {
  const { i18n } = useTranslation()
  const operator = useMe()?.role === 'operator'
  return <ImmichCard app="nexdesign" request={immichRequest} language={i18n.language} operator={operator} onChange={keepImmich} />
}

export function ImmichServerCard() {
  const { i18n } = useTranslation()
  return <ImmichOperatorCard request={immichRequest} language={i18n.language} />
}
