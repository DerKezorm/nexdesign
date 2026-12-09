/** The accent frames around the fields that show a proposal of "Texte füllen" on the surface. A field
 * inside a group is framed with its group. */
import type { Element } from '../model'
import { ACCENT, type View } from '../workbench/view'

function holds(element: Element, ids: Set<string>): boolean {
  if (ids.has(element.id)) return true
  return element.type === 'group' && !!element.children && element.children.some((child) => holds(child, ids))
}

export function AiMarks({ elements, ids, view }: { elements: Element[]; ids: string[]; view: View }) {
  const chosen = new Set(ids)
  const s = view.scale
  return (
    <div className="pointer-events-none absolute inset-0" data-testid="ai-marks">
      {elements
        .filter((element) => !element.hidden && holds(element, chosen))
        .map((element) => (
          <span
            key={element.id}
            className="absolute box-border"
            style={{
              left: view.x + element.x * s - 3,
              top: view.y + element.y * s - 3,
              width: element.width * s + 6,
              height: element.height * s + 6,
              border: `1.5px solid ${ACCENT}`,
              transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
            }}
            data-testid="ai-mark"
          />
        ))}
    </div>
  )
}
