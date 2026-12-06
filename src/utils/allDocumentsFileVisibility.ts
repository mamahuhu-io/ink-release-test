import type { Settings, FileEntry } from '../types'
import { filePreviewKind } from './filePreview'

export interface AllDocumentsFileVisibility {
  pdfs: boolean
  images: boolean
  unsupported: boolean
}

export const DEFAULT_ALL_DOCUMENTS_FILE_VISIBILITY: AllDocumentsFileVisibility = {
  pdfs: false,
  images: false,
  unsupported: false,
}

type AllDocumentsFileVisibilitySettings = Pick<
  Settings,
  "all_documents_show_pdfs" | "all_documents_show_images" | "all_documents_show_unsupported"
>

export function resolveAllDocumentsFileVisibility(
  settings: AllDocumentsFileVisibilitySettings | null | undefined,
): AllDocumentsFileVisibility {
  return {
    pdfs: settings?.all_documents_show_pdfs === true,
    images: settings?.all_documents_show_images === true,
    unsupported: settings?.all_documents_show_unsupported === true,
  }
}

export function settingsWithAllDocumentsFileVisibility(
  settings: Settings,
  visibility: AllDocumentsFileVisibility,
): Settings {
  return {
    ...settings,
    all_documents_show_pdfs: visibility.pdfs,
    all_documents_show_images: visibility.images,
    all_documents_show_unsupported: visibility.unsupported,
  }
}

export function isOptionalAllDocumentsFileVisible(
  entry: Pick<FileEntry, 'fileKind' | 'filename' | 'path'>,
  visibility: AllDocumentsFileVisibility,
): boolean {
  const previewKind = filePreviewKind(entry)
  if (previewKind === 'pdf') return visibility.pdfs
  if (previewKind === 'image') return visibility.images
  return visibility.unsupported
}
