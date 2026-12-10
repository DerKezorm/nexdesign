/**
 * "Animationen anhalten": kept in this browser; until it was chosen here, the system's wish for less motion decides.
 * While ticked, no tile plays, and one that plays stops.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { motionStopped, stopMotion } from './stillMotion'
import { playingTile, playTile, stopAllTiles } from './tilePlay'

function systemWantsLessMotion(on: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: on && query.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
}

afterEach(() => {
  localStorage.clear()
  stopAllTiles()
  vi.unstubAllGlobals()
})

describe('pausing animations', () => {
  it('follows the system until chosen in this browser', () => {
    systemWantsLessMotion(true)
    expect(motionStopped()).toBe(true)
    stopMotion(false)
    expect(motionStopped()).toBe(false)
    systemWantsLessMotion(false)
    localStorage.clear()
    expect(motionStopped()).toBe(false)
    stopMotion(true)
    expect(motionStopped()).toBe(true)
    expect(localStorage.getItem('nexdesign.stillMotion')).toBe('1')
  })

  it('lets no tile play while ticked', () => {
    systemWantsLessMotion(false)
    playTile('a')
    expect(playingTile()).toBe('a')
    stopMotion(true)
    stopAllTiles()
    expect(playingTile()).toBeNull()
    playTile('b')
    expect(playingTile()).toBeNull()
  })
})
