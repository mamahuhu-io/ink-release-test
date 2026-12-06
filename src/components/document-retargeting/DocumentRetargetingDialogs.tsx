import type { FileEntry } from '../../types'
import { translate, type AppLocale } from '../../lib/i18n'
import type { RetargetOption } from './RetargetDocumentDialog'
import { RetargetDocumentDialog } from './RetargetDocumentDialog'

interface DocumentRetargetingDialogsProps {
  locale?: AppLocale
  dialogState: { kind: 'folder'; filePath: string } | null
  dialogEntry: FileEntry | null
  folderOptions: RetargetOption[]
  onClose: () => void
  onSelectFolder: (folderPath: string) => boolean | Promise<boolean>
}


function folderDialogDescription(entry: FileEntry | null, locale: AppLocale): string {
  return entry
    ? translate(locale, 'document.move.description', { title: entry.title })
    : translate(locale, 'document.move.descriptionEmpty')
}

export function DocumentRetargetingDialogs(props: DocumentRetargetingDialogsProps) {
  const {
  locale = 'en',
  dialogState,
  dialogEntry,
  folderOptions,
  onClose,
  onSelectFolder,
  } = props
  return (
    <>
      <RetargetDocumentDialog
        open={dialogState?.kind === 'folder'}
        title={translate(locale, 'document.move.title')}
        description={folderDialogDescription(dialogEntry, locale)}
        searchPlaceholder={translate(locale, 'document.move.searchFolders')}
        emptyMessage={translate(locale, 'document.move.noFolders')}
        options={folderOptions}
        onClose={onClose}
        onSelect={onSelectFolder}
        testIdPrefix="retarget-document-folder"
      />
    </>
  )
}
