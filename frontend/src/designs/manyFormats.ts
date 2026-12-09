/**
 * "Format ändern" with several formats at once: one adapted copy per chosen format (the server's `document.adapt`
 * through `POST /api/designs/{id}/reformat`), one after another, the original untouched. Each copy carries its own
 * request id (the dialog's id and its place), so a copy that arrives twice is made once. A copy the server refuses
 * does not stop the others; "Abbrechen" stops before the next one.
 */
import type { FormatChoice } from './api'

/** A format to copy into: its name for the copy and the summary, and what the server is asked for. */
export type Target = { id: string; title: string; choice: FormatChoice }

/** What came of one target: the copy's id, why the server refused, or left out after "Abbrechen". */
export type Made = { target: Target; id?: string; problem?: string; skipped?: boolean }

export async function makeCopies(
  targets: Target[],
  make: (target: Target, index: number) => Promise<{ id: string }>,
  {
    progress = () => undefined,
    stopped = () => false,
    describe = (error: unknown) => String(error),
  }: {
    /** Called before each copy with how many are done. */
    progress?: (done: number) => void
    stopped?: () => boolean
    describe?: (error: unknown) => string
  } = {},
): Promise<Made[]> {
  const made: Made[] = []
  for (const [index, target] of targets.entries()) {
    if (stopped()) {
      made.push({ target, skipped: true })
      continue
    }
    progress(index)
    try {
      const copy = await make(target, index)
      made.push({ target, id: copy.id })
    } catch (error) {
      made.push({ target, problem: describe(error) })
    }
  }
  progress(targets.length)
  return made
}

/** The request id of the copy at ``index``: the dialog's id and the place, so each copy is its own and comes once. */
export function copyRequest(request: string, index: number): string {
  return `${request}-${index + 1}`
}
