/**
 * Where the phone begins (a phone across gets "Ansehen", an iPad and a small window on a computer the workbench), and where a
 * downloaded file goes on a phone: the system's share menu where the browser has one, else a download;
 * a share the person cancels downloads nothing.
 */
import { isPhoneDevice, isPhoneSize, phoneDevice } from '../../lib/phone'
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

  it('a phone is the device, not the window: a finger only and a short side under 600, upright and across', () => {
    // iPhone and a small Android phone, upright and across: the screen keeps its short side.
    expect(isPhoneDevice({ coarse: true, fine: false, shortSide: 390 })).toBe(true)
    expect(isPhoneDevice({ coarse: true, fine: false, shortSide: 360 })).toBe(true)
    // iPad mini and iPad: the workbench.
    expect(isPhoneDevice({ coarse: true, fine: false, shortSide: 744 })).toBe(false)
    expect(isPhoneDevice({ coarse: true, fine: false, shortSide: 820 })).toBe(false)
    // A computer with a mouse, in a low window or at 200 % zoom (the screen seems half as big): the workbench.
    expect(isPhoneDevice({ coarse: false, fine: true, shortSide: 540 })).toBe(false)
    // A laptop with a touch screen has its trackpad too.
    expect(isPhoneDevice({ coarse: true, fine: true, shortSide: 500 })).toBe(false)
  })

  it('a computer stays a computer however small its window is', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(any-pointer: fine)', media: query }))
    vi.stubGlobal('screen', { width: 1920, height: 1080 })
    vi.stubGlobal('innerWidth', 500)
    vi.stubGlobal('innerHeight', 400)
    expect(phoneDevice()).toBe(false)
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', media: query }))
    vi.stubGlobal('screen', { width: 844, height: 390 })
    expect(phoneDevice()).toBe(true)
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
