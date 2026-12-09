/**
 * Moving stickers: the drawing (``engine.ts``) with every sticker of nexdesign registered (``catalogue.ts``).
 * Importing this file is enough to draw them anywhere, the server's renderer included.
 */
import { addStickers } from './engine'
import { STICKERS } from './catalogue'

addStickers(STICKERS)

export * from './engine'
export { STICKER_GROUPS } from './catalogue'
