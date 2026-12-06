// Desktop dropdowns must restore the text target before invoking editor actions.
let target: HTMLElement | null = null
let range: Range | null = null
let inputSelection: [number | null, number | null] | null = null

export function captureMenuTextTarget() {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || active.closest('[role="menu"], [data-menu-trigger]')) return
  target = active
  const selection = window.getSelection()
  range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null
  inputSelection = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
    ? [active.selectionStart, active.selectionEnd] : null
}

export function restoreMenuTextTarget() {
  if (!target?.isConnected) return
  target.focus({ preventScroll: true })
  if (inputSelection && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
    if (inputSelection[0] !== null && inputSelection[1] !== null) target.setSelectionRange(...inputSelection)
  } else if (range?.startContainer.isConnected && range.endContainer.isConnected) {
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  }
}
