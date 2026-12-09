/**
 * The 44 predefined formats in four groups. `formats.json` is the same file as the server's
 * (`backend/app/services/formats.json`, a test holds them together); names, group names and search words are texts of
 * the page (`formats.*` in the language files).
 */
import i18n from '../i18n'
import type { Unit } from './api'
import data from './formats.json'
import { shown } from './model'

export type Group = 'social' | 'print' | 'cards' | 'screen'
export type Format = { key: string; group: Group; width: number; height: number; unit: Unit }

export const GROUPS = data.groups as Group[]
export const FORMATS = data.formats as Format[]

export function formatOf(key: string): Format | undefined {
  return FORMATS.find((format) => format.key === key)
}

export function formatName(key: string): string {
  return i18n.t(`formats.names.${key}`)
}

export function groupName(group: Group): string {
  return i18n.t(`formats.groups.${group}`)
}

/** "148 × 210 mm", "8,5 × 11 in" in the language of the page. */
export function sizeText(width: number, height: number, unit: Unit, lang = i18n.language): string {
  return `${shown(width, lang)} × ${shown(height, lang)} ${unit}`
}

/** What a design is called by its format: the format's name, or for an own size its measures. */
export function designFormatName(design: { format_key: string; width: number; height: number; unit: Unit }): string {
  return design.format_key && formatOf(design.format_key) ? formatName(design.format_key) : sizeText(design.width, design.height, design.unit)
}

/** "Flyer A5 · 148 × 210 mm" (the foot of the dialog, the field "Format"). */
export function formatLine(design: { format_key: string; width: number; height: number; unit: Unit }): string {
  const size = sizeText(design.width, design.height, design.unit)
  return design.format_key && formatOf(design.format_key) ? `${formatName(design.format_key)} · ${size}` : size
}

const fold = (text: string) => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** The formats that fit the words: by name, group, measures and search words, while typing. */
export function findFormats(query: string): Format[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return FORMATS
  return FORMATS.filter((format) => {
    const haystack = fold(
      [
        formatName(format.key),
        groupName(format.group),
        i18n.t(`formats.words.${format.key}`),
        `${format.width} × ${format.height} ${format.unit}`,
        `${format.width}x${format.height}`,
        sizeText(format.width, format.height, format.unit),
      ].join(' '),
    )
    return words.every((word) => haystack.includes(word))
  })
}
