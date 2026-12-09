/** How the cards and pages of the module verbinden reach nexdesign's server, and where they send the browser. */
import { api } from '../../api/client'
import type { VerbindenRequest } from '../../vendor/nexverbinden'

/** The page's client for the module's routes (`/api/connect`). */
export const connectRequest: VerbindenRequest = <T,>(path: string, init: Parameters<VerbindenRequest>[1] = {}) =>
  api<T>(path, { method: init.method, body: init.body })

/** Where the pages send the browser; an object, so that a test sees it without leaving the page. */
export const leave = { to: (address: string) => window.location.assign(address) }
