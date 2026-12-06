import type { DocumentLocations, DocumentLocationWrite } from '../utils/documentLocationsStore'

type Folder = DocumentLocations['recent_folders'][number]

function identity(folders: Folder[]) {
  return JSON.stringify(folders.map(folder => [folder.path, folder.label, folder.shortLabel, folder.color, folder.icon]))
}

export function createMockDocumentLocations(initial: DocumentLocations) {
  let current = structuredClone(initial)
  return {
    load: () => structuredClone(current),
    save: ({ locations, expectedFolders, updateSelection, selectionCondition }: DocumentLocationWrite) => {
      if (identity(current.recent_folders) !== identity(expectedFolders)) throw new Error('DOCUMENT_LOCATIONS_CONFLICT')
      if (selectionCondition && current.selected_root !== selectionCondition) throw new Error('DOCUMENT_LOCATIONS_CONFLICT')
      current = structuredClone({ ...locations, selected_root: updateSelection ? locations.selected_root : current.selected_root })
      return structuredClone(current)
    },
  }
}
