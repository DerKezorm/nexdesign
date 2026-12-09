/**
 * The card "Stockfotos" under Server › Dienste: a key each for Pexels, Pixabay and Unsplash,
 * checked the moment it is saved. A saved key shows only as dots and its last four characters.
 */
import { Image as ImageIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Card, Field } from '../../vendor/nexui'
import { stockApi, type StockKeyed, type StockKeyState } from '../api'
import { SERVICE_NAMES } from './origin'

type Keyed = StockKeyed

export function StockCard() {
  const { t } = useTranslation()
  const [states, setStates] = useState<Record<Keyed, StockKeyState> | null>(null)
  useEffect(() => {
    stockApi.card().then(
      (found) => setStates(found.services),
      () => setStates(null),
    )
  }, [])
  if (!states) return null
  return (
    <Card icon={ImageIcon} title={t('photos.card.title')} id="stock" testId="stock-card">
      <p className="m-0 text-sm text-mist-200">{t('photos.card.text')}</p>
      {(['pexels', 'pixabay', 'unsplash'] as const).map((service) => (
        <KeyRow key={service} service={service} state={states[service]} onSaved={(next) => setStates(next)} />
      ))}
    </Card>
  )
}

function KeyRow({ service, state, onSaved }: { service: Keyed; state: StockKeyState; onSaved: (next: Record<Keyed, StockKeyState>) => void }) {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const name = SERVICE_NAMES[service]
  const save = async (key: string) => {
    setBusy(true)
    try {
      onSaved((await stockApi.setKey(service, key)).services)
      setValue('')
    } finally {
      setBusy(false)
    }
  }
  const [checking, setChecking] = useState(false)
  const recheck = async () => {
    setChecking(true)
    try {
      onSaved((await stockApi.recheck(service)).services)
    } finally {
      setChecking(false)
    }
  }
  const said =
    state.state === 'ok' ? null : state.state === 'refused' ? t('photos.card.refused', { service: name }) : state.state === 'pending' ? t('photos.card.pending', { service: name }) : null
  return (
    <div className="flex flex-col gap-1" data-testid={`stock-key-${service}`}>
      <Field
        label={t(`photos.card.key_${service}`)}
        value={value}
        placeholder={state.set ? `••••${state.last4}` : ''}
        autoComplete="off"
        spellCheck={false}
        mono
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && value.trim()) void save(value)
        }}
        error={state.state === 'refused' ? said : undefined}
        hints={state.state === 'ok' ? [<span key="ok" className="text-ok-500" data-testid={`stock-ok-${service}`}>{t('photos.card.ok')}</span>] : state.state === 'pending' ? [said] : []}
        action={
          <div className="flex gap-2">
            <Button kind="primary" icon="Check" size="sm" busy={busy} disabled={!value.trim()} onClick={() => void save(value)} testId={`stock-save-${service}`}>
              {t('photos.card.save')}
            </Button>
            {state.set && state.state !== 'ok' && (
              <Button kind="secondary" icon="RefreshCw" size="sm" busy={checking} disabled={busy} onClick={() => void recheck()} testId={`stock-recheck-${service}`}>
                {t('photos.card.recheck')}
              </Button>
            )}
            {state.set && (
              <Button kind="secondary" icon="Unlink" size="sm" disabled={busy} onClick={() => void save('')} testId={`stock-remove-${service}`}>
                {t('photos.card.remove')}
              </Button>
            )}
          </div>
        }
        data-testid={`stock-field-${service}`}
      />
    </div>
  )
}
