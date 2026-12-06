import { DocumentChrome } from '../components/document-chrome/DocumentChrome'
import { DocumentTabs } from '../components/DocumentTabs'
import { LazyEditor } from '../components/LazyEditor'
import { lazy, Suspense } from 'react'
const DraftEditor = lazy(() => import('../components/DraftEditor').then(module => ({ default: module.DraftEditor })))
import { resolveEntry } from '../utils/wikilink'
import type { DocumentSurfaceContext } from './documentSurfaceTypes'

import { documentAiProps, documentChangeProps, documentContentProps, documentControlProps, documentEditableActions, documentFileProps, documentInspectorProps, documentNavigationProps } from './documentEditorProps'
export function DocumentEditorPane(options: DocumentSurfaceContext) {
  const { documentActions, fileIndex, appLocale, handleDocumentFilenameRename, fileActions, aiActivity } = options

  return (<DocumentChrome className={`app__editor${aiActivity.highlightElement === 'editor' || aiActivity.highlightElement === 'tab' ? ' ai-highlight' : ''}`}>
            <DocumentTabs
              tabs={documentActions.tabs}
              activePath={documentActions.activeTabPath}
              onRenameFilename={handleDocumentFilenameRename}
              onRevealFile={fileActions.revealFile}
              onCopyFilePath={fileActions.copyFilePath}
              onSelect={documentActions.handleSwitchTab}
              onClose={documentActions.handleCloseTab}
              onReorder={paths => documentActions.setTabs(current => paths.flatMap(path => current.filter(tab => tab.entry.path === path)))}
              onCreate={() => documentActions.handleCreateDocumentImmediate({ creationPath: 'tab_bar' })}
              getStatus={fileIndex.getDocumentStatus}
              locale={appLocale}
              drafts={options.draftWorkspace?.documents}
              activeDraftId={options.draftWorkspace?.activeId}
              onSelectDraft={id => { const drafts = options.draftWorkspace; if (drafts) void drafts.flush().then(() => drafts.select(id)).catch(drafts.report) }}
              onCloseDraft={id => { const drafts = options.draftWorkspace; if (drafts) void drafts.close(id).catch(drafts.report) }}
            />
            <div hidden={!!options.draftWorkspace?.active} style={{ display: options.draftWorkspace?.active ? 'none' : 'contents' }}>
            <LazyEditor
 {...documentContentProps(options)}
 {...documentInspectorProps(options)}
 {...documentAiProps(options)}
 {...documentEditableActions(options)}
 {...documentFileProps(options)}
 {...documentControlProps(options)}
 {...documentNavigationProps(options)}
 {...documentChangeProps(options)}
 {...legacyMenuControls(options)}
/>
            </div>
            <ManagedDocumentEditors options={options} />
          </DocumentChrome>)
}

function ManagedDocumentEditors({ options }: { options: DocumentSurfaceContext }) {
  const drafts = options.draftWorkspace
  return <Suspense fallback={null}>{drafts?.documents.map(document => <DraftEditor key={document.id} document={document}
    workspace={drafts} active={drafts.activeId === document.id} locale={options.appLocale}
    entries={options.visibleEntries} report={drafts.report}
    controls={{ rawToggleRef: options.rawToggleRef, editorMenuCommandRef: options.editorMenuCommandRef, onEditorMenuStateChange: options.setEditorMenuState }}
    onNavigateWikilink={target => {
      const source = document.kind === 'file' ? document.entry : null
      const entry = resolveEntry(options.visibleEntries, target, source ?? undefined)
      if (entry) void options.documentActions.handleSelectDocument(entry)
      else void options.documentActions.handleNavigateWikilink(target, source)
    }} />)}</Suspense>
}

function legacyMenuControls(options: DocumentSurfaceContext) {
  return options.draftWorkspace?.active ? { rawToggleRef: undefined, editorMenuCommandRef: undefined, onEditorMenuStateChange: undefined } : {}
}
