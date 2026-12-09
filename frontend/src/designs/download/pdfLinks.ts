/**
 * Links of elements in the print PDF: a link annotation over each linked element's box (the box around
 * it, when it is turned). Web and mail addresses open, a page of the design jumps to its sheet when that page is in
 * the file; a link to a page left out of the file is left out too.
 */
import { PDFName, PDFString, type PDFDocument, type PDFPage } from 'pdf-lib'

import type { Page } from '../model'
import { linkOf, linkTarget, pdfRect } from '../workbench/links'
import { visible, type Size } from './render'

export function addPdfLinks(pdf: PDFDocument, sheets: PDFPage[], pages: Page[], size: Size, margin: number): number {
  let added = 0
  pages.forEach((page, at) => {
    const sheet = sheets[at]
    if (!sheet) return
    for (const element of visible(page, size)) {
      const target = linkTarget(linkOf(element), pages)
      if (!target) continue
      const rect = pdfRect(element, size, margin)
      if (!rect) continue
      const action =
        target.kind === 'page'
          ? { Dest: [sheets[target.index].ref, PDFName.of('Fit')] }
          : { A: { Type: 'Action', S: 'URI', URI: PDFString.of(target.url) } }
      const annotation = pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], ...action })
      sheet.node.addAnnot(pdf.context.register(annotation))
      added++
    }
  })
  return added
}
