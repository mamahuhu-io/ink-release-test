import type { AppLocale } from '../lib/i18n'
import type { EditorFindMatch, EditorFindOptions, EditorFindResult } from '../utils/editorFind'
import type { RawEditorFindRequest } from './rawEditorFindTypes'

export interface EditorFindAdapter {
  find: (query: string, options: EditorFindOptions) => EditorFindResult
  highlight: (matches: readonly EditorFindMatch[], activeIndex: number) => void
  select: (match: EditorFindMatch) => void
  focus: () => void
  replace: (matches: readonly EditorFindMatch[], query: string, replacement: string, options: EditorFindOptions, all: boolean) => void
}

export interface EditorFindBarProps {
  adapter: EditorFindAdapter
  locale?: AppLocale
  onClose: () => void
  onReplaceOpenChange: (open: boolean) => void
  open: boolean
  path: string
  replaceOpen: boolean
  request?: RawEditorFindRequest | null
  sourceMode?: boolean
}
