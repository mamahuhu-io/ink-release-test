import { useEditorState } from '@blocknote/react'
import type {
  FloatingUIOptions,
  FormattingToolbarProps,
} from '@blocknote/react'

import type {
  BlockNoteEditor,
  BlockSchema,
  InlineContentSchema,
  StyleSchema,
} from '@blocknote/core'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type FC, type MutableRefObject, type SetStateAction } from 'react'

import { useBlockNoteFormattingToolbarHoverGuard } from './blockNoteFormattingToolbarHoverGuard'

import { getFormattingToolbarBridgeBlockId, getFloatingToolbarSelectionPosition, getFloatingToolbarSelectionPlacement } from './inkFormattingToolbarSelection'

const FORMATTER_CLOSE_GRACE_MS = 160

const FORMATTER_VIEWPORT_PADDING_PX = 8

type InkFloatingOptions = NonNullable<FloatingUIOptions['useFloatingOptions']>

type InkFloatingMiddleware = NonNullable<InkFloatingOptions['middleware']>[number]

export function isFocusStillWithinToolbar(
  currentTarget: EventTarget & Element,
  nextTarget: EventTarget | null,
) {
  return nextTarget instanceof Node && currentTarget.contains(nextTarget)
}

function clearToolbarCloseGrace(
  timeoutRef: MutableRefObject<number | null>,
  setCloseGraceActive: Dispatch<SetStateAction<boolean>>,
) {
  if (timeoutRef.current !== null) {
    window.clearTimeout(timeoutRef.current)
    timeoutRef.current = null
  }
  setCloseGraceActive(false)
}

function startToolbarCloseGrace(
  timeoutRef: MutableRefObject<number | null>,
  setCloseGraceActive: Dispatch<SetStateAction<boolean>>,
) {
  setCloseGraceActive(true)
  if (timeoutRef.current !== null) {
    window.clearTimeout(timeoutRef.current)
  }
  timeoutRef.current = window.setTimeout(() => {
    timeoutRef.current = null
    setCloseGraceActive(false)
  }, FORMATTER_CLOSE_GRACE_MS)
}

function useFormattingToolbarCloseGrace({
  show,
  toolbarHasFocus,
  toolbarHovered,
}: {
  show: boolean
  toolbarHasFocus: boolean
  toolbarHovered: boolean
}) {
  const [closeGraceActive, setCloseGraceActive] = useState(false)
  const closeGraceTimeoutRef = useRef<number | null>(null)
  const previousShowRef = useRef(show)

  const clearCloseGrace = useCallback(() => {
    clearToolbarCloseGrace(closeGraceTimeoutRef, setCloseGraceActive)
  }, [])
  const dismissImmediately = useCallback(() => {
    previousShowRef.current = false
    clearCloseGrace()
  }, [clearCloseGrace])

  useEffect(() => {
    const toolbarInteractionActive = show || toolbarHasFocus || toolbarHovered

    if (toolbarInteractionActive) {
      clearCloseGrace()
    } else if (previousShowRef.current) {
      startToolbarCloseGrace(closeGraceTimeoutRef, setCloseGraceActive)
    }

    previousShowRef.current = show
  }, [clearCloseGrace, show, toolbarHasFocus, toolbarHovered])

  useEffect(() => () => {
    if (closeGraceTimeoutRef.current !== null) {
      window.clearTimeout(closeGraceTimeoutRef.current)
    }
  }, [])

  return { closeGraceActive, clearCloseGrace, dismissImmediately }
}

type FormattingToolbarStore = {
  setState(open: boolean): void
}

export type BlockTypeMenuState = {
  opened: boolean
  setOpened(opened: boolean): void
}

export const BlockTypeMenuContext = createContext<BlockTypeMenuState | null>(null)

export function useBlockTypeMenuState(): BlockTypeMenuState {
  const sharedState = useContext(BlockTypeMenuContext)
  const [localOpened, setLocalOpened] = useState(false)
  return sharedState ?? { opened: localOpened, setOpened: setLocalOpened }
}

function useCloseBlockTypeMenuOnEditorInteraction(
  editor: BlockNoteEditor<BlockSchema, InlineContentSchema, StyleSchema>,
  opened: boolean,
  closeMenu: () => void,
) {
  useEffect(() => {
    if (!opened || !editor.domElement) return
    const editorElement = editor.domElement
    editorElement.addEventListener('pointerdown', closeMenu, true)
    editorElement.addEventListener('keydown', closeMenu, true)
    editorElement.addEventListener('beforeinput', closeMenu, true)
    return () => {
      editorElement.removeEventListener('pointerdown', closeMenu, true)
      editorElement.removeEventListener('keydown', closeMenu, true)
      editorElement.removeEventListener('beforeinput', closeMenu, true)
    }
  }, [closeMenu, editor, opened])
}

function useDeduplicatedFormattingToolbarStore(
  store: FormattingToolbarStore,
  show: boolean,
) {
  const openRef = useRef(show)

  useEffect(() => {
    openRef.current = show
  }, [show])

  return useCallback((open: boolean) => {
    if (openRef.current === open) return
    openRef.current = open
    store.setState(open)
  }, [store])
}

function viewportClampMiddleware(): InkFloatingMiddleware {
  return {
    name: 'inkViewportClamp',
    fn({ x, rects }: { rects: { floating: { width: number } }; x: number }) {
      const viewportWidth = window.visualViewport?.width ?? window.innerWidth
      const minX = FORMATTER_VIEWPORT_PADDING_PX
      const maxX = Math.max(
        minX,
        viewportWidth - rects.floating.width - FORMATTER_VIEWPORT_PADDING_PX,
      )

      return {
        x: Math.min(Math.max(x, minX), maxX),
      }
    },
  }
}

function withViewportSafeMiddleware(
  options?: InkFloatingOptions,
): InkFloatingOptions {
  if (!options) {
    return {
      middleware: [viewportClampMiddleware()],
    }
  }

  return {
    ...options,
    middleware: [
      ...(options.middleware ?? []),
      viewportClampMiddleware(),
    ],
  }
}

export type InkFormattingToolbarControllerProps = {
  formattingToolbar?: FC<FormattingToolbarProps>;
  floatingUIOptions?: FloatingUIOptions;
}

export function useFormattingToolbarInteractionState({
  editor,
  formattingToolbarStore,
  isComposing,
  show,
}: {
  editor: BlockNoteEditor<BlockSchema, InlineContentSchema, StyleSchema>
  formattingToolbarStore: FormattingToolbarStore
  isComposing: boolean
  show: boolean
}) {
  const [toolbarHasFocus, setToolbarHasFocus] = useState(false)
  const [toolbarHovered, setToolbarHovered] = useState(false)
  const [blockTypeMenuOpened, setBlockTypeMenuOpened] = useState(false)
  const blockTypeMenuState = useMemo<BlockTypeMenuState>(() => ({
    opened: blockTypeMenuOpened,
    setOpened: setBlockTypeMenuOpened,
  }), [blockTypeMenuOpened])
  const { closeGraceActive, clearCloseGrace, dismissImmediately } = useFormattingToolbarCloseGrace({
    show,
    toolbarHasFocus,
    toolbarHovered,
  })
  const setFormattingToolbarOpen = useDeduplicatedFormattingToolbarStore(
    formattingToolbarStore,
    show,
  )
  const closeBlockTypeMenuFromEditor = useCallback(() => {
    setBlockTypeMenuOpened(false)
    setToolbarHasFocus(false)
    setToolbarHovered(false)
    dismissImmediately()
    setFormattingToolbarOpen(false)
  }, [dismissImmediately, setFormattingToolbarOpen])
  useCloseBlockTypeMenuOnEditorInteraction(editor, blockTypeMenuOpened, closeBlockTypeMenuFromEditor)

  return {
    blockTypeMenuState,
    clearCloseGrace,
    isOpen: !isComposing
      && (show || toolbarHasFocus || toolbarHovered || blockTypeMenuOpened || closeGraceActive),
    setBlockTypeMenuOpened,
    setFormattingToolbarOpen,
    setToolbarHasFocus,
    setToolbarHovered,
  }
}

export function useFormattingToolbarFloatingOptions({
  editor, interactionState, props, shouldRenderFloatingToolbar,
}: {
  editor: BlockNoteEditor<BlockSchema, InlineContentSchema, StyleSchema>
  interactionState: ReturnType<typeof useFormattingToolbarInteractionState>
  props: InkFormattingToolbarControllerProps
  shouldRenderFloatingToolbar: boolean
}) {
  const { isOpen, clearCloseGrace, setBlockTypeMenuOpened, setFormattingToolbarOpen, setToolbarHasFocus, setToolbarHovered } = interactionState
  const currentBridgeBlockId = useEditorState({
    editor,
    selector: ({ editor }) => getFormattingToolbarBridgeBlockId(editor),
  })

  useBlockNoteFormattingToolbarHoverGuard({
    editor,
    container:
      editor.domElement?.closest('.editor__blocknote-container') ??
      editor.domElement ??
      null,
    selectedFileBlockId: currentBridgeBlockId,
    isOpen,
  })

  const position = useEditorState({ editor, selector: ({ editor }) => getFloatingToolbarSelectionPosition(editor, shouldRenderFloatingToolbar) })
  const placement = useEditorState({ editor, selector: ({ editor }) => getFloatingToolbarSelectionPlacement(editor) })
  const floatingUIOptions = useMemo<FloatingUIOptions>(
    () => ({
      ...props.floatingUIOptions,
      useFloatingOptions: {
        open: shouldRenderFloatingToolbar,
        onOpenChange: (open, _event, reason) => {
          setFormattingToolbarOpen(open)
          if (!open) {
            setToolbarHasFocus(false)
            setToolbarHovered(false)
            setBlockTypeMenuOpened(false)
            clearCloseGrace()
          }
          if (reason === 'escape-key') {
            editor.focus()
          }
        },
        placement,
        ...withViewportSafeMiddleware(props.floatingUIOptions?.useFloatingOptions),
      },
      elementProps: {
        style: {
          zIndex: 40,
        },
        ...props.floatingUIOptions?.elementProps,
      },
    }),
    [
      clearCloseGrace,
      editor,
      placement,
      props.floatingUIOptions,
      setBlockTypeMenuOpened,
      setFormattingToolbarOpen,
      setToolbarHasFocus,
      setToolbarHovered,
      shouldRenderFloatingToolbar,
    ],
  )
  return { floatingUIOptions, position }
}
