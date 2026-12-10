/**
 * A refused .nexdesign file or image says why, with the bound the server sends: one code (`file_too_large`,
 * `image_refused`) stands for several causes, and the sentence of the plain size did not fit any of the others.
 */
import { beforeAll, describe, expect, it } from 'vitest'

import { ApiError } from '../../api/client'
import i18n from '../../i18n'
import { errorText } from '../../lib/errors'
import { fileRefusal } from './fileRefusals'

const limits = { limit_mb: 500, max_unpacked_mb: 600, max_images: 300, max_font_files: 200 }

beforeAll(async () => {
  await i18n.changeLanguage('en')
})

describe('fileRefusal', () => {
  it('names the cause and its bound when a file does not open', () => {
    const images = new ApiError(413, 'file_too_large', { ...limits, reason: 'images' })
    expect(fileRefusal(images, 'open', 'party.nexdesign')).toBe(
      '“party.nexdesign” contains more than 300 images; nexdesign opens at most 300. Nothing was created.',
    )
    const unpacked = new ApiError(413, 'file_too_large', { ...limits, reason: 'unpacked' })
    expect(fileRefusal(unpacked, 'open', 'party.nexdesign')).toContain('more than 600 MB')
    expect(fileRefusal(new ApiError(413, 'file_too_large', { limit_mb: 500 }), 'open', 'big.nexdesign')).toBe(
      '“big.nexdesign” is larger than 500 MB and cannot be opened here.',
    )
  })

  it('says what to take out when a design is too much for one file', () => {
    const fonts = new ApiError(413, 'file_too_large', { ...limits, reason: 'fonts' })
    expect(fileRefusal(fonts, 'save')).toBe(
      'The design uses more than 200 font files and cannot be saved as a file like this. Remove uploaded fonts and try again.',
    )
  })

  it('names a template too large for one file without asking to take anything out', () => {
    const images = new ApiError(413, 'file_too_large', { ...limits, reason: 'images' })
    expect(fileRefusal(images, 'saveTemplate')).toBe('The template has more than 300 images, too many for one file.')
  })

  it('leaves every other problem to the general sentence', () => {
    expect(fileRefusal(new ApiError(422, 'file_broken'), 'open', 'x.nexdesign')).toBeNull()
    expect(fileRefusal(new ApiError(413, 'file_too_large', { reason: 'something new' }), 'save')).toBeNull()
    expect(fileRefusal(new Error('offline'), 'save')).toBeNull()
  })
})

describe('an image refused by the server', () => {
  it('tells too many megapixels from too many megabytes', () => {
    expect(errorText('image_refused', { name: 'sky.jpg', max_megapixels: 120 })).toBe(
      '“sky.jpg” has more than 120 megapixels. Make the image smaller and upload it again.',
    )
    expect(errorText('image_refused', { name: 'sky.tiff', max_mb: 50 })).toBe(
      '“sky.tiff” cannot be uploaded: nexdesign takes JPG, PNG, WebP, HEIC and SVG up to 50 MB.',
    )
  })

  it('tells a busy server from a broken drawing', () => {
    expect(errorText('render_busy')).toBe('The server is drawing too many designs at once. Try again in a moment.')
    expect(errorText('render_failed')).not.toBe(errorText('render_busy'))
  })
})
