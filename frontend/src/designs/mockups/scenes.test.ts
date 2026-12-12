import { describe, expect, it } from 'vitest'

import { mockupOf } from '../render/mockup'
import { filled, mockupElement, named, photoPixels, sceneFits, type Scene } from './scenes'

const PHOTO = 'a'.repeat(32)
const IMAGE = 'b'.repeat(32)
const OTHER = 'c'.repeat(32)
const surface = { quad: [[0.1, 0.1], [0.4, 0.1], [0.4, 0.4], [0.1, 0.4]], aspect: 1, warp: null, shade: null, light: null, content: null }
const fields = { type: 'mockup', photo: PHOTO, pixels: [2400, 1792], front: null, lighting: true, surfaces: [surface, { ...surface }] }
const scene: Scene = { key: 'cards-slate-1', name: { de: 'Visitenkarten auf Schiefer', en: 'Business cards on slate' }, group: 'print', words: ['visitenkarte', 'business card'], element: fields }

describe('mockup scenes', () => {
  it('fits a scene into a share of the page, keeping the photo proportions', () => {
    const element = mockupElement(fields, { width: 1000, height: 1000 })
    expect(element.width).toBeCloseTo(900)
    expect(element.height).toBeCloseTo(900 * (1792 / 2400))
    const whole = mockupElement(fields, { width: 2400, height: 1792 }, 1)
    expect([whole.width, whole.height]).toEqual([2400, 1792])
    // The fields are copied, not shared with the list.
    expect(whole.surfaces).not.toBe(fields.surfaces)
  })

  it('reads broken pixel sizes as one', () => {
    expect(photoPixels({ pixels: [0, 'x'] })).toEqual([1, 1])
    expect(photoPixels({})).toEqual([1, 1])
  })

  it('finds a scene by every word typed, in either language and by its group', () => {
    expect(sceneFits(scene, '')).toBe(true)
    expect(sceneFits(scene, 'Schiefer')).toBe(true)
    expect(sceneFits(scene, 'business slate')).toBe(true)
    expect(sceneFits(scene, 'druck karte')).toBe(true)
    expect(sceneFits(scene, 'tasse')).toBe(false)
    expect(named(scene.name, 'de-DE')).toBe('Visitenkarten auf Schiefer')
    expect(named({ de: '', en: 'Only English' }, 'de')).toBe('Only English')
  })

  it('fills every empty surface the first time and only the one aimed at later', () => {
    const element = mockupElement(fields, { width: 2400, height: 1792 }, 1)
    const first = filled(element, 1, { kind: 'image', image: IMAGE })
    expect(mockupOf(first)?.surfaces.map((one) => one.content)).toEqual([{ kind: 'image', image: IMAGE }, { kind: 'image', image: IMAGE }])
    const second = filled(first, 0, { kind: 'image', image: OTHER })
    expect(mockupOf(second)?.surfaces.map((one) => (one.content?.kind === 'image' ? one.content.image : null))).toEqual([OTHER, IMAGE])
  })
})
