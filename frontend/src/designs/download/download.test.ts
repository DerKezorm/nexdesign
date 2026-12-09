// "Herunterladen" without the screen.
import { describe, expect, it } from 'vitest'

import { pagePx, type DesignDocument, type Element } from '../model'
import { startChoice } from './choice'
import { canWriteWebp, fileName, forgetWebp, isPicture, lowPhotos, seeThrough } from './files'
import { pixelWidth, visible } from './render'

const a5: DesignDocument = { schema: 1, format: { key: 'flyer-a5', width: 148, height: 210, unit: 'mm' }, pages: [] }
const post: DesignDocument = { schema: 1, format: { key: 'instagram-post', width: 1080, height: 1080, unit: 'px' }, pages: [] }

const photo = (more: Partial<Element>): Element => ({ id: 'e1', type: 'image', name: 'Foto', x: 0, y: 0, width: 96, height: 96, rotation: 0, opacity: 1, image: 'img1', pixels: [140, 140], ...more })

describe('sizes of pictures', () => {
  it('a pixel format goes out in its own size and twice that', () => {
    expect(pixelWidth(post.format, pagePx(post.format), 1)).toBe(1080)
    expect(pixelWidth(post.format, pagePx(post.format), 2)).toBe(2160)
  })
  it('A5 goes out at 150 and 300 dpi: 874 and 1748 px', () => {
    expect(pixelWidth(a5.format, pagePx(a5.format), 1)).toBe(874)
    expect(pixelWidth(a5.format, pagePx(a5.format), 2)).toBe(1748)
  })
})

describe('the first choice and the last one', () => {
  it('print formats start with the PDF, screen formats with PNG; bleed on, marks off', () => {
    localStorage.clear()
    expect(startChoice('d1', 'mm')).toEqual({ kind: 'pdf', scale: 1, transparent: false, bleed: true, marks: false })
    expect(startChoice('d2', 'px').kind).toBe('png')
  })
  it('remembers the last choice per design', () => {
    localStorage.setItem('nexdesign.download.d3', JSON.stringify({ kind: 'jpg', scale: 2 }))
    expect(startChoice('d3', 'mm')).toMatchObject({ kind: 'jpg', scale: 2 })
    expect(startChoice('d4', 'mm').kind).toBe('pdf')
  })
})

describe('file names', () => {
  it('leaves out what file systems refuse, keeps umlauts and emoji', () => {
    expect(fileName('Sommerfest 2027: Flyer/Plakat? 🎉')).toBe('Sommerfest 2027 FlyerPlakat 🎉')
    expect(fileName('Grüße')).toBe('Grüße')
    expect(fileName('///')).toBe('Design')
  })
})

describe('photos with too few dots for print', () => {
  it('warns under 150 dpi, not at 150, and never for pixel formats', () => {
    const low = { ...a5, pages: [{ id: 'p1', name: '', background: '#fff', elements: [photo({})] }] }
    expect(lowPhotos(low, [0])).toEqual([{ page: 1, dpi: 140 }])
    const fine = { ...a5, pages: [{ id: 'p1', name: '', background: '#fff', elements: [photo({ pixels: [150, 150] })] }] }
    expect(lowPhotos(fine, [0])).toEqual([])
    expect(lowPhotos({ ...low, format: post.format }, [0])).toEqual([])
  })
  it('a cut photo counts with the part that is kept', () => {
    const cut = { ...a5, pages: [{ id: 'p1', name: '', background: '#fff', elements: [photo({ pixels: [600, 600], crop: { x: 0, y: 0, w: 0.2, h: 0.2 } })] }] }
    expect(lowPhotos(cut, [0])).toEqual([{ page: 1, dpi: 120 }])
  })
})

describe('what a download leaves out', () => {
  it('hidden elements and those wholly beside the page', () => {
    const page = { id: 'p1', name: '', background: '#fff', elements: [photo({ id: 'on' }), photo({ id: 'hidden', hidden: true }), photo({ id: 'beside', x: 2000 }), photo({ id: 'over', x: -50 })] }
    expect(visible(page, { width: 500, height: 500 }).map((element) => element.id)).toEqual(['on', 'over'])
  })
})

describe('WebP', () => {
  const canvas = (answer: string) => () => ({ width: 0, height: 0, toDataURL: () => answer }) as unknown as HTMLCanvasElement
  it('is a picture like PNG and JPG and keeps transparency like PNG', () => {
    expect(['png', 'jpg', 'webp', 'pdf', 'pptx'].filter((kind) => isPicture(kind as never))).toEqual(['png', 'jpg', 'webp'])
    expect(seeThrough({ kind: 'webp', transparent: true })).toBe(true)
    expect(seeThrough({ kind: 'jpg', transparent: true })).toBe(false)
    expect(seeThrough({ kind: 'webp', transparent: false })).toBe(false)
  })
  it('knows whether the browser writes WebP (Safari gives PNG) and asks once', () => {
    forgetWebp()
    expect(canWriteWebp(canvas('data:image/png;base64,xx'))).toBe(false)
    expect(canWriteWebp(canvas('data:image/webp;base64,xx'))).toBe(false)
    forgetWebp()
    expect(canWriteWebp(canvas('data:image/webp;base64,xx'))).toBe(true)
    forgetWebp()
    expect(canWriteWebp(() => { throw new Error('no canvas') })).toBe(false)
    forgetWebp()
  })
  it('a WebP remembered from another browser becomes PNG where WebP cannot be written', () => {
    localStorage.setItem('nexdesign.download.w1', JSON.stringify({ kind: 'webp', scale: 2, transparent: true }))
    expect(startChoice('w1', 'px', true)).toMatchObject({ kind: 'webp', scale: 2, transparent: true })
    expect(startChoice('w1', 'px', false)).toMatchObject({ kind: 'png', scale: 2, transparent: true })
  })
})
