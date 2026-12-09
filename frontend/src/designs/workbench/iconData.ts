/**
 * The icons of "Elemente": Lucide (ISC, the outline set the interface uses too), read from ``lucide-static`` the first
 * time the side part asks for them, as a chunk of its own (not in the main bundle). Search by the English names and
 * tags of the set and by a short list of German words.
 */
import type { IconNode } from '../render/icons'

export type IconEntry = { name: string; tags: string[]; nodes: IconNode }

/** How many icons the set brings (Lucide 0.546.0); a test checks it against the data. */
export const ICON_COUNT = 1638

/** Shown first in the overview of "Elemente". */
export const ICON_FEATURED = ['heart', 'star', 'house', 'mail', 'phone', 'map-pin', 'camera', 'calendar']

let list: IconEntry[] | null = null
let loading: Promise<IconEntry[]> | null = null
const listeners = new Set<() => void>()

export function iconsNow(): IconEntry[] | null {
  return list
}

export function onIcons(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The set as entries, from its node list and its tags. */
export function iconEntries(nodes: Record<string, IconNode>, tags: Record<string, string[]>): IconEntry[] {
  return Object.keys(nodes)
    .sort()
    .map((name) => ({ name, tags: (tags[name] ?? []).map((tag) => tag.toLocaleLowerCase()), nodes: nodes[name] }))
}

export function loadIcons(): Promise<IconEntry[]> {
  loading ??= Promise.all([import('lucide-static/icon-nodes.json'), import('lucide-static/tags.json')])
    .then(([nodes, tags]) => {
      list = iconEntries(nodes.default as unknown as Record<string, IconNode>, tags.default as unknown as Record<string, string[]>)
      for (const listener of listeners) listener()
      return list
    })
    .catch((error: unknown) => {
      loading = null
      throw error
    })
  return loading
}

export function iconByName(name: string): IconEntry | undefined {
  return list?.find((one) => one.name === name)
}

/** "map-pin" → "Map pin". */
export function iconLabel(name: string): string {
  const words = name.replace(/-/g, ' ')
  return words.charAt(0).toLocaleUpperCase() + words.slice(1)
}

/** German words and the English words of the set they stand for (names and tags). */
export const GERMAN: Record<string, string[]> = {
  herz: ['heart'],
  liebe: ['heart', 'love'],
  stern: ['star'],
  haus: ['house', 'home'],
  zuhause: ['home', 'house'],
  brief: ['mail', 'letter'],
  post: ['mail'],
  mail: ['mail'],
  telefon: ['phone'],
  handy: ['smartphone', 'phone'],
  ort: ['map-pin', 'location'],
  karte: ['map'],
  kamera: ['camera'],
  foto: ['camera', 'image', 'photo'],
  bild: ['image', 'picture'],
  kalender: ['calendar'],
  datum: ['calendar', 'date'],
  uhr: ['clock', 'watch', 'time'],
  zeit: ['clock', 'time', 'timer'],
  pfeil: ['arrow'],
  oben: ['up'],
  unten: ['down'],
  links: ['left'],
  rechts: ['right'],
  haken: ['check'],
  kreuz: ['x', 'cross'],
  plus: ['plus'],
  minus: ['minus'],
  suche: ['search'],
  lupe: ['search', 'zoom'],
  einstellungen: ['settings', 'cog', 'gear'],
  zahnrad: ['cog', 'settings'],
  person: ['user', 'person'],
  nutzer: ['user'],
  menschen: ['users', 'people'],
  gruppe: ['users', 'group'],
  einkauf: ['shopping', 'cart'],
  warenkorb: ['shopping-cart', 'cart'],
  tasche: ['bag'],
  geld: ['money', 'banknote', 'coins', 'euro'],
  euro: ['euro'],
  musik: ['music'],
  note: ['music'],
  video: ['video', 'film'],
  film: ['film', 'clapperboard'],
  buch: ['book'],
  schule: ['school', 'graduation'],
  arbeit: ['briefcase', 'work'],
  koffer: ['briefcase', 'luggage'],
  reise: ['plane', 'travel', 'luggage'],
  flugzeug: ['plane'],
  auto: ['car'],
  fahrrad: ['bike', 'bicycle'],
  zug: ['train'],
  bus: ['bus'],
  schiff: ['ship'],
  sonne: ['sun'],
  mond: ['moon'],
  wolke: ['cloud'],
  regen: ['rain', 'umbrella'],
  schnee: ['snow', 'snowflake'],
  wetter: ['weather', 'cloud', 'sun'],
  blitz: ['zap', 'lightning'],
  feuer: ['flame', 'fire'],
  wasser: ['droplet', 'water'],
  baum: ['tree'],
  blume: ['flower'],
  blatt: ['leaf'],
  pflanze: ['sprout', 'plant', 'leaf'],
  tier: ['animal', 'pet'],
  hund: ['dog'],
  katze: ['cat'],
  vogel: ['bird'],
  fisch: ['fish'],
  essen: ['utensils', 'food'],
  kaffee: ['coffee'],
  tasse: ['cup', 'coffee'],
  pizza: ['pizza'],
  kuchen: ['cake'],
  geburtstag: ['cake', 'party', 'gift'],
  geschenk: ['gift'],
  party: ['party'],
  wein: ['wine'],
  bier: ['beer'],
  glocke: ['bell'],
  schloss: ['lock'],
  schlüssel: ['key'],
  schild: ['shield'],
  sicherheit: ['shield', 'lock'],
  daumen: ['thumbs'],
  lächeln: ['smile'],
  gesicht: ['smile', 'face'],
  hand: ['hand'],
  auge: ['eye'],
  ohr: ['ear'],
  sprechblase: ['message'],
  nachricht: ['message', 'mail'],
  chat: ['message', 'chat'],
  teilen: ['share'],
  herunterladen: ['download'],
  hochladen: ['upload'],
  drucker: ['printer'],
  computer: ['computer', 'monitor', 'laptop'],
  bildschirm: ['monitor', 'screen'],
  laptop: ['laptop'],
  wlan: ['wifi'],
  internet: ['globe', 'wifi'],
  welt: ['globe', 'earth'],
  erde: ['earth', 'globe'],
  diagramm: ['chart'],
  statistik: ['chart'],
  ordner: ['folder'],
  datei: ['file'],
  dokument: ['file', 'document'],
  papierkorb: ['trash'],
  löschen: ['trash'],
  stift: ['pen', 'pencil'],
  schreiben: ['pen', 'pencil'],
  pinsel: ['brush'],
  farbe: ['palette', 'paint'],
  lampe: ['lamp', 'lightbulb'],
  idee: ['lightbulb', 'idea'],
  ziel: ['target', 'goal'],
  flagge: ['flag'],
  pokal: ['trophy'],
  preis: ['trophy', 'award', 'tag'],
  krone: ['crown'],
  rakete: ['rocket'],
  werkzeug: ['wrench', 'hammer', 'tool'],
  hammer: ['hammer'],
  gesundheit: ['heart-pulse', 'health', 'medical'],
  arzt: ['stethoscope', 'medical'],
  sport: ['dumbbell', 'sport', 'ball'],
  ball: ['ball'],
  spiel: ['gamepad', 'game', 'dice'],
  würfel: ['dice'],
  info: ['info'],
  hilfe: ['help', 'circle-help'],
  frage: ['help', 'question'],
  warnung: ['alert', 'warning', 'triangle-alert'],
  start: ['play'],
  pause: ['pause'],
  lautsprecher: ['speaker', 'volume'],
  mikrofon: ['mic'],
  kopfhörer: ['headphones'],
  kreis: ['circle'],
  quadrat: ['square'],
  dreieck: ['triangle'],
  zuhören: ['ear', 'headphones'],
  wohnung: ['building', 'house'],
  gebäude: ['building'],
  laden: ['store', 'shop'],
  geschäft: ['store', 'briefcase'],
  bank: ['landmark', 'bank'],
  kirche: ['church'],
  krankenhaus: ['hospital'],
  baby: ['baby'],
  kind: ['baby', 'child'],
}

/** Whether an icon answers a search: by its name or a tag, in English, or by a German word that stands for one. */
export function iconMatches(entry: IconEntry, needle: string): boolean {
  if (!needle) return true
  const hit = (word: string) => entry.name.includes(word) || entry.tags.some((tag) => tag.includes(word))
  if (hit(needle) || iconLabel(entry.name).toLocaleLowerCase().includes(needle)) return true
  if (needle.length < 3) return false
  // German words stand for whole English words: "auto" is a car, not the "car" in "cards".
  const whole = (word: string) => entry.name === word || entry.name.split('-').includes(word) || entry.tags.some((tag) => tag === word || tag.split(/[\s-]/).includes(word))
  return Object.entries(GERMAN).some(([german, english]) => german.startsWith(needle) && english.some(whole))
}

/** The icons for a search: those with the word in their name first, then those with it in a tag. */
export function searchIcons(entries: IconEntry[], needle: string): IconEntry[] {
  if (!needle) return entries
  const found = entries.filter((entry) => iconMatches(entry, needle))
  const rank = (entry: IconEntry) => (entry.name === needle ? 0 : entry.name.startsWith(needle) ? 1 : entry.name.includes(needle) ? 2 : 3)
  return found.map((entry, index) => ({ entry, index })).sort((a, b) => rank(a.entry) - rank(b.entry) || a.index - b.index).map((one) => one.entry)
}
