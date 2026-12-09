/**
 * The shape library of nexcanvas: the packages that come with the code at once, the larger
 * packages of nexcanvas 0.13 in a part of their own loaded with the first use. A design names a shape by
 * ``package/shape``; its drawing always comes from here, the same for everybody.
 */
import { BUILTIN } from './library/builtin'
import { EXTRA_PACKAGES } from './library/extraIds'
import type { ShapeDef, ShapePackage } from './library/types'

const SHAPES = new Map<string, ShapeDef>()
for (const pkg of BUILTIN) for (const shape of pkg.shapes) SHAPES.set(`${pkg.id}/${shape.id}`, shape)

let extra: ShapePackage[] = []
let loading: Promise<ShapePackage[]> | null = null
const listeners = new Set<() => void>()

export function onLibrary(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function loadExtra(): Promise<ShapePackage[]> {
  loading ??= import('./library/extra').then(
    (module) => {
      extra = module.EXTRA
      for (const pkg of extra) for (const shape of pkg.shapes) SHAPES.set(`${pkg.id}/${shape.id}`, shape)
      for (const listener of listeners) listener()
      return extra
    },
    (error: unknown) => {
      loading = null
      throw error
    },
  )
  return loading
}

const EXTRA_IDS = new Set(EXTRA_PACKAGES.map((pkg) => pkg.id))

/** The drawing of a shape, or ``undefined`` while its package still loads (it loads now) or when nothing has it. */
export function shapeDef(key: string): ShapeDef | undefined {
  const found = SHAPES.get(key)
  if (!found && EXTRA_IDS.has(key.split('/')[0])) void loadExtra().catch(() => undefined)
  return found
}

/** Every package in the order of the library: the built-in ones, then those of 0.13 (empty until loaded). */
export function packages(): { id: string; name: Record<string, string>; shapes: ShapeDef[] | null }[] {
  return [
    ...BUILTIN.map((pkg) => ({ id: pkg.id, name: pkg.name, shapes: pkg.shapes })),
    ...EXTRA_PACKAGES.map((info) => ({ id: info.id, name: info.name, shapes: extra.find((pkg) => pkg.id === info.id)?.shapes ?? null })),
  ]
}

/** How many shapes the packages of 0.13 hold before they are loaded (a test keeps it true). */
export const EXTRA_SIZE = 710

/** How many shapes the library holds (the number in the search field). */
export const LIBRARY_COUNT = BUILTIN.reduce((sum, pkg) => sum + pkg.shapes.length, 0) + EXTRA_SIZE
