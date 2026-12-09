/**
 * The section "Rahmen" of "Elemente": the frames of ``frameData.ts`` in their groups, each tile with a sample picture.
 */
import { registerSection, type GalleryItem } from '../gallery'
import { FRAME_GROUPS, GALLERY_FRAMES, type GalleryFrame } from './frameData'
import { galleryFrameElement } from './makeItems'
import { FramePicture, FrameSetPicture } from './pictures'

function item(frame: GalleryFrame): GalleryItem {
  const id = `frame/${frame.id}`
  const picture = frame.set ? () => <FrameSetPicture frameSet={frame.set!} /> : () => <FramePicture spec={frame.spec!} radius={frame.spec?.radius} />
  // Letters measure their font before they are placed: the workbench does that for its frame choice.
  if (frame.spec?.fields.shape === 'letters') return { id, name: frame.name, words: frame.words, picture, choice: { kind: 'frame', frame: frame.id } }
  return { id, name: frame.name, words: frame.words, picture, make: (page) => galleryFrameElement(frame, page)! }
}

const GROUPS = FRAME_GROUPS.map((group) => ({ id: `frames-${group.id}`, name: group.name, items: GALLERY_FRAMES.filter((one) => one.group === group.id).map(item) }))

registerSection(
  {
    id: 'frames',
    name: { de: 'Rahmen', en: 'Frames' },
    groups: () => GROUPS,
    featured: ['frame/circle', 'frame/instant-tape', 'frame/phone-modern', 'frame/film-3', 'frame/torn-top', 'frame/bloom-pink', 'frame/blob-splash-1', 'frame/letter-A'],
  },
  20,
)
