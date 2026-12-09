/** What the places of the designs share: what is dragged, and which folder is open. */
import { useLocation } from 'react-router-dom'

export const DRAG_DESIGN = 'application/x-nexdesign-design'
export const DRAG_FOLDER = 'application/x-nexdesign-folder'

/** The folder open in the page, if any (for "Neues Design" there). */
export function useOpenFolder(): string | null {
  const { pathname } = useLocation()
  const match = /^\/folder\/([^/]+)/.exec(pathname)
  return match ? decodeURIComponent(match[1]) : null
}

