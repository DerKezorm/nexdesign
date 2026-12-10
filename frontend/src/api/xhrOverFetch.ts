/**
 * For tests: an XMLHttpRequest that goes through `fetch`, so a test that answers for `fetch` answers for requests
 * sent with progress (`send` in `client.ts`) too. The app never imports it.
 */
export class XhrOverFetch {
  upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null; onload: (() => void) | null } = { onprogress: null, onload: null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  onloadend: (() => void) | null = null
  status = 0
  responseText = ''
  private method = 'GET'
  private url = ''
  private readonly headers: Record<string, string> = {}
  private aborted = false

  open(method: string, url: string): void {
    this.method = method
    this.url = url
  }

  setRequestHeader(name: string, value: string): void {
    this.headers[name] = value
  }

  send(body?: Blob | string): void {
    const size = typeof body === 'string' ? body.length : (body?.size ?? 0)
    void Promise.resolve()
      .then(() => {
        this.upload.onprogress?.({ lengthComputable: true, loaded: size, total: size })
        this.upload.onload?.()
        return fetch(this.url, { method: this.method, headers: this.headers, body })
      })
      .then(async (response) => {
        if (this.aborted) return
        this.status = response.status
        this.responseText = await response.text()
        this.onload?.()
        this.onloadend?.()
      })
      .catch(() => {
        if (this.aborted) return
        this.onerror?.()
        this.onloadend?.()
      })
  }

  abort(): void {
    this.aborted = true
    this.onabort?.()
    this.onloadend?.()
  }
}
