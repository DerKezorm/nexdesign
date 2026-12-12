/** A list that could not be loaded, and how to tell a place that is gone from a server that did not answer. */
import { useTranslation } from 'react-i18next'

import { ApiError } from '../api/client'

/** Whether a list was refused because its place is not there (any more) or not for this account; any other error is
 * the connection or the server and is worth another try. */
// eslint-disable-next-line react-refresh/only-export-components
export function isGone(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 403 || error.status === 422)
}

/** Which list failed, named in its title. */
export type ListKind = 'designs' | 'templates' | 'shared' | 'mockups'

/** A list that could not be loaded: said so, with "Erneut versuchen", instead of placeholders for ever. */
export function ListProblem({ onRetry, busy = false, kind = 'designs' }: { onRetry: () => void; busy?: boolean; kind?: ListKind }) {
  const { t } = useTranslation()
  return (
    <div className="mt-8 flex flex-col items-center gap-3 rounded-[14px] border border-ink-700 px-6 py-10 text-center" role="alert" data-testid="list-problem">
      <h2 className="m-0 text-base font-semibold text-mist-100">{t(`designs.loadFailed.${kind}`)}</h2>
      <p className="m-0 max-w-md text-sm text-mist-400">{t('designs.loadFailed.text')}</p>
      <button type="button" className="nn-btn nn-btn-ghost" disabled={busy} onClick={onRetry} data-testid="list-retry">
        {t('workbench.retry')}
      </button>
    </div>
  )
}
