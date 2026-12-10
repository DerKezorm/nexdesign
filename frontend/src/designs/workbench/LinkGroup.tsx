/** "Link" in the properties of any element: a web address, a mail address or "Seite N". */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { Element, Page } from '../model'
import { Group } from './controls'
import { checkLink, linkOf, linkText } from './links'

export function LinkGroup({ element, pages, onChange }: { element: Element; pages: Pick<Page, 'id'>[]; onChange: (href: string | undefined) => void }) {
  const { t } = useTranslation()
  const current = linkOf(element) ?? ''
  const shown = current ? linkText(current, pages, (n) => t('present.link.page', { n })) : ''
  const [input, setInput] = useState<string | null>(null)
  const checked = checkLink(input ?? shown, pages)
  const [tried, setTried] = useState(false)
  const wrong = tried && input !== null && !checked.ok
  const done = () => {
    // A wrong link stays in the field with its message until it is right or Esc takes it back.
    setTried(true)
    if (input === null || !checked.ok) return
    setInput(null)
    if ((checked.href || '') !== current) onChange(checked.href || undefined)
  }
  return (
    <Group title={t('present.link.title')} testId="link-group">
      <input
        className={'h-9 rounded-[8px] border bg-ink-850 px-2.5 text-[13px] text-mist-100 outline-none placeholder:text-mist-600 ' + (wrong ? 'border-bad-500' : 'border-ink-700 focus:border-focus focus:ring-3 focus:ring-focus-halo')}
        value={input ?? shown}
        placeholder={t('present.link.placeholder')}
        aria-label={t('present.link.title')}
        aria-invalid={wrong || undefined}
        onChange={(event) => {
          setInput(event.target.value)
          setTried(false)
        }}
        onBlur={done}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
          if (event.key === 'Escape') {
            setInput(null)
            ;(event.target as HTMLInputElement).blur()
          }
        }}
        data-testid="link-field"
      />
      {wrong ? (
        <span className="text-[12.5px] text-bad-500" role="alert" data-testid="link-wrong">
          {checked.kind === 'page' ? t('present.link.noPage', { count: pages.length }) : t('present.link.wrong')}
        </span>
      ) : (
        <span className="text-[12px] leading-[1.4] text-mist-500">{t('present.link.hint')}</span>
      )}
    </Group>
  )
}
