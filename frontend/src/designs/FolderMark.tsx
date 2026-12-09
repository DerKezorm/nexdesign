import { SymbolMark } from '../vendor/nexui'
import type { FolderLook } from './api'
import { colorOf } from './palette'

/** What a folder without a symbol of its own shows. */
export const DEFAULT_SYMBOL = 'folder'

/** A folder's look, as in nexnotes: its symbol in its color; without a symbol of its own the folder symbol, without a
 *  color `fallback` (the dimmed text by default, the accent where a page showed its folders in it before). */
export function FolderMark({ folder, size = 14, fallback }: { folder: FolderLook; size?: number; fallback?: string }) {
  return <SymbolMark name={folder.icon || DEFAULT_SYMBOL} color={colorOf(folder.color, fallback)} size={size} fallback={DEFAULT_SYMBOL} />
}
