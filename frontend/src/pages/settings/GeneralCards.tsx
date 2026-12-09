/**
 * Server › General (plan "Einstellungen", "Allgemein"), the cards nexdesign has: "Grenzen" with "Papierkorb leeren nach" as
 * in nexnotes and "Sprachen" (the shared module sprachen: built in, the operator's own as chips, the
 * template, upload by code), between them "Funktionen für alle Konten" with the one switch nexdesign has, "Links für
 * Gäste" of the module teilen. No browser notifications: so no "Web Push". Built only from the ui kit.
 */
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { clientFetch, settingsApi } from '../../api/client'
import { APP_NAME, own, templateTexts } from '../../i18n'
import { problemText } from '../../lib/errors'
import { useShareTexts } from '../../vendor/nexteilen'
import { Card, CheckboxRow, SelectField } from '../../vendor/nexui'
import { LanguagesCard as SharedLanguages } from '../../vendor/nexsprachen'

const TRASH_DAYS = [7, 30, 90, 180, 365] as const

/** "Grenzen": how long designs and folders stay in the trash of every account, 30 days from the start. */
export function LimitsCard() {
  const { t } = useTranslation()
  const [days, setDays] = useState<number | null>(null)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    settingsApi.read().then((settings) => setDays(settings.trash_days ?? 30), (error) => setProblem(problemText(error)))
  }, [])
  const change = async (value: number) => {
    const before = days
    setDays(value)
    setProblem('')
    try {
      const saved = await settingsApi.save({ trash_days: value })
      setDays(saved.trash_days ?? value)
    } catch (error) {
      setDays(before)
      setProblem(problemText(error))
    }
  }
  return (
    <Card id="limits" icon="Trash2" title={t('designs.limits.title')}>
      {days !== null && (
        <SelectField
          label={t('designs.limits.trash')}
          value={String(days)}
          onChange={(event) => void change(Number(event.target.value))}
          options={TRASH_DAYS.map((value) => ({ value: String(value), label: t('designs.limits.days', { count: value }) }))}
          error={problem || undefined}
          data-testid="trash-days"
        />
      )}
      {days === null && problem && <p className="text-sm text-bad-500">{problem}</p>}
    </Card>
  )
}

/** "Funktionen für alle Konten": whether accounts may make links for guests (on from the start; the module's words). */
export function FeaturesCard() {
  const { t } = useTranslation()
  const { terms } = useShareTexts()
  const [on, setOn] = useState<boolean | null>(null)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    settingsApi.read().then((settings) => setOn(settings.guest_links ?? true), (error) => setProblem(problemText(error)))
  }, [])
  const change = async (value: boolean) => {
    const before = on
    setOn(value)
    setProblem('')
    try {
      const saved = await settingsApi.save({ guest_links: value })
      setOn(saved.guest_links ?? value)
    } catch (error) {
      setOn(before)
      setProblem(problemText(error))
    }
  }
  return (
    <Card id="features" icon="SlidersHorizontal" title={t('settings.features')}>
      {on !== null && <CheckboxRow label={terms.guestLinksAllowed} hint={terms.guestLinksAllowedHint} checked={on} onChange={(value) => void change(value)} testId="feature-guest-links" />}
      {problem && <p className="text-sm text-bad-500">{problem}</p>}
    </Card>
  )
}

/** The page makes the template from its English texts and the words of every module (sprachen 1.1.0); after a change
 * the language menus ask the server again. */
export function LanguagesCard() {
  const { i18n } = useTranslation()
  const template = useMemo(() => templateTexts(), [])
  return <SharedLanguages app={APP_NAME} base="/api/locales" fetcher={clientFetch} template={template} onChange={own.forget} language={i18n.language} />
}
