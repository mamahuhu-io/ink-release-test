import { formatShortcutDisplay } from '../hooks/appCommandCatalog'
import { translate, type AppLocale } from '../lib/i18n'
import type { ReactNode } from 'react'

interface EditorStartupFallbackProps {
  activeTabPath: string | null
  isDocumentContentLoading?: boolean
  locale?: AppLocale
  showAIChat?: boolean
  aiWorkspaceSurface?: ReactNode
}

function LoadingBreadcrumb({ activeTabPath, locale = 'en' }: EditorStartupFallbackProps) {
  const filename = activeTabPath?.split(/[/\\]/).pop()
  return (
    <div className="flex h-[52px] shrink-0 items-center gap-3 px-4 text-xs text-muted-foreground" aria-busy="true">
      {filename && <span className="truncate">{filename}</span>}
      {filename && <span role="status" className="startup-loading-hint shrink-0">{translate(locale, 'pulse.loading')}</span>}
    </div>
  )
}

function EmptyEditor({ locale = 'en' }: { locale?: AppLocale }) {
  const quickOpen = formatShortcutDisplay({ display: '⌘P' })
  const newDocument = formatShortcutDisplay({ display: '⌘N' })
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div aria-hidden="true" data-tauri-drag-region className="h-[52px] shrink-0" />
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-muted-foreground">
        <p className="m-0 text-[15px]">{translate(locale, 'document.empty')}</p>
        <span className="text-xs text-muted-foreground">
          {translate(locale, 'editor.empty.shortcuts', { quickOpen, newNote: newDocument })}
        </span>
      </div>
    </div>
  )
}

export function EditorStartupFallback(props: EditorStartupFallbackProps) {
  const showEmpty = !props.isDocumentContentLoading && props.activeTabPath === null
  return (
    <div className="editor flex min-h-0 flex-col overflow-hidden bg-background text-foreground" data-testid="editor-module-loading">
      {showEmpty ? <EmptyEditor locale={props.locale} /> : <LoadingBreadcrumb {...props} />}
      {props.showAIChat ? props.aiWorkspaceSurface : null}
    </div>
  )
}
