// @vitest-environment jsdom
/**
 * The page's side of the service worker (`worker.ts`), against a stand-in of
 * `navigator.serviceWorker`: the worker is signed up never from the HTTP cache and only over a secure address; a new
 * build waiting shows the bar "Neu laden" (never for the very first worker), takes over on "Neu laden" and the page
 * reloads once; a waiting worker of the page's own build takes over silently; returning to the app asks for a new
 * version. `worker.ts` keeps its state per page, so every test loads it anew.
 */
type Worker = typeof import('./worker')
type Listener = (event?: unknown) => void

const ENTRY = '/assets/index-abc.js'

/** A worker as the browser hands it over: answers "nexdesign-shell" with the files of its build. */
function fakeWorker(shell: string[]) {
  const listeners: Record<string, Listener> = {}
  const worker = {
    state: 'installed',
    postMessage: vi.fn((message: { type: string }, ports?: MessagePort[]) => {
      if (message.type === 'nexdesign-shell' && ports?.[0]) ports[0].postMessage({ version: 'b2', shell })
    }),
    addEventListener: (type: string, listener: Listener) => void (listeners[type] = listener),
    listeners,
  }
  return worker
}

type FakeWorker = ReturnType<typeof fakeWorker>

function fakeContainer({ controller = {} as unknown, waiting = null as FakeWorker | null } = {}) {
  const containerListeners: Record<string, Listener> = {}
  const registrationListeners: Record<string, Listener> = {}
  const registration = {
    waiting,
    installing: null as FakeWorker | null,
    update: vi.fn(async () => undefined),
    addEventListener: (type: string, listener: Listener) => void (registrationListeners[type] = listener),
  }
  const container = {
    controller,
    register: vi.fn(async () => registration),
    addEventListener: (type: string, listener: Listener) => void (containerListeners[type] = listener),
  }
  Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true })
  return { container, registration, containerListeners, registrationListeners }
}

let reload: ReturnType<typeof vi.fn>

function secure(on: boolean) {
  Object.defineProperty(window, 'isSecureContext', { value: on, configurable: true })
}

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

async function start(): Promise<Worker> {
  vi.resetModules()
  const worker = await import('./worker')
  worker.startWorker()
  await settle()
  return worker
}

beforeEach(() => {
  secure(true)
  reload = vi.fn()
  vi.stubGlobal('location', { reload, origin: 'https://design.example.com', href: 'https://design.example.com/' })
  const script = document.createElement('script')
  script.type = 'module'
  script.src = ENTRY
  script.dataset.test = 'entry'
  document.head.append(script)
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.querySelectorAll('script[data-test="entry"]').forEach((script) => script.remove())
  delete (navigator as { serviceWorker?: unknown }).serviceWorker
})

describe('the page signs up the worker', () => {
  it('once, for the whole app, and never from the HTTP cache: a new build is a new worker', async () => {
    const { container } = fakeContainer()
    const worker = await start()
    worker.startWorker()
    expect(container.register).toHaveBeenCalledTimes(1)
    expect(container.register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' })
  })

  it('without a secure address the worker is not signed up at all', async () => {
    const { container } = fakeContainer()
    secure(false)
    await start()
    expect(container.register).not.toHaveBeenCalled()
  })

  it('back to the app, it asks the server for a new version', async () => {
    const { registration } = fakeContainer()
    await start()
    expect(registration.update).not.toHaveBeenCalled()
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(registration.update).toHaveBeenCalledTimes(1)
  })
})

describe('a new version', () => {
  it('the very first worker takes over by itself, without the bar', async () => {
    fakeContainer({ controller: null, waiting: fakeWorker(['/assets/index-new.js']) })
    const worker = await start()
    expect(stateOf(worker).update).toBe(false)
  })

  it('a new build waiting shows the bar; "Neu laden" lets it take over, and the page reloads once', async () => {
    const waiting = fakeWorker(['/assets/index-new.js'])
    const { containerListeners } = fakeContainer({ waiting })
    const worker = await start()
    expect(stateOf(worker).update).toBe(true)
    expect(reload).not.toHaveBeenCalled()
    worker.takeUpdate()
    expect(waiting.postMessage).toHaveBeenLastCalledWith({ type: 'nexdesign-update' })
    containerListeners.controllerchange()
    containerListeners.controllerchange()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('a build found later (installing, then installed) shows the bar too', async () => {
    const { registration, registrationListeners } = fakeContainer()
    const worker = await start()
    expect(stateOf(worker).update).toBe(false)
    const next = fakeWorker(['/assets/index-new.js'])
    registration.installing = next
    registrationListeners.updatefound()
    registration.waiting = next
    next.listeners.statechange()
    await settle()
    expect(stateOf(worker).update).toBe(true)
  })

  it('a waiting worker of the page\'s own build takes over silently: no bar, no reload', async () => {
    const waiting = fakeWorker([ENTRY, '/assets/index-abc.css'])
    const { containerListeners } = fakeContainer({ waiting })
    const worker = await start()
    expect(stateOf(worker).update).toBe(false)
    expect(waiting.postMessage).toHaveBeenLastCalledWith({ type: 'nexdesign-update' })
    containerListeners.controllerchange()
    expect(reload).not.toHaveBeenCalled()
  })
})

/** The state the card and the bar read (`usePwa`). */
function stateOf(worker: Worker): { update: boolean } {
  return worker.pwaState()
}
