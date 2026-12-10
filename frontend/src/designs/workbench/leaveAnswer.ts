/**
 * The question before leaving the workbench gets one answer. The router tells its state a moment later than the saver
 * tells its own, so a save that lands right after "Bleiben" (or "Trotzdem gehen") still sees the question standing and
 * would answer it a second time, which the router refuses.
 */
import type { Blocker } from 'react-router-dom'

/** `go` true goes on, false stays; a question already answered, or none standing, is left alone. */
export function leaveAnswer(): (blocker: Blocker, go: boolean) => void {
  let answered: Blocker | null = null
  return (blocker, go) => {
    if (blocker.state !== 'blocked' || answered === blocker) return
    answered = blocker
    if (go) blocker.proceed()
    else blocker.reset()
  }
}
