/**
 * A drawing error stays in its part of the page: instead of a white page the part shows what happened and the way on
 * (``fallback``). One around the whole app, one around the workbench.
 */
import { TriangleAlert } from 'lucide-react'
import { Component, useEffect, useRef, type ErrorInfo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** ``onCrash`` hears of it before the part that failed is taken down (its effects end after it). */
type Props = { fallback: (error: unknown) => ReactNode; children: ReactNode; onCrash?: () => void }

export class ErrorBoundary extends Component<Props, { error: unknown; failed: boolean }> {
  state = { error: null as unknown, failed: false }

  static getDerivedStateFromError(error: unknown) {
    return { error, failed: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    this.props.onCrash?.()
    console.error(error, info.componentStack)
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback(this.state.error) : this.props.children
  }
}

/** The page of a part that could not be drawn: what happened in one sentence, "Neu laden", and more ways if given. */
export function CrashPage({ title, text, children, testId = 'crash' }: { title?: string; text?: string; children?: ReactNode; testId?: string }) {
  const { t } = useTranslation()
  // The focus goes to what happened, so a screen reader starts there and the keyboard reaches the ways on.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink-950 p-6" data-testid={testId}>
      <div className="flex max-w-[460px] flex-col items-center gap-3 rounded-[16px] border border-ink-700 bg-ink-850 px-10 py-9 text-center">
        <TriangleAlert className="h-8 w-8 text-accent-400" strokeWidth={1.6} aria-hidden />
        <h1 ref={heading} tabIndex={-1} className="m-0 text-lg font-bold text-mist-100 outline-none">
          {title ?? t('crash.title')}
        </h1>
        <p className="m-0 text-sm leading-normal text-mist-400" role="alert" data-testid={`${testId}-text`}>
          {text ?? t('crash.text')}
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {children}
          <button type="button" className="nn-btn nn-btn-accent" onClick={() => window.location.reload()} data-testid="crash-reload">
            {t('crash.reload')}
          </button>
        </div>
      </div>
    </div>
  )
}
