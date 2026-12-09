/**
 * "Teilen …" of a design or folder: the module's dialog as it is, with nexdesign's own
 * sentence under "Link für Gäste", and "Verlassen …" for the people a design or folder is shared with,
 * asked with the module's words.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { problemText } from '../../lib/errors'
import { useAccountId } from '../../state/auth'
import { ShareDialog, fillShare, useShareTexts } from '../../vendor/nexteilen'
import { ConfirmDialog } from '../../vendor/nexui'
import { designsChanged } from '../store'
import { sharedApi, shareRequest } from './api'

export type ShareKind = 'design' | 'folder' | 'brand'

export function ShareFor({ kind, id, name, onClose, onLeave }: { kind: ShareKind; id: string; name: string; onClose: () => void; onLeave?: () => void }) {
  const { t } = useTranslation()
  return (
    <ShareDialog
      kind={kind}
      id={id}
      name={name}
      guestText={kind === 'design' ? t('sharing.guestText') : undefined}
      request={shareRequest}
      accountsHref="/settings/accounts"
      onClose={onClose}
      onChange={() => designsChanged()}
      onLeave={() => {
        designsChanged()
        onLeave?.()
      }}
    />
  )
}

/** "„{Name}“ verlassen?" with the module's words; afterwards the person has no access any more. */
export function LeaveDialog({ kind, id, name, onClose, onDone }: { kind: ShareKind; id: string; name: string; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation()
  const texts = useShareTexts()
  const me = useAccountId()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const go = async () => {
    if (me === null) return
    setBusy(true)
    try {
      await sharedApi.leave(kind, id, me)
      designsChanged()
      onClose()
      onDone?.()
    } catch (error) {
      setProblem(problemText(error))
      setBusy(false)
    }
  }
  return (
    <ConfirmDialog
      title={fillShare(texts.leaveAsk, { name })}
      text={texts.leaveText}
      confirm={{ label: texts.leave, kind: 'danger', icon: 'LogOut' }}
      cancel={texts.cancel}
      closeLabel={t('common.close')}
      busy={busy}
      error={problem || undefined}
      onConfirm={() => void go()}
      onCancel={onClose}
      testId="leave-dialog"
    />
  )
}
