/**
 * The areas of the settings, each with its own address (`/settings/<slug>`): "Mein Konto" for every account (Profile,
 * Security, Appearance, Benachrichtigungen (mail only: when somebody shares), Connections, KI from the module ki),
 * "Server" for the operator only (General, Connections, Sign-in, Mail, Storage and backups, then "KI-Anbieter" (module
 * ki) and nexdesign's own "Dienste", then Accounts, Log), and "Über nexdesign" (`/settings/about`) for everyone, set
 * apart at the end. nexdesign has no bell. Titles and lines of the shared areas come from the ui kit (`areaText`);
 * nexdesign's own keep theirs (`own`). `/settings` alone is the list on a phone and the profile beside it on a wider
 * page. Server › Connections (`server-connections`) holds Immich, "Andere nex-Apps" and "Schnittstellen".
 */
import type { GeneralPart, IconLike } from '../../vendor/nexui'
import type { Me } from '../../api/client'

type Role = Me['role']

/** The cards of Server › General, in their order (`SettingsAreas.tsx`); its line names only these (ui 1.1.3). */
export const GENERAL_PARTS: readonly GeneralPart[] = ['limits', 'features', 'languages']

export type AreaSlug =
  | 'profile' | 'security' | 'appearance' | 'ai' | 'notifications' | 'connections'
  | 'general' | 'server-connections' | 'sign-in' | 'mail' | 'storage' | 'ai-provider' | 'services' | 'accounts' | 'log' | 'about'
export type AreaGroup = 'account' | 'server'

/** `own`: an area of nexdesign alone, its title and line under `settings.areas.<slug>` of nexdesign's words. */
export type Area = { slug: AreaSlug; group: AreaGroup; icon: IconLike; own?: boolean }

/** In the order of the navigation. */
export const AREAS: Area[] = [
  { slug: 'profile', group: 'account', icon: 'UserRound' },
  { slug: 'security', group: 'account', icon: 'ShieldCheck' },
  { slug: 'appearance', group: 'account', icon: 'Palette' },
  // Mein Konto › KI (module ki): where nexpaper has it, after Darstellung.
  { slug: 'ai', group: 'account', icon: 'Sparkles', own: true },
  { slug: 'notifications', group: 'account', icon: 'Bell' },
  { slug: 'connections', group: 'account', icon: 'Plug' },
  { slug: 'general', group: 'server', icon: 'SlidersHorizontal' },
  { slug: 'server-connections', group: 'server', icon: 'Plug' },
  { slug: 'sign-in', group: 'server', icon: 'KeyRound' },
  { slug: 'mail', group: 'server', icon: 'Mail' },
  { slug: 'storage', group: 'server', icon: 'HardDrive' },
  // Server › KI-Anbieter (module ki), then nexdesign's own "Dienste" with "Stockfotos".
  { slug: 'ai-provider', group: 'server', icon: 'Sparkles' },
  { slug: 'services', group: 'server', icon: 'Globe', own: true },
  { slug: 'accounts', group: 'server', icon: 'Users' },
  { slug: 'log', group: 'server', icon: 'ScrollText' },
]

export const GROUPS: AreaGroup[] = ['account', 'server']

/** "Über nexdesign": an area of every account, below the groups (its `group` only says who may open it). */
export const ABOUT_AREA: Area = { slug: 'about', group: 'account', icon: 'Info' }

/** The area of an address, the groups' and "Über nexdesign". */
export function findArea(slug: AreaSlug): Area | undefined {
  return slug === ABOUT_AREA.slug ? ABOUT_AREA : AREAS.find((area) => area.slug === slug)
}

/** The areas an account may open: the operator all, a member those of its own account. */
export function areasFor(role: Role | undefined): Area[] {
  return role === 'operator' ? AREAS : AREAS.filter((area) => area.group === 'account')
}

export function areaPath(slug: AreaSlug): string {
  return `/settings/${slug}`
}

/**
 * Where an address of the settings leads: the area itself, or the address to go to instead (an area the account may
 * not open goes to the settings' start). `/settings` alone shows the profile (and on a phone the list). The answer of
 * a provider after linking (`?linked=`, `?error=`) comes to `/settings` and belongs to Security, where the providers
 * are.
 */
export function resolveArea(asked: string | undefined, role: Role | undefined, search: string): { area: AreaSlug } | { redirect: string } {
  const allowed = areasFor(role)
  if (asked === undefined) {
    const params = new URLSearchParams(search)
    if (params.has('linked') || params.has('error')) return { redirect: areaPath('security') + search }
    return { area: 'profile' }
  }
  if (asked === ABOUT_AREA.slug || allowed.some((area) => area.slug === asked)) return { area: asked as AreaSlug }
  return { redirect: '/settings' }
}
