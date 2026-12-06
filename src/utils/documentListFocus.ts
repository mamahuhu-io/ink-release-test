const DOCUMENT_LIST_CONTAINER_SELECTOR = '[data-testid="document-list-container"]'

export function focusDocumentListContainer(documentObject: Document): boolean {
  const documentListContainer = documentObject.querySelector<HTMLElement>(DOCUMENT_LIST_CONTAINER_SELECTOR)
  if (!documentListContainer) return false
  documentListContainer.focus()
  return documentObject.activeElement === documentListContainer
}
