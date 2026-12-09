/**
 * "Meine Designs" while there is none: the heading, "Noch kein Design" with its line and
 * the two ways on, "Neues Design" and "Zur Galerie". The section "Vorschläge aus der Galerie" stays away while the
 * gallery is empty. The placeholder for `/` while no feature puts its own page there: the two buttons are shown but
 * locked.
 */
import { LayoutTemplate, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useTitle } from '../lib/title'

export function DesignHome() {
  const { t } = useTranslation()
  useTitle(t('home.myDesigns'))
  return (
    <div className="flex min-h-full flex-col px-6 py-6 md:px-10" data-testid="design-home">
      <h1 className="m-0 text-2xl font-bold tracking-[-0.02em] text-mist-100">{t('home.myDesigns')}</h1>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 pb-24 text-center" data-testid="design-home-empty">
        <h2 className="m-0 text-lg font-semibold text-mist-100">{t('home.empty')}</h2>
        <p className="m-0 max-w-md text-sm text-mist-400">{t('home.emptyText')}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <button type="button" className="nn-btn nn-btn-accent" disabled data-testid="home-new-design">
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
            {t('home.newDesign')}
          </button>
          <button type="button" className="nn-btn nn-btn-ghost" disabled data-testid="home-to-gallery">
            <LayoutTemplate className="h-4 w-4" strokeWidth={1.8} aria-hidden />
            {t('home.toGallery')}
          </button>
        </div>
      </div>
    </div>
  )
}
