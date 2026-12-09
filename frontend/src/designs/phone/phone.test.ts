/**
 * Where the phone begins (a phone across gets "Ansehen", an iPad the workbench), and where a
 * downloaded file goes on a phone: the system's share menu where the browser has one, else a download;
 * a share the person cancels downloads nothing.
 */
import { isPhoneSize } from '../../lib/phone'
import { deliver } from '../download/choice'

const blob = new Blob(['x'], { type: 'image/png' })

function stubLink() {
  const click = vi.fn()
  const real = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    const element = real(tag)
    if (tag === 'a') element.click = click
    return element
  })
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
  return click
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the phone', () => {
  it('under 768 wide or 600 high is a phone; an iPad upright or across is not', () => {
    expect(isPhoneSize(375, 812)).toBe(true)
    expect(isPhoneSize(812, 375)).toBe(true)
    expect(isPhoneSize(767, 1024)).toBe(true)
    expect(isPhoneSize(768, 1024)).toBe(false)
    expect(isPhoneSize(1024, 768)).toBe(false)
  })

  it('on a phone the file goes to the share menu of the system, not into a download', async () => {
    const click = stubLink()
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share, canShare: () => true })
    await deliver(blob, 'Einladung.png', true)
    expect(share).toHaveBeenCalledTimes(1)
    expect(share.mock.calls[0][0].files[0].name).toBe('Einladung.png')
    expect(click).not.toHaveBeenCalled()
  })

  it('a share the person cancels downloads nothing; a browser that refuses downloads instead', async () => {
    const click = stubLink()
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new DOMException('no', 'AbortError')), canShare: () => true })
    await deliver(blob, 'Einladung.png', true)
    expect(click).not.toHaveBeenCalled()
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new DOMException('late', 'NotAllowedError')), canShare: () => true })
    await deliver(blob, 'Einladung.png', true)
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('without a share menu for files (Firefox on a computer), or off a phone, the file is downloaded', async () => {
    const click = stubLink()
    vi.stubGlobal('navigator', {})
    await deliver(blob, 'Einladung.png', true)
    vi.stubGlobal('navigator', { share: vi.fn(), canShare: () => false })
    await deliver(blob, 'Einladung.png', true)
    const share = vi.fn()
    vi.stubGlobal('navigator', { share, canShare: () => true })
    await deliver(blob, 'Einladung.png', false)
    expect(share).not.toHaveBeenCalled()
    expect(click).toHaveBeenCalledTimes(3)
  })
})
