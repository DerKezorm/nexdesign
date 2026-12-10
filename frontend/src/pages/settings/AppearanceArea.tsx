/**
 * My account › Appearance (plan "Einstellungen", "Darstellung"): the card "Aussehen" of every app (konten's
 * `AppearanceCard`: light, dark, as the system, at the account on every device), then nexdesign's own "Tastatur" with
 * the shortcuts of one letter in the workbench (kept in the account's design preferences).
 */
import { Keyboard } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { authApi } from '../../api/client'
import { problemText } from '../../lib/errors'
import { applyMode } from '../../lib/theme'
import { useAuth } from '../../state/auth'
import { AppearanceCard } from '../../vendor/nexkonten/AccountCards'
import { themeOf } from '../../vendor/nexkonten/konten'
import { designsApi } from '../../designs/api'
import { Card, CheckboxRow, Notice } from '../../vendor/nexui'

/**
 * Light, dark or as the system, at the account on every device: shown at once, saved at the account
 * (`PUT /api/me/theme`); a refusal puts the choice back and says why.
 */
export function AppearanceArea() {
  const { me, setMe } = useAuth()
  const [problem, setProblem] = useState<string | null>(null)
  if (!me) return null
  const before = me.theme ?? ''
  return (
    <>
      <AppearanceCard
        theme={me.theme}
        onChange={(value) => {
          setProblem(null)
          applyMode(value)
          setMe({ ...me, theme: value })
          authApi.theme(value).then(setMe, (error: unknown) => {
            setMe({ ...me, theme: before })
            applyMode(themeOf(before))
            setProblem(problemText(error))
          })
        }}
      />
      {problem && <Notice tone="danger">{problem}</Notice>}
      <KeysCard />
    </>
  )
}

/** "Tastenkürzel mit einer Taste": T, R, C and L in the workbench; on until switched off, on every device. */
export function KeysCard() {
  const { t } = useTranslation()
  const [on, setOn] = useState<boolean | null>(null)
  const [problem, setProblem] = useState('')
  // Clicked twice quickly: only the answer to the last click counts; a refusal puts back what the server has.
  const turn = useRef(0)
  const kept = useRef(true)
  useEffect(() => {
    designsApi.prefs().then(
      (prefs) => {
        kept.current = prefs.single_keys !== false
        if (turn.current === 0) setOn(kept.current)
      },
      (error: unknown) => setProblem(problemText(error)),
    )
  }, [])
  const change = (value: boolean) => {
    const mine = ++turn.current
    setProblem('')
    setOn(value)
    designsApi.savePrefs({ single_keys: value }).then(
      (saved) => {
        if (mine !== turn.current) return
        kept.current = saved.single_keys !== false
        setOn(kept.current)
      },
      (error: unknown) => {
        if (mine !== turn.current) return
        setOn(kept.current)
        setProblem(problemText(error))
      },
    )
  }
  return (
    <Card id="keys" icon={Keyboard} title={t('settings.keys.title')}>
      {on !== null && <CheckboxRow label={t('settings.keys.single')} hint={t('settings.keys.singleHint')} checked={on} onChange={change} testId="single-keys" />}
      {problem && <Notice tone="danger">{problem}</Notice>}
    </Card>
  )
}
