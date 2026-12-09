/**
 * Where the design features dock onto the frame. The frame shows no designs; a feature adds itself here once, from its
 * own module (imported in `main.tsx` before the first render), and the frame draws it in its place:
 *
 * - `FEATURE_ROUTES`: pages inside the signed-in shell (`/` stays the placeholder `DesignHome` until a feature puts its
 *   own element at `''`, the index).
 * - `SIDEBAR_SECTIONS`: entries of the sidebar between the name and the account ("Neues Design",
 *   "Suchen", the places "Meine Designs", "Mit mir geteilt", "Vorlagen", "Meine Bilder", "Marken-Sets", "Ordner",
 *   "Papierkorb").
 * - `CONNECTION_SECTIONS`: cards of Settings › My account › Connections, before the API keys.
 * - `ACCOUNT_SECTIONS`: cards at the end of Settings › My account › Security.
 * - `SHELL_BANNERS`: bars over every page of the signed-in shell.
 * - `SHELL_PARTS`: things over every page of the signed-in app, beside the page itself.
 * - `SIDEBAR_BOTTOM`: entries at the foot of the sidebar, above the account ("Papierkorb").
 * - `FULL_ROUTES`: signed-in pages without the sidebar around them (the workbench).
 * - `PUBLIC_ROUTES`: pages without an account (the page for guests).
 * - `PHONE_HEAD`: on a phone (`lib/phone.ts`) the head of the shell in place of the sidebar and its button: the
 *   phone has no places but the overview and the account.
 */
import type { ReactNode } from 'react'

export type FeatureRoute = { path: string; element: ReactNode }
export type Section = { key: string; render: () => ReactNode }

export const FEATURE_ROUTES: FeatureRoute[] = []
export const SIDEBAR_SECTIONS: Section[] = []
export const CONNECTION_SECTIONS: Section[] = []
export const ACCOUNT_SECTIONS: Section[] = []
export const SHELL_BANNERS: Section[] = []
export const SHELL_PARTS: Section[] = []
export const SIDEBAR_BOTTOM: Section[] = []
export const FULL_ROUTES: FeatureRoute[] = []
export const PUBLIC_ROUTES: FeatureRoute[] = []
export const PHONE_HEAD: Section[] = []
