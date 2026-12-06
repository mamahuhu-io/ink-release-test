import { useState, useEffect, useCallback, useRef, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react'

export interface FolderMenuPosition {
  x: number
  y: number
}

export interface FolderContextMenuState<T> {
  target: T
  pos: FolderMenuPosition
}

interface PointerMenuEvent {
  clientX: number
  clientY: number
  preventDefault?: () => void
  stopPropagation?: () => void
}

interface FolderInlineRenameInputOptions {
  initialValue: string
  onCancel: () => void
  onSubmit: (value: string) => Promise<boolean> | boolean | undefined
  selectTextOnFocus?: boolean
}


export function getPointerMenuPosition(event: PointerMenuEvent): FolderMenuPosition {
  return { x: event.clientX, y: event.clientY }
}

export function useOutsideClick<T extends HTMLElement>(
  ref: RefObject<T | null>,
  isOpen: boolean,
  onClose: () => void,
) {
  useEffect(() => {
    if (!isOpen) return
    const handler = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [ref, isOpen, onClose])
}

export function useDismissableFolderLayer<T extends HTMLElement>(
  ref: RefObject<T | null>,
  isOpen: boolean,
  onClose: () => void,
) {
  useOutsideClick(ref, isOpen, onClose)

  useEffect(() => {
    if (!isOpen) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [isOpen, onClose])
}

export function useFolderContextMenuState<T>() {
  const [contextMenu, setContextMenu] = useState<FolderContextMenuState<T> | null>(null)
  const contextMenuRef = useRef<HTMLDivElement>(null)
  const closeContextMenu = useCallback(() => setContextMenu(null), [])
  useDismissableFolderLayer(contextMenuRef, !!contextMenu, closeContextMenu)

  const openContextMenuAt = useCallback((target: T, pos: FolderMenuPosition) => {
    setContextMenu({ target, pos })
  }, [])

  const openContextMenuFromPointer = useCallback((target: T, event: PointerMenuEvent) => {
    event.preventDefault?.()
    event.stopPropagation?.()
    openContextMenuAt(target, getPointerMenuPosition(event))
  }, [openContextMenuAt])

  return {
    closeContextMenu,
    contextMenu,
    contextMenuRef,
    openContextMenuAt,
    openContextMenuFromPointer,
  }
}

export function useFolderInlineRenameInput({
  initialValue,
  onCancel,
  onSubmit,
  selectTextOnFocus = true,
}: FolderInlineRenameInputOptions) {
  const [value, setValue] = useState(initialValue)
  const inputRef = useRef<HTMLInputElement>(null)
  const submittingRef = useRef(false)

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.focus()
    if (selectTextOnFocus) input.select()
  }, [selectTextOnFocus])

  const submitValue = useCallback(async () => {
    if (submittingRef.current) return false
    submittingRef.current = true
    try {
      return await onSubmit(value)
    } finally {
      submittingRef.current = false
    }
  }, [onSubmit, value])

  const handleKeyDown = useCallback((event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      void submitValue()
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onCancel()
    }
  }, [onCancel, submitValue])

  return {
    handleKeyDown,
    inputRef,
    setValue,
    submitValue,
    value,
  }
}

