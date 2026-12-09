/**
 * The star of a favourite (designs and templates, per account): on a tile, in a row of the list, in the view of a
 * template. A click changes it at once and tells the server; if the server refuses, the star goes back and a toast
 * says so. The star never opens what it sits on.
 */
import { Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { favoritesApi, type FavoriteKind } from './api'
import { showToast } from './toastStore'

export function FavoriteStar({ kind, id, name, on, onChange, size = 'sm' }: {
  kind: FavoriteKind
  id: string
  name: string
  on: boolean
  /** The new state, first the hoped-for one, then (on a refusal) the old one again. */
  onChange: (on: boolean) => void
  size?: 'sm' | 'md'
}) {
  const { t } = useTranslation()
  const label = on ? t('favorites.remove', { name }) : t('favorites.add', { name })
  const toggle = () => {
    const next = !on
    onChange(next)
    favoritesApi.mark(kind, id, next).then(
      (answer) => answer.favorite !== next && onChange(answer.favorite),
      () => {
        onChange(!next)
        showToast(t('favorites.failed'))
      },
    )
  }
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      className={
        'inline-flex shrink-0 items-center justify-center rounded-md hover:bg-ink-700 ' +
        (size === 'md' ? 'h-9 w-9 ' : 'h-7 w-7 ') +
        (on ? 'text-accent-400' : 'text-mist-500 hover:text-mist-100')
      }
      onClick={(event) => {
        event.stopPropagation()
        event.preventDefault()
        toggle()
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      data-testid={`favorite-${kind}`}
    >
      <Star className={size === 'md' ? 'h-[18px] w-[18px]' : 'h-4 w-4'} strokeWidth={1.8} fill={on ? 'currentColor' : 'none'} aria-hidden />
    </button>
  )
}
