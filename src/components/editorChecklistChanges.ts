import { isStaleBlockReferenceError } from './richEditorRecoveryClassifier'

interface ChecklistChangeEditor {
  isEditable: boolean
  getBlock: (id: string) => { type: string } | undefined
  updateBlock: (id: string, update: { props: { checked: boolean } }) => unknown
}

const CHECKBOX_SELECTOR = '.bn-block-content[data-content-type="checkListItem"] input[type="checkbox"]'

function updateCurrentChecklist(editor: ChecklistChangeEditor, checkbox: HTMLInputElement): void {
  if (!editor.isEditable) return
  const id = checkbox.closest('[data-node-type="blockContainer"][data-id]')?.getAttribute('data-id')
  if (!id) return
  try {
    if (editor.getBlock(id)?.type !== 'checkListItem') return
    editor.updateBlock(id, { props: { checked: checkbox.checked } })
  } catch (error) {
    if (!isStaleBlockReferenceError(error)) throw error
  }
}

function checklistChangeHandler(container: HTMLElement, editor: ChecklistChangeEditor) {
  return (event: Event) => {
    const target = event.target
    if (!(target instanceof HTMLInputElement)) return
    if (!target.isConnected || !container.contains(target)) {
      event.stopImmediatePropagation()
      return
    }
    if (!target.matches(CHECKBOX_SELECTOR)) return
    event.stopImmediatePropagation()
    updateCurrentChecklist(editor, target)
  }
}

function guardCheckboxes(
  root: Element,
  container: HTMLElement,
  isActive: () => boolean,
  guarded: WeakSet<Element>,
): void {
  const boxes = root.matches(CHECKBOX_SELECTOR) ? [root] : root.querySelectorAll(CHECKBOX_SELECTOR)
  for (const box of boxes) {
    if (guarded.has(box)) continue
    guarded.add(box)
    // Keep the inert-node guard after disposal: retained controls must never
    // reach the vendor's old closure. No registry strongly retains these nodes.
    box.addEventListener('change', (event) => {
      if (!isActive() || !box.isConnected || !container.contains(box)) event.stopImmediatePropagation()
    }, { capture: true })
  }
}

export function observeEditorChecklistChanges(
  container: HTMLElement,
  editor: ChecklistChangeEditor,
): () => void {
  const controller = new AbortController()
  const handler = checklistChangeHandler(container, editor)
  const guarded = new WeakSet<Element>()
  let active = true
  const guard = (root: Element) => guardCheckboxes(root, container, () => active, guarded)
  guard(container)
  container.addEventListener('change', handler, { capture: true, signal: controller.signal })
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof Element) guard(node)
      }
    }
  })
  observer.observe(container, { childList: true, subtree: true })
  return () => {
    active = false
    observer.disconnect()
    controller.abort()
  }
}
