import type { RefObject } from 'react'
import { extractDroppedPathText } from './inlineWikilinkDropText'
import { hasUnsupportedClipboardPayload } from './inlineWikilinkInputOperations'

export function handleInlineWikilinkTransferInput(
  nativeEvent: InputEvent,
  handledFileDropRef: RefObject<boolean>,
  insertTransferText: (text: string) => void,
  notifyUnsupportedPaste: () => void,
) {
  const dataTransfer = nativeEvent.dataTransfer
  if (!dataTransfer || !hasUnsupportedClipboardPayload(dataTransfer)) return

  if (nativeEvent.inputType === 'insertFromDrop' && handledFileDropRef.current) {
    handledFileDropRef.current = false
    nativeEvent.preventDefault()
    return
  }

  if (nativeEvent.inputType === 'insertFromDrop') {
    const droppedPathText = extractDroppedPathText(dataTransfer)
    if (droppedPathText) {
      nativeEvent.preventDefault()
      insertTransferText(droppedPathText)
      return
    }
  }

  nativeEvent.preventDefault()
  notifyUnsupportedPaste()
}
