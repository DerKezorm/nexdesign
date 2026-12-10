/**
 * Typing on the surface: over a text field lies an editable copy
 * of its text, turned and scaled like the field. What the person types goes into the field at once; formatting a
 * marked part changes only that part. The browser's spell check marks words only here, while typing; the surface
 * and every export never show it. Pasted text arrives as plain text in the formatting at the cursor. The text
 * is set as text, never as markup.
 */
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import type { Element } from '../model'
import { fontStack } from '../render/assets'
import { cssPaint, isGradient } from '../render/paint'
import { cssEffect, listFields, listKind, nextList, normalize, plainText, resolved, spliceParagraphs, styleAll, styleAt, styleRange, textOf, type Paragraph, type TextFields, type TextStyle } from '../render/text'
import { CANVA_FAMILIES, isCanva, readCanva } from './canva'
import { loadedFamilies } from './fontData'
import type { View } from './view'

export type TextSelection = { start: number; end: number; text: string; style: TextStyle }
export type TextEditorHandle = {
  /** Formatting for the marked part, or the whole field when nothing is marked. */
  style: (change: TextStyle) => void
  /** "Liste" for the paragraphs of the cursor or the marked part. */
  list: () => void
  selection: () => TextSelection | null
}

function css(style: Required<TextStyle>, letterSpacing: number): Partial<CSSStyleDeclaration> {
  const out: Partial<CSSStyleDeclaration> = {
    fontFamily: fontStack(style.font),
    fontSize: `${style.size}px`,
    fontWeight: style.bold ? '700' : '400',
    fontStyle: style.italic ? 'italic' : 'normal',
    textDecoration: [style.underline ? 'underline' : '', style.strike ? 'line-through' : ''].filter(Boolean).join(' ') || 'none',
    letterSpacing: `${letterSpacing / 100}em`,
  }
  if (isGradient(style.color)) {
    out.backgroundImage = cssPaint(style.color)
    out.color = 'transparent'
    ;(out as Record<string, string>).webkitBackgroundClip = 'text'
    out.backgroundClip = 'text'
  } else out.color = cssPaint(style.color)
  return out
}

function build(root: HTMLElement, fields: TextFields): void {
  root.textContent = ''
  for (const paragraph of fields.paragraphs) {
    const block = document.createElement('div')
    const first = paragraph.runs.length ? resolved(paragraph.runs[0], fields.style) : fields.style
    block.style.fontSize = `${first.size}px`
    if (paragraph.list) block.dataset.list = '1'
    if (paragraph.list && paragraph.numbered) block.dataset.numbered = '1'
    if (!paragraph.runs.length) block.appendChild(document.createElement('br'))
    for (const run of paragraph.runs) {
      const span = document.createElement('span')
      const own: TextStyle = { ...run }
      delete (own as Record<string, unknown>).text
      span.dataset.s = JSON.stringify(own)
      Object.assign(span.style, css(resolved(run, fields.style), fields.letterSpacing))
      span.textContent = run.text
      block.appendChild(span)
    }
    root.appendChild(block)
  }
}

function styleOfNode(node: Node, stop: Node): TextStyle {
  let at: Node | null = node.parentNode
  while (at && at !== stop) {
    if (at instanceof HTMLElement && at.dataset.s) {
      try {
        return JSON.parse(at.dataset.s) as TextStyle
      } catch {
        return {}
      }
    }
    at = at.parentNode
  }
  return {}
}

/** The paragraphs of the editable copy (or of a piece cut from it). */
function parse(root: Node): Paragraph[] {
  const out: Paragraph[] = []
  let loose: Paragraph | null = null
  const collect = (node: Node, into: Paragraph, stop: Node) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    let text = walker.nextNode()
    while (text) {
      const value = (text.nodeValue ?? '').replace(/[\r\n]/g, '').replace(/\u00a0/g, ' ')
      if (value) into.runs.push({ ...styleOfNode(text, stop), text: value })
      text = walker.nextNode()
    }
  }
  root.childNodes.forEach((node) => {
    if (node instanceof HTMLElement && (node.tagName === 'DIV' || node.tagName === 'P')) {
      loose = null
      const paragraph: Paragraph = { runs: [], ...(node.dataset.list === '1' ? listFields(node.dataset.numbered === '1' ? 'number' : 'bullet') : {}) }
      collect(node, paragraph, root)
      out.push(paragraph)
    } else if (!(node instanceof HTMLElement && node.tagName === 'BR' && !loose)) {
      if (!loose) {
        loose = { runs: [] }
        out.push(loose)
      }
      if (node.nodeType === Node.TEXT_NODE) {
        const value = (node.nodeValue ?? '').replace(/[\r\n]/g, '').replace(/\u00a0/g, ' ')
        if (value) loose.runs.push({ text: value })
      } else collect(node, loose, root)
    }
  })
  return out.length ? normalize(out) : [{ runs: [] }]
}

function offsetOf(root: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange()
  range.setStart(root, 0)
  range.setEnd(node, offset)
  const piece = document.createElement('div')
  piece.appendChild(range.cloneContents())
  return plainText(parse(piece)).length
}

function place(root: HTMLElement, target: number): { node: Node; offset: number } {
  let left = target
  const blocks = Array.from(root.children)
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
    let text = walker.nextNode()
    let last: Node | null = null
    while (text) {
      const length = (text.nodeValue ?? '').length
      if (left <= length) return { node: text, offset: left }
      left -= length
      last = text
      text = walker.nextNode()
    }
    if (left === 0) return last ? { node: last, offset: (last.nodeValue ?? '').length } : { node: block, offset: 0 }
    left -= 1
  }
  const end = blocks[blocks.length - 1] ?? root
  return { node: end, offset: end.childNodes.length }
}

export const TextEditor = forwardRef<
  TextEditorHandle,
  {
    element: Element
    view: View
    onChange: (fields: Pick<TextFields, 'paragraphs' | 'style'>) => void
    onSelection: (selection: TextSelection | null) => void
    onDone: () => void
    /** Tab and Shift+Tab in a table cell: to the next or the cell before. */
    onTab?: (back: boolean) => void
    /** Something from Canva was pasted into the field (the design gets its mark). */
    onCanva?: () => void
  }
>(function TextEditor({ element, view, onChange, onSelection, onDone, onTab, onCanva }, handle) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const fields = useRef<TextFields>(textOf(element))
  const range = useRef<{ start: number; end: number }>({ start: 0, end: 0 })
  const live = textOf(element)
  // The field's own settings (alignment, spacing) come from outside; the text from here.
  fields.current = { ...live, paragraphs: fields.current.paragraphs, style: fields.current.style }

  const report = () => {
    const box = root.current
    if (!box) return
    const { start, end } = range.current
    const all = plainText(fields.current.paragraphs)
    onSelection({ start, end, text: all.slice(start, end), style: styleAt(fields.current.paragraphs, fields.current.style, start, Math.max(end, start + 1)) })
  }

  const restore = () => {
    const box = root.current
    if (!box) return
    const selection = window.getSelection()
    if (!selection) return
    const a = place(box, range.current.start)
    const b = place(box, range.current.end)
    const next = document.createRange()
    next.setStart(a.node, a.offset)
    next.setEnd(b.node, b.offset)
    selection.removeAllRanges()
    selection.addRange(next)
  }

  const rebuild = () => {
    const box = root.current
    if (!box) return
    build(box, fields.current)
    box.focus({ preventScroll: true })
    restore()
  }

  useLayoutEffect(() => {
    const box = root.current
    if (!box) return
    build(box, fields.current)
    box.focus({ preventScroll: true })
    const length = plainText(fields.current.paragraphs).length
    range.current = { start: length, end: length }
    restore()
    report()
    try {
      document.execCommand('defaultParagraphSeparator', false, 'div')
    } catch {
      // Older browsers: divs anyway.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const track = () => {
      const box = root.current
      const selection = window.getSelection()
      if (!box || !selection || !selection.rangeCount) return
      const current = selection.getRangeAt(0)
      if (!box.contains(current.startContainer) || !box.contains(current.endContainer)) return
      const a = offsetOf(box, current.startContainer, current.startOffset)
      const b = offsetOf(box, current.endContainer, current.endOffset)
      range.current = { start: Math.min(a, b), end: Math.max(a, b) }
      report()
    }
    document.addEventListener('selectionchange', track)
    return () => document.removeEventListener('selectionchange', track)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const push = () => onChange({ paragraphs: fields.current.paragraphs, style: fields.current.style })

  useImperativeHandle(handle, () => ({
    style: (change) => {
      const { start, end } = range.current
      if (end > start) fields.current = { ...fields.current, paragraphs: styleRange(fields.current.paragraphs, start, end, change) }
      else fields.current = { ...fields.current, ...styleAll(fields.current, change) }
      rebuild()
      push()
      report()
    },
    list: () => {
      const { start, end } = range.current
      let offset = 0
      const touched: number[] = []
      fields.current.paragraphs.forEach((paragraph, index) => {
        const length = paragraph.runs.reduce((sum, run) => sum + run.text.length, 0)
        if (offset <= end && offset + length >= start) touched.push(index)
        offset += length + 1
      })
      const kind = nextList(touched.map((index) => listKind(fields.current.paragraphs[index])))
      fields.current = {
        ...fields.current,
        paragraphs: fields.current.paragraphs.map((paragraph, index) => (touched.includes(index) ? { runs: paragraph.runs, ...listFields(kind) } : paragraph)),
      }
      rebuild()
      push()
    },
    selection: () => {
      const { start, end } = range.current
      return { start, end, text: plainText(fields.current.paragraphs).slice(start, end), style: styleAt(fields.current.paragraphs, fields.current.style, start, Math.max(end, start + 1)) }
    },
  }))

  const s = view.scale
  const left = view.x + element.x * s
  const top = view.y + element.y * s
  const w = element.width
  const h = element.height
  const effect = live.effect
  // Letters typed outside a formatted piece take the field's own formatting.
  const base = css(live.style, live.letterSpacing) as Record<string, string>
  const baseStyle: CSSProperties = {
    fontFamily: base.fontFamily,
    fontSize: base.fontSize,
    fontWeight: base.fontWeight as CSSProperties['fontWeight'],
    fontStyle: base.fontStyle,
    textDecoration: base.textDecoration,
    letterSpacing: base.letterSpacing,
    color: base.color,
    ...(base.backgroundImage ? { backgroundImage: base.backgroundImage, WebkitBackgroundClip: 'text', backgroundClip: 'text' } : {}),
    // The effect as near as CSS comes, and capitals as shown while the typed text stays as it is.
    ...cssEffect(effect, live.style.color, live.style.size),
    ...(live.caps ? { textTransform: 'uppercase' as const } : {}),
  }
  return (
    <div
      ref={root}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      role="textbox"
      aria-multiline="true"
      aria-label={t('rest.keys.items.editText')}
      data-testid="text-editor"
      className="nd-text-editor absolute top-0 left-0 outline-none"
      style={{
        ...baseStyle,
        width: w,
        minHeight: h,
        transformOrigin: '0 0',
        transform: `translate(${left}px, ${top}px) scale(${s}) translate(${w / 2}px, ${h / 2}px) rotate(${element.rotation || 0}deg) translate(${-w / 2}px, ${-h / 2}px)`,
        textAlign: live.align === 'justify' ? 'justify' : live.align,
        lineHeight: String(live.lineHeight),
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
        caretColor: '#84cc16',
        backgroundColor: effect?.type === 'box' ? effect.color : undefined,
        borderRadius: effect?.type === 'box' ? effect.radius : undefined,
        cursor: 'text',
      }}
      onInput={() => {
        const box = root.current
        if (!box) return
        fields.current = { ...fields.current, paragraphs: parse(box) }
        push()
      }}
      onPaste={(event) => {
        // Only plain text, in the formatting at the cursor.
        event.preventDefault()
        // Text from Canva keeps its formatting and its fonts.
        const html = event.clipboardData.getData('text/html')
        const canva = isCanva(html) ? readCanva(html, null, loadedFamilies() ?? CANVA_FAMILIES) : null
        if (canva && canva.paragraphs.length) {
          const { start, end } = range.current
          const next = spliceParagraphs(fields.current.paragraphs, start, end, canva.paragraphs)
          fields.current = { ...fields.current, paragraphs: next.paragraphs }
          range.current = { start: next.caret, end: next.caret }
          rebuild()
          push()
          report()
          onCanva?.()
          return
        }
        const text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
        const lines = text.split('\n')
        lines.forEach((line, index) => {
          if (index > 0) document.execCommand('insertParagraph')
          if (line) document.execCommand('insertText', false, line)
        })
      }}
      onDrop={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        event.stopPropagation()
        const mod = event.ctrlKey || event.metaKey
        const key = event.key.toLowerCase()
        if (event.key === 'Escape') {
          event.preventDefault()
          onDone()
          return
        }
        if (event.key === 'Tab' && onTab) {
          event.preventDefault()
          onTab(event.shiftKey)
          return
        }
        if (event.key === 'Enter' && event.shiftKey) {
          event.preventDefault()
          document.execCommand('insertParagraph')
          return
        }
        if (mod && (key === 'b' || key === 'i' || key === 'u')) {
          event.preventDefault()
          const which = key === 'b' ? 'bold' : key === 'i' ? 'italic' : 'underline'
          const now = styleAt(fields.current.paragraphs, fields.current.style, range.current.start, Math.max(range.current.end, range.current.start + 1))
          const { start, end } = range.current
          const change: TextStyle = { [which]: !now[which] }
          if (end > start) fields.current = { ...fields.current, paragraphs: styleRange(fields.current.paragraphs, start, end, change) }
          else fields.current = { ...fields.current, ...styleAll(fields.current, change) }
          rebuild()
          push()
          report()
        }
      }}
      onPointerDown={(event) => event.stopPropagation()}
    />
  )
})
