/**
 * The section "Formen" of "Elemente": the shapes of ``formData.ts`` in their groups.
 */
import { LinePicture } from '../ShapePanels'
import { registerSection, type GalleryItem } from '../gallery'
import { FORM_GROUPS, FORMS, type FormSpec } from './formData'
import { formElement } from './makeItems'
import { BasicPicture, OutlinePicture } from './pictures'

function item(spec: FormSpec): GalleryItem {
  const id = `form/${spec.id}`
  if (spec.line) {
    const line = spec.line
    return {
      id,
      name: spec.name,
      words: spec.words,
      choice: { kind: 'line', arrow: line.end === 'arrow', preset: line.id },
      picture: () => <LinePicture start={line.start} end={line.end} style={line.style} round={line.round} bend={line.bend} elbow={line.elbow} />,
    }
  }
  if (spec.basic) {
    const kind = spec.basic
    return { id, name: spec.name, words: spec.words, choice: { kind: 'basic', shape: kind }, picture: () => <BasicPicture kind={kind} />, swap: true }
  }
  const outline = spec.outline!
  return { id, name: spec.name, words: spec.words, picture: () => <OutlinePicture outline={outline} radius={spec.radius} />, make: (page) => formElement(spec, page), swap: !spec.ink }
}

const GROUPS = FORM_GROUPS.map((group) => ({ id: `forms-${group.id}`, name: group.name, items: FORMS.filter((one) => one.group === group.id).map(item) }))

registerSection(
  {
    id: 'forms',
    name: { de: 'Formen', en: 'Shapes' },
    groups: () => GROUPS,
    featured: ['form/basic-rect', 'form/basic-ellipse', 'form/star-5', 'form/heart', 'form/line-arrow', 'form/bubble-left', 'form/cloud-1', 'form/flower-6'],
  },
  10,
)
