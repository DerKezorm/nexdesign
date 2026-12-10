/**
 * A focus must be seen: its ring or edge reads at 3:1 at least on the ground it lies on, in light and in dark.
 * Lime (`#84cc16`) is 2:1 on white, so the focus has a colour of its own; fields and rings use it, not the accent.
 */
import { describe, expect, it } from 'vitest'

type Fs = { readFileSync: (file: string, encoding: string) => string; readdirSync: (folder: string) => string[]; statSync: (path: string) => { isDirectory: () => boolean } }
const fsName = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsName)) as Fs

const css = fs.readFileSync('src/styles/index.css', 'utf-8')

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** The value of a colour token in the dark theme (`@theme`) or the light one. */
function token(name: string, theme: 'dark' | 'light'): string {
  const block = theme === 'dark' ? css.slice(css.indexOf('@theme'), css.indexOf("[data-theme='light']")) : css.slice(css.indexOf("[data-theme='light']"))
  const found = block.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, 'i'))
  if (!found) throw new Error(`no --color-${name} in ${theme}`)
  return found[1]
}

function sources(folder: string): string[] {
  return fs.readdirSync(folder).flatMap((name) => {
    const path = `${folder}/${name}`
    if (fs.statSync(path).isDirectory()) return name === 'vendor' ? [] : sources(path)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

describe('the focus colour', () => {
  it('reads at 3:1 on the grounds of both themes', () => {
    for (const ground of ['#ffffff', token('ink-950', 'light'), token('ink-800', 'light')]) expect(contrast(token('focus', 'light'), ground)).toBeGreaterThanOrEqual(3)
    for (const ground of [token('ink-950', 'dark'), token('ink-900', 'dark'), token('ink-800', 'dark')]) expect(contrast(token('focus', 'dark'), ground)).toBeGreaterThanOrEqual(3)
  })

  it('is what rings and fields show in focus, the kit included', () => {
    expect(css).toMatch(/:focus-visible\s*\{\s*@apply outline-focus/)
    expect(css).toMatch(/\n:focus-visible\s*\{\s*outline-color: var\(--color-focus\)/)
    expect(css).toMatch(/\.nn-field:focus\s*\{\s*box-shadow: 0 0 0 3px var\(--color-focus-halo\)/)
    const lime = sources('src').filter((path) => /focus(-within|-visible)?:(border|ring|outline)-accent/.test(fs.readFileSync(path, 'utf-8')))
    expect(lime).toEqual([])
  })
})
