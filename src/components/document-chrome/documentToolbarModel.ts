import type { EditorContentProps } from '../editor-content/useEditorContentModel'
import { extractFrontmatterTitleFromContent, extractH1TitleFromContent } from '../../utils/documentTitle'
import { slugify } from '../../hooks/useDocumentCreation'
import { isMarkdownEntry } from '../../utils/typeDefinitions'

export type DocumentToolbarModel = Pick<EditorContentProps,
  'activeTab' | 'rawModeContent' | 'diffMode' | 'diffLoading' | 'onToggleDiff' | 'onToggleRaw' |
  'showDiffToggle' | 'showTableOfContents' | 'onToggleTableOfContents' | 'inspectorCollapsed' |
  'onToggleInspector' | 'onRenameFilename' | 'onRevealFile' | 'onCopyFilePath' | 'onCopyGitUrl' |
  'onExportPdf' | 'onDeleteDocument' | 'documentWidth' | 'onToggleDocumentWidth' | 'locale' | 'isDocumentContentLoading'
> & { effectiveRawMode: boolean; forceRawMode: boolean; isHtmlPreview: boolean; isSheet: boolean }

function documentTitleSource(model: DocumentToolbarModel, tab: NonNullable<DocumentToolbarModel['activeTab']>): string {
  return model.effectiveRawMode ? model.rawModeContent ?? tab.content : tab.content
}

function documentTitleStem(content: string): string {
  const title = extractH1TitleFromContent(content) ?? extractFrontmatterTitleFromContent(content)
  return title ? slugify(title) : ''
}

export function documentTitleFilename(model: DocumentToolbarModel): string | undefined {
  const tab = model.activeTab
  if (!tab || !isMarkdownEntry(tab.entry)) return undefined
  const content = documentTitleSource(model, tab)
  const stem = documentTitleStem(content)
  return stem && stem !== tab.entry.filename.replace(/\.md$/i, '') ? stem : undefined
}

export function documentRenderedMode(model: DocumentToolbarModel) {
  if (model.isHtmlPreview) return 'document.mode.preview'
  if (model.isSheet) return 'document.mode.sheet'
  return 'document.mode.rich'
}
