/** The two shipped languages have the same keys, the same placeholders, and no dashes as pauses. */

import { NEXUI_TEXTS } from '../vendor/nexui'
import deOwn from './de.json'
import enOwn from './en.json'
import fr from './fr.json'
import oidcFr from './oidc.fr.json'
import oidcEn from '../vendor/nexoidc/oidc.en.json'

// nexdesign's own texts, as the app ships them.
const de = deOwn
const en = enOwn

function flat(tree: Record<string, unknown>, prefix = ''): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, value] of Object.entries(tree)) {
    if (value && typeof value === 'object') for (const [k, v] of flat(value as Record<string, unknown>, `${prefix}${key}.`)) out.set(k, v)
    else out.set(prefix + key, String(value))
  }
  return out
}

const german = flat(de)
const english = flat(en)

describe('shipped languages', () => {
  it('have exactly the same keys', () => {
    expect([...german.keys()].filter((key) => !english.has(key))).toEqual([])
    expect([...english.keys()].filter((key) => !german.has(key))).toEqual([])
  })

  it('use the same placeholders for each key', () => {
    const holes = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort()
    const different = [...german].filter(([key, text]) => JSON.stringify(holes(text)) !== JSON.stringify(holes(english.get(key) ?? '')))
    expect(different.map(([key]) => key)).toEqual([])
  })

  it('never pause with a dash', () => {
    const dashed = [...german, ...english].filter(([, text]) => /[–—]/.test(text))
    expect(dashed.map(([key]) => key)).toEqual([])
  })

  it('say trash in English, never bin', () => {
    expect([...english].filter(([, text]) => /\bbins?\b/i.test(text)).map(([key, text]) => `${key}: ${text}`)).toEqual([])
    // nexdesign has no trash of its own in section 1; the rule waits for the first sentence that needs it.
  })

  it('count with figures throughout the backup line, never a figure next to a word', () => {
    for (const key of ['server.countAccounts_one']) {
      expect(german.get(key), key).toContain('{{count}}')
      expect(english.get(key), key).toContain('{{count}}')
    }
  })

  it('call the program version Version in German', () => {
    // The page "Über nexdesign" speaks with the ui kit's words (AboutPage); nexdesign's own say the same.
    expect(NEXUI_TEXTS.de.aboutVersion).toBe('Version')
    expect(NEXUI_TEXTS.de.updatesCurrent).toBe('Das ist die neueste Version.')
    expect(german.get('about.version')).toBe('Version')
    // "Fassungen" of a design are no program versions: the sentences about backups and space and the button of the
    // workbench name them, and so do the side part and the band of the version history.
    const designVersions = new Set(['server.backupHolds', 'server.space.text', 'workbench.versions'])
    const own = (key: string) => designVersions.has(key) || key.startsWith('workbench.history.')
    expect([...german].filter(([key, text]) => /Fassung/.test(text) && !own(key))).toEqual([])
  })

  it('spell English the American way', () => {
    const british =
      /\b(colour|centre|centred|licence|grey|favourite|favour|honour|neighbour|harbour|flavour|theatre|metre|litre|jewellery|catalogue|analogue|programme|cancelled|cancelling|travelled|travelling)|\b(organi|recogni|reali|customi|apologi|prioriti|summari|minimi|maximi|optimi|visuali|normali|synchroni|authori|initiali|finali|personali|speciali|emphasi|categori|memori|standardi|utili|digiti|centrali|stabili|symboli|characteri|criti|harmoni|moderni|anonymi|saniti)s(e|es|ed|ing|ation|ations)\b/i
    // The verbs in -ise are caught by their stem, so words that only look alike pass.
    expect(['Realise it', 'organised', 'Optimisation', 'analogue clock'].filter((text) => !british.test(text))).toEqual([])
    expect(['realistic', 'Rise', 'promise', 'otherwise', 'exercise', 'turquoise', 'organize'].filter((text) => british.test(text))).toEqual([])
    expect([...english].filter(([, text]) => british.test(text)).map(([key, text]) => `${key}: ${text}`)).toEqual([])
  })

  it('use one German word for one thing', () => {
    // Deckkraft, not Transparenz; Vorlagen, not Galerie; Sicherung, not Backup; waagerecht with an e.
    const replaced = /Transparenz|Galerie|Backup|waagrecht/i
    expect([...german].filter(([, text]) => replaced.test(text)).map(([key, text]) => `${key}: ${text}`)).toEqual([])
    // "Speichern" keeps the state on the server; "sichern" only makes a file or a copy of it. "sichere" before a noun
    // is the adjective ("eine sichere Verbindung"), not the verb.
    const securing = /\b(?:[Ss]ichern|[Ss]icherst|[Ss]ichert|gesichert)\b|\b[Ss]ichere\b(?!\s+[A-ZÄÖÜ])/
    expect(['Sichere den Stand.', 'Das Design wird gesichert.', 'sichert alles', 'Jetzt sichern'].filter((text) => !securing.test(text))).toEqual([])
    expect(['eine sichere Verbindung', 'Sicherung', 'sicher', 'Sicherheit'].filter((text) => securing.test(text))).toEqual([])
    const keeping = [...german].filter(([, text]) => securing.test(text) && !/Datei|Kopie/.test(text))
    expect(keeping.map(([key, text]) => `${key}: ${text}`)).toEqual([])
  })

  it('never speak of boards, spaces or another app', () => {
    // nexdesign has no areas of its own; nextasks' areas ("Bereiche und Listen" in its card) are nextasks' word.
    const foreign = [...german, ...english].filter(([key, text]) => /\bboards?\b|Whiteboard|nexcanvas/i.test(text) || (/\bBereich/i.test(text) && !key.startsWith('nextasks.')))
    expect(foreign.map(([key, text]) => `${key}: ${text}`)).toEqual([])
  })
})

/**
 * French ships too, translated by a person who speaks it. It holds every key of the English file, so nothing falls back to
 * English unseen; the words of the sign-in module come in `oidc.fr.json` beside it, in the shape of the module's own files.
 */
describe('French', () => {
  const french = flat(fr)
  const holes = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort()
  const tags = (text: string) => [...text.matchAll(/<\/?(\w+)>/g)].map((m) => m[0]).sort()

  it('has exactly the keys of English', () => {
    expect([...english.keys()].filter((key) => !french.has(key))).toEqual([])
    expect([...french.keys()].filter((key) => !english.has(key))).toEqual([])
  })

  it('uses the placeholders and the markup of English for each key', () => {
    const differ = (pick: (text: string) => string[]) =>
      [...french].filter(([key, text]) => JSON.stringify(pick(text)) !== JSON.stringify(pick(english.get(key) ?? ''))).map(([key]) => key)
    expect(differ(holes)).toEqual([])
    expect(differ(tags)).toEqual([])
  })

  it('never pauses with a dash', () => {
    expect([...french].filter(([, text]) => /[–—]/.test(text)).map(([key]) => key)).toEqual([])
  })

  it('has every word of the sign-in module, with its placeholders', () => {
    const module = flat(oidcEn)
    const words = flat(oidcFr)
    expect([...module.keys()].filter((key) => !words.has(key))).toEqual([])
    expect([...words.keys()].filter((key) => !module.has(key))).toEqual([])
    expect([...words].filter(([key, text]) => JSON.stringify(holes(text)) !== JSON.stringify(holes(module.get(key) ?? ''))).map(([key]) => key)).toEqual([])
  })
})
