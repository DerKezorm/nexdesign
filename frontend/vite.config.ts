import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Where the proxy points: the backend of a development run on 8690 (the port of the container). NEXDESIGN_API changes it.
const apiTarget = process.env.NEXDESIGN_API || 'http://127.0.0.1:8690'

/** The tab's icon with its checksum in the address: a browser keeps a tab icon per address and does not ask again. */
function iconWithChecksum(): Plugin {
  return {
    name: 'icon-with-checksum',
    transformIndexHtml(html) {
      const sum = createHash('sha256').update(readFileSync(new URL('./public/logo.svg', import.meta.url))).digest('hex').slice(0, 12)
      return html.replace('href="/logo.svg"', `href="/logo.svg?v=${sum}"`)
    },
  }
}

/** The files of the shell the start page names itself and the service worker keeps (`public/sw.js`), as nexcanvas's and
 * nextime's: the built files (its script, its styles, the chunks it preloads) and `theme.js`, which
 * draws the account's light or dark before the app starts, also in the installed app opened without a network. Nothing
 * else: no icons, no manifest. */
export const SHELL_SCRIPTS = ['/theme.js']

export function namedAssets(html: string): string[] {
  const found = new Set<string>()
  for (const match of html.matchAll(/(?:src|href)="(\/[^"?#]+)"/g)) {
    if (match[1].startsWith('/assets/') || SHELL_SCRIPTS.includes(match[1])) found.add(match[1])
  }
  return [...found].sort()
}

/** The service worker learns its build: a stamp from the start page and the worker itself, and the files of the shell
 * (`public/sw.js`). A new build is a new worker, and its cache has a name of its own. */
function serviceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    writeBundle() {
      const root = new URL('./', import.meta.url)
      const dist = new URL(outDir.replace(/\\/g, '/') + '/', root)
      const html = readFileSync(new URL('index.html', dist), 'utf8')
      const worker = readFileSync(new URL('sw.js', dist), 'utf8')
      const shell = namedAssets(html)
      // `theme.js` keeps its name from build to build: its content goes into the stamp, so a change makes a new worker.
      const scripts = shell.filter((path) => !path.startsWith('/assets/')).map((path) => readFileSync(new URL('.' + path, dist), 'utf8'))
      const stamp = createHash('sha256').update(html).update(worker).update(shell.join('\n')).update(scripts.join('\n')).digest('hex').slice(0, 16)
      const written = worker.replace("'__NEXDESIGN_BUILD__'", JSON.stringify(stamp)).replace('/* __NEXDESIGN_SHELL__ */ []', JSON.stringify(shell))
      if (written === worker) throw new Error('sw.js: the marks for the build are missing')
      writeFileSync(new URL('sw.js', dist), written)
    },
  }
}

export default defineConfig({
  // The worker that removes backgrounds loads onnxruntime in parts: an ES module.
  worker: { format: 'es' },
  resolve: {
    // It runs on the CPU only, with the plain WebAssembly files `scripts/fetch-bgtool.mjs` fetches. The default and the
    // WebGPU builds of onnxruntime would bring a 24 MB file of their own that is never used.
    alias: [{ find: /^onnxruntime-web(\/webgpu)?$/, replacement: 'onnxruntime-web/wasm' }],
  },
  plugins: [react(), tailwindcss(), iconWithChecksum(), serviceWorker()],
  build: {
    rollupOptions: {
      // The app, and the page the server's own browser draws designs on (``render.html``).
      input: { main: 'index.html', render: 'render.html' },
      output: {
        // Libraries change rarely. In their own file, they stay cached in the browser after an update.
        manualChunks(id) {
          // The icons of "Elemente" (some 870 kB) load when the side part opens, as chunks of their own.
          if (id.includes('node_modules/lucide-static/')) return undefined
          if (id.includes('node_modules')) return 'vendor'
          return undefined
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    css: false,
    exclude: ['node_modules/**', 'dist/**'],
    maxWorkers: 2,
  },
  server: {
    // Fixed port: if it is taken, Vite aborts instead of silently falling back to another one.
    port: 5690,
    strictPort: true,
    proxy: { '/api': { target: apiTarget, changeOrigin: false } },
  },
  preview: { port: 5690, strictPort: true },
})
