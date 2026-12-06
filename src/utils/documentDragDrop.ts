export const DOCUMENT_DRAG_MIME_TYPE = "application/x-ink-document-path"

let activeDraggedDocumentPath: string | null = null

export function writeDocumentDragData(dataTransfer: DataTransfer, filePath: string) {
  activeDraggedDocumentPath = filePath
  dataTransfer.effectAllowed = 'move'
  dataTransfer.setData(DOCUMENT_DRAG_MIME_TYPE, filePath)
  dataTransfer.setData('text/plain', filePath)
}

export function clearDraggedDocumentPath(): void {
  activeDraggedDocumentPath = null
}

export function readDraggedDocumentPath(dataTransfer: DataTransfer | null): string | null {
  const rawDocumentPath = dataTransfer?.getData(DOCUMENT_DRAG_MIME_TYPE)
  const filePath = typeof rawDocumentPath === 'string' ? rawDocumentPath.trim() : ''
  return filePath || activeDraggedDocumentPath
}
