/**
 * The keyboard shortcuts of the workbench and of presenting, as `Workbench.tsx` (its key handler, the surface) and
 * `Present.tsx` know them; the dialog "Tastenkürzel" lists them. A shortcut is one or more ways to press it, each a list
 * of keys: ``mod`` is Ctrl (⌘ on a Mac), the other words are named keys, single characters are pressed as they are.
 */

export type KeyName = 'mod' | 'shift' | 'alt' | 'enter' | 'esc' | 'del' | 'space' | 'arrows' | 'left' | 'right' | 'wheel' | 'click' | 'drag' | 'hover' | 'digits'
export type Shortcut = { id: string; ways: (KeyName | string)[][] }
export type ShortcutGroup = { id: 'general' | 'elements' | 'arrange' | 'view' | 'present'; items: Shortcut[] }

export const SHORTCUTS: ShortcutGroup[] = [
  {
    id: 'general',
    items: [
      { id: 'undo', ways: [['mod', 'Z']] },
      { id: 'redo', ways: [['mod', 'shift', 'Z'], ['mod', 'Y']] },
      { id: 'find', ways: [['mod', 'F']] },
      { id: 'shortcuts', ways: [['?']] },
    ],
  },
  {
    id: 'elements',
    items: [
      { id: 'copy', ways: [['mod', 'C']] },
      { id: 'cut', ways: [['mod', 'X']] },
      { id: 'paste', ways: [['mod', 'V']] },
      { id: 'duplicate', ways: [['mod', 'D']] },
      { id: 'selectAll', ways: [['mod', 'A']] },
      { id: 'addToSelection', ways: [['shift', 'click']] },
      { id: 'delete', ways: [['del']] },
      { id: 'deselect', ways: [['esc']] },
      { id: 'editText', ways: [['enter']] },
      { id: 'nudge', ways: [['arrows']] },
      { id: 'nudgeMore', ways: [['shift', 'arrows']] },
      { id: 'copyStyle', ways: [['mod', 'alt', 'C']] },
      { id: 'pasteStyle', ways: [['mod', 'alt', 'V']] },
      { id: 'lock', ways: [['alt', 'shift', 'L']] },
      { id: 'comment', ways: [['mod', 'alt', 'N']] },
      { id: 'addText', ways: [['T']] },
      { id: 'addRect', ways: [['R']] },
      { id: 'addCircle', ways: [['C']] },
      { id: 'addLine', ways: [['L']] },
    ],
  },
  {
    id: 'arrange',
    items: [
      { id: 'group', ways: [['mod', 'G']] },
      { id: 'ungroup', ways: [['mod', 'shift', 'G']] },
      { id: 'forward', ways: [['mod', ']']] },
      { id: 'backward', ways: [['mod', '[']] },
      { id: 'front', ways: [['mod', 'shift', ']']] },
      { id: 'back', ways: [['mod', 'shift', '[']] },
      { id: 'distances', ways: [['alt', 'hover']] },
    ],
  },
  {
    id: 'view',
    items: [
      { id: 'zoomIn', ways: [['mod', '+']] },
      { id: 'zoomOut', ways: [['mod', '-']] },
      { id: 'fit', ways: [['mod', '0']] },
      { id: 'zoomWheel', ways: [['mod', 'wheel']] },
      { id: 'pan', ways: [['space', 'drag']] },
    ],
  },
  {
    id: 'present',
    items: [
      { id: 'next', ways: [['right'], ['space'], ['N']] },
      { id: 'previous', ways: [['left'], ['P']] },
      { id: 'jump', ways: [['digits', 'enter']] },
      { id: 'black', ways: [['B']] },
      { id: 'white', ways: [['W']] },
      { id: 'laser', ways: [['L']] },
      { id: 'end', ways: [['esc']] },
    ],
  },
]

const NAMED = new Set<string>(['mod', 'shift', 'alt', 'enter', 'esc', 'del', 'space', 'arrows', 'left', 'right', 'wheel', 'click', 'drag', 'hover', 'digits'])

/** How a key reads: Mac symbols for the modifiers on a Mac, else the word of the language (``word``). */
export function keyLabel(key: string, mac: boolean, word: (name: KeyName) => string): string {
  if (!NAMED.has(key)) return key
  if (mac && key === 'mod') return '⌘'
  if (mac && key === 'alt') return '⌥'
  if (mac && key === 'shift') return '⇧'
  if (key === 'left') return '←'
  if (key === 'right') return '→'
  return word(key as KeyName)
}

/** Whether a key press asks for the shortcuts: "?" (Shift+ß on German keyboards, Shift+/ on English ones) or Shift+7,
 * which gives "/" on German keyboards. */
export function asksForShortcuts(event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false
  return event.key === '?' || (event.shiftKey && event.key === '/')
}

/** A shortcut as a short text for a tooltip: "Strg+F" (the words of the language joined with +), "⌘F" on a Mac. */
export function shortcutText(keys: (KeyName | string)[], mac: boolean, word: (name: KeyName) => string): string {
  return keys.map((key) => keyLabel(key, mac, word)).join(mac ? '' : '+')
}

/** Whether a key press asks for "Suchen und ersetzen": Ctrl+F (⌘F on a Mac), by the letter, never with Alt (AltGr). */
export function asksForFind(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'f'
}

/** What takes keys of its own when it has the focus: a key pressed there belongs to it, not to the workbench. */
const CONTROLS = [
  'button', 'a[href]', 'input', 'select', 'textarea', 'summary', 'iframe', '[contenteditable]:not([contenteditable="false"])',
  ...['button', 'link', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'tab', 'checkbox', 'radio', 'switch', 'slider', 'spinbutton', 'combobox', 'listbox', 'menu', 'menubar', 'textbox', 'tree', 'treeitem', 'grid', 'gridcell', 'dialog', 'alertdialog', 'toolbar'].map((role) => `[role="${role}"]`),
].join(', ')

/**
 * Whether a key without Ctrl, ⌘ or Alt (T, Entf, the arrows, Enter …) may act on the workbench: only while the focus is
 * on the surface (`data-surface`) or on nothing one can work with. A focused button, link, field, menu or the like keeps
 * its keys, so typing after a click on a name adds nothing and Entf deletes nothing. A control on the surface itself (a
 * comment's mark, the floating bar) keeps Enter and Space; the other keys still act on what is chosen.
 */
export function plainKeysFree(focused: EventTarget | null, key = ''): boolean {
  if (!(focused instanceof Element)) return true
  const surface = focused.closest('[data-surface]')
  if (!surface) return !focused.closest(CONTROLS)
  const control = focused.closest(CONTROLS)
  return !(control && control !== surface && surface.contains(control) && (key === 'Enter' || key === ' '))
}
