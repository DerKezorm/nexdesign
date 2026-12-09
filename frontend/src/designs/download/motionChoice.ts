/** What the moving downloads of "Herunterladen" choose and check: the kinds, the remembered quality and size, the
 * length of the chosen pages and whether this browser can make the video. */
import { useEffect, useMemo, useState } from 'react'

import type { DesignDocument } from '../model'
import { clockText } from '../present/animation'
import type { Choice, Kind } from './files'
import { MAX_GIF_MS, MAX_VIDEO_MS, showFor, videoPlan, videoSize, type GifScale, type VideoQuality } from './motion'

export const MOTION_KINDS: Kind[] = ['mp4', 'gif']
export const isMotion = (kind: Kind) => kind === 'mp4' || kind === 'gif'


export const qualityOf = (choice: Choice): VideoQuality => choice.quality ?? 1080
export const gifScaleOf = (choice: Choice): GifScale => choice.gifScale ?? 100

export type MotionCheck = { total: number; tooLong: boolean; container: 'mp4' | 'webm' | null | 'unknown' }

/** What the chosen pages last and whether this browser can make the file. */
export function useMotionCheck(doc: DesignDocument | null, indices: number[], choice: Choice): MotionCheck {
  const total = useMemo(() => (doc && indices.length ? showFor(doc, indices).show.total : 0), [doc, indices])
  const size = useMemo(() => (doc && choice.kind === 'mp4' && indices.length ? videoSize(showFor(doc, indices).from.size, qualityOf(choice)) : null), [doc, indices, choice])
  const [container, setContainer] = useState<MotionCheck['container']>('unknown')
  useEffect(() => {
    if (!size) return
    let alive = true
    videoPlan(size.width, size.height).then(
      (plan) => alive && setContainer(plan ? plan.container : null),
      () => alive && setContainer(null),
    )
    return () => {
      alive = false
    }
  }, [size])
  const most = choice.kind === 'gif' ? MAX_GIF_MS : MAX_VIDEO_MS
  return { total, tooLong: total > most, container: choice.kind === 'mp4' ? container : 'mp4' }
}

export const motionLength = (total: number) => clockText(total)
