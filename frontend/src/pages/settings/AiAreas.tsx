/**
 * The AI in nexdesign's settings, from the shared module (ki 0.1.4):
 * Server › KI-Anbieter with the module's cards (the service, "Wer KI nutzen darf" with the main switch and the way,
 * the limits) and Mein Konto › KI with "KI für mich", an own service where the operator chose "Jedes Konto selbst",
 * and "Was ging hinaus". nexdesign adds no card of its own: "Texte mit KI" is the only thing that asks the AI.
 */
import { useTranslation } from 'react-i18next'

import { api, ApiError } from '../../api/client'
import { AiAccountArea, AiProviderArea, KI_ME_BASE, KI_SERVER_BASE, type AiRequest } from '../../vendor/nexki'

/** The module's way to the server; a refusal keeps its values (``{seconds}``, the service's own words) for the module. */
// eslint-disable-next-line react-refresh/only-export-components
export const kiRequest: AiRequest = <T,>(path: string, init: Parameters<AiRequest>[1] = {}) =>
  api<T>(path, { method: init?.method, body: init?.body }).catch((error: unknown): never => {
    throw error instanceof ApiError ? { detail: { code: error.code, ...error.values } } : error
  })

/** The names of nexdesign's tasks in "Was ging hinaus" (the buttons of the side part "Texte mit KI"). */
function useTaskNames(): Record<string, string> {
  const { t } = useTranslation()
  return {
    rephrase: t('aiTexts.rephrase'),
    shorten: t('aiTexts.shorten'),
    lengthen: t('aiTexts.lengthen'),
    translate: t('aiTexts.translate'),
    fill: t('aiTexts.fill'),
  }
}

/** Server › KI-Anbieter. */
export function AiProviderSettings() {
  const { i18n } = useTranslation()
  return <AiProviderArea request={kiRequest} app="nexdesign" base={KI_SERVER_BASE} language={i18n.language} />
}

/** Mein Konto › KI. */
export function AiAccountSettings() {
  const { i18n } = useTranslation()
  const tasks = useTaskNames()
  return <AiAccountArea request={kiRequest} app="nexdesign" base={KI_ME_BASE} language={i18n.language} tasks={tasks} />
}
