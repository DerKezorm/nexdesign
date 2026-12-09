/** Taking a stock photo, shared by the side part "Fotos" and dropping a hit on the page. */
import { stockApi, type ImageInfo, type StockHit } from '../api'

export const STOCK_DRAG = 'application/x-nexdesign-stock'

/** Hits on their way in: a second tap (or a drop while tapping) fetches nothing twice. */
const taking = new Map<string, Promise<ImageInfo>>()

/** One hit into "Meine Bilder"; the same promise while it is on its way, `first` only for the first
 * caller (it places the photo; a second tap places nothing). */
export function takeStock(hit: StockHit, design: string): { first: boolean; done: Promise<ImageInfo> } {
  const key = `${hit.source}:${hit.id}`
  const running = taking.get(key)
  if (running) return { first: false, done: running }
  const done = stockApi.take(hit, design).finally(() => taking.delete(key))
  taking.set(key, done)
  return { first: true, done }
}

