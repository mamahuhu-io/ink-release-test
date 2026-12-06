import type { FileEntry, GitCommit } from '../types'
import { Button } from './ui/button'
import { X } from '@phosphor-icons/react'
import { translate, type AppLocale } from '../lib/i18n'

export interface DocumentInspectorProps {
  collapsed: boolean
  onToggle: () => void
  entry: FileEntry | null
  gitHistory: GitCommit[]
  onViewCommitDiff?: (commitHash: string) => void
  locale?: AppLocale
}

export function DocumentInspector({ collapsed, onToggle, entry, gitHistory, onViewCommitDiff, locale = 'en' }: DocumentInspectorProps) {
  if (collapsed) return null
  return <aside className="flex h-full flex-col gap-3 overflow-auto border-l border-border p-3">
    <div className="flex items-center justify-between text-sm">
      {translate(locale, 'status.history.label')}
      <Button variant="ghost" size="icon" onClick={onToggle} aria-label={translate(locale, 'window.close')}><X size={14} /></Button>
    </div>
    <span className="truncate text-xs" title={entry?.path}>{entry?.filename}</span>
    {gitHistory.map(commit => <Button key={commit.hash} variant="ghost" className="h-auto flex-col items-start whitespace-normal text-left text-xs"
      onClick={() => onViewCommitDiff?.(commit.hash)}>
      <span className="font-mono">{commit.shortHash}</span><span>{commit.message}</span>
    </Button>)}
  </aside>
}
