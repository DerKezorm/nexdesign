/** Swatches are named by their colour, the code behind: "Hellblau, #93C5FD". */
import { describe, expect, it } from 'vitest'

import { STANDARD } from './workbench/colors'
import { colorWord } from './colorWords'
import de from '../i18n/de.json'

describe('colour words', () => {
  it('names the plain colours as one would', () => {
    const cases: [string, string][] = [
      ['#ffffff', 'white'],
      ['#000000', 'black'],
      ['#14141a', 'black'],
      ['#9ca3af', 'gray'],
      ['#ef4444', 'red'],
      ['#f97316', 'orange'],
      ['#facc15', 'yellow'],
      ['#84cc16', 'lime'],
      ['#22c55e', 'green'],
      ['#14b8a6', 'teal'],
      ['#3b82f6', 'blue'],
      ['#93c5fd', 'lightBlue'],
      ['#1e3a8a', 'darkBlue'],
      ['#8b5cf6', 'violet'],
      ['#ec4899', 'pink'],
      ['#fbcfe8', 'lightPink'],
      ['#8b4513', 'brown'],
      ['#f5f5dc', 'beige'],
      ['#556b2f', 'olive'],
      ['#d6b98c', 'beige'],
      ['#0891b2', 'teal'],
    ]
    for (const [hex, word] of cases) expect([hex, colorWord(hex)]).toEqual([hex, word])
    expect(colorWord('not a colour')).toBeNull()
  })

  it('has a word in the texts for every standard colour', () => {
    const words = de.workbench.paint.words as Record<string, string>
    for (const hex of STANDARD) expect(words[colorWord(hex) ?? '']).toBeTruthy()
  })
})
