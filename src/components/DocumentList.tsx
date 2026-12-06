import { memo, useEffect } from 'react'
import { DocumentListLayout } from './document-list/DocumentListLayout'
import { useDocumentListModel, type DocumentListProps } from './document-list/useDocumentListModel'
import type { DocumentListMultiSelectionCommands } from './document-list/multiSelectionCommands'
import { useMultiSelectKeyboard } from './document-list/useMultiSelectKeyboard'

type DocumentListInnerProps = DocumentListProps & {
  multiSelectionCommandRef?: React.MutableRefObject<DocumentListMultiSelectionCommands | null>
}

function DocumentListInner({ multiSelectionCommandRef, ...props }: DocumentListInnerProps) {
  const model = useDocumentListModel(props)
  useMultiSelectKeyboard({
    multiSelect: model.multiSelect,
    onBulkDelete: props.onBulkDeletePermanently ? model.handleBulkDeletePermanently : undefined,
    enableActionShortcuts: !multiSelectionCommandRef,
  })
  useEffect(() => {
    if (!multiSelectionCommandRef) return
    multiSelectionCommandRef.current = {
      selectedPaths: [...model.multiSelect.selectedPaths],
      deleteSelected: props.onBulkDeletePermanently ? model.handleBulkDeletePermanently : undefined,
    }
    return () => { multiSelectionCommandRef.current = null }
  }, [model.handleBulkDeletePermanently, model.multiSelect.selectedPaths, multiSelectionCommandRef, props.onBulkDeletePermanently])
  return <DocumentListLayout {...model} />
}

export const DocumentList = memo(DocumentListInner)
