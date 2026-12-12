/**
 * "Mockups": photos of devices, posters, cards and more, in groups and found by words. A tile opens the mockup on a
 * page of its own (``MockupView``), where a picture or a page of a design goes onto it.
 */
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { useTitle } from '../../lib/title'
import { SearchField } from '../../vendor/nexui'
import { ListProblem } from '../ListProblem'
import { imageUrl } from '../render/assets'
import { GROUP_NAMES, named, sceneFits, scenes, type Scene, type SceneList } from './scenes'

function Tile({ scene, onOpen }: { scene: Scene; onOpen: () => void }) {
  const { i18n } = useTranslation()
  const photo = typeof scene.element.photo === 'string' ? scene.element.photo : ''
  const name = named(scene.name, i18n.language)
  return (
    <button type="button" onClick={onOpen} className="nn-card flex flex-col overflow-hidden text-left hover:bg-ink-800" aria-label={name} data-testid={`mockup-tile-${scene.key}`}>
      <div className="aspect-[4/3] w-full overflow-hidden bg-ink-800">
        <img src={imageUrl(photo, 'thumb')} alt="" draggable={false} loading="lazy" className="h-full w-full object-cover" />
      </div>
      <span className="block truncate px-3 pt-2.5 pb-3 text-[13.5px] font-semibold text-mist-100" title={name}>
        {name}
      </span>
    </button>
  )
}

export function MockupsPage() {
  const { t, i18n } = useTranslation()
  useTitle(t('mockups.title'))
  const navigate = useNavigate()
  const [list, setList] = useState<SceneList | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')

  const load = () => {
    setBusy(true)
    setFailed(false)
    scenes().then(
      (found) => {
        setList(found)
        setBusy(false)
      },
      () => {
        setFailed(true)
        setBusy(false)
      },
    )
  }
  useEffect(load, [])

  const found = useMemo(() => (list ? list.scenes.filter((scene) => (!group || scene.group === group) && sceneFits(scene, query)) : []), [list, group, query])
  const groups = list ? list.groups.filter((id) => list.scenes.some((scene) => scene.group === id)) : []
  const chip = (chosen: boolean) =>
    'h-8 rounded-full border px-3 text-sm ' + (chosen ? 'border-accent-500 nn-chosen' : 'border-ink-700 text-mist-300 hover:bg-ink-800')
  const open = (scene: Scene) => navigate(`/mockups/${scene.key}`)

  return (
    <div className="flex min-h-full flex-col px-6 py-6 md:px-10" data-testid="mockups">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 flex min-w-0 items-baseline gap-2 text-2xl font-bold tracking-[-0.02em] text-mist-100">
          <span>{t('mockups.title')}</span>
          {list && (
            <span className="text-base font-semibold text-mist-500 tabular-nums" data-testid="mockups-count">
              {found.length}
            </span>
          )}
        </h1>
        <div className="ml-auto w-[240px]">
          <SearchField value={query} onValue={setQuery} label={t('mockups.search')} size="sm" testId="mockups-search" />
        </div>
      </div>
      <p className="m-0 mt-1 max-w-[640px] text-sm text-mist-400">{t('mockups.lead')}</p>
      {groups.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-2" role="radiogroup" aria-label={t('mockups.groups')}>
          {['', ...groups].map((value) => (
            <button key={value || 'all'} type="button" role="radio" aria-checked={group === value} onClick={() => setGroup(value)} className={chip(group === value)} data-testid={`mockups-group-${value || 'all'}`}>
              {value ? named(GROUP_NAMES[value] ?? { de: value, en: value }, i18n.language) : t('gallery.all')}
            </button>
          ))}
        </div>
      )}
      {failed && <ListProblem kind="mockups" busy={busy} onRetry={load} />}
      {list && !found.length && (
        <div className="mt-12 flex flex-col items-center gap-2 text-center" data-testid="mockups-none">
          <h2 className="m-0 text-lg font-semibold text-mist-100">{t('mockups.none')}</h2>
          <button
            type="button"
            className="nn-btn nn-btn-ghost mt-2"
            onClick={() => {
              setQuery('')
              setGroup('')
            }}
          >
            {t('gallery.reset')}
          </button>
        </div>
      )}
      {(group || query.trim() ? [group || ''] : groups).map((id) => {
        const shown = found.filter((scene) => !id || scene.group === id)
        if (!shown.length) return null
        return (
          <section key={id || 'found'} className="mt-6" data-testid={`mockups-section-${id || 'found'}`}>
            {id && !group && <h2 className="m-0 mb-3 text-base font-semibold text-mist-100">{named(GROUP_NAMES[id] ?? { de: id, en: id }, i18n.language)}</h2>}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
              {shown.map((scene) => (
                <Tile key={scene.key} scene={scene} onOpen={() => open(scene)} />
              ))}
            </div>
          </section>
        )
      })}
      {!list && !failed && (
        <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4" aria-hidden>
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="nn-card aspect-[4/3] animate-pulse bg-ink-800" />
          ))}
        </div>
      )}
    </div>
  )
}
