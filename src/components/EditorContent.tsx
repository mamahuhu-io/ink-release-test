import { useRef } from 'react'
import { EditorContentLayout } from './editor-content/EditorContentLayout'
import { useEditorContentModel, type EditorContentProps } from './editor-content/useEditorContentModel'
import { DocumentStatisticsPortal } from './status-bar/DocumentStatisticsPortal'
import { isMarkdownEntry } from '../utils/typeDefinitions'

function statisticsTab(model: ReturnType<typeof useEditorContentModel>) {
  const { activeTab, isDocumentContentLoading, isSheet, isHtmlPreview, diffMode } = model
  if (!activeTab || isDocumentContentLoading || isSheet || isHtmlPreview || diffMode) return null
  if (!isMarkdownEntry(activeTab.entry) && activeTab.entry.fileKind !== 'text') return null
  return activeTab
}

export function EditorContent(props: EditorContentProps) {
  const model = useEditorContentModel(props)
  const rootRef = useRef<HTMLDivElement>(null)
  const { effectiveRawMode, locale } = model
  const activeTab = statisticsTab(model)
  return <div ref={rootRef} className="flex min-h-0 min-w-0 flex-1 flex-col">
    <EditorContentLayout {...model} />
    {activeTab && <DocumentStatisticsPortal
      key={`${activeTab.entry.path}:${effectiveRawMode}`}
      content={effectiveRawMode ? (props.rawModeContent ?? activeTab.content) : activeTab.content}
      markdown={isMarkdownEntry(activeTab.entry)}
      rootRef={rootRef}
      locale={locale}
    />}
  </div>
}
