/** The server's side of "Texte mit KI": whether the AI works for this person, and the two requests. */
import { api, ApiError } from '../../api/client'
import { KI_ME_BASE, type AiState } from '../../vendor/nexki'
import type { FillField, Language } from './text'

export type WriteTask = 'rephrase' | 'shorten' | 'lengthen' | 'translate'

export const aiApi = {
  state: () => api<AiState>(KI_ME_BASE),
  write: (design: string, task: WriteTask, text: string, language?: Language) =>
    api<{ text: string }>(`/api/designs/${design}/ai/write`, { method: 'POST', body: { task, text, language: language ?? '' } }),
  fill: (design: string, description: string, fields: FillField[]) =>
    api<{ fields: { id: string; text: string }[] }>(`/api/designs/${design}/ai/fill`, { method: 'POST', body: { description, fields } }),
}

/** How the side part treats the state: the button with the panel, the button with the module's sentence and the
 * way to Mein Konto › KI (the person can change it), or no button (the operator or the account says no). */
export type AiAccess = 'ready' | 'self' | 'none'

export function accessOf(state: AiState | null): AiAccess {
  if (!state) return 'none'
  if (state.available) return 'ready'
  if (state.reason === 'ai_switched_off') return 'self'
  if (state.reason === 'ai_incomplete' && state.mode === 'own') return 'self'
  return 'none'
}

/** A refusal as the module reads it: the code and its values next to each other. */
export function refusalBody(error: unknown): unknown {
  return error instanceof ApiError ? { code: error.code, ...error.values } : error
}
