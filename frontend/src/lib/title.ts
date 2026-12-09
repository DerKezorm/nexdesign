import { useEffect } from 'react'

/** The browser tab says where one is: "Ideen · nexdesign" instead of "nexdesign" on every page. */
export function pageTitle(text: string | null | undefined): string {
  const name = (text ?? '').trim()
  return name ? `${name} · nexdesign` : 'nexdesign'
}

export function useTitle(text: string | null | undefined): void {
  useEffect(() => {
    document.title = pageTitle(text)
  }, [text])
}
