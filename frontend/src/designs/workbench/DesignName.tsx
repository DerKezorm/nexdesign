/**
 * The design's name in the head of the workbench. With the right to edit a click turns it into a field: Enter takes
 * the new name, Escape keeps the old one, leaving the field takes it too, and an empty name keeps the old one. Without
 * that right it is only text.
 */
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DESIGN_NAME_MAX } from '../dialogs'

const LOOK = 'min-w-0 truncate text-[14.5px] font-bold text-mist-100'

export function DesignName({ name, editable, onRename }: { name: string; editable: boolean; onRename: (name: string) => void }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)
  // Escape ends the field without taking it; the blur that follows must not take it either.
  const dropped = useRef(false)
  if (!editable) {
    return (
      <span className={LOOK} title={name} data-testid="design-name">
        {name}
      </span>
    )
  }
  if (draft === null) {
    return (
      <button
        type="button"
        className={LOOK + ' -mx-1 rounded-[6px] px-1 py-0.5 text-left hover:bg-ink-800'}
        title={`${name} · ${t('workbench.rename.label')}`}
        aria-label={`${name}, ${t('workbench.rename.label')}`}
        onClick={() => {
          dropped.current = false
          setDraft(name)
        }}
        data-testid="design-name"
      >
        {name}
      </button>
    )
  }
  const take = () => {
    const next = draft.trim()
    setDraft(null)
    if (dropped.current) return
    if (next && next !== name) onRename(next)
  }
  return (
    <input
      className="nn-field h-8 w-[min(320px,40vw)] min-w-0 px-2 text-[14.5px] font-bold"
      value={draft}
      maxLength={DESIGN_NAME_MAX}
      aria-label={t('workbench.rename.label')}
      autoFocus
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={take}
      onKeyDown={(event) => {
        // The workbench's own keys stay out of the field.
        event.stopPropagation()
        if (event.key === 'Enter') event.currentTarget.blur()
        if (event.key === 'Escape') {
          dropped.current = true
          event.currentTarget.blur()
        }
      }}
      data-testid="design-name-field"
    />
  )
}
