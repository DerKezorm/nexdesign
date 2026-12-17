/**
 * What the picture of a format shows (`FormatPicture.tsx`): which small layout belongs to a format, the colours of its
 * group, and the sheet's size in its box.
 */
import type { Group } from './formats'

export type Kind =
  | 'photo'
  | 'story'
  | 'banner'
  | 'video'
  | 'poster'
  | 'doc'
  | 'card'
  | 'business'
  | 'voucher'
  | 'award'
  | 'slides'
  | 'wallpaper'
  | 'logo'
  | 'bookmark'
  | 'blank'

const KINDS: Record<string, Kind> = {
  'instagram-post': 'photo',
  'instagram-portrait': 'photo',
  'instagram-landscape': 'photo',
  'facebook-post': 'photo',
  'linkedin-post': 'photo',
  'x-post': 'photo',
  'pinterest-pin': 'photo',
  'instagram-story': 'story',
  'phone-wallpaper': 'story',
  'facebook-cover': 'banner',
  'facebook-event': 'banner',
  'linkedin-banner': 'banner',
  'x-header': 'banner',
  'youtube-banner': 'banner',
  'website-banner': 'banner',
  'email-header': 'banner',
  'youtube-thumbnail': 'video',
  'twitch-overlay': 'video',
  'twitch-panel': 'banner',
  'discord-banner': 'banner',
  'music-cover': 'photo',
  'book-cover': 'poster',
  a4: 'doc',
  'a4-landscape': 'doc',
  'us-letter': 'doc',
  'postcard-a6': 'card',
  'card-square': 'card',
  'folded-card-a5': 'card',
  'invitation-a6': 'card',
  'business-card': 'business',
  'place-card': 'business',
  label: 'business',
  'voucher-dl': 'voucher',
  'certificate-a4': 'award',
  'presentation-16-9': 'slides',
  'presentation-4-3': 'slides',
  'desktop-wallpaper': 'wallpaper',
  'video-background': 'wallpaper',
  logo: 'logo',
  bookmark: 'bookmark',
}

/** Two colours per group: the sheet's drawing and the tint of the ground. */
export const GROUP_COLORS: Record<Group | 'own', [string, string]> = {
  social: ['#f472b6', '#fb923c'],
  print: ['#84cc16', '#14b8a6'],
  cards: ['#f59e0b', '#ef4444'],
  screen: ['#38bdf8', '#818cf8'],
  own: ['#9a9aa8', '#66667a'],
}

export const GRAY = '#cbd0da'

export function kindOf(key: string | null): Kind {
  if (!key) return 'blank'
  return KINDS[key] ?? (key.startsWith('poster') || key.startsWith('flyer') || key === 'roll-up' ? 'poster' : 'doc')
}

/** The sheet's size in the box: the format's proportions, never thinner than a few pixels. */
export function sheetSize(width: number, height: number, box: { w: number; h: number }): { w: number; h: number } {
  const ratio = width / height
  const fits = ratio > box.w / box.h ? { w: box.w, h: box.w / ratio } : { w: box.h * ratio, h: box.h }
  return { w: Math.max(10, Math.round(fits.w)), h: Math.max(10, Math.round(fits.h)) }
}
