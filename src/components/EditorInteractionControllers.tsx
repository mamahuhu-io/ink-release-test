import { useCallback } from 'react'
import {
  GridSuggestionMenuController,
  LinkToolbarController,
  SideMenuController,
  SuggestionMenuController,
  type FormattingToolbarProps,
  type SideMenuProps,
} from '@blocknote/react'
import type { AppLocale } from '../lib/i18n'
import { InkFilePanelController } from './InkFilePanel'
import { InkLinkToolbar } from './InkLinkToolbar'
import { InkSlashMenu } from './InkSlashMenu'
import { InkCollapsedHeadingsController, InkSideMenu } from './inkBlockNoteSideMenu'
import { InkFormattingToolbar, InkFormattingToolbarController } from './inkEditorFormatting'
import type { SuggestionAction } from './singleEditorSuggestionItems'
import type { useSuggestionMenuItems } from './singleEditorSuggestionItems'

type EditorInteractionControllersProps = ReturnType<typeof useSuggestionMenuItems> & {
  locale: AppLocale
  onToolbarMouseDown: (event: Pick<React.MouseEvent<HTMLElement>, 'target' | 'preventDefault'>) => void
  runEditorAction: (action: SuggestionAction) => void
  documentRootPath?: string
}

function EditorToolbarControllers({
  locale,
  onToolbarMouseDown,
  documentRootPath,
}: Pick<EditorInteractionControllersProps, 'locale' | 'onToolbarMouseDown' | 'documentRootPath'>) {
  const sideMenu = useCallback((props: SideMenuProps) => <InkSideMenu {...props} locale={locale} />, [locale])
  const formattingToolbar = useCallback(
    (props: FormattingToolbarProps) => (
      <InkFormattingToolbar {...props} locale={locale} documentRootPath={documentRootPath} />
    ),
    [locale, documentRootPath],
  )
  const linkToolbar = useCallback(
    (props: React.ComponentProps<typeof InkLinkToolbar>) => (
      <InkLinkToolbar {...props} documentRootPath={documentRootPath} />
    ),
    [documentRootPath],
  )
  const floatingUIOptions = { elementProps: { onMouseDownCapture: onToolbarMouseDown } }

  return (
    <>
      <InkCollapsedHeadingsController />
      <SideMenuController sideMenu={sideMenu} />
      <InkFormattingToolbarController
        formattingToolbar={formattingToolbar}
        floatingUIOptions={floatingUIOptions}
      />
      <LinkToolbarController linkToolbar={linkToolbar} floatingUIOptions={floatingUIOptions} />
      <InkFilePanelController />
    </>
  )
}

function EditorSuggestionControllers({
  getEmojiItems,
  getSlashMenuItems,
}: Pick<
  EditorInteractionControllersProps,
  'getEmojiItems' | 'getSlashMenuItems'
>) {
  return (
    <>
      <SuggestionMenuController
        triggerCharacter="/"
        getItems={getSlashMenuItems}
        suggestionMenuComponent={InkSlashMenu}
      />
      <GridSuggestionMenuController triggerCharacter=":" columns={10} minQueryLength={1} getItems={getEmojiItems} />
    </>
  )
}

export function EditorInteractionControllers(props: EditorInteractionControllersProps) {
  return (
    <>
      <EditorToolbarControllers {...props} />
      <EditorSuggestionControllers {...props} />
    </>
  )
}
