/**
 * Every moving sticker of nexdesign, in six groups: arrows, words, shapes and lines, faces, festive and confetti,
 * social media. All drawn here as paths with motion of their own (``engine.ts``), so they belong to nexdesign: no
 * file from outside, nothing to credit. Colour 0 is the main colour, the others follow; words come in German and
 * English and keep the language they were placed in.
 */
import type { Channel, Named, Part, StickerDef } from './engine'
import { blink, drawn, fadeAtEnd, fadeOut, heart, hop, outward, polygon, popInOut, rounded, shake, sparkle, squash, star, swing, turning, wave, window_, withLengths, zigzag } from './shapes'

export const STICKER_GROUPS: { id: string; name: Named }[] = [
  { id: 'arrows', name: { de: 'Pfeile', en: 'Arrows' } },
  { id: 'words', name: { de: 'Wörter', en: 'Words' } },
  { id: 'shapes', name: { de: 'Formen und Linien', en: 'Shapes and lines' } },
  { id: 'faces', name: { de: 'Gesichter', en: 'Faces' } },
  { id: 'festive', name: { de: 'Festliches und Konfetti', en: 'Festive and confetti' } },
  { id: 'social', name: { de: 'Social Media', en: 'Social media' } },
]

type Options = Partial<Pick<StickerDef, 'view' | 'colors' | 'period' | 'still' | 'word' | 'font'>>

const list: StickerDef[] = []

function add(group: string, id: string, name: Named, words: string[], parts: Part[], options: Options = {}): void {
  list.push(
    withLengths({
      id: `${group}/${id}`,
      group,
      name,
      words,
      view: options.view ?? [100, 100],
      colors: options.colors ?? ['#ff5a36'],
      period: options.period ?? 1600,
      still: options.still ?? 0,
      parts,
      ...(options.word ? { word: options.word } : {}),
      ...(options.font ? { font: options.font } : {}),
    }),
  )
}

const CORAL = '#ff5a36'
const INK = '#1d1d2b'
const WHITE = '#ffffff'
const YELLOW = '#ffc83d'
const PINK = '#ff3d7f'
const BLUE = '#2f7cf6'
const GREEN = '#22c55e'
const VIOLET = '#8b5cf6'
const TEAL = '#14b8a6'

// ---- Arrows -------------------------------------------------------------------------------------------------------------

const ARROW_RIGHT = 'M8 40 H60 V24 L92 50 L60 76 V60 H8 Z'
const ARROW_DOWN = 'M40 8 V60 H24 L50 92 L76 60 H60 V8 Z'
const ARROW_UP = 'M40 92 V40 H24 L50 8 L76 40 H60 V92 Z'
const ARROW_LEFT = 'M92 40 H40 V24 L8 50 L40 76 V60 H92 Z'

add('arrows', 'nudge-right', { de: 'Pfeil nach rechts', en: 'Arrow right' }, ['pfeil', 'arrow', 'rechts', 'right'], [{ d: ARROW_RIGHT, fill: 0, k: { x: swing(-6, 8) } }], { period: 1100 })
add('arrows', 'nudge-left', { de: 'Pfeil nach links', en: 'Arrow left' }, ['pfeil', 'arrow', 'links', 'left'], [{ d: ARROW_LEFT, fill: 0, k: { x: swing(6, -8) } }], { period: 1100 })
add('arrows', 'bounce-down', { de: 'Pfeil nach unten', en: 'Arrow down' }, ['pfeil', 'arrow', 'unten', 'down'], [{ d: ARROW_DOWN, fill: 0, o: [50, 92], k: { y: swing(-7, 6), sy: squash } }], { period: 1000 })
add('arrows', 'bounce-up', { de: 'Pfeil nach oben', en: 'Arrow up' }, ['pfeil', 'arrow', 'oben', 'up', 'swipe'], [{ d: ARROW_UP, fill: 0, k: { y: swing(7, -6) } }], { period: 1000 })
add(
  'arrows',
  'curve-drawn',
  { de: 'Geschwungener Pfeil', en: 'Curved arrow' },
  ['pfeil', 'arrow', 'bogen', 'curve', 'hand'],
  [
    { d: 'M12 78 C 22 30, 58 18, 84 40', stroke: [0, 7], k: { draw: drawn, a: fadeAtEnd } },
    { d: 'M70 28 L86 42 L66 50', stroke: [0, 7], k: { a: [[0, 0], [0.42, 0, 'out'], [0.5, 1], [0.82, 1, 'io'], [0.98, 0], [1, 0]] } },
  ],
  { period: 2200, still: 0.6, colors: [INK] },
)
add(
  'arrows',
  'loop-drawn',
  { de: 'Pfeil mit Schlaufe', en: 'Loop arrow' },
  ['pfeil', 'arrow', 'schlaufe', 'loop', 'hand'],
  [
    { d: 'M8 64 C 24 30, 52 22, 54 46 C 56 66, 34 66, 38 48 C 42 30, 70 28, 88 44', stroke: [0, 6], k: { draw: drawn, a: fadeAtEnd } },
    { d: 'M76 32 L90 45 L72 52', stroke: [0, 6], k: { a: [[0, 0], [0.42, 0, 'out'], [0.5, 1], [0.82, 1, 'io'], [0.98, 0], [1, 0]] } },
  ],
  { period: 2400, still: 0.6, colors: [CORAL] },
)
add(
  'arrows',
  'chevrons-right',
  { de: 'Laufende Winkel', en: 'Running chevrons' },
  ['pfeil', 'arrow', 'winkel', 'chevron', 'weiter', 'next'],
  [0, 1, 2].map((i): Part => ({ d: `M${14 + i * 26} 26 L${38 + i * 26} 50 L${14 + i * 26} 74`, stroke: [0, 10], shift: -i * 0.18, k: { a: [[0, 0.2], [0.2, 1, 'io'], [0.5, 0.2], [1, 0.2]] } })),
  { period: 1200, still: 0.2, colors: [CORAL] },
)
add(
  'arrows',
  'chevrons-down',
  { de: 'Winkel nach unten', en: 'Chevrons down' },
  ['pfeil', 'arrow', 'winkel', 'chevron', 'scroll', 'unten'],
  [0, 1, 2].map((i): Part => ({ d: `M26 ${14 + i * 26} L50 ${38 + i * 26} L74 ${14 + i * 26}`, stroke: [0, 10], shift: -i * 0.18, k: { a: [[0, 0.2], [0.2, 1, 'io'], [0.5, 0.2], [1, 0.2]] } })),
  { period: 1200, still: 0.2, colors: [BLUE] },
)
add(
  'arrows',
  'circle-spin',
  { de: 'Kreispfeil', en: 'Circle arrow' },
  ['pfeil', 'arrow', 'kreis', 'circle', 'neu laden', 'refresh'],
  [
    { d: 'M78 50 A28 28 0 1 1 64 25.8', stroke: [0, 9], o: [50, 50], k: { r: turning() } },
    { d: 'M56 14 L72 24 L60 38 Z', fill: 0, o: [50, 50], k: { r: turning() } },
  ],
  { period: 1800, colors: [TEAL] },
)
add('arrows', 'zigzag-drawn', { de: 'Zickzackpfeil', en: 'Zigzag arrow' }, ['pfeil', 'arrow', 'zickzack', 'zigzag'], [
  { d: 'M8 70 L30 34 L46 62 L66 26 L84 44', stroke: [0, 7], k: { draw: drawn, a: fadeAtEnd } },
  { d: 'M70 22 L88 26 L84 44', stroke: [0, 7], k: { a: [[0, 0], [0.42, 0, 'out'], [0.5, 1], [0.82, 1, 'io'], [0.98, 0], [1, 0]] } },
], { period: 2000, still: 0.6, colors: [VIOLET] })
add('arrows', 'double', { de: 'Doppelpfeil', en: 'Double arrow' }, ['pfeil', 'arrow', 'doppel', 'double', 'tauschen'], [
  { d: 'M6 50 L28 30 V42 H72 V30 L94 50 L72 70 V58 H28 V70 Z', fill: 0, k: { sx: swing(0.9, 1.06) } },
], { view: [100, 100], period: 1200, colors: [INK] })
add('arrows', 'swoosh', { de: 'Schwungpfeil', en: 'Swoosh arrow' }, ['pfeil', 'arrow', 'schwung', 'swoosh'], [
  { d: 'M10 72 Q 50 72, 82 34', stroke: [0, 8], k: { draw: [[0, 0, 'out'], [0.4, 1], [1, 1]], a: fadeAtEnd } },
  { d: 'M66 30 L86 30 L84 50', stroke: [0, 8], k: { a: [[0, 0], [0.35, 0, 'out'], [0.42, 1], [0.82, 1, 'io'], [0.98, 0], [1, 0]], x: [[0, -6], [0.35, -6, 'out'], [0.5, 0], [1, 0]] } },
  { d: 'M14 84 Q 42 84, 64 62', stroke: [1, 4], k: { draw: [[0, 0], [0.15, 0, 'out'], [0.5, 1], [1, 1]], a: fadeAtEnd } },
], { period: 1900, still: 0.6, colors: [CORAL, YELLOW] })
add('arrows', 'big-down', { de: 'Dicker Pfeil unten', en: 'Bold arrow down' }, ['pfeil', 'arrow', 'unten', 'down', 'hier', 'here'], [
  { d: 'M32 6 H68 V50 H88 L50 94 L12 50 H32 Z', fill: 0, o: [50, 94], k: { y: hop(14), sy: squash } },
], { period: 1300, colors: [YELLOW] })
add('arrows', 'point-wobble', { de: 'Zeigepfeil', en: 'Pointing arrow' }, ['pfeil', 'arrow', 'zeigen', 'point'], [
  { d: 'M10 46 H58 L50 30 L92 50 L50 70 L58 54 H10 Z', fill: 0, o: [10, 50], k: { r: swing(-10, 10) } },
], { period: 1400, colors: [PINK] })
add('arrows', 'corner-drawn', { de: 'Pfeil um die Ecke', en: 'Corner arrow' }, ['pfeil', 'arrow', 'ecke', 'corner', 'hand'], [
  { d: 'M16 12 C 14 50, 30 76, 74 80', stroke: [0, 7], k: { draw: drawn, a: fadeAtEnd } },
  { d: 'M62 66 L78 80 L62 92', stroke: [0, 7], k: { a: [[0, 0], [0.42, 0, 'out'], [0.5, 1], [0.82, 1, 'io'], [0.98, 0], [1, 0]] } },
], { period: 2200, still: 0.6, colors: [INK] })
add('arrows', 'triple-pulse', { de: 'Drei Pfeile', en: 'Three arrows' }, ['pfeil', 'arrow', 'drei', 'three', 'tempo'], [0, 1, 2].map((i): Part => ({
  d: `M${8 + i * 30} 30 L${30 + i * 30} 50 L${8 + i * 30} 70 L${16 + i * 30} 50 Z`,
  fill: 0,
  o: [19 + i * 30, 50],
  shift: -i * 0.15,
  k: { s: [[0, 0.8, 'io'], [0.2, 1.15, 'io'], [0.45, 0.8], [1, 0.8]] },
})), { period: 1100, colors: [GREEN] })

// ---- Words --------------------------------------------------------------------------------------------------------------

/** A badge with a word: ``shape`` behind, the word in front, both moving their own ways. */
function badge(id: string, name: Named, words: string[], word: Named, shape: Part, text: Part, colors: string[], period = 1600, view: [number, number] = [100, 100]): void {
  add('words', id, name, ['wort', 'word', 'badge', 'aufkleber', ...words], [shape, { text: true, fill: 1, ...text }], { word, colors, period, view, still: 0.3 })
}

const PILL = rounded(6, 26, 88, 48, 24)
const BURST = star(50, 50, 48, 38, 16)
const SEAL = star(50, 50, 47, 41, 24)
const BUBBLE = 'M14 18 H86 A10 10 0 0 1 96 28 V62 A10 10 0 0 1 86 72 H44 L26 88 L30 72 H14 A10 10 0 0 1 4 62 V28 A10 10 0 0 1 14 18 Z'
const TAG = 'M6 28 A6 6 0 0 1 12 22 H70 L94 50 L70 78 H12 A6 6 0 0 1 6 72 Z'
const BANNER = 'M2 30 H98 L90 50 L98 70 H2 L10 50 Z'

badge('new', { de: 'Neu', en: 'New' }, ['neu', 'new', 'neuheit'], { de: 'NEU', en: 'NEW' }, { d: BURST, fill: 0, o: [50, 50], k: { r: turning(0.25), s: swing(1, 1.06) } }, { box: [16, 34, 68, 32] }, [PINK, WHITE], 2400)
badge('sale', { de: 'Sale', en: 'Sale' }, ['sale', 'angebot', 'rabatt', 'offer'], { de: 'SALE', en: 'SALE' }, { d: TAG, fill: 0, o: [50, 50], k: { r: swing(-4, 4) } }, { box: [14, 34, 60, 32], k: { s: swing(1, 1.08) } }, [CORAL, WHITE], 1200)
badge('thanks', { de: 'Danke', en: 'Thanks' }, ['danke', 'thanks', 'thank you'], { de: 'Danke!', en: 'Thanks!' }, { d: PILL, fill: 0, o: [50, 50], k: { s: swing(1, 1.05) } }, { box: [16, 34, 68, 32], k: { y: swing(1, -2) } }, [VIOLET, WHITE], 1400)
badge('wow', { de: 'Wow', en: 'Wow' }, ['wow', 'staunen'], { de: 'WOW!', en: 'WOW!' }, { d: star(50, 50, 48, 30, 12), fill: 0, o: [50, 50], k: { s: [[0, 0.9, 'back'], [0.25, 1.08, 'io'], [0.6, 1], [1, 0.9]] } }, { box: [22, 36, 56, 28], k: { r: shake(6) } }, [YELLOW, INK], 1300)
badge('hello', { de: 'Hallo', en: 'Hello' }, ['hallo', 'hello', 'hi', 'gruss'], { de: 'Hallo!', en: 'Hello!' }, { d: BUBBLE, fill: 0, o: [26, 88], k: { r: swing(-4, 4), s: swing(0.97, 1.03) } }, { box: [12, 28, 76, 34] }, [BLUE, WHITE], 1600)
badge('top', { de: 'Top', en: 'Top' }, ['top', 'beste', 'best'], { de: 'TOP', en: 'TOP' }, { d: SEAL, fill: 0, o: [50, 50], k: { r: turning(-0.2) } }, { box: [22, 36, 56, 28], k: { s: swing(1, 1.1) } }, [GREEN, WHITE], 2600)
badge('hot', { de: 'Heiß', en: 'Hot' }, ['heiss', 'hot', 'trend', 'feuer'], { de: 'HEISS', en: 'HOT' }, { d: 'M50 4 C 64 26, 90 36, 84 66 C 80 88, 62 96, 50 96 C 32 96, 14 84, 16 62 C 18 44, 32 40, 34 24 C 42 34, 44 40, 46 46 C 50 30, 52 18, 50 4 Z', fill: 0, o: [50, 96], k: { sy: swing(1, 1.06), sx: swing(1, 0.96), r: swing(-2, 2) } }, { box: [22, 54, 56, 26], stroke: [2, 3] }, [CORAL, WHITE, '#b4231a'], 700)
badge('free', { de: 'Gratis', en: 'Free' }, ['gratis', 'kostenlos', 'free'], { de: 'GRATIS', en: 'FREE' }, { d: PILL, fill: 0, o: [50, 50], k: { r: [[0, 0], [0.7, 0, 'io'], [0.8, -6, 'io'], [0.9, 6, 'io'], [1, 0]] } }, { box: [14, 34, 72, 32] }, [TEAL, WHITE], 1500)
badge('tip', { de: 'Tipp', en: 'Tip' }, ['tipp', 'tip', 'hinweis', 'idee'], { de: 'TIPP', en: 'TIP' }, { d: polygon(50, 50, 46, 8, -67.5), fill: 0, o: [50, 50], k: { s: popInOut } }, { box: [20, 36, 60, 28], k: { s: popInOut } }, [YELLOW, INK], 2000)
badge('now', { de: 'Jetzt', en: 'Now' }, ['jetzt', 'now', 'sofort'], { de: 'JETZT', en: 'NOW' }, { d: BANNER, fill: 0, o: [50, 50], k: { sx: swing(0.94, 1.03) } }, { box: [16, 36, 68, 28], k: { a: [[0, 1], [0.5, 1], [0.55, 0.3], [0.6, 1], [1, 1]] } }, [PINK, WHITE], 1000)
badge('yes', { de: 'Ja!', en: 'Yes!' }, ['ja', 'yes', 'zusage'], { de: 'JA!', en: 'YES!' }, { circle: [50, 50, 44], fill: 0, k: { s: swing(1, 1.08) } }, { box: [22, 34, 56, 32], k: { r: swing(-8, 8) } }, [GREEN, WHITE], 1100)
badge('soon', { de: 'Bald', en: 'Soon' }, ['bald', 'soon', 'demnaechst', 'coming soon'], { de: 'BALD', en: 'SOON' }, { d: rounded(6, 22, 88, 56, 14), fill: 0, o: [50, 50], k: { r: swing(-3, 3) } }, { box: [16, 34, 68, 32], k: { a: swing(1, 0.45) } }, [INK, YELLOW], 1800)
badge('live', { de: 'Live', en: 'Live' }, ['live', 'jetzt', 'stream'], { de: 'LIVE', en: 'LIVE' }, { d: rounded(4, 28, 92, 44, 10), fill: 0 }, { box: [34, 36, 54, 28] }, [PINK, WHITE], 1200)
list[list.length - 1].parts.push({ circle: [21, 50, 7], fill: 1, k: { a: swing(1, 0.2), s: swing(1, 0.8) } })
badge('percent', { de: 'Minus 50 Prozent', en: 'Minus 50 percent' }, ['prozent', 'percent', 'rabatt', 'sale', 'minus'], { de: '–50 %', en: '–50%' }, { d: SEAL, fill: 0, o: [50, 50], k: { r: shake(8), s: swing(1, 1.05) } }, { box: [16, 36, 68, 28] }, [CORAL, WHITE], 1500)
badge('love', { de: 'Liebe', en: 'Love' }, ['liebe', 'love', 'herz'], { de: 'LIEBE', en: 'LOVE' }, { d: heart(50, 52, 96), fill: 0, o: [50, 52], k: { s: [[0, 1, 'out'], [0.12, 1.1, 'in'], [0.24, 1, 'out'], [0.36, 1.07, 'in'], [0.5, 1], [1, 1]] } }, { box: [24, 38, 52, 22] }, [PINK, WHITE], 1200)
badge('welcome', { de: 'Willkommen', en: 'Welcome' }, ['willkommen', 'welcome', 'begruessung'], { de: 'Willkommen', en: 'Welcome' }, { d: BANNER, fill: 0, o: [50, 50], k: { y: swing(-2, 2) } }, { box: [12, 38, 76, 24], k: { y: swing(-2, 2) } }, [BLUE, WHITE], 1800)

// ---- Shapes and lines ---------------------------------------------------------------------------------------------------

add('shapes', 'star-spin', { de: 'Drehender Stern', en: 'Spinning star' }, ['stern', 'star', 'drehen'], [{ d: star(50, 50, 46, 20, 5), fill: 0, o: [50, 50], k: { r: turning(), s: swing(0.92, 1.05) } }], { period: 3000, colors: [YELLOW] })
add('shapes', 'circle-pulse', { de: 'Pulsierender Kreis', en: 'Pulsing circle' }, ['kreis', 'circle', 'puls'], [
  { circle: [50, 50, 30], fill: 0, k: { s: swing(1, 1.12) } },
  { circle: [50, 50, 30], stroke: [0, 3], k: { s: [[0, 1, 'out'], [1, 1.6]], a: [[0, 0.8], [1, 0]] } },
], { period: 1400, colors: [CORAL] })
add('shapes', 'ring-dashed', { de: 'Gestrichelter Ring', en: 'Dashed ring' }, ['ring', 'kreis', 'circle', 'gestrichelt'], [
  ...Array.from({ length: 12 }, (_, i): Part => {
    const a = (i * 30 * Math.PI) / 180
    const b = ((i * 30 + 16) * Math.PI) / 180
    return { d: `M${(50 + Math.cos(a) * 40).toFixed(1)} ${(50 + Math.sin(a) * 40).toFixed(1)} A40 40 0 0 1 ${(50 + Math.cos(b) * 40).toFixed(1)} ${(50 + Math.sin(b) * 40).toFixed(1)}`, stroke: [0, 7], o: [50, 50], k: { r: turning(0.25) } }
  }),
], { period: 2400, colors: [VIOLET] })
add('shapes', 'squiggle', { de: 'Schnörkel', en: 'Squiggle' }, ['schnoerkel', 'squiggle', 'linie', 'line', 'welle'], [{ d: wave(6, 94, 50, 18, 6), stroke: [0, 7], k: { draw: drawn, a: fadeAtEnd } }], { view: [100, 100], period: 2000, still: 0.6, colors: [PINK] })
add('shapes', 'underline', { de: 'Unterstrich', en: 'Underline' }, ['unterstrich', 'underline', 'linie', 'markieren'], [{ d: 'M6 40 C 30 30, 70 30, 94 36 M14 52 C 40 44, 66 44, 86 48', stroke: [0, 6], k: { draw: drawn, a: fadeAtEnd } }], { view: [100, 70], period: 2000, still: 0.6, colors: [CORAL] })
add('shapes', 'circle-scribble', { de: 'Eingekreist', en: 'Circled' }, ['kreis', 'circle', 'einkreisen', 'markieren', 'hand'], [{ d: 'M70 14 C 40 4, 6 20, 8 52 C 10 84, 70 92, 90 60 C 104 36, 76 10, 40 16', stroke: [0, 5], k: { draw: drawn, a: fadeAtEnd } }], { period: 2200, still: 0.6, colors: [CORAL] })
add('shapes', 'zigzag', { de: 'Zickzack', en: 'Zigzag' }, ['zickzack', 'zigzag', 'linie', 'line'], [{ d: zigzag(6, 94, 50, 14, 8), stroke: [0, 6], k: { x: swing(-4, 4) } }], { view: [100, 100], period: 900, colors: [TEAL] })
add('shapes', 'wave-run', { de: 'Laufende Welle', en: 'Running wave' }, ['welle', 'wave', 'wasser'], [
  { d: wave(-20, 120, 40, 12, 7), stroke: [0, 6], k: { x: [[0, 0], [1, -40]] } },
  { d: wave(-20, 120, 62, 12, 7), stroke: [1, 6], k: { x: [[0, -40], [1, 0]] } },
], { period: 1600, colors: [BLUE, TEAL] })
add('shapes', 'dots-loading', { de: 'Ladepunkte', en: 'Loading dots' }, ['punkte', 'dots', 'laden', 'loading', 'warten'], [0, 1, 2].map((i): Part => ({ circle: [24 + i * 26, 50, 10], fill: 0, shift: -i * 0.15, k: { y: [[0, 0, 'out'], [0.2, -16, 'in'], [0.4, 0], [1, 0]] } })), { period: 1100, colors: [INK] })
add('shapes', 'sparkle', { de: 'Funkeln', en: 'Sparkle' }, ['funkeln', 'sparkle', 'glanz', 'glitzer', 'stern'], [
  { d: sparkle(42, 54, 34), fill: 0, o: [42, 54], k: { s: [[0, 0.3, 'out'], [0.3, 1, 'io'], [0.6, 0.85], [1, 0.3]], r: swing(0, 20) } },
  { d: sparkle(78, 22, 16), fill: 1, o: [78, 22], shift: 0.4, k: { s: [[0, 0.2, 'out'], [0.3, 1, 'io'], [0.6, 0.85], [1, 0.2]] } },
  { d: sparkle(82, 78, 10), fill: 0, o: [82, 78], shift: 0.7, k: { s: [[0, 0.2, 'out'], [0.3, 1, 'io'], [0.6, 0.85], [1, 0.2]] } },
], { period: 1600, still: 0.3, colors: [YELLOW, CORAL] })
add('shapes', 'burst-lines', { de: 'Strahlen', en: 'Rays' }, ['strahlen', 'rays', 'burst', 'aufmerksamkeit'], Array.from({ length: 10 }, (_, i): Part => {
  const a = (i * 36 * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { d: `M${(50 + c * 18).toFixed(1)} ${(50 + s * 18).toFixed(1)} L${(50 + c * 34).toFixed(1)} ${(50 + s * 34).toFixed(1)}`, stroke: [0, 6], k: { x: outward(c * 12), y: outward(s * 12), a: fadeOut } }
}), { period: 1300, still: 0.3, colors: [YELLOW] })
add('shapes', 'orbit', { de: 'Umlaufbahn', en: 'Orbit' }, ['umlauf', 'orbit', 'planet', 'kreis'], [
  { circle: [50, 50, 16], fill: 0 },
  { circle: [50, 50, 36], stroke: [1, 2] },
  { circle: [86, 50, 7], fill: 1, o: [50, 50], k: { r: turning() } },
  { circle: [14, 50, 5], fill: 1, o: [50, 50], k: { r: turning() } },
], { period: 2600, colors: [VIOLET, '#c4b5fd'] })
add('shapes', 'blob', { de: 'Wabernde Form', en: 'Wobbly blob' }, ['form', 'blob', 'fleck', 'organisch'], [{ d: 'M50 8 C 76 8, 94 26, 92 52 C 90 78, 70 94, 46 92 C 20 90, 6 72, 8 48 C 10 24, 26 8, 50 8 Z', fill: 0, o: [50, 50], k: { r: turning(0.5), sx: swing(1, 1.08), sy: swing(1.05, 0.94) } }], { period: 3200, colors: [TEAL] })
add('shapes', 'square-turn', { de: 'Kippendes Quadrat', en: 'Flipping square' }, ['quadrat', 'square', 'kippen', 'viereck'], [{ d: rounded(22, 22, 56, 56, 8), fill: 0, o: [50, 50], k: { r: [[0, 0, 'io'], [0.4, 90], [0.5, 90, 'io'], [0.9, 180], [1, 180]], s: [[0, 1, 'io'], [0.2, 0.85, 'io'], [0.4, 1], [1, 1]] } }], { period: 1800, colors: [PINK] })
add('shapes', 'hearts-row', { de: 'Herzreihe', en: 'Row of hearts' }, ['herz', 'heart', 'reihe', 'liebe'], [0, 1, 2].map((i): Part => ({ d: heart(20 + i * 30, 50, 26), fill: 0, o: [20 + i * 30, 50], shift: -i * 0.2, k: { s: [[0, 0.8, 'io'], [0.2, 1.2, 'io'], [0.4, 0.8], [1, 0.8]] } })), { period: 1400, colors: [PINK] })

// ---- Faces --------------------------------------------------------------------------------------------------------------

const FACE: Part = { circle: [50, 50, 44], fill: 0 }
const eyes = (k: Part['k'] = { sy: blink }): Part[] => [
  { d: 'M32 34 A6 8 0 1 0 32.01 34 Z', fill: 1, o: [32, 42], k },
  { d: 'M68 34 A6 8 0 1 0 68.01 34 Z', fill: 1, o: [68, 42], k },
]
const FACE_COLORS = [YELLOW, INK, CORAL]

add('faces', 'smile', { de: 'Lächeln', en: 'Smile' }, ['laecheln', 'smile', 'froh', 'happy', 'emoji'], [FACE, ...eyes(), { d: 'M30 60 Q 50 78, 70 60', stroke: [1, 6] }], { period: 2600, colors: FACE_COLORS })
add('faces', 'laugh', { de: 'Lachen', en: 'Laugh' }, ['lachen', 'laugh', 'emoji', 'witzig'], [
  { ...FACE, o: [50, 94], k: { y: hop(6), sy: squash } },
  { d: 'M24 40 Q 32 30, 40 40', stroke: [1, 6], k: { y: hop(6) } },
  { d: 'M60 40 Q 68 30, 76 40', stroke: [1, 6], k: { y: hop(6) } },
  { d: 'M26 56 H74 Q 72 82, 50 82 Q 28 82, 26 56 Z', fill: 1, k: { y: hop(6) } },
  { d: 'M36 72 Q 50 64, 64 72 Q 58 80, 50 80 Q 42 80, 36 72 Z', fill: 2, k: { y: hop(6) } },
], { period: 900, colors: FACE_COLORS })
add('faces', 'heart-eyes', { de: 'Verliebt', en: 'Heart eyes' }, ['verliebt', 'heart eyes', 'liebe', 'emoji'], [
  FACE,
  { d: heart(32, 40, 26), fill: 2, o: [32, 40], k: { s: swing(0.85, 1.15) } },
  { d: heart(68, 40, 26), fill: 2, o: [68, 40], k: { s: swing(0.85, 1.15) } },
  { d: 'M30 62 Q 50 80, 70 62', stroke: [1, 6] },
], { period: 800, colors: [YELLOW, INK, PINK] })
add('faces', 'wink', { de: 'Zwinkern', en: 'Wink' }, ['zwinkern', 'wink', 'emoji'], [
  FACE,
  { d: 'M32 34 A6 8 0 1 0 32.01 34 Z', fill: 1 },
  { d: 'M68 34 A6 8 0 1 0 68.01 34 Z', fill: 1, o: [68, 42], k: { sy: [[0, 1], [0.3, 1, 'io'], [0.38, 0.06], [0.62, 0.06, 'io'], [0.7, 1], [1, 1]] } },
  { d: 'M30 60 Q 50 78, 70 60', stroke: [1, 6] },
  { d: 'M54 70 Q 60 84, 66 70', fill: 2, k: { a: [[0, 0], [0.3, 0], [0.38, 1], [0.62, 1], [0.7, 0], [1, 0]] } },
], { period: 2000, colors: FACE_COLORS })
add('faces', 'surprised', { de: 'Staunen', en: 'Surprised' }, ['staunen', 'surprised', 'wow', 'emoji', 'oh'], [
  FACE,
  ...eyes({ s: swing(1, 1.2) }),
  { circle: [50, 68, 10], fill: 1, k: { s: swing(0.7, 1.15) } },
], { period: 1200, colors: FACE_COLORS })
add('faces', 'cool', { de: 'Cool', en: 'Cool' }, ['cool', 'sonnenbrille', 'sunglasses', 'emoji'], [
  FACE,
  { d: 'M30 60 Q 50 72, 70 60', stroke: [1, 6] },
  { d: 'M14 32 H86 V38 H82 Q 80 52, 66 52 Q 54 52, 52 40 H48 Q 46 52, 34 52 Q 20 52, 18 38 H14 Z', fill: 1, k: { y: [[0, -34, 'out'], [0.25, 0], [0.9, 0, 'in'], [1, -34]], a: [[0, 0], [0.1, 1], [0.92, 1], [1, 0]] } },
  { d: 'M24 38 L32 38 L28 46 Z', fill: 2, k: { a: window_(0.35, 0.5) } },
], { period: 2600, still: 0.6, colors: [YELLOW, INK, WHITE] })
add('faces', 'sleepy', { de: 'Müde', en: 'Sleepy' }, ['muede', 'sleepy', 'schlafen', 'zzz', 'emoji'], [
  { circle: [44, 56, 40], fill: 0 },
  { d: 'M24 52 Q 32 58, 40 52', stroke: [1, 5] },
  { d: 'M50 52 Q 58 58, 66 52', stroke: [1, 5] },
  { circle: [45, 74, 5], fill: 1, k: { s: swing(0.8, 1.2) } },
  ...[0, 1, 2].map((i): Part => ({ d: 'M74 22 H86 L74 34 H86', stroke: [2, 3], o: [80, 28], shift: -i * 0.33, k: { x: [[0, 0], [1, 10]], y: [[0, 10], [1, -14]], s: [[0, 0.5], [1, 1.1]], a: [[0, 0], [0.15, 1], [0.7, 1], [1, 0]] } })),
], { period: 2400, still: 0.2, colors: [YELLOW, INK, BLUE] })
add('faces', 'love-beat', { de: 'Schlagendes Herz', en: 'Beating heart' }, ['herz', 'heart', 'liebe', 'love', 'emoji'], [
  { d: heart(50, 52, 92), fill: 0, o: [50, 52], k: { s: [[0, 1, 'out'], [0.12, 1.14, 'in'], [0.24, 1, 'out'], [0.36, 1.09, 'in'], [0.5, 1], [1, 1]] } },
  { d: 'M28 36 Q 32 28, 40 28', stroke: [1, 5], o: [50, 52], k: { s: [[0, 1, 'out'], [0.12, 1.14, 'in'], [0.24, 1, 'out'], [0.36, 1.09, 'in'], [0.5, 1], [1, 1]] } },
], { period: 1100, colors: [PINK, '#ffb3cd'] })
add('faces', 'party', { de: 'Party-Gesicht', en: 'Party face' }, ['party', 'feiern', 'emoji', 'geburtstag', 'birthday'], [
  { circle: [50, 56, 40], fill: 0 },
  { d: 'M30 48 Q 36 40, 42 48', stroke: [1, 5] },
  { d: 'M58 48 Q 64 40, 70 48', stroke: [1, 5] },
  { d: 'M32 64 Q 50 80, 68 64', stroke: [1, 5] },
  { d: 'M50 2 L68 28 L36 24 Z', fill: 2, o: [52, 26], k: { r: swing(-8, 8) } },
  { circle: [50, 3, 5], fill: 3, o: [52, 26], k: { r: swing(-8, 8) } },
  { d: 'M66 66 L90 60', stroke: [3, 5], o: [66, 66], k: { sx: swing(0.4, 1.2), a: swing(0.6, 1) } },
], { period: 900, colors: [YELLOW, INK, VIOLET, PINK] })
add('faces', 'tears-of-joy', { de: 'Freudentränen', en: 'Tears of joy' }, ['lachen', 'traenen', 'tears', 'joy', 'emoji'], [
  { ...FACE, o: [50, 50], k: { r: swing(-6, 6) } },
  { d: 'M24 40 Q 32 32, 40 40', stroke: [1, 6], o: [50, 50], k: { r: swing(-6, 6) } },
  { d: 'M60 40 Q 68 32, 76 40', stroke: [1, 6], o: [50, 50], k: { r: swing(-6, 6) } },
  { d: 'M28 56 H72 Q 70 80, 50 80 Q 30 80, 28 56 Z', fill: 1, o: [50, 50], k: { r: swing(-6, 6) } },
  { d: 'M18 44 Q 10 56, 16 62 Q 24 64, 22 52 Z', fill: 2, k: { y: [[0, 0], [1, 30]], a: [[0, 1], [0.7, 1], [1, 0]] } },
  { d: 'M82 44 Q 90 56, 84 62 Q 76 64, 78 52 Z', fill: 2, shift: 0.5, k: { y: [[0, 0], [1, 30]], a: [[0, 1], [0.7, 1], [1, 0]] } },
], { period: 1000, colors: [YELLOW, INK, '#5fb7ff'] })
add('faces', 'thinking', { de: 'Nachdenken', en: 'Thinking' }, ['nachdenken', 'thinking', 'hmm', 'frage', 'emoji'], [
  FACE,
  ...eyes({ x: swing(-3, 3) }),
  { d: 'M36 68 L62 64', stroke: [1, 5] },
  ...[0, 1, 2].map((i): Part => ({ circle: [76 + i * 7, 18 - i * 6, 3 + i * 1.5], fill: 2, shift: -i * 0.2, k: { a: [[0, 0.15], [0.2, 1, 'io'], [0.6, 1], [0.8, 0.15], [1, 0.15]] } })),
], { period: 1800, still: 0.5, colors: [YELLOW, INK, '#9ca3af'] })

// ---- Festive and confetti -----------------------------------------------------------------------------------------------

const CONFETTI = [PINK, YELLOW, BLUE, GREEN, VIOLET, CORAL]

add('festive', 'confetti-burst', { de: 'Konfetti-Knall', en: 'Confetti burst' }, ['konfetti', 'confetti', 'feiern', 'party'], Array.from({ length: 16 }, (_, i): Part => {
  const a = ((i * 22.5 + (i % 2) * 8) * Math.PI) / 180
  const far = 30 + (i % 3) * 8
  const piece = i % 3 === 0 ? { circle: [50, 50, 4] as [number, number, number] } : { d: rounded(46, 47, 8, 5, 1) }
  return { ...piece, fill: i % CONFETTI.length, o: [50, 50], k: { x: outward(Math.cos(a) * far), y: [[0, 0, 'out'], [0.7, Math.sin(a) * far + 6], [1, Math.sin(a) * far + 10]], r: turning(i % 2 ? 1 : -1), a: fadeOut } }
}), { period: 1600, still: 0.45, colors: CONFETTI })
add('festive', 'confetti-rain', { de: 'Konfetti-Regen', en: 'Confetti rain' }, ['konfetti', 'confetti', 'regen', 'feiern'], Array.from({ length: 14 }, (_, i): Part => {
  const x = 6 + ((i * 37) % 88)
  return { d: rounded(x - 3, -6, 6, 10, 1), fill: i % CONFETTI.length, o: [x, -1], shift: (i * 0.137) % 1, k: { y: [[0, 0], [1, 112]], x: swing(-5, 5), r: turning(i % 2 ? 2 : -2) } }
}), { period: 2400, still: 0.5, colors: CONFETTI })
add('festive', 'balloon', { de: 'Luftballon', en: 'Balloon' }, ['ballon', 'balloon', 'luftballon', 'geburtstag', 'party'], [
  { d: 'M50 80 Q 46 88, 52 94 Q 56 98, 50 100', stroke: [1, 2], o: [50, 80], k: { r: swing(-6, 6) } },
  { d: 'M50 6 C 74 6, 84 30, 78 50 C 72 68, 58 78, 50 80 C 42 78, 28 68, 22 50 C 16 30, 26 6, 50 6 Z', fill: 0, o: [50, 80], k: { r: swing(-6, 6), y: swing(0, -5) } },
  { d: 'M46 80 L54 80 L50 86 Z', fill: 0, o: [50, 80], k: { r: swing(-6, 6) } },
  { d: 'M36 22 Q 32 30, 34 38', stroke: [2, 4], o: [50, 80], k: { r: swing(-6, 6), y: swing(0, -5) } },
], { period: 2200, colors: [PINK, INK, '#ffd0e0'] })
add('festive', 'gift', { de: 'Geschenk', en: 'Gift' }, ['geschenk', 'gift', 'paket', 'geburtstag', 'weihnachten'], [
  { d: rounded(16, 44, 68, 50, 4), fill: 0, o: [50, 94], k: { r: shake(5) } },
  { d: 'M44 44 H56 V94 H44 Z', fill: 1, o: [50, 94], k: { r: shake(5) } },
  { d: rounded(10, 32, 80, 16, 3), fill: 0, o: [50, 40], k: { y: [[0, 0], [0.08, -10, 'out'], [0.2, 0, 'in'], [0.3, -4], [0.36, 0], [1, 0]], r: shake(5) } },
  { d: 'M50 32 C 36 12, 24 26, 40 32 Z M50 32 C 64 12, 76 26, 60 32 Z', fill: 1, o: [50, 40], k: { y: [[0, 0], [0.08, -10, 'out'], [0.2, 0, 'in'], [0.3, -4], [0.36, 0], [1, 0]] } },
], { period: 1800, still: 0.6, colors: [VIOLET, YELLOW] })
add('festive', 'party-popper', { de: 'Knallbonbon', en: 'Party popper' }, ['knaller', 'popper', 'party', 'feiern', 'silvester'], [
  { d: 'M8 92 L30 40 L60 70 Z', fill: 0 },
  { d: 'M17 70 L36 52 M12 82 L44 62', stroke: [1, 3] },
  ...Array.from({ length: 8 }, (_, i): Part => {
    const a = ((-80 + i * 14) * Math.PI) / 180
    return { circle: [46, 54, 3.5], fill: 2 + (i % 3), k: { x: outward(Math.cos(a) * 46), y: outward(Math.sin(a) * 46), a: fadeOut } }
  }),
], { period: 1500, still: 0.4, colors: [YELLOW, PINK, BLUE, GREEN, CORAL] })
add('festive', 'fireworks', { de: 'Feuerwerk', en: 'Fireworks' }, ['feuerwerk', 'fireworks', 'silvester', 'neujahr', 'new year'], [
  ...Array.from({ length: 12 }, (_, i): Part => {
    const a = (i * 30 * Math.PI) / 180
    return { d: `M${(50 + Math.cos(a) * 8).toFixed(1)} ${(50 + Math.sin(a) * 8).toFixed(1)} L${(50 + Math.cos(a) * 40).toFixed(1)} ${(50 + Math.sin(a) * 40).toFixed(1)}`, stroke: [i % 2, 4], k: { draw: [[0, 0, 'out'], [0.4, 1], [1, 1]], a: [[0, 1], [0.5, 1, 'in'], [0.9, 0], [1, 0]] } }
  }),
  { circle: [50, 50, 6], fill: 1, k: { s: [[0, 0.2, 'out'], [0.15, 1.4, 'io'], [0.5, 0], [1, 0]] } },
], { period: 1800, still: 0.35, colors: [YELLOW, PINK] })
add('festive', 'snowflake', { de: 'Schneeflocke', en: 'Snowflake' }, ['schnee', 'snow', 'winter', 'weihnachten', 'flocke'], [
  { d: [0, 60, 120].map((deg) => {
    const a = (deg * Math.PI) / 180
    const c = Math.cos(a) * 42
    const s = Math.sin(a) * 42
    return `M${(50 - c).toFixed(1)} ${(50 - s).toFixed(1)} L${(50 + c).toFixed(1)} ${(50 + s).toFixed(1)}`
  }).join(' ') + ' ' + [0, 60, 120, 180, 240, 300].map((deg) => {
    const a = (deg * Math.PI) / 180
    const px = 50 + Math.cos(a) * 28
    const py = 50 + Math.sin(a) * 28
    const l = ((deg + 35) * Math.PI) / 180
    const r = ((deg - 35) * Math.PI) / 180
    return `M${(px + Math.cos(l) * 11).toFixed(1)} ${(py + Math.sin(l) * 11).toFixed(1)} L${px.toFixed(1)} ${py.toFixed(1)} L${(px + Math.cos(r) * 11).toFixed(1)} ${(py + Math.sin(r) * 11).toFixed(1)}`
  }).join(' '), stroke: [0, 5], o: [50, 50], k: { r: turning(0.5), s: swing(0.95, 1.05) } },
], { period: 4000, colors: ['#60a5fa'] })
add('festive', 'tree-lights', { de: 'Lichterbaum', en: 'Tree with lights' }, ['baum', 'tree', 'weihnachten', 'christmas', 'lichter'], [
  { d: 'M50 4 L78 40 H66 L88 70 H12 L34 40 H22 Z', fill: 0 },
  { d: rounded(42, 70, 16, 22, 2), fill: 1 },
  ...[[44, 30], [58, 46], [36, 52], [62, 62], [28, 64], [50, 58]].map(([x, y], i): Part => ({ circle: [x, y, 4], fill: 2 + (i % 2), shift: i * 0.17, k: { a: swing(1, 0.25), s: swing(1, 0.8) } })),
  { d: star(50, 6, 9, 4, 5), fill: 2, o: [50, 6], k: { r: swing(-12, 12), s: swing(1, 1.15) } },
], { period: 1200, colors: ['#15803d', '#92400e', YELLOW, PINK] })
add('festive', 'candle', { de: 'Kerze', en: 'Candle' }, ['kerze', 'candle', 'advent', 'flamme', 'licht'], [
  { d: rounded(36, 44, 28, 52, 4), fill: 0 },
  { d: 'M50 44 V36', stroke: [1, 2] },
  { d: 'M50 6 C 58 18, 60 26, 56 32 C 54 36, 46 36, 44 32 C 40 26, 42 18, 50 6 Z', fill: 2, o: [50, 36], k: { sx: [[0, 1], [0.2, 0.88], [0.45, 1.08], [0.7, 0.92], [1, 1]], sy: [[0, 1], [0.25, 1.1], [0.5, 0.94], [0.8, 1.06], [1, 1]], r: [[0, 0], [0.3, 4], [0.6, -3], [1, 0]] } },
  { d: 'M50 18 C 53 24, 53 28, 50 31 C 47 28, 47 24, 50 18 Z', fill: 3, o: [50, 36], k: { sy: [[0, 1], [0.25, 1.15], [0.5, 0.9], [1, 1]] } },
], { period: 700, colors: ['#ef4444', INK, '#fb923c', YELLOW] })
add('festive', 'hearts-rising', { de: 'Aufsteigende Herzen', en: 'Rising hearts' }, ['herz', 'heart', 'liebe', 'valentinstag', 'love'], [0, 1, 2, 3].map((i): Part => ({ d: heart(26 + ((i * 23) % 52), 92, 18 + (i % 2) * 10), fill: i % 2, o: [26 + ((i * 23) % 52), 92], shift: i * 0.25, k: { y: [[0, 0], [1, -84]], x: swing(-6, 6), a: [[0, 0], [0.12, 1], [0.7, 1], [1, 0]], s: [[0, 0.6], [1, 1.1]] } })), { period: 2400, still: 0.4, colors: [PINK, CORAL] })
add('festive', 'sparkles-trio', { de: 'Drei Funken', en: 'Three sparkles' }, ['funken', 'sparkle', 'glitzer', 'magie', 'stern'], [
  { d: sparkle(36, 40, 28), fill: 0, o: [36, 40], k: { s: [[0, 0.2, 'out'], [0.25, 1, 'io'], [0.55, 0.9], [0.8, 0.2], [1, 0.2]] } },
  { d: sparkle(74, 30, 16), fill: 0, o: [74, 30], shift: -0.33, k: { s: [[0, 0.2, 'out'], [0.25, 1, 'io'], [0.55, 0.9], [0.8, 0.2], [1, 0.2]] } },
  { d: sparkle(66, 74, 20), fill: 0, o: [66, 74], shift: -0.66, k: { s: [[0, 0.2, 'out'], [0.25, 1, 'io'], [0.55, 0.9], [0.8, 0.2], [1, 0.2]] } },
], { period: 1500, still: 0.25, colors: [YELLOW] })
add('festive', 'glass-bubbles', { de: 'Sektglas', en: 'Sparkling glass' }, ['sekt', 'glas', 'prost', 'cheers', 'silvester', 'anstossen'], [
  { d: 'M34 8 H66 L62 46 Q 58 58, 50 58 Q 42 58, 38 46 Z', fill: 2 },
  { d: 'M38 22 H62 L60 44 Q 57 54, 50 54 Q 43 54, 40 44 Z', fill: 0 },
  { d: 'M50 58 V86 M38 90 H62', stroke: [1, 4] },
  ...[0, 1, 2, 3].map((i): Part => ({ circle: [44 + (i % 3) * 6, 48, 2.2], fill: 1, shift: i * 0.25, k: { y: [[0, 0], [1, -26]], a: [[0, 0], [0.1, 1], [0.8, 1], [1, 0]] } })),
], { period: 1400, colors: [YELLOW, '#ffffff', '#dbeafe'] })
add('festive', 'star-shooting', { de: 'Sternschnuppe', en: 'Shooting star' }, ['stern', 'star', 'sternschnuppe', 'wunsch', 'nacht'], [
  { d: 'M8 92 L56 44', stroke: [1, 5], k: { draw: [[0, 0, 'out'], [0.5, 1], [1, 1]], a: [[0, 0.8], [0.6, 0.8, 'in'], [1, 0]] } },
  { d: star(66, 34, 22, 9, 5), fill: 0, o: [66, 34], k: { x: [[0, -50, 'out'], [0.5, 0], [1, 0]], y: [[0, 50, 'out'], [0.5, 0], [1, 0]], r: turning(1), a: [[0, 0], [0.05, 1], [1, 1]] } },
], { period: 2000, still: 0.7, colors: [YELLOW, '#fde68a'] })
add('festive', 'cake', { de: 'Geburtstagstorte', en: 'Birthday cake' }, ['torte', 'kuchen', 'cake', 'geburtstag', 'birthday'], [
  { d: rounded(14, 54, 72, 38, 6), fill: 0 },
  { d: 'M14 64 Q 23 74, 32 64 Q 41 74, 50 64 Q 59 74, 68 64 Q 77 74, 86 64 V58 H14 Z', fill: 1 },
  ...[32, 50, 68].map((x): Part => ({ d: rounded(x - 3, 34, 6, 20, 2), fill: 2 })).concat([32, 50, 68].map((x, i): Part => ({ d: `M${x} 18 C ${x + 5} 24, ${x + 5} 28, ${x} 32 C ${x - 5} 28, ${x - 5} 24, ${x} 18 Z`, fill: 3, o: [x, 32], shift: i * 0.3, k: { sy: swing(0.85, 1.12), r: swing(-6, 6) } }))),
], { period: 800, colors: [PINK, WHITE, BLUE, '#fb923c'] })

// ---- Social media -------------------------------------------------------------------------------------------------------

const tap: Channel = [[0, 1], [0.55, 1, 'io'], [0.62, 0.9, 'io'], [0.72, 1], [1, 1]]
const CURSOR = 'M0 0 L0 22 L6 17 L10 26 L14 24 L10 16 L18 16 Z'

add('social', 'follow', { de: 'Folgen', en: 'Follow' }, ['folgen', 'follow', 'knopf', 'button', 'instagram'], [
  { d: rounded(4, 30, 92, 40, 20), fill: 0, o: [50, 50], k: { s: tap } },
  { text: true, box: [22, 38, 66, 24], fill: 1, o: [50, 50], k: { s: tap } },
  { d: 'M12 50 H26 M19 43 V57', stroke: [1, 4], o: [50, 50], k: { s: tap } },
  { d: CURSOR.replace(/(\d+) (\d+)/g, (_, x: string, y: string) => `${Number(x) + 70} ${Number(y) + 54}`), fill: 2, k: { x: [[0, 16, 'io'], [0.5, 0], [0.75, 0, 'io'], [1, 16]], y: [[0, 20, 'io'], [0.5, 0], [0.75, 0, 'io'], [1, 20]] } },
], { word: { de: 'Folgen', en: 'Follow' }, period: 1800, still: 0.6, colors: [BLUE, WHITE, INK] })
add('social', 'like-pop', { de: 'Gefällt mir', en: 'Like' }, ['like', 'gefaellt', 'herz', 'heart', 'social'], [
  { d: heart(50, 52, 70), fill: 0, o: [50, 52], k: { s: [[0, 0.6, 'back'], [0.25, 1], [0.8, 1, 'io'], [1, 0.6]] } },
  ...Array.from({ length: 8 }, (_, i): Part => {
    const a = (i * 45 * Math.PI) / 180
    return { d: `M${(50 + Math.cos(a) * 34).toFixed(1)} ${(52 + Math.sin(a) * 34).toFixed(1)} L${(50 + Math.cos(a) * 44).toFixed(1)} ${(52 + Math.sin(a) * 44).toFixed(1)}`, stroke: [0, 4], k: { a: [[0, 0], [0.15, 0, 'out'], [0.25, 1], [0.5, 0], [1, 0]], x: [[0, 0], [0.15, 0, 'out'], [0.5, Math.cos(a) * 6], [1, Math.cos(a) * 6]], y: [[0, 0], [0.15, 0, 'out'], [0.5, Math.sin(a) * 6], [1, Math.sin(a) * 6]] } }
  }),
], { period: 1600, still: 0.4, colors: [PINK] })
add('social', 'plus-one', { de: 'Plus eins', en: 'Plus one' }, ['like', 'plus', 'zaehler', 'counter', 'social'], [
  { d: rounded(10, 40, 50, 50, 25), fill: 0 },
  { d: heart(35, 66, 30), fill: 1 },
  { text: true, box: [56, 16, 40, 30], fill: 0, k: { y: [[0, 20, 'out'], [0.3, 0], [0.8, 0], [1, -6]], a: [[0, 0], [0.2, 1], [0.8, 1], [1, 0]] } },
], { word: { de: '+1', en: '+1' }, period: 1600, still: 0.5, colors: [PINK, WHITE] })
add('social', 'share', { de: 'Teilen', en: 'Share' }, ['teilen', 'share', 'senden', 'social'], [
  { d: 'M24 44 V84 H76 V44', stroke: [0, 7] },
  { d: 'M50 64 V14 M34 30 L50 14 L66 30', stroke: [0, 7], k: { y: [[0, 0, 'out'], [0.3, -8, 'in'], [0.6, 0], [1, 0]] } },
], { period: 1300, colors: [BLUE] })
add('social', 'typing', { de: 'Schreibt …', en: 'Typing …' }, ['schreibt', 'typing', 'chat', 'kommentar', 'comment', 'nachricht'], [
  { d: BUBBLE, fill: 0 },
  ...[0, 1, 2].map((i): Part => ({ circle: [32 + i * 18, 45, 6], fill: 1, shift: -i * 0.15, k: { y: [[0, 0, 'out'], [0.18, -7, 'in'], [0.36, 0], [1, 0]], a: [[0, 0.5], [0.18, 1], [0.36, 0.5], [1, 0.5]] } })),
], { period: 1200, colors: ['#e5e7eb', '#6b7280'] })
add('social', 'subscribe', { de: 'Abonnieren', en: 'Subscribe' }, ['abonnieren', 'subscribe', 'abo', 'youtube', 'kanal'], [
  { d: rounded(2, 30, 96, 40, 8), fill: 0, o: [50, 50], k: { s: tap } },
  { text: true, box: [26, 38, 66, 24], fill: 1, o: [50, 50], k: { s: tap } },
  { d: 'M10 58 H24 L22 55 V48 Q 22 41, 17 41 Q 12 41, 12 48 V55 Z M15 60 Q 17 63, 19 60', fill: 1, o: [17, 41], k: { r: [[0, 0], [0.62, 0], [0.68, 16], [0.74, -14], [0.8, 10], [0.86, -6], [0.92, 0], [1, 0]] } },
], { word: { de: 'Abonnieren', en: 'Subscribe' }, period: 2000, still: 0.3, colors: ['#ef4444', WHITE] })
add('social', 'bell', { de: 'Glocke', en: 'Bell' }, ['glocke', 'bell', 'benachrichtigung', 'notification'], [
  { d: 'M20 74 H80 L72 64 V44 Q 72 20, 50 20 Q 28 20, 28 44 V64 Z', fill: 0, o: [50, 14], k: { r: [[0, 0], [0.1, 18], [0.2, -16], [0.3, 12], [0.4, -8], [0.5, 0], [1, 0]] } },
  { circle: [50, 14, 5], fill: 0 },
  { circle: [50, 80, 7], fill: 0, o: [50, 14], k: { r: [[0, 0], [0.12, -14], [0.22, 14], [0.32, -10], [0.42, 6], [0.52, 0], [1, 0]] } },
  { circle: [76, 24, 12], fill: 1, k: { s: [[0, 0, 'back'], [0.15, 1], [0.85, 1], [1, 0]] } },
], { period: 1800, still: 0.5, colors: [YELLOW, '#ef4444'] })
add('social', 'link-in-bio', { de: 'Link in der Bio', en: 'Link in bio' }, ['link', 'bio', 'instagram', 'profil', 'social'], [
  { d: rounded(2, 14, 96, 36, 18), fill: 0 },
  { text: true, box: [12, 20, 76, 24], fill: 1 },
  { d: 'M50 58 V90 M36 76 L50 90 L64 76', stroke: [0, 7], k: { y: hop(8) } },
], { word: { de: 'Link in der Bio', en: 'Link in bio' }, period: 1100, colors: [INK, WHITE] })
add('social', 'new-post', { de: 'Neuer Beitrag', en: 'New post' }, ['neuer beitrag', 'new post', 'post', 'social', 'instagram'], [
  { d: rounded(4, 28, 92, 44, 10), fill: 0, k: { x: [[0, -100, 'out'], [0.2, 0], [0.85, 0, 'in'], [1, 100]] } },
  { text: true, box: [12, 36, 76, 28], fill: 1, k: { x: [[0, -100], [0.06, -100, 'out'], [0.26, 0], [0.82, 0, 'in'], [1, 100]] } },
], { word: { de: 'Neuer Beitrag', en: 'New post' }, period: 2600, still: 0.5, colors: [VIOLET, WHITE] })
add('social', 'swipe-up', { de: 'Nach oben wischen', en: 'Swipe up' }, ['wischen', 'swipe', 'story', 'mehr', 'more'], [
  ...[0, 1].map((i): Part => ({ d: `M30 ${44 - i * 16} L50 ${24 - i * 16} L70 ${44 - i * 16}`, stroke: [0, 7], shift: -i * 0.2, k: { y: swing(6, -4), a: swing(0.4, 1) } })),
  { text: true, box: [6, 60, 88, 26], fill: 0 },
], { word: { de: 'Wischen', en: 'Swipe up' }, period: 1100, colors: [WHITE] })
add('social', 'bookmark', { de: 'Merken', en: 'Save' }, ['merken', 'speichern', 'save', 'bookmark', 'lesezeichen'], [
  { d: 'M26 8 H74 V92 L50 72 L26 92 Z', stroke: [0, 6] },
  { d: 'M26 8 H74 V92 L50 72 L26 92 Z', fill: 0, o: [50, 8], k: { sy: [[0, 0, 'out'], [0.35, 1], [0.85, 1, 'in'], [1, 0]] } },
], { period: 1800, still: 0.5, colors: [INK] })
add('social', 'tap', { de: 'Antippen', en: 'Tap' }, ['tippen', 'tap', 'klick', 'click', 'hier'], [
  { circle: [40, 40, 14], stroke: [1, 3], k: { s: [[0, 0.3], [0.5, 0.3, 'out'], [1, 2.2]], a: [[0, 0], [0.5, 0.9, 'out'], [1, 0]] } },
  { d: CURSOR.replace(/(\d+) (\d+)/g, (_, x: string, y: string) => `${Number(x) * 2.2 + 40} ${Number(y) * 2.2 + 40}`), fill: 0, o: [40, 40], k: { s: [[0, 1], [0.42, 1, 'io'], [0.5, 0.88, 'io'], [0.6, 1], [1, 1]] } },
], { period: 1400, colors: [INK, BLUE] })
add('social', 'comment', { de: 'Kommentar', en: 'Comment' }, ['kommentar', 'comment', 'sprechblase', 'chat', 'social'], [
  { d: BUBBLE, fill: 0, o: [26, 88], k: { s: [[0, 0, 'back'], [0.2, 1], [0.85, 1, 'in'], [1, 0]] } },
  { d: 'M24 38 H76 M24 52 H58', stroke: [1, 6], k: { draw: [[0, 0], [0.2, 0, 'out'], [0.45, 1], [1, 1]], a: [[0, 1], [0.85, 1], [1, 0]] } },
], { period: 2000, still: 0.5, colors: [GREEN, WHITE] })

export const STICKERS: StickerDef[] = list
