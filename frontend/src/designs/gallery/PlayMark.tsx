/** The small play mark on the tile of a template that moves. */
import { Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function PlayMark({ className = '' }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <span className={'flex h-5 w-5 items-center justify-center rounded-full bg-ink-950/80 text-mist-100 shadow ' + className} title={t('movingTemplates.badge')} data-testid="template-moving">
      <Play className="ml-px h-2.5 w-2.5" strokeWidth={2.2} fill="currentColor" aria-hidden />
      <span className="sr-only">{t('movingTemplates.badge')}</span>
    </span>
  )
}
