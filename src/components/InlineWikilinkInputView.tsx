import type { ComponentProps, CSSProperties, ReactNode } from 'react'
import type { FileEntry } from '../types'
import type { DocumentReference } from '../utils/ai-context'
import { InlineWikilinkEditorField, InlineWikilinkPaletteLayout } from './InlineWikilinkParts'
import { InlineWikilinkSuggestionMenu } from './InlineWikilinkSuggestionMenu'

export interface InlineWikilinkInputProps {
  entries: FileEntry[]
  value: string
  onChange: (value: string) => void
  onSubmit?: (text: string, references: DocumentReference[]) => void
  onUnsupportedPaste?: (message: string) => void
  submitOnEmpty?: boolean
  disabled?: boolean
  placeholder?: string
  placeholderClassName?: string
  inputRef?: React.RefObject<HTMLDivElement | null>
  dataTestId?: string
  editorClassName?: string
  editorStyle?: CSSProperties
  suggestionListVariant?: 'floating' | 'palette'
  paletteHeader?: ReactNode
  paletteEmptyState?: ReactNode
  paletteFooter?: ReactNode
}


interface InlineWikilinkInputViewProps {
  renderVersion: number
  presentation: InlineWikilinkInputProps
  editorProps: Omit<ComponentProps<typeof InlineWikilinkEditorField>, 'dataTestId'>
  suggestionProps: Omit<ComponentProps<typeof InlineWikilinkSuggestionMenu>, 'suggestionListVariant'>
}

export function InlineWikilinkInputView({
  renderVersion,
  editorProps,
  suggestionProps,
  presentation,
}: InlineWikilinkInputViewProps) {
  const {
    placeholder, placeholderClassName, editorClassName, editorStyle,
    dataTestId = 'agent-input', suggestionListVariant = 'floating',
    paletteHeader, paletteEmptyState, paletteFooter,
  } = presentation
  const editor = (
    <InlineWikilinkEditorField
      key={renderVersion}
      {...editorProps}
      placeholder={placeholder}
      placeholderClassName={placeholderClassName}
      editorClassName={editorClassName}
      editorStyle={editorStyle}
      dataTestId={dataTestId}
    />
  )
  const suggestionList = suggestionProps.suggestions.length > 0
    ? <InlineWikilinkSuggestionMenu {...suggestionProps} suggestionListVariant={suggestionListVariant} />
    : null

  if (suggestionListVariant === 'palette') {
    return (
      <InlineWikilinkPaletteLayout
        header={paletteHeader}
        editor={editor}
        suggestionList={suggestionList}
        emptyState={paletteEmptyState}
        footer={paletteFooter}
      />
    )
  }
  return <div className="relative">{editor}{suggestionList}</div>
}
