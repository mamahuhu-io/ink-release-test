import type { CSSProperties } from 'react'
import type { FileEntry } from '../types'
import type { DocumentReference } from '../utils/ai-context'
import { InlineWikilinkInput } from './InlineWikilinkInput'

interface WikilinkChatInputProps {
  entries: FileEntry[]
  value: string
  onChange: (value: string) => void
  onSend: (text: string, references: DocumentReference[]) => void
  onUnsupportedPaste?: (message: string) => void
  disabled?: boolean
  placeholder?: string
  placeholderClassName?: string
  inputRef?: React.RefObject<HTMLDivElement | null>
  editorClassName?: string
  editorStyle?: CSSProperties
}

export function WikilinkChatInput(options: WikilinkChatInputProps) {
  const {
    entries,
    value,
    onChange,
    onSend,
    onUnsupportedPaste,
    disabled,
    placeholder,
    placeholderClassName,
    inputRef,
    editorClassName,
    editorStyle,
  } = options
  return (
    <InlineWikilinkInput
      entries={entries}
      value={value}
      onChange={onChange}
      onSubmit={onSend}
      onUnsupportedPaste={onUnsupportedPaste}
      disabled={disabled}
      placeholder={placeholder}
      placeholderClassName={placeholderClassName}
      inputRef={inputRef}
      editorClassName={editorClassName}
      editorStyle={editorStyle}
    />
  )
}
