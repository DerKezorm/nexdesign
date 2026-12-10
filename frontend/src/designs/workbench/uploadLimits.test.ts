/**
 * A refused upload names the bound of the image route, not that of the guard in front of every route: the guard's
 * "too large" carries the body limit (a little above the image limit), and the row said "up to 51 MB".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'

const upload = vi.fn()
vi.mock('../api', () => ({ imagesApi: { upload: (...args: unknown[]) => upload(...args) } }))

const { uploadOne, uploadRows, dismiss } = await import('./uploads')

const photo = () => new File([new Uint8Array(8)], 'sky.jpg', { type: 'image/jpeg' })

beforeEach(() => {
  for (const row of uploadRows()) dismiss(row.key)
  upload.mockReset()
})

describe('a refused upload', () => {
  it('keeps the image limit when the guard in front refuses the body', async () => {
    upload.mockRejectedValue(new ApiError(413, 'too_large', { max_mb: 51 }))
    await uploadOne(photo(), 'sky.jpg')
    expect(uploadRows().at(-1)).toMatchObject({ problem: 'refused', limits: { max_mb: 50 } })
  })

  it('takes the bound the image route names', async () => {
    upload.mockRejectedValue(new ApiError(415, 'image_refused', { name: 'sky.jpg', max_mb: 30 }))
    await uploadOne(photo(), 'sky.jpg')
    expect(uploadRows().at(-1)).toMatchObject({ problem: 'refused', limits: { max_mb: 30 } })
    upload.mockRejectedValue(new ApiError(413, 'image_refused', { name: 'sky.jpg', max_megapixels: 120 }))
    await uploadOne(photo(), 'sky.jpg')
    expect(uploadRows().at(-1)).toMatchObject({ problem: 'pixels', limits: { max_megapixels: 120 } })
  })
})
