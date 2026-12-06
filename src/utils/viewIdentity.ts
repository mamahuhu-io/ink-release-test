import type { MetadataQuerySelection, ViewFile } from '../types'

export function viewMatchesSelection(view: ViewFile, selection: MetadataQuerySelection): boolean {
  if (selection.kind !== 'view') return false
  return view.filename === selection.filename && (view.rootPath ?? '') === (selection.rootPath ?? '')
}
