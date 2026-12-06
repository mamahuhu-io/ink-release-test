import {
  FormattingToolbar,
  getFormattingToolbarItems,
  PositionPopover,
  useBlockNoteEditor,
  useComponentsContext,
  useDictionary,
  useEditorState,
  useExtension,
  useExtensionState,
} from '@blocknote/react'
import type {
  FloatingUIOptions,
  FormattingToolbarProps,
} from '@blocknote/react'

import type { BlockSchema, InlineContentSchema, StyleSchema } from '@blocknote/core'
import { FormattingToolbarExtension } from '@blocknote/core/extensions'
import { useEditorComposing } from './useEditorComposing'
import { CodeBlockLanguageControls } from './codeBlockLanguageControls'
import { useCallback, useMemo, useRef, type Dispatch, type FC, type ReactElement, type SetStateAction } from 'react'
import {
  Button as MantineButton,
  CheckIcon as MantineCheckIcon,
  Menu as MantineMenu,
} from '@mantine/core'
import {
  ArrowSquareOut as ExternalLink,
  CaretDown as ChevronDown,
  Code as Code2,
  Highlighter,
  TextB as Bold,
  TextItalic as Italic,
  TextStrikethrough as Strikethrough,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react'
import { MARKDOWN_HIGHLIGHT_STYLE } from '../utils/markdownHighlightMarkdown'
import { filterInkFormattingToolbarItems } from './inkEditorFormattingConfig'
import { translate, type AppLocale } from '../lib/i18n'

import { openEditorAttachmentOrUrl } from './editorAttachmentActions'
import { turnBlocksIntoType } from './richEditorBlockTypeCommands'
import { type InkBasicTextStyle, type InkSelectedBlock, type InkBlockTypeSelectOption, getSelectedBlocksSafely, getBasicTextStyleButtonState, getInkBlockTypeSelectOptions, getSelectedFileBlockState, getFormattingToolbarAnchorElement } from './inkFormattingToolbarSelection'
import { isFocusStillWithinToolbar, type BlockTypeMenuState, BlockTypeMenuContext, useBlockTypeMenuState, type InkFormattingToolbarControllerProps, useFormattingToolbarInteractionState, useFormattingToolbarFloatingOptions } from './inkFormattingToolbarInteraction'

const INK_BASIC_TEXT_STYLE_TOOLTIPS = {
  bold: {
    label: 'Bold',
    mainTooltip: 'Bold (persists in markdown)',
    secondaryTooltip: '**strong**',
  },
  italic: {
    label: 'Italic',
    mainTooltip: 'Italic (persists in markdown)',
    secondaryTooltip: '*emphasis*',
  },
  strike: {
    label: 'Strikethrough',
    mainTooltip: 'Strikethrough (persists in markdown)',
    secondaryTooltip: '~~strike~~',
  },
  code: {
    label: 'Inline code',
    mainTooltip: 'Inline code (persists in markdown)',
    secondaryTooltip: '`code`',
  },
} satisfies Record<
  Exclude<InkBasicTextStyle, typeof MARKDOWN_HIGHLIGHT_STYLE>,
  { label: string; mainTooltip: string; secondaryTooltip: string }
>

const INK_BASIC_TEXT_STYLE_ICONS = {
  bold: Bold,
  italic: Italic,
  strike: Strikethrough,
  code: Code2,
  [MARKDOWN_HIGHLIGHT_STYLE]: Highlighter,
} satisfies Record<InkBasicTextStyle, PhosphorIcon>

type FormattingToolbarDictionary = {
  formatting_toolbar?: {
    file_download?: {
      tooltip?: Record<string, string>
    }
  }
}

function fileDownloadTooltips(dict: unknown): Record<string, string> {
  const toolbar = (dict as FormattingToolbarDictionary).formatting_toolbar
  if (!toolbar) return {}
  const fileDownload = toolbar.file_download
  if (!fileDownload) return {}
  return fileDownload.tooltip ?? {}
}

function fileDownloadTooltip(dict: unknown, blockType: string): string {
  const tooltips = fileDownloadTooltips(dict)
  const specificTooltip = Reflect.get(tooltips, blockType)
  if (typeof specificTooltip === 'string') return specificTooltip
  return tooltips.file ?? 'Download file'
}

function useRequiredComponentsContext() {
  const components = useComponentsContext()
  if (!components) throw new Error('BlockNote components context is unavailable')
  return components
}

function InkBasicTextStyleButton({
  basicTextStyle,
  locale = 'en',
}: {
  basicTextStyle: InkBasicTextStyle
  locale?: AppLocale
}) {
  const Components = useRequiredComponentsContext()
  const editor = useBlockNoteEditor<
    BlockSchema,
    InlineContentSchema,
    StyleSchema
  >()
  const buttonState = useEditorState({
    editor,
    selector: ({ editor }) => getBasicTextStyleButtonState(basicTextStyle, editor),
  })

  const toggleStyle = useCallback(() => {
    editor.focus()
    editor.toggleStyles({ [basicTextStyle]: true } as never)
  }, [basicTextStyle, editor])

  if (buttonState === undefined) return null

  const Icon = Reflect.get(INK_BASIC_TEXT_STYLE_ICONS, basicTextStyle) as PhosphorIcon
  const copy = basicTextStyleCopy(basicTextStyle, locale)

  return (
    <Components.FormattingToolbar.Button
      className="bn-button"
      data-test={basicTextStyle}
      onClick={toggleStyle}
      isSelected={buttonState.active}
      label={copy.label}
      mainTooltip={copy.mainTooltip}
      secondaryTooltip={copy.secondaryTooltip}
      icon={<Icon />}
    />
  )
}

function basicTextStyleCopy(
  basicTextStyle: InkBasicTextStyle,
  locale: AppLocale,
) {
  if (basicTextStyle === MARKDOWN_HIGHLIGHT_STYLE) {
    return {
      label: translate(locale, 'editor.formatting.highlight'),
      mainTooltip: translate(locale, 'editor.formatting.highlightTooltip'),
      secondaryTooltip: '==highlight==',
    }
  }

  return Reflect.get(INK_BASIC_TEXT_STYLE_TOOLTIPS, basicTextStyle) as {
    label: string
    mainTooltip: string
    secondaryTooltip: string
  }
}

function InkBlockTypeSelect() {
  const editor = useBlockNoteEditor<
    BlockSchema,
    InlineContentSchema,
    StyleSchema
  >()
  const selectedBlocks = useEditorState({
    editor,
    selector: ({ editor }): InkSelectedBlock[] => getSelectedBlocksSafely(editor),
  })
  const firstSelectedBlock = selectedBlocks[0] ?? null
  const selectItems = useMemo(
    () => (
      firstSelectedBlock
        ? getInkBlockTypeSelectOptions(editor, firstSelectedBlock)
        : []
    ),
    [editor, firstSelectedBlock],
  )
  const selectedItem = selectItems.find(
    (item): item is InkBlockTypeSelectOption => item.isSelected,
  )
  const menuState = useBlockTypeMenuState()
  const selectedBlockIdsRef = useRef<string[]>([])
  const captureSelectedBlockIds = useCallback(() => {
    selectedBlockIdsRef.current = selectedBlocks.map((block) => block.id)
  }, [selectedBlocks])
  const handleMenuChange = useCallback((opened: boolean) => {
    if (opened) captureSelectedBlockIds()
    menuState.setOpened(opened)
  }, [captureSelectedBlockIds, menuState])
  const handleBlockTypeChange = useCallback((item: InkBlockTypeSelectOption) => {
    const blockIds = selectedBlockIdsRef.current.length
      ? selectedBlockIdsRef.current
      : selectedBlocks.map((block) => block.id)
    turnBlocksIntoType({
      blockIds,
      editor,
      source: 'block_menu',
      target: item,
    })
    menuState.setOpened(false)
  }, [editor, menuState, selectedBlocks])

  if (!selectedItem || !editor.isEditable) return null

  return (
    <MantineMenu
      opened={menuState.opened}
      onChange={handleMenuChange}
      withinPortal={false}
      transitionProps={{ exitDuration: 0 }}
      middlewares={{ flip: true, shift: true, inline: false, size: true }}
    >
      <MantineMenu.Target>
        <MantineButton
          onMouseDown={(event) => {
            captureSelectedBlockIds()
            event.preventDefault()
            event.currentTarget.focus()
          }}
          leftSection={selectedItem.iconElement}
          rightSection={<ChevronDown size={16} />}
          size="xs"
          variant="subtle"
        >
          {selectedItem.name}
        </MantineButton>
      </MantineMenu.Target>
      <MantineMenu.Dropdown className="bn-select">
        {selectItems.map((item) => (
          <MantineMenu.Item
            key={item.name}
            onClick={() => {
              handleBlockTypeChange(item)
            }}
            leftSection={item.iconElement}
            rightSection={item.isSelected
              ? <MantineCheckIcon size={10} className="bn-tick-icon" />
              : <div className="bn-tick-space" />}
          >
            {item.name}
          </MantineMenu.Item>
        ))}
      </MantineMenu.Dropdown>
    </MantineMenu>
  )
}

function InkFileDownloadButton({ documentRootPath }: { documentRootPath?: string }) {
  const Components = useRequiredComponentsContext()
  const dict = useDictionary()
  const editor = useBlockNoteEditor<
    BlockSchema,
    InlineContentSchema,
    StyleSchema
  >()
  const selectedFileBlock = useEditorState({
    editor,
    selector: ({ editor }) => getSelectedFileBlockState(editor),
  })
  const handleOpen = useCallback(() => {
    if (!selectedFileBlock) return

    editor.focus()
    openEditorAttachmentOrUrl({
      url: selectedFileBlock.url,
      documentRootPath: documentRootPath,
      source: 'file',
    })
  }, [editor, selectedFileBlock, documentRootPath])

  if (!selectedFileBlock || !editor.isEditable) return null

  const label = fileDownloadTooltip(dict, selectedFileBlock.type)
  return (
    <Components.FormattingToolbar.Button
      className="bn-button"
      data-test="fileDownload"
      onClick={handleOpen}
      isSelected={false}
      label={label}
      mainTooltip={label}
      icon={<ExternalLink />}
    />
  )
}

function replaceToolbarControls(items: ReactElement[], documentRootPath?: string) {
  return items.flatMap((item) => {
    switch (String(item.key)) {
      case 'blockTypeSelect':
        return [<InkBlockTypeSelect key={item.key} />]
      case 'boldStyleButton':
        return [<InkBasicTextStyleButton basicTextStyle="bold" key={item.key} />]
      case 'italicStyleButton':
        return [<InkBasicTextStyleButton basicTextStyle="italic" key={item.key} />]
      case 'strikeStyleButton':
        return [<InkBasicTextStyleButton basicTextStyle="strike" key={item.key} />]
      case 'fileDownloadButton':
        return [<InkFileDownloadButton key={item.key} documentRootPath={documentRootPath} />]
      default:
        return [item]
    }
  })
}

function insertExtraTextStyleButtons(items: ReactElement[], locale: AppLocale) {
  const strikeButtonIndex = items.findIndex(
    (item) => String(item.key) === 'strikeStyleButton',
  )
  if (strikeButtonIndex === -1) return items

  return [
    ...items.slice(0, strikeButtonIndex + 1),
    <InkBasicTextStyleButton basicTextStyle="code" key="codeStyleButton" />,
    <InkBasicTextStyleButton
      basicTextStyle={MARKDOWN_HIGHLIGHT_STYLE}
      key="highlightStyleButton"
      locale={locale}
    />,
    ...items.slice(strikeButtonIndex + 1),
  ]
}

function getInkFormattingToolbarItems(documentRootPath: string | undefined, locale: AppLocale) {
  return insertExtraTextStyleButtons(
    replaceToolbarControls(
      filterInkFormattingToolbarItems(
        getFormattingToolbarItems(),
      ),
      documentRootPath,
    ),
    locale,
  )
}

export function InkFormattingToolbar({
  locale = 'en',
  documentRootPath,
}: {
  locale?: AppLocale
  documentRootPath?: string
} = {}) {
  return <FormattingToolbar>{getInkFormattingToolbarItems(documentRootPath, locale)}</FormattingToolbar>
}

type FormattingToolbarSurfaceProps = {
  Component?: FC<FormattingToolbarProps>
  blockTypeMenuState: BlockTypeMenuState
  floatingUIOptions: FloatingUIOptions
  position: { from: number; to: number } | undefined
  setBlockTypeMenuOpened: Dispatch<SetStateAction<boolean>>
  setFormattingToolbarOpen: (open: boolean) => void
  setToolbarHasFocus: Dispatch<SetStateAction<boolean>>
  setToolbarHovered: Dispatch<SetStateAction<boolean>>
  shouldRender: boolean
}

function FormattingToolbarSurface(props: FormattingToolbarSurfaceProps) {
  const {
    Component,
    blockTypeMenuState,
    floatingUIOptions,
    position,
    setBlockTypeMenuOpened,
    setFormattingToolbarOpen,
    setToolbarHasFocus,
    setToolbarHovered,
    shouldRender,
  } = props
  return (
    <PositionPopover position={position} {...floatingUIOptions}>
      {shouldRender && (
        <div
          onPointerEnter={() => setToolbarHovered(true)}
          onPointerLeave={(event) => {
            if (!isFocusStillWithinToolbar(event.currentTarget, event.relatedTarget)) setToolbarHovered(false)
          }}
          onFocusCapture={() => setToolbarHasFocus(true)}
          onBlurCapture={(event) => {
            if (isFocusStillWithinToolbar(event.currentTarget, event.relatedTarget)) return
            setToolbarHasFocus(false)
            setBlockTypeMenuOpened(false)
            setFormattingToolbarOpen(false)
          }}
        >
          <BlockTypeMenuContext.Provider value={blockTypeMenuState}>
            {Component ? <Component /> : <InkFormattingToolbar />}
          </BlockTypeMenuContext.Provider>
        </div>
      )}
    </PositionPopover>
  )
}

export function InkFormattingToolbarController(props: InkFormattingToolbarControllerProps) {
  const editor = useBlockNoteEditor<
    BlockSchema,
    InlineContentSchema,
    StyleSchema
  >()
  const formattingToolbar = useExtension(FormattingToolbarExtension, {
    editor,
  })
  const show = useExtensionState(FormattingToolbarExtension, {
    editor,
  })
  const isComposing = useEditorComposing(editor)
  const interactionState = useFormattingToolbarInteractionState({
    editor,
    formattingToolbarStore: formattingToolbar.store,
    isComposing,
    show,
  })
  const {
    blockTypeMenuState,
    isOpen,
    setBlockTypeMenuOpened,
    setFormattingToolbarOpen,
    setToolbarHasFocus,
    setToolbarHovered,
  } = interactionState
  const hasFloatingToolbarAnchor = getFormattingToolbarAnchorElement(editor) !== null
  const shouldRenderFloatingToolbar = isOpen && hasFloatingToolbarAnchor
  const { floatingUIOptions, position } = useFormattingToolbarFloatingOptions({ editor, interactionState, props, shouldRenderFloatingToolbar })

  return (
    <>
      <CodeBlockLanguageControls editor={editor} />
      <FormattingToolbarSurface
        Component={props.formattingToolbar}
        blockTypeMenuState={blockTypeMenuState}
        floatingUIOptions={floatingUIOptions}
        position={position}
        setBlockTypeMenuOpened={setBlockTypeMenuOpened}
        setFormattingToolbarOpen={setFormattingToolbarOpen}
        setToolbarHasFocus={setToolbarHasFocus}
        setToolbarHovered={setToolbarHovered}
        shouldRender={shouldRenderFloatingToolbar}
      />
    </>
  )
}
