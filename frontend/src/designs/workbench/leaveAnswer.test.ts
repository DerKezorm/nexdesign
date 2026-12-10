/**
 * The question before leaving is answered once: the page still shows it for a moment after the answer, and a save
 * that lands in that moment must not answer it again.
 */
import type { Blocker } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { leaveAnswer } from './leaveAnswer'

const question = () => ({ state: 'blocked', proceed: vi.fn(), reset: vi.fn(), location: {} }) as unknown as Blocker & { proceed: ReturnType<typeof vi.fn>; reset: ReturnType<typeof vi.fn> }

describe('the answer to the question before leaving', () => {
  it('stays: a save landing right after does not go on', () => {
    const answer = leaveAnswer()
    const asked = question()
    answer(asked, false)
    answer(asked, true)
    expect(asked.reset).toHaveBeenCalledTimes(1)
    expect(asked.proceed).not.toHaveBeenCalled()
  })

  it('goes on once, also when the save lands with the click', () => {
    const answer = leaveAnswer()
    const asked = question()
    answer(asked, true)
    answer(asked, true)
    answer(asked, false)
    expect(asked.proceed).toHaveBeenCalledTimes(1)
    expect(asked.reset).not.toHaveBeenCalled()
  })

  it('answers the next question again', () => {
    const answer = leaveAnswer()
    answer(question(), false)
    const next = question()
    answer(next, true)
    expect(next.proceed).toHaveBeenCalledTimes(1)
  })

  it('leaves alone what is no question', () => {
    const answer = leaveAnswer()
    const idle = { state: 'unblocked', proceed: undefined, reset: undefined, location: undefined } as unknown as Blocker
    expect(() => answer(idle, true)).not.toThrow()
  })
})
