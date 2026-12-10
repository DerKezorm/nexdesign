/**
 * The section "Bewegt" of "Elemente": nexdesign's own moving stickers (``../../stickers``) in their groups. A tile shows
 * the sticker's still picture and plays while the pointer is on it or it has the focus (never where less motion is
 * wished); on a touch screen it plays while the finger is on it.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import i18n from '../../../i18n'
import { newId, type Element } from '../../model'
import { onAssets } from '../../render/assets'
import { drawSticker, STICKER_GROUPS, allStickers, stickerElement, type StickerDef } from '../../stickers'
import { registerSection, type GalleryItem } from '../gallery'
import { useMotionStopped } from '../../stillMotion'

export function StickerPicture({ def, size = 56 }: { def: StickerDef; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [playing, setPlaying] = useState(false)
  // "Animationen anhalten" (or the system's wish for less motion): the sticker stands still.
  const still = useMotionStopped()
  const [stamp, setStamp] = useState(0)
  useEffect(() => onAssets(() => setStamp((n) => n + 1)), [])
  const word = def.word ? (i18n.language?.startsWith('de') ? def.word.de : def.word.en) : undefined
  useLayoutEffect(() => {
    const out = ref.current
    if (!out) return
    const ratio = window.devicePixelRatio || 1
    out.width = Math.round(size * ratio)
    out.height = Math.round(size * ratio)
    const ctx = out.getContext('2d')
    if (!ctx) return
    const fit = Math.min(size / def.view[0], size / def.view[1])
    const width = def.view[0] * fit
    const height = def.view[1] * fit
    const element = { id: 'tile', type: 'sticker', name: '', sticker: def.id, x: 0, y: 0, width, height, rotation: 0, opacity: 1, ...(word ? { text: word } : {}) } as unknown as Element
    const draw = (time?: number) => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, size, size)
      ctx.translate((size - width) / 2, (size - height) / 2)
      drawSticker(ctx, element, time, false)
    }
    if (!playing || still) {
      draw()
      return
    }
    const began = performance.now()
    let frame = 0
    const tick = () => {
      draw(performance.now() - began)
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [def, size, playing, stamp, word, still])
  return (
    <canvas
      ref={ref}
      aria-hidden
      className="block"
      style={{ width: size, height: size }}
      onPointerEnter={() => setPlaying(true)}
      onPointerLeave={() => setPlaying(false)}
      data-testid="sticker-picture"
      data-playing={playing ? 'yes' : 'no'}
    />
  )
}

function item(def: StickerDef): GalleryItem {
  return {
    id: `moving/${def.id}`,
    name: def.name,
    words: ['bewegt', 'animiert', 'animated', 'moving', 'sticker', ...def.words, ...(def.word ? [def.word.de.toLowerCase(), def.word.en.toLowerCase()] : [])],
    picture: () => <StickerPicture def={def} />,
    make: (page) => stickerElement(def, page, i18n.language ?? 'de', newId('e')),
  }
}

const GROUPS = STICKER_GROUPS.map((group) => ({ id: `moving-${group.id}`, name: group.name, items: allStickers().filter((one) => one.group === group.id).map(item) }))

registerSection(
  {
    id: 'moving',
    name: { de: 'Bewegt', en: 'Animated' },
    groups: () => GROUPS,
    featured: ['moving/arrows/curve-drawn', 'moving/words/new', 'moving/shapes/sparkle', 'moving/faces/heart-eyes', 'moving/festive/confetti-burst', 'moving/social/like-pop', 'moving/words/sale', 'moving/social/follow'],
  },
  25,
)
