/**
 * Basic outlines the shape library builds on (taken over from nexcanvas, `board/geometry.ts` and `board/types.ts`).
 */
export type ShapeKind = 'rect' | 'round' | 'ellipse' | 'triangle' | 'diamond' | 'hexagon' | 'star' | 'arrow' | 'speech'

export function shapePath(kind: ShapeKind, w: number, h: number): string {
  switch (kind) {
    case 'rect':
      return `M0 0H${w}V${h}H0Z`
    case 'round': {
      const r = Math.min(24, w / 4, h / 4)
      return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`
    }
    case 'ellipse':
      return `M${w / 2} 0A${w / 2} ${h / 2} 0 1 1 ${w / 2} ${h}A${w / 2} ${h / 2} 0 1 1 ${w / 2} 0Z`
    case 'triangle':
      return `M${w / 2} 0L${w} ${h}H0Z`
    case 'diamond':
      return `M${w / 2} 0L${w} ${h / 2}L${w / 2} ${h}L0 ${h / 2}Z`
    case 'hexagon':
      return `M${w * 0.25} 0H${w * 0.75}L${w} ${h / 2}L${w * 0.75} ${h}H${w * 0.25}L0 ${h / 2}Z`
    case 'star': {
      const pts: string[] = []
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5
        const r = i % 2 === 0 ? 0.5 : 0.21
        pts.push(`${w / 2 + Math.cos(angle) * w * r} ${h / 2 + Math.sin(angle) * h * r * 1.05 + h * 0.04}`)
      }
      return `M${pts.join('L')}Z`
    }
    case 'arrow':
      return `M0 ${h * 0.3}H${w * 0.62}V0L${w} ${h / 2}L${w * 0.62} ${h}V${h * 0.7}H0Z`
    case 'speech': {
      const r = Math.min(20, w / 5, h / 5)
      const bh = h * 0.78
      return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${bh - r}Q${w} ${bh} ${w - r} ${bh}H${w * 0.38}L${w * 0.18} ${h}L${w * 0.22} ${bh}H${r}Q0 ${bh} 0 ${bh - r}V${r}Q0 0 ${r} 0Z`
    }
  }
}
