// @vitest-environment node
/**
 * Which files the build hands the service worker as its shell (`namedAssets` in `vite.config.ts`,
 * read in Node as the build runs it): what the built start page names under `/assets/` (its script, its styles, the
 * chunks it preloads) and `theme.js`; never the symbols or the manifest.
 */
type Files = { readFileSync: (file: string, encoding: string) => string }
const fsName = 'node:fs'
const files = (await import(/* @vite-ignore */ fsName)) as Files

describe('the shell of the service worker', () => {
  it('the shell is what the built start page names: script, styles, preloaded chunks and theme.js; no symbols, no manifest', async () => {
    const configPath = '../../vite.config.ts'
    const { namedAssets } = (await import(/* @vite-ignore */ configPath)) as { namedAssets: (html: string) => string[] }
    const built = [
      '<link rel="icon" type="image/svg+xml" href="/logo.svg?v=1" />',
      '<link rel="manifest" href="/manifest.webmanifest" />',
      '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=1" />',
      '<script src="/theme.js"></script>',
      '<script type="module" crossorigin src="/assets/index-AbC1.js"></script>',
      '<link rel="modulepreload" crossorigin href="/assets/vendor-XyZ2.js">',
      '<link rel="stylesheet" crossorigin href="/assets/vendor-XyZ2.css">',
      '<link rel="stylesheet" crossorigin href="/assets/index-AbC1.css">',
    ].join('\n')
    expect(namedAssets(built)).toEqual(['/assets/index-AbC1.css', '/assets/index-AbC1.js', '/assets/vendor-XyZ2.css', '/assets/vendor-XyZ2.js', '/theme.js'])
    // The start page as it ships names theme.js; its content is part of the stamp, so a change makes a new worker.
    expect(files.readFileSync('index.html', 'utf-8')).toContain('<script src="/theme.js"></script>')
    expect(files.readFileSync('vite.config.ts', 'utf-8')).toMatch(/\.update\(scripts\.join/)
  })

})
