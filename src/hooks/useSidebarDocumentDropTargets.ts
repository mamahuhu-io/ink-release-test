import { useEffect, useEffectEvent } from 'react'
import { clearDraggedDocumentPath, readDraggedDocumentPath } from '../utils/documentDragDrop'

const DOCUMENT_DROP_TARGET_SELECTOR = '[data-document-drop-folder]'
const DOCUMENT_DROP_STATE_ATTRIBUTE = 'data-document-drop-state'

type DocumentDropMutation = (filePath: string, destination: string) => Promise<unknown> | unknown

interface SidebarDocumentDropTargetsInput {
  canDropDocumentOnFolder: (filePath: string, folderPath: string) => boolean
  moveDocumentToFolder: DocumentDropMutation
}

type DocumentDropDestination = {
  element: HTMLElement
  value: string
}

function dropTargetFromEvent(event: DragEvent): HTMLElement | null {
  if (!(event.target instanceof Element)) return null
  return event.target.closest<HTMLElement>(DOCUMENT_DROP_TARGET_SELECTOR)
}

function destinationForElement(element: HTMLElement | null): DocumentDropDestination | null {
  if (!element) return null
  const folder = element.dataset.documentDropFolder
  if (folder !== undefined) return { element, value: folder }
  return null
}

function canAcceptDestination(
  options: SidebarDocumentDropTargetsInput,
  filePath: string,
  destination: DocumentDropDestination,
): boolean {
  return options.canDropDocumentOnFolder(filePath, destination.value)
}

function runDestinationMutation(
  options: SidebarDocumentDropTargetsInput,
  filePath: string,
  destination: DocumentDropDestination,
): void {
  void Promise.resolve(options.moveDocumentToFolder(filePath, destination.value)).catch(() => {})
}

function stopHandledDrop(event: DragEvent): void {
  event.preventDefault()
  event.stopPropagation()
  event.stopImmediatePropagation()
}

export function useSidebarDocumentDropTargets(options: SidebarDocumentDropTargetsInput): void {
  const canAccept = useEffectEvent((filePath: string, destination: DocumentDropDestination) =>
    canAcceptDestination(options, filePath, destination),
  )
  const runMutation = useEffectEvent((filePath: string, destination: DocumentDropDestination) =>
    runDestinationMutation(options, filePath, destination),
  )

  useEffect(() => {
    let activeTarget: HTMLElement | null = null

    const setActiveTarget = (nextTarget: HTMLElement | null) => {
      if (activeTarget === nextTarget) return
      activeTarget?.removeAttribute(DOCUMENT_DROP_STATE_ATTRIBUTE)
      activeTarget = nextTarget
      activeTarget?.setAttribute(DOCUMENT_DROP_STATE_ATTRIBUTE, 'valid')
    }

    const updateTarget = (event: DragEvent): DocumentDropDestination | null => {
      const filePath = readDraggedDocumentPath(event.dataTransfer)
      const destination = destinationForElement(dropTargetFromEvent(event))
      const valid = !!filePath && !!destination && canAccept(filePath, destination)
      setActiveTarget(valid ? destination.element : null)
      if (!valid) {
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'none'
        return null
      }
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
      return destination
    }

    const handleDragEnter = (event: DragEvent) => {
      updateTarget(event)
    }

    const handleDragOver = (event: DragEvent) => {
      updateTarget(event)
    }

    const handleDragLeave = (event: DragEvent) => {
      if (!activeTarget) return
      const relatedTarget =
        event.relatedTarget instanceof Element
          ? event.relatedTarget.closest<HTMLElement>(DOCUMENT_DROP_TARGET_SELECTOR)
          : null
      if (!event.relatedTarget) return
      if (relatedTarget === activeTarget) return
      setActiveTarget(null)
    }

    const handleDrop = (event: DragEvent) => {
      const filePath = readDraggedDocumentPath(event.dataTransfer)
      const destination = destinationForElement(dropTargetFromEvent(event))
      const valid = !!filePath && !!destination && canAccept(filePath, destination)
      setActiveTarget(null)
      clearDraggedDocumentPath()
      if (!filePath || !destination) return
      stopHandledDrop(event)
      if (!valid) return
      runMutation(filePath, destination)
    }

    const handleDragEnd = () => {
      setActiveTarget(null)
      clearDraggedDocumentPath()
    }

    document.addEventListener('dragenter', handleDragEnter, true)
    document.addEventListener('dragover', handleDragOver, true)
    document.addEventListener('dragleave', handleDragLeave, true)
    document.addEventListener('drop', handleDrop, true)
    document.addEventListener('dragend', handleDragEnd, true)
    return () => {
      document.removeEventListener('dragenter', handleDragEnter, true)
      document.removeEventListener('dragover', handleDragOver, true)
      document.removeEventListener('dragleave', handleDragLeave, true)
      document.removeEventListener('drop', handleDrop, true)
      document.removeEventListener('dragend', handleDragEnd, true)
      handleDragEnd()
    }
  }, [])
}
