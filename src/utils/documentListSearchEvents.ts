export const DOCUMENT_LIST_SEARCH_AVAILABILITY_EVENT = "ink:document-list-search-availability"
export const DOCUMENT_LIST_SEARCH_TOGGLE_EVENT = "ink:toggle-document-list-search"

interface DocumentListSearchAvailabilityDetail {
  enabled: boolean
}

function isAvailabilityDetail(detail: unknown): detail is DocumentListSearchAvailabilityDetail {
  return typeof detail === 'object'
    && detail !== null
    && 'enabled' in detail
    && typeof (detail as { enabled?: unknown }).enabled === 'boolean'
}

export function dispatchDocumentListSearchAvailability(enabled: boolean) {
  window.dispatchEvent(new CustomEvent<DocumentListSearchAvailabilityDetail>(
    DOCUMENT_LIST_SEARCH_AVAILABILITY_EVENT,
    { detail: { enabled } },
  ))
}

export function readDocumentListSearchAvailability(event: Event): boolean | null {
  if (!(event instanceof CustomEvent) || !isAvailabilityDetail(event.detail)) return null
  return event.detail.enabled
}

export function dispatchDocumentListSearchToggle() {
  window.dispatchEvent(new Event(DOCUMENT_LIST_SEARCH_TOGGLE_EVENT))
}

export function addDocumentListSearchToggleListener(listener: () => void): () => void {
  window.addEventListener(DOCUMENT_LIST_SEARCH_TOGGLE_EVENT, listener)
  return () => window.removeEventListener(DOCUMENT_LIST_SEARCH_TOGGLE_EVENT, listener)
}
